/** O som de ligar a conversa por voz: uma gota ("blop") e um brilho de vidro bem baixinho atrás. */
export function blopInto(ctx: BaseAudioContext, at = 0): void {
  const out = ctx.createGain(), soft = ctx.createBiquadFilter();
  soft.type = 'lowpass'; soft.frequency.value = 5200;
  out.gain.value = 0.55;
  out.connect(soft); soft.connect(ctx.destination);
  const tone = (from: number, to: number, slide: number, peak: number, start: number, tail: number) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = at + start;
    o.type = 'sine';
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + slide);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + tail);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + tail + 0.02);
  };
  tone(240, 784, 0.085, 0.42, 0, 0.24);        // a gota: o tom sobe num estalo
  tone(120, 72, 0.10, 0.20, 0, 0.16);          // corpo
  tone(1174.7, 1174.7, 0.01, 0.055, 0.075, 0.70);   // vidro: ré e sol, quinta e oitava da gota
  tone(1568, 1568, 0.01, 0.040, 0.115, 0.85);
}

export function playBlop(): void {
  try {
    const ctx = new AudioContext();
    blopInto(ctx, ctx.currentTime + 0.01);
    setTimeout(() => { void ctx.close().catch(() => {}); }, 1300);
  } catch { /* sem saída de som: a tela já mostra que ligou */ }
}
