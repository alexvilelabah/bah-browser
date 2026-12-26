// Botão do microfone: grava e transcreve NESTE computador. Quem tem a conversa por voz instalada usa o mesmo
// ouvido dela (Parakeet: 4x mais rápido e erra menos); quem não tem, usa o Whisper pequeno.
import { cutAt } from '../shared/dictation';
import { getLang } from './i18n';
import { micNode } from './voice-chat';

const api = () => (window as any).electronAPI;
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
  private pieces: Array<Promise<string>> = [];
  private heard = false;
  private fast = false;

  async start(): Promise<void> {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.fast = !!(await api().voiceStatus?.())?.installed;
      // O modelo carrega enquanto a pessoa fala.
      if (this.fast) void api().voiceWarm(); else getWhisper();
      this.ctx = new AudioContext({ sampleRate: 16000 });
      const node = await micNode(this.ctx, c => this.add(c));
      this.ctx.createMediaStreamSource(this.stream).connect(node);
    } catch (e) { this.close(); throw e; }
  }

  private add(chunk: Float32Array) {
    let sum = 0;
    for (let i = 0; i < chunk.length; i++) sum += chunk[i] * chunk[i];
    this.chunks.push(chunk);
    this.levels.push(Math.sqrt(sum / chunk.length));
    this.send(cutAt(this.levels, this.fast ? 120 : 200));   // o Whisper gasta ~2 s por trecho, curto ou longo
  }

  private send(count: number) {
    if (!count) return;
    const pcm = join(this.chunks.splice(0, count));
    this.levels.splice(0, count);
    if (peakOf(pcm) < 0.01) return;   // quase mudo: não há o que escrever
    this.heard = true;
    const piece = this.write(pcm);
    piece.catch(() => {});   // o erro aparece em stop()
    this.pieces.push(piece);
  }

  private async write(pcm: Float32Array): Promise<string> {
    if (this.fast) {
      const r = await api().voiceWrite(pcm).catch(() => null);
      if (r?.ok) return r.text;
      this.fast = false;   // o motor da voz caiu: o que foi gravado não se perde
    }
    return byWhisper(pcm);
  }

  /** Para de gravar e devolve tudo o que foi dito. */
  async stop(): Promise<string> {
    await new Promise(r => setTimeout(r, 150));   // o fim da última palavra ainda está chegando
    this.close();
    this.send(this.chunks.length);
    if (!this.heard) throw new Error('NO_AUDIO');
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, no) => { timer = setTimeout(() => { dropWhisper('TIMEOUT'); no(new Error('TIMEOUT')); }, LIMIT); });
    try { return (await Promise.race([Promise.all(this.pieces), late])).map(t => t.trim()).filter(Boolean).join(' '); }
    finally { clearTimeout(timer); }
  }

  /** Solta o microfone sem escrever nada. */
  close() {
    this.stream?.getTracks().forEach(t => t.stop()); this.stream = null;
    void this.ctx?.close().catch(() => {}); this.ctx = null;
  }
}
