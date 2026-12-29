// O que se fala, escrito na tela da voz: em páginas curtas, com cada palavra na hora em que é dita.

export interface CaptionWord { text: string; at: number }

/** Quanto tempo a palavra ocupa na fala: as letras, mais a respiração da pontuação. */
const weight = (w: string) => 1.5 + w.replace(/[^\p{L}\p{N}]/gu, '').length + (/[.!?…]["”')]*$/.test(w) ? 5 : /[,;:]$/.test(w) ? 3 : 0);

const LINK = /^(?:e|ou|que|de|do|da|dos|das|para|pra|por|com|em|no|na|se|quando|and|or|that|of|to|for|with|in|on|if|when|y|o|con|en|si|cuando)$/i;

/** Parte a frase em páginas de até `max` letras, virando de preferência depois de uma pontuação, ou antes de um "e", "que", "para". */
export function captionPages(text: string, ms: number, max = 84): CaptionWord[][] {
  const words = String(text || '').split(/\s+/).filter(Boolean), n = words.length;
  // best[i]: o menor incômodo para escrever as primeiras i palavras, e onde começa a última página.
  const best: Array<{ cost: number; from: number }> = [{ cost: 0, from: 0 }];
  for (let i = 1; i <= n; i++) {
    best[i] = { cost: Infinity, from: i - 1 };
    for (let j = i - 1, size = words[j].length; j >= 0; j--, size += (words[j]?.length ?? 0) + 1) {
      if (size > max && j < i - 1) break;
      const turn = !j || /[.!?…,;:]["”')]*$/.test(words[j - 1]) ? 0 : LINK.test(words[j]) && !LINK.test(words[j - 1]) ? 0.12 : 0.5;
      const cost = best[j].cost + 0.15 + (1 - Math.min(1, size / max)) ** 2 * 0.6 + turn;
      if (cost < best[i].cost) best[i] = { cost, from: j };
    }
  }
  const starts: number[] = [];
  for (let i = n; i > 0; i = best[i].from) starts.unshift(best[i].from);
  const total = words.reduce((t, w) => t + weight(w), 0);
  let at = 0;
  const timed = words.map(w => { const word = { text: w, at: Math.round((at / total) * ms) }; at += weight(w); return word; });
  return starts.map((from, k) => timed.slice(from, starts[k + 1] ?? n));
}

/** Do que a pessoa disse, o fim: é o que ela acabou de falar. */
export function captionTail(text: string, max = 120): string {
  const s = String(text || '').trim();
  if (s.length <= max) return s;
  return '… ' + s.slice(-max).replace(/^\S*\s+/, '');
}
