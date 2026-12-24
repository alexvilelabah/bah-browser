// Enquanto o Bah fala pela caixa de som, o microfone ouve o próprio Bah. Este portão aprende quanto da voz
// dele volta (caixa alta, fone, microfone perto... cada mesa é uma) e só abre quando chega algo BEM mais
// alto que isso: a pessoa falando por cima. Na dúvida fica fechado — pior que não interromper é ele
// conversar sozinho. Tudo em decibéis, um valor a cada 100 ms.

const MARGIN = 8;        // quanto acima do eco esperado conta como a pessoa
const QUIET_MIC = -40;   // abaixo disso não é alguém falando com o computador
const QUIET_OUT = -45;   // pausa entre palavras: não ensina nada sobre o eco
const LEARN = 12;        // blocos com voz antes de confiar (1,2 s)
const NEED = 3;          // blocos altos entre os últimos 4

export class EchoGate {
  private out: number[] = [];
  private diffs: number[] = [];
  private loud: boolean[] = [];

  /** Quanto o eco chega acima/abaixo do que saiu; null enquanto não aprendeu. */
  get coupling(): number | null {
    if (this.diffs.length < LEARN) return null;
    const s = [...this.diffs].sort((a, b) => a - b);
    return s[Math.floor(s.length * 0.9)];
  }

  /** Começou uma fala nova: o que foi aprendido fica, só zera a contagem de interrupção. */
  begin() { this.out = []; this.loud = []; }

  /** Um bloco de 100 ms durante a fala. true = é a pessoa falando por cima. */
  feed(micDb: number, outDb: number): boolean {
    this.out.push(outDb);
    if (this.out.length > 5) this.out.shift();   // o som demora a sair da caixa e voltar
    const ref = Math.max(...this.out);
    const c = this.coupling;
    const expected = c === null ? Infinity : ref + c;
    const isLoud = micDb > QUIET_MIC && micDb > expected + MARGIN;
    if (ref > QUIET_OUT) {
      // Bloco alto demais ensina só um pouco: se for mesmo eco, o portão se ajusta; se for a pessoa, não estraga.
      this.diffs.push(c !== null && isLoud ? c + 3 : micDb - ref);
      if (this.diffs.length > 60) this.diffs.shift();
    }
    this.loud.push(isLoud);
    if (this.loud.length > 4) this.loud.shift();
    return this.loud.filter(Boolean).length >= NEED;
  }
}

export function toDb(samples: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return 10 * Math.log10(sum / (samples.length || 1) + 1e-9);
}
