// Enquanto uma aba toca som na conversa por voz, o microfone continua aberto. Aqui se compara o som dela com o que chega
// (shared/sound-leak.ts): com fone não chega nada e vale o microfone de sempre; com caixa de som, o da aba é retirado
// (shared/tab-cut.ts). Usa um microfone à parte, sem o cancelamento de eco, que esconderia a música.
import { LeakGate } from '../shared/sound-leak';
import { TabCut } from '../shared/tab-cut';

/** closed = ainda não se sabe; clear = o som da aba não chega ao microfone; cut = chega, e é retirado. */
export type TabSoundState = 'closed' | 'clear' | 'cut';
const RATE = 16000, KEEP = 30 * RATE;
const LINGER = 20_000;   // uma pausa no vídeo não é o fim dele: continua de ouvido, sem recomeçar a conferência

const WORKLET = `registerProcessor('bah-pair', class extends AudioWorkletProcessor {
  constructor() { super(); this.a = new Float32Array(1600); this.b = new Float32Array(1600); this.n = 0; }
  process(inputs) {
    const a = inputs[0] && inputs[0][0], b = inputs[1] && inputs[1][0];
    for (let i = 0; i < 128; i++) {
      this.a[this.n] = a ? a[i] : 0; this.b[this.n++] = b ? b[i] : 0;
      if (this.n === 1600) { this.port.postMessage([this.a.slice(), this.b.slice()]); this.n = 0; }
    }
    return true;
  }
});`;

/** O som das abas que tocam agora. A tela é chamada pelo main (voice:tab-sound), que escolhe a aba. */
async function tabSounds(open: (n: number) => Promise<boolean>): Promise<MediaStream[]> {
  const got: MediaStream[] = [];
  (window as any).__bahTabSound = async () => {
    const s = await navigator.mediaDevices.getDisplayMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: { width: 2, height: 2, frameRate: 1 } });
    s.getVideoTracks().forEach(t => t.stop());   // só o som interessa
    got.push(s);
    return true;
  };
  for (let n = 0; n < 4 && await open(n); n++);
  return got;
}

export class TabSoundWatch {
  private gate = new LeakGate();
  private ctx: AudioContext | null = null;
  private streams: MediaStream[] = [];
  private turn = 0;
  private tabs = '';
  private closing: ReturnType<typeof setTimeout> | null = null;
  private told: TabSoundState = 'closed';
  private cut: TabCut | null = null;
  private cutLag = 0;
  private lead = new Float32Array(0);          // a aba, atrasada como na sala
  private todo: Array<[Float32Array, Float32Array]> = [];   // microfone e aba à espera do corte
  private heardTab = new Float32Array(KEEP);   // os últimos 30 s da aba: foi ela que disse isto?
  private level = 0.05;
  private messy = false;
  private shares: Array<{ at: number; own: number; heard: number }> = [];
  private open: (n: number) => Promise<boolean>;
  private onChange: (state: TabSoundState) => void;
  private onClean: (chunk: Float32Array) => void;
  constructor(open: (n: number) => Promise<boolean>, onChange: (state: TabSoundState) => void, onClean: (chunk: Float32Array) => void) { this.open = open; this.onChange = onChange; this.onClean = onClean; }

  private tell() {
    const now: TabSoundState = this.messy ? 'closed' : this.gate.open ? 'clear' : this.gate.lag !== null && this.cut?.ready ? 'cut' : 'closed';
    if (now !== this.told) { this.told = now; this.onChange(now); }
  }

  /** O que a aba tocou nos últimos `ms`. */
  lastTab(ms: number): Float32Array { return this.heardTab.slice(Math.max(0, KEEP - Math.round(ms * RATE / 1000))); }

  /** Do que chegou ao microfone entre `from` e `to`, quanto a aba não explica (0 a 1): alguém falando perto, ou só um resto dela? */
  ownShare(from: number, to: number): number {
    let own = 0, heard = 0;
    for (const s of this.shares) if (s.at >= from && s.at <= to) { own += s.own; heard += s.heard; }
    return heard > 0 ? own / heard : 0;
  }

  private pair(mic: Float32Array, tab: Float32Array) {
    this.heardTab.copyWithin(0, tab.length); this.heardTab.set(tab, KEEP - tab.length);
    this.gate.feed(mic, tab);
    this.todo.push([mic, tab]);
    // Ainda sem saber se o som chega: guarda 2 s, para já começar aprendendo com eles.
    if (this.gate.lag === null) { this.cut = null; if (this.todo.length > 20) this.todo.shift(); this.tell(); return; }
    for (let n = 0; n < 4 && this.todo.length; n++) this.takeOut(...this.todo.shift()!);
  }

  private takeOut(mic: Float32Array, tab: Float32Array) {
    const lag = this.gate.lag ?? 0;
    // O filtro cobre 1/4 de segundo a partir do atraso: só aprende tudo de novo se já não entende o som E o atraso saiu dali.
    if (!this.cut || (!this.cut.ready && (lag < this.cutLag - 80 || lag > this.cutLag + 2400))) {
      this.cut = new TabCut(); this.cutLag = lag;
      this.lead = new Float32Array(Math.max(0, this.cutLag - 160));
    }
    const all = new Float32Array(this.lead.length + tab.length);
    all.set(this.lead); all.set(tab, this.lead.length);
    this.lead = all.slice(tab.length);
    const clean = this.cut.feed(mic, all.subarray(0, tab.length));
    this.tell();
    if (!this.cut.ready) return;
    // Este microfone vem sem ajuste de volume: a voz de quem fala fica sempre numa altura boa para a transcrição.
    // Só a voz conta: aumentar o que sobrou da música faria dela uma fala.
    const now = Date.now(), { own, heard } = this.cut;
    this.shares.push({ at: now, own, heard });
    while (this.shares[0]?.at < now - 30000) this.shares.shift();
    let e = 0;
    for (const v of clean) e += v * v;
    const rms = Math.sqrt(e / (clean.length || 1));
    if (rms > 0.002 && own > heard * 0.4) this.level += (rms - this.level) * 0.2;
    const gain = Math.min(12, Math.max(1, 0.08 / this.level));
    for (let i = 0; i < clean.length; i++) clean[i] = Math.max(-1, Math.min(1, clean[i] * gain));
    this.onClean(clean);
  }
  /** Está virando texto o que a aba diz (caixa que distorce demais): neste som, volta a descansar o microfone. */
  giveUp() { this.messy = true; this.tell(); }
  private changed = () => { this.gate.reset(); this.messy = false; this.tell(); };   // fone plugado ou tirado: confere de novo

  /** Começou a tocar, ou mudaram as abas que tocam (`tabs` diz quais). */
  async listen(tabs: string): Promise<void> {
    if (this.closing) { clearTimeout(this.closing); this.closing = null; }
    if (this.ctx && tabs === this.tabs) return;
    const mine = ++this.turn;
    this.close(); this.cut = null; this.messy = false; this.tabs = tabs;
    navigator.mediaDevices.addEventListener('devicechange', this.changed);
    const got: MediaStream[] = [];
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
      got.push(mic);
      got.push(...await tabSounds(this.open));
      if (got.length < 2) throw new Error('no tab is playing');
      if (mine !== this.turn) { for (const s of got) s.getTracks().forEach(t => t.stop()); return; }
      this.streams = got;
      const ctx = this.ctx = new AudioContext({ sampleRate: 16000 });
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
      try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
      if (mine !== this.turn) return;
      const node = new AudioWorkletNode(ctx, 'bah-pair', { numberOfInputs: 2, numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
      ctx.createMediaStreamSource(mic).connect(node, 0, 0);
      for (const s of got.slice(1)) ctx.createMediaStreamSource(s).connect(node, 0, 1);
      this.gate.restart();
      node.port.onmessage = (e) => { if (mine === this.turn) this.pair(e.data[0], e.data[1]); };
    } catch (e) {
      for (const s of got) s.getTracks().forEach(t => t.stop());
      if (mine !== this.turn) return;
      console.warn('[Voice] cannot compare the tab sound with the microphone', e);
      this.changed();   // sem conferir, o microfone descansa como sempre
    }
  }

  private close() {
    for (const s of this.streams) s.getTracks().forEach(t => t.stop());
    this.streams = [];
    try { void this.ctx?.close(); } catch {}
    this.ctx = null;
  }
  /** As abas ficaram em silêncio. O que se aprendeu vale para o próximo som, até trocarem de aparelho. */
  pause() { if (!this.closing) this.closing = setTimeout(() => this.off(), LINGER); }
  private off() { if (this.closing) { clearTimeout(this.closing); this.closing = null; } this.turn++; this.close(); }
  stop() { this.off(); navigator.mediaDevices.removeEventListener('devicechange', this.changed); this.gate.reset(); this.told = 'closed'; this.cut = null; }
}
