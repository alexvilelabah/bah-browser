/**
 * AgentRecoveryManager — detecção de bloqueios e decisões de fallback.
 *
 * Recebe o estado atual da página + resultado da última ação e retorna uma
 * decisão estruturada que o loop do agente consome sem precisar de lógica
 * espalhada por todo o App.tsx.
 *
 * Princípios:
 *  - Nunca repetir a mesma ação >2× sem progresso
 *  - Nunca tentar burlar captcha ou adivinhar senha
 *  - Preferir buscar outra fonte quando o site bloqueia
 *  - Sempre explicar ao usuário por que abandonou um caminho
 *  - Nunca finalizar ação sensível sem confirmação
 */

// ────────────────────────────────────────────────────────────────────────
// Tipos
// ────────────────────────────────────────────────────────────────────────

export type RecoveryDecision =
  | 'continue'           // nada detectado, prosseguir normalmente
  | 'retry'              // tentar a mesma ação de novo (max 1×)
  | 'close_popup'        // fechar overlay/modal/cookie/banner antes de continuar
  | 'go_back'            // voltar uma página no navegador
  | 'search_alternative' // abandonar site e buscar outra fonte
  | 'ask_user'           // pausar e pedir intervenção do usuário
  | 'abort';             // encerrar a tarefa com explicação

export interface RecoveryVerdict {
  decision: RecoveryDecision;
  /** Motivo legível (injetado no history para a IA ver) */
  reason: string;
  /** Ação sugerida para a IA no próximo passo (ex.: "click 'Rejeitar cookies'") */
  suggestedAction?: string;
  /** Quantas vezes pode re-tentar antes de escalar */
  maxRetries: number;
  /** Bloqueador detectado (para log) */
  blocker?: BlockerType;
}

export type BlockerType =
  | 'login_required'
  | 'captcha'
  | 'paywall'
  | 'popup_overlay'
  | 'page_timeout'
  | 'stale_ref'
  | 'no_effect'
  | 'loop_detected'
  | 'access_denied'
  | 'not_found'
  | 'dead_end'
  | 'sensitive_action'
  | 'redirect_suspicious'
  | 'download_blocked';

// ────────────────────────────────────────────────────────────────────────
// Estado que o loop passa para diagnose()
// ────────────────────────────────────────────────────────────────────────

export interface RecoveryInput {
  /** O que o usuário pediu */
  goal: string;
  /** URL atual */
  url: string;
  /** Título da página */
  title: string;
  /** Texto visível da página (amostra de ~1500 chars) */
  textSample: string;
  /** Elementos interativos detectados */
  elements: Array<{ id: number; tag: string; text?: string; role?: string; aria?: string }>;
  /** Resultado da última ação executada */
  lastResult: { success: boolean; error?: string; reason?: string; covering?: string } | null;
  /** Tipo da última ação executada */
  lastActionType: string | null;
  /** Texto do elemento que a última ação clicou (o BOTÃO), pra detectar ação sensível com precisão */
  lastActionTargetText?: string;
  /** The person was asked about this very action and said yes. */
  personApproved?: boolean;
  /** Contagem de ações sem efeito consecutivas */
  noEffectCount: number;
  /** Passos gastos na mesma URL */
  stepsOnSameUrl: number;
  /** Passo atual (0-based) */
  step: number;
  /** Domínios já bloqueados nesta sessão */
  blockedDomains: Set<string>;
  /** Contagem de popups já fechados nesta tarefa */
  popupCloseAttempts: number;
  /** Se o comando exige especificamente este site */
  commandRequiresThisSite: boolean;
}

import { withRussian } from '../shared/russian.ts';

// ────────────────────────────────────────────────────────────────────────
// Padrões de detecção
// ────────────────────────────────────────────────────────────────────────

const LOGIN_PATTERNS = withRussian(/\b(sign\s*in|log\s*in|entrar|fazer\s*login|fa[cç]a\s*login|criar?\s*conta|create\s*account|continue?\s*com?\s*google|continue?\s*with\s*(google|facebook|apple)|registr[ae]r|sign\s*up|cadastr[ae]r|iniciar?\s*sess[aã]o)\b/i, 'войти|вход|авториз[а-я]+|зарегистрироваться|регистрация|создать аккаунт');

const LOGIN_BLOCK_PATTERNS = withRussian(/\b(fa[cç]a\s*login\s*para\s*continuar|log\s*in\s*to\s*continue|sign\s*in\s*required|login\s*required|please\s*sign\s*in|entre\s*para\s*ver|you\s*must\s*be\s*logged\s*in|crie?\s*uma?\s*conta\s*para)\b/i, 'войдите,? чтобы [а-я]+|чтобы [а-я]+,? войдите|необходимо (?:войти|авторизоваться)|требуется (?:вход|авторизация)|авторизуйтесь|войдите в (?:аккаунт|систему|профиль)');

const CAPTCHA_PATTERNS = withRussian(/\b(captcha|recaptcha|hcaptcha|n[aã]o\s*sou\s*um?\s*rob[oô]|i\s*am\s*not\s*a\s*robot|verifi(que|car|ca[cç][aã]o)\s*(que\s*voc[eê]\s*[eé]\s*humano|humana|human)|cloudflare|challenge|verify\s*you\s*are\s*human|checking\s*your\s*browser|just\s*a\s*moment|one\s*more\s*step|security\s*check|bot\s*detection|automated\s*access)\b/i, 'капч[а-я]+|(?:я|вы) не робот|а не робот|подтвердите,? что вы (?:человек|не робот)|запросы отправляли вы|проверка безопасности|проверяем (?:ваш )?браузер');

const PAYWALL_PATTERNS = withRussian(/\b(assine?\s*para\s*(continuar|ler|acessar)|subscriber\s*only|subscribers?\s*only|exclusive\s*content|conte[uú]do\s*exclusivo|paywall|unlock\s*this\s*(article|content)|read\s*more\s*with\s*(a\s*)?subscription|acesse?\s*o\s*conte[uú]do\s*completo|conte[uú]do\s*bloqueado|locked\s*content)\b/i, 'только для подписчиков|оформите подписку,? чтобы|доступно? (?:только )?(?:подписчикам|по подписке)');

const ACCESS_DENIED_PATTERNS = withRussian(/\b(access\s*denied|acesso\s*negado|forbidden|unusual\s*traffic|automated\s*requests|tr[aá]fego\s*incomum|too\s*many\s*requests|rate\s*limit|blocked|bloqueado)\b/i, 'доступ (?:запрещ[её]н|ограничен|закрыт)|слишком много запросов|заблокирован[аоы]?');

const NOT_FOUND_PATTERNS = withRussian(/\b(404|not\s*found|p[aá]gina\s*n[aã]o\s*encontrada|page\s*removed|removid[ao]|indispon[ií]vel|unavailable|sold\s*out|esgotado|n[aã]o\s*encontramos\s*resultados|no\s*results\s*found)\b/i, 'страница (?:не найдена|удалена)|ничего не (?:найдено|нашлось)|нет в наличии|товар закончился');

const DEAD_END_PATTERNS = withRussian(/\b(instale?\s*(o\s*)?app|install\s*(the\s*)?app|download\s*(our|the)\s*app|abrir?\s*no\s*aplicativo|open\s*in\s*app|get\s*the\s*app|baixe?\s*o\s*app|verifica[cç][aã]o\s*por\s*sms|phone\s*verification|two.factor|2fa|instale?\s*(a\s*)?(extens[aã]o|extension))\b/i, '(?:скачайте|установите) (?:наше )?приложение|откр(?:ыть|ойте) в приложении|код из (?:смс|sms)|подтвердите номер телефона|двухфакторн[а-я]+ [а-я]+|установите расширение');

const SENSITIVE_ACTION_PATTERNS = withRussian(/\b(comprar|buy|purchase|pagar|pay|checkout|finalizar\s*compra|place\s*order|confirmar?\s*pedido|transferir|transfer|cancelar\s*assinatura|cancel\s*subscription|apagar|delete|excluir|remove|publicar|publish|post|enviar\s*e-?mail|send\s*email|aceitar\s*contrato|accept\s*terms|assinar\s*contrato)\b/i, 'купить|оплатить|заказать|оформить заказ|подтвердить (?:заказ|оплату)|перевести деньги|отменить подписку|удалить|опубликовать|отправить письмо|принять условия|подписать договор');

const COOKIE_CLOSE_PATTERNS = withRussian(/\b(rejeitar|reject(\s*all)?|recusar|aceitar|accept(\s*all)?|concordo|agree|i\s*understand|entendi|fechar|close|dismiss|got\s*it|ok|continuar\s*sem|continue\s*without|manage\s*(cookies|preferences)|gerenciar)\b/i, 'отклонить|отказаться|принять|принимаю|согласен|согласна|соглашаюсь|понятно|хорошо|закрыть|продолжить без');

const REDIRECT_SUSPICIOUS_DOMAINS = /\b(bit\.ly|tinyurl|t\.co|goo\.gl|cutt\.ly|rebrand\.ly|shorturl|clicktracker|redirect|ad\.|ads\.|doubleclick|adclick)\b/i;

// ────────────────────────────────────────────────────────────────────────
// Funções auxiliares
// ────────────────────────────────────────────────────────────────────────

function getDomain(url: string): string {
  try { return new URL(url).hostname; } catch { return ''; }
}

function pageText(input: RecoveryInput): string {
  return `${input.title} ${input.textSample}`.toLowerCase();
}

function elementTexts(input: RecoveryInput): string {
  return input.elements.map(e => `${e.text || ''} ${e.aria || ''} ${e.role || ''}`).join(' ').toLowerCase();
}

/** A challenge/block page IS the whole page: a short body and a handful of controls.
 *  A content page that merely MENTIONS "captcha", "Cloudflare" or "blocked" (a news front
 *  page like Hacker News, search results, an article) must not be read as one — scanning
 *  every headline for those words made the agent stop and ask for a captcha that wasn't there. */
function looksLikeInterstitial(input: RecoveryInput): boolean {
  return (input.textSample || '').trim().length < 800 && input.elements.length < 20;
}

/** Titles that challenge pages actually use (Cloudflare, reCAPTCHA/hCaptcha gates, Amazon). */
const CAPTCHA_TITLE = /^\s*(just a moment|attention required|one more step|security check|verifying you are human|human verification|are you a (robot|human)|robot check|captcha|um momento|verifica[cç][aã]o de seguran[cç]a|(?:вы|я) не робот|проверка безопасности|один момент)/i;

/** A captcha widget among the controls (checkbox/iframe), not a link whose text mentions one. */
function hasCaptchaWidget(input: RecoveryInput): boolean {
  return input.elements.some(e =>
    (e.role === 'checkbox' || e.tag === 'iframe')
    && /captcha|не робот|not a robot|n[aã]o sou um rob|human|turnstile|cloudflare|challenge/i.test(`${e.text || ''} ${e.aria || ''}`));
}

function findCookieCloseButton(input: RecoveryInput): { ref: number; text: string } | null {
  // Prioridade: "Rejeitar" > "Rejeitar todos" > "Fechar" > "Aceitar"
  const priorities = [
    /^(rejeitar|reject|recusar|decline|отклонить|отказаться|только необходимые)/i,
    /^(rejeitar\s*tudo|reject\s*all|recusar\s*tudo|decline\s*all)/i,
    /^(fechar|close|dismiss|x|закрыть)$/i,
    /^(continuar\s*sem|continue\s*without|manage)/i,
    /^(aceitar|accept|concordo|agree|ok|got\s*it|entendi|принять|принимаю|соглас|соглашаюсь|понятно|хорошо)/i,
  ];
  for (const pattern of priorities) {
    const match = input.elements.find(e => {
      const label = (e.text || e.aria || '').trim();
      return pattern.test(label) && (e.tag === 'button' || e.role === 'button' || e.tag === 'a');
    });
    if (match) return { ref: match.id, text: (match.text || match.aria || '').trim() };
  }
  return null;
}

// ────────────────────────────────────────────────────────────────────────
// Diagnose principal
// ────────────────────────────────────────────────────────────────────────

export function diagnose(input: RecoveryInput): RecoveryVerdict {
  const text = pageText(input);
  const elText = elementTexts(input);
  const domain = getDomain(input.url);
  const lr = input.lastResult;

  // ── 0. Domínio já bloqueado nesta sessão ─────────────────────────
  if (domain && input.blockedDomains.has(domain)) {
    return {
      decision: 'search_alternative',
      reason: `Domain ${domain} was marked as blocked this session. Looking for another source.`,
      blocker: 'access_denied',
      maxRetries: 0,
    };
  }

  // ── 1. Captcha / verificação humana (prioridade máxima) ──────────
  const interstitial = looksLikeInterstitial(input);
  if (CAPTCHA_TITLE.test(input.title || '') || hasCaptchaWidget(input)
    || (interstitial && (CAPTCHA_PATTERNS.test(text) || CAPTCHA_PATTERNS.test(elText)))) {
    if (input.commandRequiresThisSite) {
      return {
        decision: 'ask_user',
        reason: `Human/captcha verification detected on ${domain}. This site is needed for the task — solve the captcha manually.`,
        blocker: 'captcha',
        maxRetries: 0,
      };
    }
    return {
      decision: 'search_alternative',
      reason: `Found a human verification on ${domain}. I will look for another source.`,
      blocker: 'captcha',
      maxRetries: 0,
    };
  }

  // ── 2. Acesso negado / bloqueio anti-bot ─────────────────────────
  // Same rule as the captcha check: "blocked"/"forbidden" in a headline is not a block page.
  if ((interstitial && ACCESS_DENIED_PATTERNS.test(text)) || (lr && !lr.success && /403|429/.test(lr.error || ''))) {
    return {
      decision: 'search_alternative',
      reason: `Access denied or traffic blocked on ${domain}. I will look for another source.`,
      blocker: 'access_denied',
      maxRetries: 0,
    };
  }

  // Motores de busca e enciclopédias são conteúdo aberto: nunca tratá-los como
  // login-gate/paywall (texto de resultados com "premium"/"entrar" gera falso positivo).
  const isOpenKnowledgeHost = /(^|\.)google\.[a-z.]+$|(^|\.)bing\.com$|(^|\.)duckduckgo\.com$|(^|\.)wikipedia\.org$|(^|\.)wikimedia\.org$|(^|\.)youtube\.com$|(^|\.)youtu\.be$/i.test(domain);

  // ── 3. Login obrigatório ─────────────────────────────────────────
  if (!isOpenKnowledgeHost && (LOGIN_BLOCK_PATTERNS.test(text) || LOGIN_BLOCK_PATTERNS.test(elText))) {
    if (input.commandRequiresThisSite) {
      return {
        decision: 'ask_user',
        reason: `This site (${domain}) requires login to continue. Log in manually to proceed.`,
        blocker: 'login_required',
        maxRetries: 0,
      };
    }
    return {
      decision: 'search_alternative',
      reason: `Site ${domain} requires login to continue. I will look for another public source.`,
      blocker: 'login_required',
      maxRetries: 0,
    };
  }

  // ── 4. Paywall ───────────────────────────────────────────────────
  const isPlayableYouTubePage = /(^|\.)youtube\.com$/i.test(domain) && /\/watch\?/.test(input.url);
  if (!isPlayableYouTubePage && !isOpenKnowledgeHost && PAYWALL_PATTERNS.test(text)) {
    if (input.commandRequiresThisSite) {
      return {
        decision: 'ask_user',
        reason: `Content blocked by a paywall on ${domain}. A subscription is required to access it.`,
        blocker: 'paywall',
        maxRetries: 0,
      };
    }
    return {
      decision: 'search_alternative',
      reason: `Paywall detected on ${domain}. I will look for another open source.`,
      blocker: 'paywall',
      maxRetries: 0,
    };
  }

  // ── 5. Popup / overlay cobrindo conteúdo ─────────────────────────
  if (lr && lr.reason === 'element_covered') {
    if (input.popupCloseAttempts >= 3) {
      return {
        decision: 'search_alternative',
        reason: `Persistent overlay/popup on ${domain} after ${input.popupCloseAttempts} close attempts. Giving up.`,
        blocker: 'popup_overlay',
        maxRetries: 0,
      };
    }
    const btn = findCookieCloseButton(input);
    if (btn) {
      return {
        decision: 'close_popup',
        reason: `Element covered by an overlay. Trying to close: "${btn.text}".`,
        suggestedAction: `click_ref(@${btn.ref}) to close the popup/cookie banner ("${btn.text}")`,
        blocker: 'popup_overlay',
        maxRetries: 2,
      };
    }
    return {
      decision: 'close_popup',
      reason: `Element covered by an overlay (${lr.covering || 'unknown'}). Find and click "Close", "Reject", "X", "Accept" or "OK".`,
      suggestedAction: `Look for close/dismiss/reject/accept buttons on the overlay: click_text("Fechar") or click_text("Rejeitar") or click_text("Accept") or press("Escape")`,
      blocker: 'popup_overlay',
      maxRetries: 2,
    };
  }

  // ── 6. Stale ref (elemento sumiu) ────────────────────────────────
  if (lr && lr.reason === 'stale_ref') {
    return {
      decision: 'retry',
      reason: 'Element disappeared from the page (stale_ref). Re-observing and trying again.',
      suggestedAction: 'Re-observe the page and pick a new ref for the same target.',
      blocker: 'stale_ref',
      maxRetries: 1,
    };
  }

  // ── 7. Página não encontrada / conteúdo removido ─────────────────
  if (NOT_FOUND_PATTERNS.test(text) && input.elements.length < 15) {
    return {
      decision: 'search_alternative',
      reason: `Page not found or content unavailable on ${domain}. Looking for an alternative.`,
      blocker: 'not_found',
      maxRetries: 0,
    };
  }

  // ── 8. Página travada / vazia ────────────────────────────────────
  if (input.elements.length < 3 && input.textSample.trim().length < 50 && input.step > 0) {
    return {
      decision: 'retry',
      reason: 'Page looks empty or stuck (few elements, little text). Reloading.',
      suggestedAction: 'navigate(current_url) to reload, or go_back if this is a dead end.',
      blocker: 'page_timeout',
      maxRetries: 1,
    };
  }

  // ── 9. Caminho sem saída (app, extensão, SMS) ────────────────────
  // Interstitial only: almost every big site carries an "Install App" / "Get the app" link
  // in its header (Spotify, Reddit, LinkedIn…), and treating that as a dead end made the
  // agent go back from pages that had loaded the content just fine.
  if (interstitial && (DEAD_END_PATTERNS.test(text) || DEAD_END_PATTERNS.test(elText))) {
    // The user named this site: going back silently drops them on the previous page (often
    // Google) with the task unfinished. Ask instead, as captcha and login already do.
    if (input.commandRequiresThisSite) {
      return {
        decision: 'ask_user',
        reason: `${domain} is asking for its app, an extension or SMS/2FA before showing the content. Handle it in this tab, then click Continue.`,
        blocker: 'dead_end',
        maxRetries: 0,
      };
    }
    return {
      decision: 'go_back',
      reason: `Dead end: the page asks for app/extension/SMS/2FA. Going back.`,
      blocker: 'dead_end',
      maxRetries: 0,
    };
  }

  // ── 10. Redirecionamento suspeito ────────────────────────────────
  if (REDIRECT_SUSPICIOUS_DOMAINS.test(input.url)) {
    return {
      decision: 'go_back',
      reason: `Suspicious URL detected (${domain}). Going back to the previous source.`,
      blocker: 'redirect_suspicious',
      maxRetries: 0,
    };
  }

  // ── 11. Ação sensível detectada (compra, envio, exclusão) ────────
  // Decisão pelo TEXTO DO BOTÃO clicado, não pela página. Antes testávamos o texto
  // da página inteira → numa página de produto (que sempre tem "Comprar"/"carrinho")
  // qualquer clique inócuo ("Mais informações", "Especificações") disparava o alerta.
  // Agora só dispara se o elemento clicado for de fato um botão de compra/pagar/excluir.
  if (input.lastActionType && /click/i.test(input.lastActionType)) {
    const targetText = (input.lastActionTargetText || '').trim();
    // Isto roda DEPOIS do clique. Se a pessoa já autorizou, acabar a tarefa aqui a deixa pela metade: apagava o cubo e
    // nunca fazia a bola. Apagar/remover já foi julgado antes do clique (risk.ts); só para se a pessoa cancelou.
    const cancelled = (input.lastResult as any)?.reason === 'user_cancelled';
    const beyondDeleting = SENSITIVE_ACTION_PATTERNS.test(targetText.replace(/\b(apagar|delete|excluir|remove)\b|удалить/gi, ' '));
    if (targetText && !input.personApproved && (cancelled || beyondDeleting) && SENSITIVE_ACTION_PATTERNS.test(targetText)) {
      return {
        decision: 'ask_user',
        reason: 'Sensitive action detected (purchase/payment/deletion). Asking the user for confirmation before proceeding.',
        blocker: 'sensitive_action',
        maxRetries: 0,
      };
    }
  }

  // ── 12. Clique sem efeito (consecutivo) ──────────────────────────
  if (input.noEffectCount >= 3) {
    if (input.stepsOnSameUrl >= 5) {
      return {
        decision: 'search_alternative',
        reason: `${input.noEffectCount} actions with no effect and ${input.stepsOnSameUrl} steps on the same URL. Abandoning this site.`,
        blocker: 'no_effect',
        maxRetries: 0,
      };
    }
    return {
      decision: 'retry',
      reason: `${input.noEffectCount} consecutive actions with no effect. Changing strategy: try scroll, Enter, another button, or go back.`,
      suggestedAction: 'Try a completely different approach: scroll, press Enter, click a different element, or navigate back.',
      blocker: 'no_effect',
      maxRetries: 1,
    };
  }

  // ── 13. Login gate (mais suave — sem "obrigatório") ──────────────
  // Detectar páginas de login que aparecem no meio da navegação,
  // mas onde o texto "obrigatório" não aparece. Se estamos >3 passos
  // nessa URL e há formulário de login visível → sinal de login gate.
  if (input.stepsOnSameUrl >= 3 && LOGIN_PATTERNS.test(elText)) {
    // Há um formulário de login proeminente e estamos parados aqui
    const hasPasswordField = input.elements.some(e =>
      e.tag === 'input' && /password|senha/i.test(e.aria || e.text || '')
    );
    if (hasPasswordField) {
      if (input.commandRequiresThisSite) {
        return {
          decision: 'ask_user',
          reason: `Login form detected on ${domain}. Log in manually.`,
          blocker: 'login_required',
          maxRetries: 0,
        };
      }
      return {
        decision: 'search_alternative',
        reason: `Stuck on the login screen of ${domain}. I will look for another source.`,
        blocker: 'login_required',
        maxRetries: 0,
      };
    }
  }

  // ── Nada detectado — continuar normalmente ───────────────────────
  return {
    decision: 'continue',
    reason: '',
    maxRetries: 0,
  };
}

// ────────────────────────────────────────────────────────────────────────
// Gerar instrução para a IA a partir de um veredicto de recovery
// ────────────────────────────────────────────────────────────────────────

export function recoveryInstruction(v: RecoveryVerdict): string {
  if (v.decision === 'continue') return '';
  const parts: string[] = [`\nRECOVERY [${v.decision.toUpperCase()}]: ${v.reason}`];
  if (v.suggestedAction) parts.push(`SUGGESTED: ${v.suggestedAction}`);
  switch (v.decision) {
    case 'close_popup':
      parts.push('INSTRUCTION: Close the popup/modal/cookie banner FIRST, then retry your original action.');
      break;
    case 'go_back':
      parts.push('INSTRUCTION: Go back to the previous page. Do NOT stay on this page.');
      break;
    case 'search_alternative':
      if (v.blocker === 'not_found') {
        parts.push('INSTRUCTION: This exact page does not exist or is unavailable, but the site itself works. Use another page or the search of this same site, or a different source. Do NOT open this same URL again.');
        break;
      }
      parts.push('INSTRUCTION: ABANDON this site immediately. Navigate to a different source (use Google, Wikipedia, or another trusted site). Do NOT try again on this domain.');
      break;
    case 'ask_user':
      parts.push('INSTRUCTION: Report this issue to the user. Use done(success=false, reason="...") to explain what happened and ask for manual intervention.');
      break;
    case 'abort':
      parts.push('INSTRUCTION: End the task now. Use done(success=false, reason="...") to explain why.');
      break;
    case 'retry':
      parts.push('INSTRUCTION: Re-observe the page and try a different approach for the same goal.');
      break;
  }
  return parts.join('\n');
}

// ────────────────────────────────────────────────────────────────────────
// Classe gerenciadora — mantém estado da sessão (domínios bloqueados etc.)
// ────────────────────────────────────────────────────────────────────────

export class AgentRecoveryManager {
  blockedDomains = new Set<string>();
  popupCloseAttempts = 0;
  private lastBlockerUrl = '';

  /** Registrar que um domínio está bloqueado nesta sessão */
  blockDomain(url: string) {
    const d = getDomain(url);
    if (d) {
      this.blockedDomains.add(d);
      console.log(`[Recovery] Blocked domain: ${d}`);
    }
  }

  /** Incrementar contador de tentativas de fechar popup */
  recordPopupClose() {
    this.popupCloseAttempts++;
  }

  /** Resetar contador de popup quando muda de site */
  onUrlChange(url: string) {
    const d = getDomain(url);
    if (d !== getDomain(this.lastBlockerUrl)) {
      this.popupCloseAttempts = 0;
    }
    this.lastBlockerUrl = url;
  }

  /** Diagnóstico principal — delega para diagnose() pura, mas gerencia estado */
  evaluate(input: Omit<RecoveryInput, 'blockedDomains' | 'popupCloseAttempts'>): RecoveryVerdict {
    const fullInput: RecoveryInput = {
      ...input,
      blockedDomains: this.blockedDomains,
      popupCloseAttempts: this.popupCloseAttempts,
    };

    const verdict = diagnose(fullInput);

    // Side effects
    // Página que não existe (404) é problema do ENDEREÇO, não do site: não bloqueia o domínio.
    if ((verdict.decision === 'search_alternative' && verdict.blocker !== 'not_found') || verdict.decision === 'abort') {
      this.blockDomain(input.url);
    }
    if (verdict.decision === 'close_popup') {
      this.recordPopupClose();
    }
    this.onUrlChange(input.url);

    // Log
    if (verdict.decision !== 'continue') {
      console.log(`[Recovery] ${verdict.decision}: ${verdict.reason} (blocker=${verdict.blocker}, url=${input.url})`);
    }

    return verdict;
  }
}
