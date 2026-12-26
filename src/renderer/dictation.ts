// Botão do microfone: grava e transcreve NESTE computador. Quem tem a conversa por voz instalada usa o mesmo
// ouvido dela (Parakeet: 4x mais rápido e erra menos); quem não tem, usa o Whisper pequeno.
import { cutAt, isQuiet } from '../shared/dictation';
import { getLang } from './i18n';
import { loudness, micNode } from './voice-chat';

const api = () => (window as any).electronAPI;
export const BARS_PER_SECOND = 20;
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const LIMIT = 120_000;   // cobre o 1º uso do Whisper (baixa o modelo) numa rede lenta

function join(chunks: Float32Array[]): Float32Array {
  const all = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) { all.set(c, at); at += c.length; }
  return all;
}
const peakOf = (a: Float32Array) => { let p = 0; for (let i = 0; i < a.length; i++) p = Math.max(p, Math.abs(a[i])); return p; };

let whisper: Worker | null = null;
const waiting = new Map<number, { ok: (text: string) => void; fail: (e: Error) => void }>();
let seq = 0;
function dropWhisper(why: string) {
  whisper?.terminate(); whisper = null;   // o próximo clique recomeça do zero
  for (const w of waiting.values()) w.fail(new Error(why));
  waiting.clear();
}
function getWhisper(): Worker {
  if (whisper) return whisper;
  const w = whisper = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = ({ data: d }: MessageEvent) => {
    if (d.type === 'result') { waiting.get(d.id)?.ok(d.text); waiting.delete(d.id); }
    else if (d.type === 'error') { waiting.get(d.id)?.fail(new Error(d.error)); waiting.delete(d.id); }
  };
  w.onerror = (e) => dropWhisper(e.message || 'speech model stopped');
  w.postMessage({ type: 'load' });
  return w;
}
function byWhisper(pcm: Float32Array): Promise<string> {
  // Microfone fraco ou Bluetooth grava baixo, e o Whisper inventa frases em áudio quieto: sobe o volume.
  const gain = 0.97 / peakOf(pcm);
  const audio = pcm.map(v => v * gain);
  const language = ({ pt: 'portuguese', en: 'english', es: 'spanish' } as Record<string, string>)[getLang()];
  return new Promise((ok, fail) => {
    const id = ++seq;
    waiting.set(id, { ok, fail });
    getWhisper().postMessage({ type: 'transcribe', id, audio, language }, [audio.buffer]);
  });
}

export class Dictation {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private chunks: Float32Array[] = [];
  private levels: number[] = [];
  private pieces: Array<Promise<void>> = [];
  private lines: string[] = [];   // o texto de cada pedaço; o último ainda muda enquanto a pessoa fala
  private fast = false;
  private dropped = false;
  /** O volume da voz, para o gráfico: de 0 a 1, BARS_PER_SECOND por segundo. */
  readonly bars: number[] = [];

  /** onText recebe tudo o que já foi entendido, cada vez que muda. */
  private onText: (text: string) => void;
  constructor(onText: (text: string) => void) { this.onText = onText; }

  async start(): Promise<void> {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.fast = !!(await api().voiceStatus?.())?.installed;
      // O modelo carrega enquanto a pessoa fala.
      if (this.fast) void api().voiceWarm(); else getWhisper();
      this.ctx = new AudioContext({ sampleRate: 16000 });
      const node = await micNode(this.ctx, c => this.add(c));
      this.ctx.createMediaStreamSource(this.stream).connect(node);
      if (this.fast) void this.live();   // o Whisper leva 2 s por vez: com ele o texto só vem nos cortes e no fim
    } catch (e) { this.close(); throw e; }
  }

  private add(chunk: Float32Array) {
    let sum = 0;
    for (let i = 0; i < chunk.length; i++) sum += chunk[i] * chunk[i];
    this.chunks.push(chunk);
    const half = chunk.length / 2;
    this.bars.push(loudness(chunk.subarray(0, half)), loudness(chunk.subarray(half)));
    this.levels.push(Math.sqrt(sum / chunk.length));
    this.send(cutAt(this.levels, this.fast ? 80 : 200));   // o Whisper gasta ~2 s por trecho, curto ou longo
  }

  private send(count: number) {
    if (!count) return;
    const pcm = join(this.chunks.splice(0, count));
    this.levels.splice(0, count);
    if (peakOf(pcm) < 0.01) return;   // quase mudo: não há o que escrever
    const at = this.pieces.length, piece = this.write(pcm).then(text => this.show(at, text));
    piece.catch(() => {});   // o erro aparece em stop()
    this.pieces.push(piece);
  }

  private show(at: number, text: string) {
    this.lines[at] = text.trim();
    if (!this.dropped) this.onText(this.lines.filter(Boolean).join(' '));
  }

  /** As palavras na hora: ouve de novo o pedaço atual, várias vezes, enquanto a pessoa fala. */
  private async live() {
    let seen = 0, piece = 0, pause = 250;
    while (this.ctx) {
      await wait(pause);
      const at = this.pieces.length, n = this.chunks.length;
      if (at !== piece) { piece = at; seen = 0; }
      if (!this.ctx || !this.fast || n - seen < 3 || isQuiet(this.levels, seen)) continue;
      const pcm = join(this.chunks);
      if (peakOf(pcm) < 0.01) continue;
      const t0 = Date.now(), r = await api().voiceWrite(pcm).catch(() => null);
      seen = n;
      pause = Math.max(250, Math.min(1000, Date.now() - t0));   // metade do tempo o processador descansa
      if (r?.ok) this.show(at, r.text);   // o motor atende em ordem: a versão final do pedaço chega depois
    }
  }

  private async write(pcm: Float32Array): Promise<string> {
    if (this.fast) {
      const r = await api().voiceWrite(pcm).catch(() => null);
      if (r?.ok) return r.text;
      this.fast = false;   // o motor da voz caiu: o que foi gravado não se perde
    }
    return byWhisper(pcm);
  }

  /** Para de gravar e espera o resto do texto. */
  async stop(): Promise<void> {
    await wait(150);   // o fim da última palavra ainda está chegando
    this.close();
    this.send(this.chunks.length);
    if (!this.pieces.length) throw new Error('NO_AUDIO');
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, no) => { timer = setTimeout(() => { dropWhisper('TIMEOUT'); no(new Error('TIMEOUT')); }, LIMIT); });
    try { await Promise.race([Promise.all(this.pieces), late]); }
    finally { clearTimeout(timer); }
  }

  /** Desiste: nada mais é escrito. */
  cancel() { this.dropped = true; this.close(); }

  private close() {
    this.stream?.getTracks().forEach(t => t.stop()); this.stream = null;
    void this.ctx?.close().catch(() => {}); this.ctx = null;
  }
}
