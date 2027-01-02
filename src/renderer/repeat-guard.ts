// Trava contra a IA presa repetindo a mesma ação. Repetir não é sempre estar preso: "aperte Atualizar até ficar
// pronto" pede o mesmo clique várias vezes, e a página responde diferente a cada um. Preso é repetir e a página
// voltar para um estado que já apareceu (nada mudou, ou um menu que abre e fecha).

import { withRussian } from '../shared/russian.ts';

/** Repetir estes tem consequência (compra, envio, exclusão): três vezes já é demais, mesmo com a página mudando. */
const CONSEQUENCE = withRussian(/\b(add|cart|buy|order|pay|checkout|send|post|publish|submit|delete|remove|comprar?|carrinho|adicionar|pagar|pedir|enviar|publicar|excluir|apagar|remover|a[ñn]adir|agregar|carrito|eliminar|borrar|confirm|donate|transfer|subscribe|book|reserve|confirmar|doar|transferir|assinar|reservar|donar|suscribir(?:se)?)\b/i, 'в корзину|добавить|купить|заказать|оплатить|отправить|опубликовать|удалить|подтвердить|подписаться|забронировать|перевести');

export const MAX_USEFUL_REPEATS = 15;

export class RepeatGuard {
  private recent: string[] = [];
  private seen = new Map<string, Set<string>>();
  /** A última repetição andou: a página continua mudando a cada vez. */
  progressing = false;

  /**
   * A IA propôs `action` com a página em `state`. Devolve quantas vezes já foi repetida se estiver presa, ou 0.
   * `label` é o texto do botão, quando a ação é um clique (só cliques podem repetir com proveito).
   */
  check(action: string, state: string, label: string | null): number {
    const repeats = this.recent.slice(-3).filter(a => a === action).length;
    this.recent.push(action);
    if (this.recent.length > 6) this.recent.shift();
    const states = this.seen.get(action) ?? new Set<string>();
    const fresh = !states.has(state);
    states.add(state);
    this.seen.set(action, states);
    this.progressing = false;
    if (repeats < 2) return 0;
    if (label !== null && fresh && states.size <= MAX_USEFUL_REPEATS && !CONSEQUENCE.test(label)) { this.progressing = true; return 0; }
    return repeats + 1;
  }
}
