// Ditado longo vira texto em pedaços, enquanto a pessoa ainda fala: no fim só falta o último.
// Os volumes chegam um por bloco de 100 ms do microfone.
const LONG = 250;    // 25 s sem nenhuma pausa: corta no ponto mais baixo (o Whisper só ouve 30 s por vez)

const loudOf = (levels: number[]) => [...levels].sort((a, b) => a - b)[Math.floor(levels.length * 0.9)];

/** Ninguém falou do bloco `from` em diante? */
export function isQuiet(levels: number[], from: number): boolean {
  const loud = loudOf(levels);
  return levels.slice(from).every(l => l < loud * 0.1);
}

/** Quantos blocos já podem virar texto. 0 = ainda não dá para cortar. Antes de `min` blocos vai inteiro: um
 *  corte pode pôr ponto no meio da frase. */
export function cutAt(levels: number[], min: number): number {
  const n = levels.length;
  if (n < min) return 0;
  if (isQuiet(levels, n - 6)) return n - 3;   // está numa pausa agora
  if (n < LONG) return 0;
  let best = 0, low = Infinity;
  for (let i = Math.floor(n / 2); i < n - 10; i++) {
    const sum = levels[i - 1] + levels[i] + levels[i + 1];
    if (sum < low) { low = sum; best = i; }
  }
  return best;
}
