// O que a conversa leva das perguntas anteriores. Cada pergunta vai com o texto da página aberta; guardar todos
// deixava a conversa pesada (20 perguntas = 20 páginas relidas) e misturava páginas velhas com a de agora.

export const PAGE_MARK = '\n\n[Current page context]\n';

type Turn = { role: string; content: string };

const pageOf = (t: Turn): number => (t.role === 'user' ? t.content.indexOf(PAGE_MARK) : -1);

/**
 * Perguntas e respostas ficam todas. Do texto das páginas fica só o da última página DIFERENTE da de agora, para
 * "compare com a anterior" continuar funcionando. Devolve uma cópia, sem mexer nos turnos recebidos.
 */
export function dropOldPages<T extends Turn>(turns: T[], currentPage: string): T[] {
  let kept = false;
  const out = turns.slice();
  for (let i = out.length - 1; i >= 0; i--) {
    const at = pageOf(out[i]);
    if (at < 0) continue;
    const page = out[i].content.slice(at + PAGE_MARK.length);
    if (!kept && !(currentPage && page.startsWith(currentPage))) { kept = true; continue; }
    out[i] = { ...out[i], content: out[i].content.slice(0, at) };
  }
  return out;
}
