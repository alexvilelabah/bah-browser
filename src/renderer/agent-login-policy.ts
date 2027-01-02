import type { BrowserAction, ObservedState } from './page-executor';

import { withRussian } from '../shared/russian.ts';

export type ManualHelpKind = 'login' | 'captcha' | 'paywall' | 'blocked' | 'stuck' | 'local_unavailable';

export interface ManualHelpRequest {
  kind: ManualHelpKind;
  reason: string;
  instruction: string;
}

const LOGIN_BLOCK_PATTERNS = withRussian(/\b(fa[cç]a\s*login\s*para\s*continuar|log\s*in\s*to\s*continue|sign\s*in\s*required|login\s*required|please\s*sign\s*in|entre\s*para\s*ver|you\s*must\s*be\s*logged\s*in|crie?\s*uma?\s*conta\s*para|entrar\s*para\s*continuar|acesse\s*sua\s*conta)\b/i, 'войдите,? чтобы [а-я]+|чтобы [а-я]+,? войдите|необходимо (?:воити|войти|авторизоваться)|требуется (?:вход|авторизация)|авторизуитесь|авторизуйтесь|войдите в (?:аккаунт|систему|профиль)|воидите[а-я ,]*');
const LOGIN_UI_PATTERNS = withRussian(/\b(entrar|fazer\s*login|login|sign\s*in|continue\s*with|continuar\s*com|criar\s*conta|sign\s*up)\b/i, 'войти|воити|вход|авторизоваться|зарегистрироваться|создать аккаунт');
const LOGIN_FORM_PATTERNS = /\b(senha|password|e-?mail|email|telefone|phone|cpf|usuario|usu[aá]rio).{0,40}\b(entrar|continuar|login|sign\s*in)\b|\b(entrar|continuar|login|sign\s*in).{0,40}\b(senha|password|e-?mail|email|telefone|phone|cpf|usuario|usu[aá]rio)\b/i;
const LOGGED_IN_HINT_PATTERNS = withRussian(/\b(minha\s*conta|sua\s*conta|meu\s*perfil|minhas\s*compras|meus\s*pedidos|ol[aá][, ]|bem[- ]?vindo|bem[- ]?vinda|sair|logout|log\s*out)\b/i, 'мо[йи] (?:аккаунт|профиль)|мои (?:заказы|покупки)|выити|выйти|добро пожаловать');
const CAPTCHA_PATTERNS = withRussian(/\b(captcha|recaptcha|hcaptcha|n[aã]o\s*sou\s*um?\s*rob[oô]|i'?m?\s*not\s*a\s*robot|verify\s*you\s*are\s*human|prove\s*you'?re\s*human|verifi(ca[cç][aã]o|que).*human|cloudflare|checking\s*your\s*browser|security\s*check|seleciona(r)?\s*(todos\s*)?os\s*quadrados|selecione\s*(todas\s*)?as\s*imagens|quadrados\s*que\s*cont[eê]m|bots?\s*tamb[eé]m\s*usam|complet[ae]\s*o\s*(seguinte\s*)?desafio|confirm(e|ar)\s*que\s*este\s*pedido)\b/i, 'капч[а-я]+|(?:я|вы) не робот|а не робот|подтвердите,? что вы (?:человек|не робот)|запросы отправляли вы|проверка безопасности|проверяем (?:ваш )?браузер|выберите все (?:изображения|картинки)');
const PAYWALL_PATTERNS = withRussian(/\b(paywall|subscribe|assinante|assine|subscription|premium|conte[uú]do\s*exclusivo)\b/i, 'подпишитесь|оформите подписку|только для подписчиков|эксклюзивн[а-я]+ (?:контент|материал)');

// Nota: possessivos soltos ("meu/minha") NAO entram — "meus downloads" virava falso
// positivo de tarefa privada. Os substantivos de conta cobrem os casos reais.
// "salvo/salvos" saiu — pegava "arquivo salvo" (download) como tarefa de conta.
const PRIVATE_TASK_PATTERNS = withRussian(/\b(minha\s+conta|sua\s+conta|perfil|pedido|pedidos|carrinho|favorito|favoritos|historico|hist[oó]rico|mensagem|mensagens|notifica[cç][oõ]es|endere[cç]o|endere[cç]os|pagamento|cart[aã]o|assinatura|inbox|gmail)\b/i, 'аккаунт[а-я]*|профил[а-я]+|заказ[аыу]?|заказов|корзин[а-я]+|избранн[а-я]+|сообщени[а-я]+|уведомлени[а-я]+|адреса?|оплат[а-я]+|подписк[а-я]+|почт[а-я]+|письм[а-я]+');
const PUBLIC_TASK_PATTERNS = withRussian(/\b(pesquis|buscar|busque|procure|pre[cç]o|comparar|compare|abrir|ver|ler|resum|produto|noticia|not[ií]cia|wikipedia|github|youtube|mercado\s*livre|amazon)\b/i, 'наид[а-я]+|найд[а-я]+|найти|наити|поищ[а-я]+|цен[а-я]+|сравн[а-я]+|откр[а-я]+|посмотр[а-я]+|прочита[а-я]+|новост[а-я]+|погод[а-я]+|википеди[а-я]+|ютуб[а-я]*|озон[а-я]*|яндекс[а-я]*');

export function commandLikelyNeedsAccount(command: string): boolean {
  return PRIVATE_TASK_PATTERNS.test(normalize(command));
}

export function commandLooksPublic(command: string): boolean {
  const text = normalize(command);
  return PUBLIC_TASK_PATTERNS.test(text) && !PRIVATE_TASK_PATTERNS.test(text);
}

/** Uma verificação humana está na tela? Só a palavra não basta: a página de um vídeo cheia de sugestões ("Cloudflare
 *  caiu…") parava a tarefa. Vale numa tela quase vazia, como são as de verificação, ou com a caixinha à vista. */
export function showsHumanCheck(observation: ObservedState): boolean {
  const els = observation.interactive_elements;
  if (els.some(e => (e.role === 'checkbox' || e.tag === 'iframe') && /captcha|не робот|not a robot|n[aã]o sou um rob|(?:am|'m|are|sou|soy)\s+(?:a\s+|uma?\s+|una?\s+)?human|human\s+verification|verifica\S+\s+humana|turnstile|cloudflare/i.test(`${e.text || ''} ${e.aria || ''}`))) return true;
  const text = observation.text_sample || '';
  return text.trim().length < 800 && els.length < 20
    && CAPTCHA_PATTERNS.test(normalize([observation.title, text, els.map(e => `${e.text || ''} ${e.aria || ''} ${e.placeholder || ''}`).join(' ')].join(' ')));
}

const TOUCHES_PAGE = new Set(['click_ref', 'click_text', 'click_at', 'drag', 'fill_ref', 'fill', 'type', 'press', 'dialog']);
/** Com a verificação na tela, isto seguiria no site sem ninguém ter resolvido (a busca do topo da página, outro endereço dele). */
export function goesPastHumanCheck(action: BrowserAction, url: string): boolean {
  if (action.type === 'navigate' || action.type === 'new_tab') return !!getHost(url) && getHost(action.url) === getHost(url);
  return TOUCHES_PAGE.has(action.type);
}

export function detectManualHelpNeed(
  command: string,
  observation: ObservedState,
  stepsOnSameUrl: number,
  noEffectCount: number,
): ManualHelpRequest | null {
  const page = normalize([
    observation.title,
    observation.text_sample,
    observation.interactive_elements.map(e => `${e.text || ''} ${e.aria || ''} ${e.placeholder || ''}`).join(' '),
  ].join(' '));
  const host = getHost(observation.url);
  const privateTask = commandLikelyNeedsAccount(command);
  const publicTask = commandLooksPublic(command);

  if (showsHumanCheck(observation)) {
    return {
      kind: 'captcha',
      reason: `The site ${host || 'you are on'} showed a human verification.`,
      instruction: 'Solve the captcha/verification manually in this tab. When you are done, click Continue so I can resume the task.',
    };
  }

  // Motores de busca, enciclopedias e YouTube sao conteudo aberto — nunca paywall/login-gate.
  // (Resultados de imagem/video com "premium"/"assine" no texto geravam falso positivo.)
  if (/(^|\.)google\.[a-z.]+$|(^|\.)bing\.com$|(^|\.)duckduckgo\.com$|(^|\.)wikipedia\.org$|(^|\.)wikimedia\.org$|(^|\.)youtube\.com$|(^|\.)youtu\.be$/i.test(host)) {
    return null;
  }

  if (PAYWALL_PATTERNS.test(page) && privateTask) {
    return {
      kind: 'paywall',
      reason: `The content on ${host || 'this site'} seems to require a subscription or account access.`,
      instruction: 'If you have access, sign in manually. Then click Continue. If you do not, stop the task or ask me to find another source.',
    };
  }

  const hardLoginGate = LOGIN_BLOCK_PATTERNS.test(page);
  const loginVisible = LOGIN_UI_PATTERNS.test(page);
  const urlLooksLikeLogin = /\/(login|signin|sign-in|entrar|account\/login|accounts)/i.test(observation.url);
  // Telefone, e-mail e CPF existem em qualquer formulário de contato ou pedido: sozinhos não são tela de login.
  const loginFormVisible = LOGIN_FORM_PATTERNS.test(page) || observation.interactive_elements.some(e => {
    const label = normalize(`${e.text || ''} ${e.aria || ''} ${e.placeholder || ''}`);
    return /senha|password/.test(label) || ((loginVisible || urlLooksLikeLogin) && /e-?mail|email|telefone|phone|cpf/.test(label));
  });
  const looksLoggedIn = LOGGED_IN_HINT_PATTERNS.test(page);
  const likelyStuckOnLogin = privateTask
    && !looksLoggedIn
    && (loginFormVisible || urlLooksLikeLogin || (loginVisible && noEffectCount >= 2))
    && (stepsOnSameUrl >= 2 || noEffectCount >= 2);

  if ((hardLoginGate || likelyStuckOnLogin) && !publicTask) {
    return {
      kind: 'login',
      reason: `For this task, ${host || 'the current site'} seems to need a login.`,
      instruction: 'Log in or create the account manually on the site itself. I do not need to see your password. Once the page is logged in, click Continue so I can take it from here.',
    };
  }

  return null;
}

export function manualHelpHistoryNote(request: ManualHelpRequest, beforeUrl: string, afterUrl: string, byHand = true): string {
  if (!byHand) return `STILL BLOCKED [${request.kind}]: ${request.reason} The user did not solve it, they sent a new message instead. Do not use this page or this site: do the newest wish somewhere else, or tell the user this site is waiting for them.`;
  return [
    `HUMAN HELP [${request.kind}]: ${request.reason}`,
    `USER TOOK OVER MANUALLY. before=${beforeUrl || '(unknown)'} after=${afterUrl || '(unknown)'}`,
    'Continue from the current page. Do not ask for credentials in chat. If login/captcha is still present, ask for manual help again instead of trying to bypass it.',
  ].join('\n');
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function getHost(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}
