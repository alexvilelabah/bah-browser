// Tira do microfone o som da aba, que o Bah conhece por inteiro. Assim dá para continuar falando com ele com a música na
// caixa de som. Duas etapas: um filtro de Kalman em blocos (o dos aparelhos de viva-voz) aprende como o som da aba chega ao
// microfone (volume, sala, atraso) e o subtrai; depois, o que ainda é explicado pela aba vira silêncio, e só passa o que se
// destaca dela: a pessoa.
import { fft } from './sound-leak.ts';

const N = 512, H = 256, K = N / 2 + 1, PARTS = 16;   // blocos de 16 ms; o filtro cobre 256 ms de sala
const KEEP = 0.9985;                                 // a sala muda devagar
const HOLD = 16, AHEAD = 14;                         // segura a porta 0,25 s aberta; abre 0,2 s antes, para não comer a 1ª palavra
const LEARN = 60;                                    // 1 s de som da aba bem explicado: aprendeu a sala
const EAGER = 3;                                     // enquanto aprende, tira três lições de cada bloco
const FRESH = 190;                                   // 3 s recém-aprendido: ainda erra, e só passa quem se destaca bem
const LOST = 500;                                    // 8 s sem explicar nada: a sala ou o aparelho mudou
const STANDS = 0.08;                                 // sobra abaixo disto do som de sempre da aba (-11 dB) não é alguém falando
const B0 = 6, B1 = 128;                              // 200 a 4000 Hz: onde está a voz

/** Volta do espectro (só a metade de cima vem preenchida) para o som. */
function back(re: Float64Array, im: Float64Array): void {
  im[0] = im[K - 1] = 0;
  for (let k = 1; k < K - 1; k++) { im[k] = -im[k]; re[N - k] = re[k]; im[N - k] = -im[k]; }   // conjugado: a fft de ida serve de volta
  fft(re, im);
  for (let i = 0; i < N; i++) re[i] /= N;
}

export class TabCut {
  private w = new Float64Array(N).map((_, i) => Math.sqrt(0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)));
  private waitMic: number[] = [];
  private waitTab: number[] = [];
  private tab = new Float64Array(N);      // bloco anterior e o de agora
  private left = new Float64Array(N);     // microfone sem a aba, idem
  private gone = new Float64Array(N);     // o que foi tirado, idem
  private tail = new Float64Array(N);
  private hr: Float64Array[] = []; private hi: Float64Array[] = [];
  private xr: Float64Array[] = []; private xi: Float64Array[] = [];
  private p: Float64Array[] = [];         // incerteza de cada pedaço da sala
  private echo = new Float64Array(K);
  private gain = new Float64Array(K).fill(1);
  private late: Array<{ re: Float64Array; im: Float64Array; open: number }> = [];
  /** Energia do microfone no último bloco, e a parte dela que a aba não explica. */
  heard = 0; own = 0;
  private usual = 0;                      // força de sempre da aba no microfone
  /** Já sabe como o som da aba chega ao microfone. Antes disso, só silêncio. */
  ready = false;
  private mess = 0;                       // quanto costuma sobrar da aba neste aparelho (caixa que distorce, relógios diferentes)
  private settled = 0; private learnt = 0; private lost = 0; private rest = 0; private all = 0; private hold = 0; private door = 0;

  constructor() {
    for (let i = 0; i < PARTS; i++) {
      this.hr.push(new Float64Array(K)); this.hi.push(new Float64Array(K));
      this.xr.push(new Float64Array(K)); this.xi.push(new Float64Array(K));
      this.p.push(new Float64Array(K).fill(10));
    }
  }

  /** Os mesmos instantes do microfone e da aba (a aba já com o atraso da sala). Devolve o microfone sem a aba. */
  feed(mic: Float32Array, tab: Float32Array): Float32Array {
    for (let i = 0; i < mic.length; i++) { this.waitMic.push(mic[i]); this.waitTab.push(tab[i] || 0); }
    const out: number[] = [];
    let at = 0;
    this.heard = this.own = 0;
    for (; at + H <= this.waitMic.length; at += H) {
      this.tab.copyWithin(0, H); this.left.copyWithin(0, H); this.gone.copyWithin(0, H);
      for (let i = 0; i < H; i++) this.tab[H + i] = this.waitTab[at + i];
      this.hear();
      for (let n = this.ready ? 1 : EAGER; n > 0; n--) this.subtract(at);
      const f = this.speak();
      for (let i = 0; i < H; i++) out.push(f[i]);
    }
    this.waitMic.splice(0, at); this.waitTab.splice(0, at);
    return Float32Array.from(out);
  }

  private hear(): void {
    const { xr, xi } = this, xR = this.tab.slice(), xI = new Float64Array(N);
    fft(xR, xI);
    const r = xr.pop()!, i0 = xi.pop()!;
    for (let k = 0; k < K; k++) { r[k] = xR[k]; i0[k] = xI[k]; }
    xr.unshift(r); xi.unshift(i0);
  }

  /** 1ª etapa: o que a sala faz com o som da aba, tirado do microfone. */
  private subtract(at: number): void {
    const { hr, hi, xr, xi, p } = this;
    const yr = new Float64Array(N), yi = new Float64Array(N), er = new Float64Array(N), ei = new Float64Array(N);
    for (let b = 0; b < PARTS; b++) for (let k = 0; k < K; k++) { yr[k] += hr[b][k] * xr[b][k] - hi[b][k] * xi[b][k]; yi[k] += hr[b][k] * xi[b][k] + hi[b][k] * xr[b][k]; }
    back(yr, yi);
    for (let i = 0; i < H; i++) { this.gone[H + i] = yr[H + i]; er[H + i] = this.left[H + i] = this.waitMic[at + i] - yr[H + i]; }
    fft(er, ei);
    // Com alguém falando o erro cresce, e o filtro aprende devagar sozinho.
    const under = new Float64Array(K);
    for (let k = 0; k < K; k++) under[k] = 2 * (er[k] * er[k] + ei[k] * ei[k]) / PARTS + 1e-10;
    for (let b = 0; b < PARTS; b++) for (let k = 0; k < K; k++) under[k] += 0.5 * p[b][k] * (xr[b][k] * xr[b][k] + xi[b][k] * xi[b][k]);
    for (let b = 0; b < PARTS; b++) {
      const gr = new Float64Array(N), gi = new Float64Array(N);
      for (let k = 0; k < K; k++) {
        const mu = p[b][k] / under[k], x2 = xr[b][k] * xr[b][k] + xi[b][k] * xi[b][k];
        p[b][k] = KEEP * KEEP * (1 - 0.5 * mu * x2) * p[b][k] + (1 - KEEP * KEEP) * (hr[b][k] * hr[b][k] + hi[b][k] * hi[b][k]);
        gr[k] = mu * (xr[b][k] * er[k] + xi[b][k] * ei[k]); gi[k] = mu * (xr[b][k] * ei[k] - xi[b][k] * er[k]);
      }
      back(gr, gi);   // cada pedaço da sala só tem meio bloco: o resto é erro de volta do círculo
      gr.fill(0, H); gi.fill(0);
      fft(gr, gi);
      for (let k = 0; k < K; k++) { hr[b][k] += gr[k]; hi[b][k] += gi[k]; }
    }
  }

  /** 2ª etapa: cala o resto da aba e deixa passar quem se destaca dela. */
  private speak(): Float64Array {
    const er = new Float64Array(N), ei = new Float64Array(N), yr = new Float64Array(N), yi = new Float64Array(N);
    for (let i = 0; i < N; i++) { er[i] = this.left[i] * this.w[i]; yr[i] = this.gone[i] * this.w[i]; }
    fft(er, ei); fft(yr, yi);
    let left = 0, heard = 0, echo = 0;
    for (let k = 0; k < K; k++) {
      const e2 = er[k] * er[k] + ei[k] * ei[k], y2 = yr[k] * yr[k] + yi[k] * yi[k];
      this.echo[k] = 0.6 * this.echo[k] + 0.4 * y2;
      this.gain[k] = 0.5 * this.gain[k] + 0.5 * Math.max(0.02, 1 - 0.4 * this.echo[k] / Math.max(e2, 1e-12));
      if (k >= B0 && k < B1) { const mr = er[k] + yr[k], mi = ei[k] + yi[k]; left += e2; echo += y2; heard += mr * mr + mi * mi; }
      er[k] *= this.gain[k]; ei[k] *= this.gain[k];
    }
    if (echo > 3e-3) { this.usual = this.usual ? this.usual * 0.99 + echo * 0.01 : echo; }
    this.heard += heard; this.own += Math.min(left, heard);
    this.rest = 0.7 * this.rest + 0.3 * left; this.all = 0.7 * this.all + 0.3 * heard;
    // Quem fala perto se destaca: sobra muito do que chegou agora E sobra som comparado ao da aba. Um resto (o fim de uma
    // palavra do vídeo ecoando na sala) só tem a primeira coisa.
    const ratio = this.rest / Math.max(this.all, 1e-12), over = this.rest / Math.max(this.usual, 1e-12);
    const stands = over / Math.max(STANDS * (this.settled++ < FRESH ? 3 : 1), this.mess * 2);
    if (echo > 3e-3) {
      if (this.ready) this.mess += (Math.min(over, 1) - this.mess) * (this.hold > 0 ? 0.0005 : 0.004);
      if (ratio < 0.08) { this.learnt++; this.lost = Math.max(0, this.lost - 4); } else { this.learnt = Math.max(0, this.learnt - (ratio > 0.3 ? 2 : 1)); this.lost++; }
      if (!this.ready && this.learnt >= LEARN) { this.ready = true; this.lost = this.settled = 0; }
      else if (this.ready) { this.learnt = 0; if (this.lost > LOST) this.ready = false; }
    }
    let want = !this.ready || this.all < 3e-3 ? 0 : Math.max(0, Math.min(1, (ratio - 0.16) / 0.24, stands - 1));
    if (want > 0.5) this.hold = HOLD; else if (this.hold > 0) { this.hold--; want = Math.max(want, 0.6); }
    this.door += (want - this.door) * (want > this.door ? 0.5 : 0.15);
    this.late.push({ re: er, im: ei, open: this.door });
    const out = new Float64Array(H);
    if (this.late.length > AHEAD) {
      const f = this.late.shift()!, open = Math.max(f.open, ...this.late.map(x => x.open));
      for (let k = 0; k < K; k++) { f.re[k] *= open; f.im[k] *= open; }
      back(f.re, f.im);
      for (let i = 0; i < N; i++) this.tail[i] += f.re[i] * this.w[i];
    }
    for (let i = 0; i < H; i++) out[i] = this.tail[i];
    this.tail.copyWithin(0, H); this.tail.fill(0, N - H);
    return out;
  }
}
