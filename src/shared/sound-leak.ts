// O som da aba chega ao microfone? Com fone não chega, e dá para continuar falando com o Bah durante o vídeo. Com caixa
// de som chega, e aí o microfone descansa: a letra de uma música não pode virar pedido para a IA.
// Não adivinha o aparelho: procura o próprio som da aba dentro do microfone (correlação das ondas), mesmo bem baixinho
// e mesmo com alguém falando por cima.

const N = 32768;               // 2 s a 16 kHz
const HOP = 8000;              // confere a cada meio segundo
const MAX_LAG = 11200;         // até 0,7 s de atraso (caixa Bluetooth)
const LEAK = 13;               // pico acima disto = é o som da aba (vazando dá 20 a 160; por acaso, 4 a 12)
const CLEAN_FIRST = 4;         // conferências limpas seguidas antes de abrir o microfone
const CLEAN_AGAIN = 10;        // depois de ter ouvido o som da aba, exige mais
const HEARD = 1e-6;            // aba mais baixa que -60 dB não prova nada

export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, step = -2 * Math.PI / len;
    for (let k = 0; k < half; k++) {
      const c = Math.cos(step * k), s = Math.sin(step * k);
      for (let i = k; i < n; i += len) {
        const j = i + half, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c;
        re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y;
      }
    }
  }
}

/** Quanto o som da aba aparece no microfone (a altura do pico da correlação sobre o resto dela) e com que atraso, em amostras. */
export function findLeak(mic: Float32Array, tab: Float32Array): { score: number; lag: number } {
  const n = mic.length, a = new Float64Array(n), ai = new Float64Array(n), b = new Float64Array(n), bi = new Float64Array(n);
  for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n); a[i] = mic[i] * w; b[i] = tab[i] * w; }
  fft(a, ai); fft(b, bi);
  const lo = Math.round(120 * n / 16000), hi = Math.round(7000 * n / 16000);
  for (let k = 0; k < n; k++) {
    const f = Math.min(k, n - k);
    let x = a[k] * b[k] + ai[k] * bi[k], y = ai[k] * b[k] - a[k] * bi[k];
    const m = Math.hypot(x, y);
    if (f < lo || f > hi || m < 1e-12) x = y = 0; else { x /= m; y /= m; }   // cada frequência vale o mesmo
    a[k] = x; ai[k] = -y;   // conjugado: a fft de ida serve de volta
  }
  fft(a, ai);
  let sum = 0, peak = 0, lag = 0;
  for (let i = 0; i < n; i++) sum += a[i] * a[i];
  for (let i = 0; i < MAX_LAG; i++) if (Math.abs(a[i]) > peak) { peak = Math.abs(a[i]); lag = i; }
  for (let i = 1; i < 800; i++) if (Math.abs(a[n - i]) > peak) { peak = Math.abs(a[n - i]); lag = -i; }   // os dois sons podem vir desencontrados
  return { score: sum > 0 ? peak / Math.sqrt(sum / n) : 0, lag };
}

export class LeakGate {
  private mic = new Float32Array(N);
  private tab = new Float32Array(N);
  private fresh = 0;
  private filled = 0;
  private clean = 0;
  private need = CLEAN_FIRST;
  /** true = o som da aba não chega ao microfone. Começa fechado. */
  open = false;
  /** O som da aba chega ao microfone com este atraso (amostras); null = ainda não se sabe, ou não chega. */
  lag: number | null = null;

  /** Fone tirado, microfone trocado: o que se sabia não vale mais. */
  reset(): void { this.open = false; this.lag = null; this.clean = this.fresh = this.filled = 0; this.need = CLEAN_FIRST; }
  /** Outro som começou: os dois segundos guardados são do anterior. */
  restart(): void { this.fresh = this.filled = 0; }

  /** Os mesmos instantes do microfone (sem tratamento) e da aba. */
  feed(mic: Float32Array, tab: Float32Array): void {
    const n = mic.length;
    this.mic.copyWithin(0, n); this.mic.set(mic, N - n);
    this.tab.copyWithin(0, n); this.tab.set(tab, N - n);
    this.filled = Math.min(N, this.filled + n);
    if ((this.fresh += n) < HOP || this.filled < N) return;
    this.fresh = 0;
    let power = 0;
    for (const v of this.tab) power += v * v;
    if (power / N < HEARD) return;
    const leak = findLeak(this.mic, this.tab);
    if (leak.score >= LEAK) {
      this.open = false; this.clean = 0; this.need = CLEAN_AGAIN;
      if (this.lag === null || Math.abs(leak.lag - this.lag) > 160) this.lag = leak.lag;   // 10 ms
    } else if (++this.clean >= this.need) { this.open = true; this.lag = null; }
  }
}
