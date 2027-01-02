// ─── SAFETY BRAKE ─────────────────────────────────────────────────────────────
// Classifies whether an agent action is "risky" (payment/deletion/card) to ask for
// confirmation BEFORE running it. Deliberately conservative: only STRONG terms (won't
// nag on "remove filter", "clear search" etc.). Looks at the LABEL of the button/field
// the agent is about to touch. Pure function → testable.
import { withRussian } from '../shared/russian.ts';

export interface RiskInfo { kind: string; label: string }

export function classifyRisk(
  actionType: string,
  label?: string,
  placeholder?: string,
  aria?: string,
): RiskInfo | null {
  const norm = (s?: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const hay = `${norm(label)} ${norm(placeholder)} ${norm(aria)}`.trim();
  if (!hay) return null;
  const shown = (label || '').trim().slice(0, 60);

  // filling a card field → confirm the DATA (not every fill)
  const CARD = withRussian(/\b(numero do cartao|card number|cartao de credito|cartao de debito|cvv|cvc|codigo de seguranca|security code|validade do cartao)\b/, 'номер карты|данные карты|банковск[а-я]+ карт[а-я]+|срок деиствия(?: карты)?|код безопасности|(?:владелец|держатель) карты');   // norm() tira o sinal do й
  if (actionType === 'fill_ref' || actionType === 'fill') {
    return CARD.test(hay) ? { kind: 'card data', label: shown || 'card field' } : null;
  }

  // cliques (click_ref / click_text)
  const PAY = withRussian(/\b(pagar|pague|pagar agora|pagamento|finalizar (compra|pedido|a compra)|confirmar (pedido|compra|pagamento)|comprar agora|fazer pedido|place order|buy now|complete (purchase|order|payment)|checkout|finalizar e pagar|assinar agora|assinar plano|transferir|enviar pix)\b/, 'оплатить|перейти к оплате|купить (?:сеичас|в (?:один|1) клик)|оформить (?:заказ|подписку|покупку)|заказать|подтвердить (?:заказ|оплату|покупку|платеж|перевод)|завершить (?:заказ|покупку)|(?:перевести|отправить) (?:деньги|средства|перевод)|пополнить(?: счет| баланс)?');
  const DEL = withRussian(/\b(excluir|apagar|deletar|delete|remover|remove|descartar|discard|esvaziar (a )?lixeira|empty trash|excluir conta|delete account|remover conta|remove account|apagar tudo|delete all|excluir permanentemente|delete permanently|excluir email|excluir mensagem|excluir tudo)\b/, 'удалить|удалить навсегда|очистить корзину|стереть');
  // Benign words that defuse a delete/remove match (clearing UI state or social toggles
  // like/unlike/subscribe/follow/vote). e.g. "remove like" on an already-liked video must
  // NOT prompt. Real destructive deletes (file/email/account/server) have none of these.
  const BENIGN_CLEAR = withRussian(/\b(busca|pesquisa|search|filtro|filtros|filter|filters|campo|field|texto|text|rascunho|draft|carrinho|cart|formulario|form|like|gostei|curtir|descurtir|dislike|playlist|inscri\w*|subscrib\w*|unsubscribe|seguir|unfollow|follow|voto|votar|vote|upvote|downvote|reacao|reaction|notificac\w*|notification)\b/, 'поиск[а-я]*|запрос|фильтр[а-я]*|пол[ея]|текст|черновик|из корзины|из избранного|форм[аыу]|лаик|оценку|плеилист[а-я]*|подписк[а-я]+|голос|реакци[а-я]+|уведомлени[а-я]+');
  if (PAY.test(hay)) return { kind: 'payment', label: shown || 'payment' };
  if (DEL.test(hay) && !BENIGN_CLEAR.test(hay)) return { kind: 'deletion', label: shown || 'deletion' };
  return null;
}

// ─── SEGUNDA CAMADA (LEVE): ações SOCIAIS só com pedido explícito ─────────────
// Curtir/compartilhar/publicar/inscrever mexem na CONTA REAL da pessoa, mas não são
// destrutivas como pagar/excluir — um diálogo de confirmação a cada uma seria irritante.
// Regra certa (pedido do dono): se o usuário NÃO pediu, simplesmente NÃO clica — sem
// perguntar nada; o agente é avisado e segue a tarefa de verdade.
// Motivação real: numa bateria de diagnóstico o modelo local, mandado "abra um vídeo sobre
// gatos", acabou clicando em CURTIR no vídeo (3x) na conta logada do usuário.
//
// Cada família junta: (a) como o BOTÃO se chama na página, (b) como o usuário PEDIRIA.
const SOCIAL_RU: Record<string, [button: string, asked: string]> = {
  dislike: ['не нравится|дизлаик', 'не нравится|дизлаик[а-я]*'],
  like: ['(?:мне )?нравится|лаик|лаикнуть', '(?:мне )?нравится|лаик[а-я]*'],
  share: ['поделиться|переслать|репост', 'подел[а-я]+|переш?л[а-я]+|репост[а-я]*'],
  subscribe: ['подписаться|отслеживать', 'подпи[а-я]+|отслеж[а-я]+'],
  publish: ['опубликовать|запостить|отправить комментарии', 'опублик[а-я]+|запост[а-я]+|выложи[а-я]*|пост[а-я]{0,2}|комментар[а-я]+|прокомментир[а-я]+'],
  comment: ['комментировать|прокомментировать|оставить комментарии', 'комментар[а-я]+|прокомментир[а-я]+'],
};
const SOCIAL = ([
  // dislike ANTES de like: "Não gostei" contém "gostei" — o padrão mais específico
  // precisa ganhar, senão o rótulo sai errado (bloqueia igual, mas avisa a coisa errada).
  { kind: 'dislike',   button: /\b(dislike|descurtir|nao\s*gostei|downvote|thumbs?\s*down)\b/,
                       asked:  /\b(dislike|descurt\w+|nao\s*gostei|downvote|thumbs?\s*down)\b/ },
  { kind: 'like',      button: /\b(like|curtir|curti|gostei|joinha|upvote|thumbs?\s*up)\b/,
                       asked:  /\b(like|likea\w*|curt[ae]\w*|curtir|gostei|joinha|upvote|thumbs?\s*up|deixa\w*\s+um\s+like|dar\s+like)\b/ },
  { kind: 'share',     button: /\b(share|compartilhar|encaminhar|forward)\b/,
                       asked:  /\b(compartilh\w+|share|encaminh\w+|forward)\b/ },
  { kind: 'subscribe', button: /\b(subscribe|inscrever|inscreva|inscrever-se|seguir|follow)\b/,
                       asked:  /\b(inscrev\w+|subscrib\w+|segu[ei]\w*|follow)\b/ },
  { kind: 'publish',   button: /\b(publicar|postar|publish|post|tweet|enviar\s+coment\w+)\b/,
                       asked:  /\b(public\w+|post\w+|tweet\w*|coment\w+|comment)\b/ },
  { kind: 'comment',   button: /\b(comentar|comment)\b/,
                       asked:  /\b(coment\w+|comment)\b/ },
] as Array<{ kind: string; button: RegExp; asked: RegExp }>).map(s => {
  const [button, asked] = SOCIAL_RU[s.kind];
  return { kind: s.kind, button: withRussian(s.button, button), asked: withRussian(s.asked, asked) };
});

/**
 * Devolve o "kind" da ação social a BLOQUEAR, ou null se pode seguir.
 * Bloqueia quando: é um clique num CONTROLE (botão, não link) cujo rótulo é uma ação
 * social E o comando do usuário não pediu aquilo.
 * Pura → testável.
 */
export function socialActionToBlock(
  action: { type: string; text?: string },
  el: { text?: string; aria?: string; tag?: string; role?: string; href?: string } | undefined,
  command: string,
): string | null {
  if (action.type !== 'click_ref' && action.type !== 'click_text' && action.type !== 'click_at') return null;
  const norm = (s?: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  // Link com href = navegação (ex.: vídeo cujo TÍTULO contém "like"), não o botão de curtir.
  // Só controles (button/role=button, sem href) contam como ação social.
  if (el?.href) return null;
  const tag = norm(el?.tag);
  const role = norm(el?.role);
  if (el && tag === 'a') return null;
  if (el && tag && tag !== 'button' && role !== 'button' && role !== 'checkbox' && role !== 'switch') return null;
  // Rótulo do controle: curto por natureza. Título longo = provavelmente não é botão.
  const label = norm(el?.text ?? action.text);
  const aria = norm(el?.aria);
  const hay = `${label} ${aria}`.trim();
  if (!hay) return null;
  if (label.length > 40 && !aria) return null;
  const asked = norm(command);
  for (const s of SOCIAL) {
    if (s.button.test(hay) && !s.asked.test(asked)) return s.kind;
  }
  return null;
}

// UNIFIED brake: classifies the risk of ANY action, regardless of the path
// (click by ref/text/coordinate, fill, Enter, macro, shortcut). This way
// payment/deletion/card ask for confirmation on every path, not only the
// clicks the model proposes. The rule must be the same for all.
export function riskForAction(
  action: { type: string; ref?: number; text?: string; value?: string; label?: string; selector?: string; key?: string },
  el?: { text?: string; placeholder?: string; aria?: string },
  currentUrl?: string,
): RiskInfo | null {
  switch (action.type) {
    case 'click_ref':
    case 'fill_ref':
      return classifyRisk(action.type, el?.text, el?.placeholder, el?.aria);
    case 'click_text':
    case 'click_at':
      // click_at: the caller resolves the label of the element under the coordinate and passes it in el.text.
      return classifyRisk('click_text', el?.text ?? action.text);
    case 'fill':
      return classifyRisk('fill', el?.text ?? action.label ?? action.selector ?? action.text);
    case 'press': {
      // Enter can submit a payment. With no label, only brake on a checkout page.
      const k = (action.key || '').toLowerCase();
      const checkout = !!currentUrl && /checkout|payment|pagamento|\/cart\b|carrinho|comprar|order\/?confirm|pedido\/?confirm|finalizar|oplata|oformlenie/i.test(currentUrl);
      return (k === 'enter' || k === 'return') && checkout ? { kind: 'payment', label: 'Enter on the payment page' } : null;
    }
    default:
      return null;
  }
}
