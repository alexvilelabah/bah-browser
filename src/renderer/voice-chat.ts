// Conversa por voz, lado da tela: manda o microfone pro motor (main → voice-engine) e toca as frases.
// Dá pra falar por cima. Enquanto o Bah fala, o microfone NÃO vai pro motor: passa pelo EchoGate, que
// só abre quando ouve alguém mais alto que o eco da própria voz. Aí ele se cala e escuta. O que ainda
// escapar (fim de frase ecoando na sala) cai na comparação com o que ele acabou de dizer.
import { playBlop } from './blop';
import { getLang } from './i18n';
import { TabSoundWatch, type TabSoundState } from './tab-sound-watch';
import { EchoGate, toDb } from '../shared/echo-gate';
import { inOurLetters } from '../shared/heard-name';
/** Com a interface em russo, cirílico é o que a pessoa falou mesmo. */
const heardAs = (text: unknown): string => (getLang() === 'ru' ? String(text || '') : inOurLetters(String(text || '')));
import { ackPhrase, ackPhrases, detectSpokenLang, firstNameFrom, isEchoOf, isNoiseUtterance, isForeign, isUnfinished, joinSpoken, wantsOtherLang, GOT_IT, ON_SCREEN, nextWait, spokenDone, toSpokenSentences, type SpokenLang } from '../shared/spoken-text';

/** off · loading · listening (à espera) · hearing (você está falando) · speaking · tab-sound (uma aba toca som). */
export type VoiceMood = 'off' | 'loading' | 'listening' | 'hearing' | 'speaking' | 'tab-sound' | 'building';

/** O que está sendo dito, para escrever na tela. `ms`: quanto dura a fala. `live`: a pessoa ainda não terminou. Texto vazio apaga. */
export interface Spoken { by: 'bah' | 'me'; text: string; ms?: number; live?: boolean }

const api = () => (window as any).electronAPI;
const WORKLET = `registerProcessor('bah-mic', class extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(1600); this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) for (let i = 0; i < ch.length; i++) {
      this.buf[this.n++] = ch[i];
      if (this.n === this.buf.length) { this.port.postMessage(this.buf.slice()); this.n = 0; }
    }
    return true;
  }
});`;

/** O microfone em blocos de 100 ms. */
export async function micNode(ctx: AudioContext, onChunk: (c: Float32Array) => void): Promise<AudioWorkletNode> {
  const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
  try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
  const node = new AudioWorkletNode(ctx, 'bah-mic', { numberOfOutputs: 0 });
  node.port.onmessage = (e) => onChunk(e.data);
  return node;
}

/** Volume percebido de um trecho, 0 a 1 (escala em decibéis, como o ouvido). */
export function loudness(a: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * a[i];
  const db = 10 * Math.log10(sum / (a.length || 1) + 1e-9);
  return Math.max(0, Math.min(1, (db + 50) / 38));
}

function join(chunks: Float32Array[]): Float32Array {
  const all = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) { all.set(c, at); at += c.length; }
  return all;
}

const THINKING_MS = 2500;   // parou no meio da frase: quanto espera pelo resto, além do silêncio que fecha a frase
const EDGES = [110, 350, 1000, 2600, 6000];   // Hz: voz, vogais, brilho, sopro
function viewer(ctx: AudioContext, size: number): AnalyserNode {
  const node = ctx.createAnalyser();
  node.fftSize = size; node.smoothingTimeConstant = 0.45; node.minDecibels = -82; node.maxDecibels = -24;
  return node;
}

export class VoiceChat {
  mood: VoiceMood = 'off';
  /** Idioma do último pedido FALADO: o "já vou" sai nele. */
  lang: SpokenLang = 'en';
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private out: AudioContext | null = null;
  private playing: AudioBufferSourceNode | null = null;
  private volume: GainNode | null = null;
  private meter: AnalyserNode | null = null;
  private view: AnalyserNode | null = null;      // só para desenhar as ondas: o que ele fala…
  private micView: AnalyserNode | null = null;   // …e o que a pessoa fala
  private viewBuf = new Uint8Array(1024);
  private meterBuf = new Float32Array(4096);   // ~85 ms: um bloco do microfone
  private gate = new EchoGate();
  private held: Float32Array[] = [];   // último meio segundo de microfone durante a fala
  private micLevel = 0;
  private said: Array<{ text: string; until: number }> = [];   // o que ele falou há pouco (pro eco)
  private offEvent: (() => void) | null = null;
  private tabSound = false;
  private tabState: TabSoundState = 'closed';   // com som na aba: dá para continuar ouvindo a pessoa?
  private tabWatch = new TabSoundWatch(n => api().voiceTabSound(n), now => {
    this.tabState = now;
    api().voicePrivate(now !== 'closed');
    if (this.mood !== 'loading' && (this.mood !== 'hearing' || now === 'closed')) this.rest();
  }, clean => { if (this.tabSound && !this.speaking && !(this.making && !this.myWord)) api().voiceAudio(clean); });
  private get deaf() { return this.tabSound && this.tabState === 'closed'; }
  private tabQuiet: ReturnType<typeof setTimeout> | null = null;
  private tabs(e: { on?: boolean; tabs?: string }) {
    if (this.tabQuiet) { clearTimeout(this.tabQuiet); this.tabQuiet = null; }
    if (e.on) { this.tabSound = true; void this.tabWatch.listen(String(e.tabs ?? '')); return; }
    // O fim da frase do vídeo ainda ecoa na sala, e quase sempre é só uma pausa: espera um pouco para dar o som por acabado.
    this.tabQuiet = setTimeout(() => this.tabsQuiet(), 2500);
  }
  private tabsQuiet() {
    if (this.tabQuiet) { clearTimeout(this.tabQuiet); this.tabQuiet = null; }
    this.tabSound = false; this.tabWatch.pause();
    if (this.mood !== 'loading' && this.mood !== 'hearing') this.rest();
  }
  private making = false;    // a IA está criando uma página: o microfone descansa (a máquina inteira é dela)…
  private myWord = false;    // …a não ser que a pessoa toque na bolinha para falar
  private turn = 0;        // muda quando a fala é cancelada: frase atrasada não toca
  private queue: Promise<void> = Promise.resolve();
  private speaking = 0;
  private acks = 0;
  private name = '';
  private waitTimer: ReturnType<typeof setTimeout> | null = null;
  private waitUsed: string[] = [];
  private session = 0;     // muda ao ligar/desligar: um início atrasado não religa o microfone
  private queued = 0;      // frases na fila, contando a que está tocando
  private verdictBy = 0;   // a pessoa parou de falar: espera a transcrição até aqui antes de falar
  private spokeAt = 0;
  private echoUntil = 0;   // só o que COMEÇOU antes disto pode ser eco

  private onHeard: (text: string) => void;
  private onMood: (m: VoiceMood) => void;
  private onError: (e: string) => void;
  constructor(onHeard: (text: string) => void, onMood: (m: VoiceMood) => void, onError: (e: string) => void) {
    this.onHeard = onHeard; this.onMood = onMood; this.onError = onError;
  }

  /** Só com a tela da voz aberta: sem ela, nem transcreve enquanto a pessoa fala. */
  words: ((s: Spoken) => void) | null = null;
  private mine(text: string, live = false) { this.words?.({ by: 'me', text, live }); }
  /** A frase não era com ele: tira da tela. */
  notForMe() { this.mine(''); }

  private ear: Float32Array[] = [];   // o microfone desta frase; à espera, só o último instante (o começo dela)
  private listening = 0;              // muda a cada frase: transcrição atrasada não volta para a tela
  private toEngine(chunk: Float32Array) {
    api().voiceAudio(chunk);
    if (!this.words) return;
    this.ear.push(chunk);
    if (this.mood !== 'hearing' && this.ear.length > 8) this.ear.shift();
  }
  /** As palavras na hora: ouve de novo o que já foi dito, enquanto a pessoa fala. Com som na aba não, porque sairia a letra da música. */
  private async liveWords() {
    const now = ++this.listening;
    let seen = 0, top = 0, pause = 250;
    const going = () => now === this.listening && this.mood === 'hearing' && !!this.words && !this.tabSound;
    while (going()) {
      await new Promise(r => setTimeout(r, pause));
      const n = this.ear.length, fresh = this.ear.slice(-3).map(loudness);
      top = Math.max(top, ...fresh);
      // Calou: o processador fica livre para a transcrição que vale. Frase muito comprida: a tela espera o fim.
      if (!going() || n - seen < 3 || n > 200 || Math.max(...fresh) < top * 0.5) continue;
      const t0 = Date.now(), r = await api().voiceWrite(join(this.ear)).catch(() => null);
      seen = n;
      pause = Math.max(250, Math.min(1000, Date.now() - t0));
      const text = r?.ok ? heardAs(r.text).trim() : '';
      if (text && going() && !isNoiseUtterance(text)) this.mine(joinSpoken(this.half.replace(/[.?!…]+$/, ''), text), true);
    }
  }

  private set(m: VoiceMood) { if (m !== this.mood) { this.mood = m; this.onMood(m); } }
  private rest() { if (this.mood !== 'off') this.set(this.speaking ? 'speaking' : this.half ? 'hearing' : this.making && !this.myWord ? 'building' : this.deaf ? 'tab-sound' : 'listening'); }

  /** Começou ou terminou uma criação na aba. */
  building(on: boolean) { if (on === this.making) return; this.making = on; this.myWord = false; if (this.mood !== 'loading' && this.mood !== 'hearing') this.rest(); }

  async start(): Promise<void> {
    if (this.mood !== 'off') return;
    this.set('loading');
    playBlop();
    const mine = ++this.session;
    const off = () => mine !== this.session;
    const lang = getLang();
    this.lang = lang === 'pt' || lang === 'es' ? lang : 'en';
    try {
      // Pega o microfone antes de carregar o motor: sem microfone, nem vale a espera.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      if (off()) { stream.getTracks().forEach(t => t.stop()); return; }   // desligaram enquanto carregava
      this.stream = stream;
      // Tiraram o microfone da tomada: avisa, em vez de ficar verde sem ouvir nada.
      stream.getAudioTracks()[0]?.addEventListener('ended', () => { if (!off()) { this.stop(); this.onError('microphone disconnected'); } });
      this.offEvent = api().onVoiceEvent((e: any) => this.event(e));
      const r = await api().voiceStart();
      if (off()) return;
      if (!r?.ok) throw new Error(r?.error || 'voice unavailable');
      this.name = firstNameFrom(r.account);
      const ctx = this.ctx = new AudioContext({ sampleRate: 16000 });
      const node = await micNode(ctx, c => { this.micLevel = loudness(c); this.fromMic(c); });
      if (off()) return;
      const mic = ctx.createMediaStreamSource(stream);
      mic.connect(node);
      mic.connect(this.micView = viewer(ctx, 1024));
      this.out = new AudioContext();
      this.volume = this.out.createGain();
      this.volume.connect(this.out.destination);
      this.meter = this.out.createAnalyser();
      this.meter.fftSize = 4096;
      this.volume.connect(this.meter);
      this.volume.connect(this.view = viewer(this.out, 2048));
      this.set('listening'); this.rest();
      this.warmAcks();
    } catch (e: any) {
      if (off()) return;
      this.stop();
      this.onError(String(e?.message || e));
    }
  }

  stop() {
    this.session++;
    this.waiting(false);
    if (this.halfTimer) { clearTimeout(this.halfTimer); this.halfTimer = null; } this.half = '';
    this.cancelSpeech();
    this.offEvent?.(); this.offEvent = null;
    this.stream?.getTracks().forEach(t => t.stop()); this.stream = null;
    for (const c of [this.ctx, this.out]) { try { void c?.close(); } catch {} }
    this.ctx = this.out = null; this.volume = null; this.meter = this.view = this.micView = null; this.micLevel = 0; this.said = [];
    if (this.tabQuiet) { clearTimeout(this.tabQuiet); this.tabQuiet = null; }
    this.speaking = 0; this.tabSound = false; this.tabState = 'closed'; this.tabWatch.stop(); this.echoUntil = 0;
    this.queue = Promise.resolve();   // uma frase presa no som fechado não pode calar a próxima conversa
    void api().voiceStop();
    this.set('off');
  }

  /** Clique no botão: se ele fala, cala; se uma aba toca som, silencia a aba; senão, desliga. */
  tap() {
    if (this.mood === 'off') void this.start();
    else if (this.mood === 'speaking') this.cancelSpeech();
    else if (this.mood === 'tab-sound') { api().voiceHush(true); this.tabsQuiet(); }
    else if (this.mood === 'building') { this.myWord = true; api().voiceHush(true); this.tabsQuiet(); }
    else this.stop();
  }

  /** A vez da pessoa acabou: devolve o som das abas silenciadas. */
  release() { if (this.mood === 'off') return; api().voiceHush(false); if (this.myWord) { this.myWord = false; this.rest(); } }

  /** A frase é da própria aba (sobrou um pedaço da letra ou do vídeo)? Transcreve o que ela tocou na mesma hora e compara. */
  private async fromTab(text: string, lasted: number): Promise<boolean> {
    const cut = this.tabState === 'cut', leaked = await this.tabSaid(text, lasted);
    if (cut && leaked) {
      this.leaks = [...this.leaks.filter(t => t > Date.now() - 60000), Date.now()];
      if (this.leaks.length > 2) { this.leaks = []; this.tabWatch.giveUp(); }
    }
    return leaked;
  }
  private leaks: number[] = [];
  private async tabSaid(text: string, lasted: number): Promise<boolean> {
    if (!this.tabSound) return false;
    const end = Date.now() - 700, share = this.tabState === 'cut' ? this.tabWatch.ownShare(end - lasted - 200, end) : 1;
    // Quase tudo o que chegou era da aba: ninguém falou. (Quem fala bem mais baixo que a música ainda dá uns 0,12.)
    if (share < 0.04) { console.debug(`[Voice] ignored: only the tab, ${share.toFixed(3)}`); return true; }
    const r = await api().voiceWrite(this.tabWatch.lastTab(Math.min(29000, lasted + 2500))).catch(() => null);
    if (!r?.ok) return this.tabState !== 'clear';   // sem conferir não passa: som de página não manda na IA
    const same = !!r.text && isEchoOf(text, r.text);
    if (same) console.debug(`[Voice] ignored: the tab said it, ${share.toFixed(3)}`);
    return same;
  }

  private async event(e: any) {
    if (e.kind === 'error') { this.stop(); this.onError(e.error); return; }
    if (this.mood === 'off' || this.mood === 'loading') { if (e.kind === 'tab-sound' && this.mood === 'loading') this.tabs(e); return; }
    if (e.kind === 'tab-sound') { this.tabs(e); this.rest(); }
    else if (e.kind === 'ask-program') { this.waiting(false); this.say('⚠️ Download question'); }
    else if (e.kind === 'talking') { if (this.half) this.hold('', e.on); if (e.on && !this.speaking) { this.set('hearing'); if (this.words) void this.liveWords(); } else { this.listening++; this.ear = []; if (this.mood === 'hearing') this.verdictBy = Date.now() + 1500; this.rest(); } }
    else if (e.kind === 'heard') {
      this.verdictBy = 0;
      if (this.half) this.hold('');   // chegou mais um pedaço: a espera recomeça enquanto ele é conferido
      this.rest();
      const text = heardAs(e.text).trim();
      const began = Date.now() - (Number(e.lasted) || 0) - 700;   // 700 = o silêncio que fecha a frase
      // Eco só no rabo da fala. Depois disso, repetir as palavras dele é RESPOSTA ("o peso ou a história?" "a história").
      if (isNoiseUtterance(text)) { if (this.half) { this.halfParts++; this.hold(''); } else this.mine(''); return; }   // "hum…" no meio da frase: ainda está pensando
      if (began < this.echoUntil && isEchoOf(text, this.recentlySaid())) { this.mine(this.half, !!this.half); return; }
      if (await this.fromTab(text, Number(e.lasted) || 0)) { this.mine(this.half, !!this.half); return; }
      if (this.mood as VoiceMood === 'off') return;
      // As duas metades ouvidas juntas valem mais que a soma, desde que sejam exatamente os pedaços aceitos aqui
      // (um pedaço da música descartado acima não pode voltar de carona).
      const whole = this.half && e.joined && e.parts === this.halfParts + 1 ? heardAs(e.joined).trim() : '';
      if (whole) this.half = '';
      this.halfParts = this.half || whole ? this.halfParts + 1 : 1;
      const said = whole || text;
      if (isUnfinished(said)) this.hold(said); else this.take(said);
    }
  }

  // Parou no meio da frase: guarda o começo e espera o resto. Se a pessoa não continuar, vai o que ela disse.
  private half = '';
  private halfParts = 0;
  private halfTimer: ReturnType<typeof setTimeout> | null = null;
  private hold(text: string, talking = false) {
    this.half = joinSpoken(this.half, text);
    if (this.halfTimer) clearTimeout(this.halfTimer);
    this.halfTimer = setTimeout(() => void this.giveUp(), talking ? 30000 : THINKING_MS);   // voltou a falar: a conta só recomeça quando calar
    if (!talking) { this.rest(); if (text) this.mine(`${this.half.replace(/[.?!…]+$/, '')}…`, true); }   // as reticências dizem que ele está esperando o resto
  }

  /** Ninguém continuou a frase. Num computador lento o resto pode já ter sido dito e ainda estar na fila de ouvir:
   *  um pedaço vazio passa por ela; se nesse tempo chegou alguma coisa, a espera já é outra. */
  private async giveUp() {
    const mine = this.halfTimer;
    try { await api().voiceWrite(new Float32Array(0)); } catch { /* voz desligando */ }
    if (this.halfTimer === mine && this.mood !== 'off') this.take('');
  }

  /** A frase está inteira: junta com o começo guardado e entrega. */
  private take(rest: string) {
    if (this.halfTimer) { clearTimeout(this.halfTimer); this.halfTimer = null; }
    const text = joinSpoken(this.half, rest);
    this.half = '';
    if (!text) return;
    this.rest();
    this.cancelSpeech();   // a pessoa seguiu em frente: o que ele ia dizer fica só escrito
    const before = this.lang;
    this.follow(text);
    const changed = before !== this.lang;
    this.mine(text);
    this.onHeard(text);
    if (changed) this.warmAcks();   // depois: o "já vou" deste pedido passa na frente
  }

  /** Deixa os "já vou" prontos no idioma da conversa: precisam sair na hora. */
  private warmAcks() { for (const p of ackPhrases(this.lang, this.name)) void api().voiceSay(p, this.lang); }

  /** O som de uma aba sai pela caixa de som e chega ao microfone. */
  get tabOnSpeakers(): boolean { return this.tabSound && this.tabState === 'cut'; }
  /** Há quantos segundos ele terminou de falar. */
  get quietFor(): number | undefined { return this.spokeAt ? (Date.now() - this.spokeAt) / 1000 : undefined; }

  /** Volume de agora (0 a 1) de quem está com a palavra — a esfera se mexe com ele. */
  level(): number {
    if (this.mood === 'speaking' && this.meter) { this.meter.getFloatTimeDomainData(this.meterBuf); return loudness(this.meterBuf); }
    return this.mood === 'hearing' ? this.micLevel : this.mood === 'listening' ? this.micLevel * 0.3 : 0;
  }

  /** A força do som de agora em quatro faixas, do grave ao agudo (0 a 1): mexe a esfera e as ondas em volta. */
  spectrum(bands: Float32Array): void {
    const node = this.mood === 'speaking' ? this.view : this.mood === 'hearing' ? this.micView : null;
    if (!node) { bands.fill(0); return; }
    node.getByteFrequencyData(this.viewBuf);
    const perHz = node.fftSize / node.context.sampleRate;
    for (let i = 0; i < bands.length; i++) {
      const from = Math.round(EDGES[i] * perHz), to = Math.min(node.frequencyBinCount, Math.round(EDGES[i + 1] * perHz));
      let sum = 0;
      for (let k = from; k < to; k++) sum += this.viewBuf[k];
      bands[i] = sum / Math.max(1, to - from) / 255;
    }
  }

  /** Espera a vez: não começa a falar por cima de quem está falando (nem antes de saber o que disse). */
  private async myTurn(turn: number) {
    while (turn === this.turn && (this.mood === 'hearing' || Date.now() < this.verdictBy)) await new Promise(r => setTimeout(r, 80));
  }

  private fromMic(chunk: Float32Array) {
    if (this.deaf || (this.making && !this.myWord)) return;
    if (!this.speaking) { if (!(this.tabSound && this.tabState === 'cut')) this.toEngine(chunk); return; }   // no corte, quem manda é o microfone já limpo
    this.held.push(chunk);
    if (this.held.length > 6) this.held.shift();
    if (!this.playing || !this.meter) return;
    this.meter.getFloatTimeDomainData(this.meterBuf);
    if (!this.gate.feed(toDb(chunk), toDb(this.meterBuf))) return;
    // Alguém falou por cima: cala e entrega o começo da frase, que já tinha passado.
    const start = this.held;
    this.cancelSpeech();
    this.echoUntil = Date.now() + 300;   // o começo guardado ainda tem eco misturado
    for (const c of start) this.toEngine(c);
  }

  private recentlySaid(): string {
    this.said = this.said.filter(s => s.until > Date.now());
    return this.said.map(s => s.text).join(' ');
  }

  ack() { this.say(ackPhrase(this.lang, this.acks++, this.name)); }
  /** Falou no meio de uma tarefa: confirma que ouviu. */
  gotIt() { this.say(GOT_IT[this.lang]); }

  /** Tarefa demorando: de vez em quando diz que continua nela. Conta a partir do último silêncio e só
   *  fala se ninguém estiver falando. Chamar de novo com `true` recomeça a contagem. */
  waiting(on: boolean) {
    if (this.waitTimer) { clearTimeout(this.waitTimer); this.waitTimer = null; }
    if (!on) { this.waitUsed = []; return; }
    if (this.mood === 'off' || this.mood === 'loading') return;
    const w = nextWait(this.lang, this.waitUsed);
    this.waitTimer = setTimeout(() => {
      this.waitTimer = null;
      if (this.mood === 'listening' && !this.queued) { this.waitUsed.push(w.text); this.say(w.text, w.speed); }
      this.waiting(true);
    }, w.afterMs);
  }

  /** Fala um texto depois do que já está na fila. A próxima frase é gerada enquanto a atual toca. */
  say(text: string, speed?: number) {
    if (this.mood === 'off' || this.mood === 'loading') return;
    const ready = spokenDone(text, this.lang), turn = this.turn;
    const wrong = !ready && !this.anyLang && isForeign(text, this.lang);
    if (!wrong && !this.turning) { this.sayNow(text, ready, speed); return; }
    // Avisos do próprio Bah são escritos em inglês, e uma IA fraca às vezes responde nele: traduz antes de falar.
    // O que vier depois espera a vez, para não passar na frente.
    this.turning++; this.queued++;
    this.turned = this.turned.then(async () => {
      let said = text;
      if (wrong && turn === this.turn) {
        said = await this.own(text) || ON_SCREEN[this.lang];
      }
      this.turning--;
      if (turn !== this.turn) return;   // cancelSpeech já zerou a fila
      this.queued = Math.max(0, this.queued - 1);
      if (this.mood !== 'off') this.sayNow(said, wrong ? null : ready, speed);
    });
  }
  private turning = 0;
  private turned: Promise<void> = Promise.resolve();
  private anyLang = false;   // a pessoa pediu algo em outro idioma: fala como veio
  /** Traduz para o idioma da conversa com a IA conectada ('' se não der). */
  translate?: (text: string, lang: SpokenLang) => Promise<string>;
  private asked = { text: '', told: Promise.resolve('') };
  /** O mesmo texto no idioma da conversa ('' se a tradução não veio a tempo). A tela e a voz pedem o mesmo: traduz uma vez só. */
  own(text: string): Promise<string> {
    if (this.anyLang || spokenDone(text, this.lang) || !isForeign(text, this.lang)) return Promise.resolve(text);
    if (this.asked.text !== text) {
      const lang = this.lang;
      const told = Promise.race([Promise.resolve(this.translate?.(text, lang)).catch(() => ''), new Promise<string>(ok => setTimeout(() => ok(''), 6000))])
        .then(r => (r && !isForeign(r, lang) ? r : ''));
      this.asked = { text, told };
    }
    return this.asked.told;
  }
  /** Pedido novo, falado ou digitado: a conversa segue no idioma dele. */
  follow(text: string) { this.lang = detectSpokenLang(text, this.lang); this.anyLang = wantsOtherLang(text); }

  private sayNow(text: string, ready: string | null, speed?: number) {
    const parts = toSpokenSentences(ready ?? text);
    if (!parts.length) return;
    const lang = ready ? this.lang : detectSpokenLang(parts.join(' '), this.lang, 3);
    const turn = this.turn;
    this.queued++;
    // A voz já vai sendo preparada enquanto a frase anterior ainda toca.
    const first = Promise.resolve(api().voiceSay(parts[0], lang, speed)).catch((e: any) => ({ ok: false, error: String(e) }));
    this.queue = this.queue.then(async () => {
      if (turn !== this.turn) return;
      let next: any = first;
      for (let i = 0; i < parts.length && turn === this.turn; i++) {
        const a = await next;
        // O microfone só fecha quando vai sair som: enquanto a frase é preparada ele continua ouvindo.
        if (!i && !this.speaking) await this.myTurn(turn);
        if (turn !== this.turn) return;
        if (!this.speaking) { this.gate.begin(); this.held = []; api().voiceReset(); this.speaking = 1; }
        this.rest();
        next = i + 1 < parts.length ? api().voiceSay(parts[i + 1], lang, speed) : null;
        if (a?.ok) { this.said.push({ text: parts[i], until: Date.now() + (a.samples.length / a.sampleRate) * 1000 + 20000 }); await this.play(a.samples, a.sampleRate, parts[i]); }
        else console.warn('[Voice]', a?.error);
      }
      if (turn === this.turn && this.queued < 2) await new Promise(r => setTimeout(r, 400));   // eco da sala e atraso da placa de som
    }).catch(e => console.warn('[Voice]', e)).then(() => {
      if (turn !== this.turn) return;   // cancelSpeech já zerou tudo
      this.queued = Math.max(0, this.queued - 1);
      if (this.queued && this.speaking) return;   // tem mais frase na fila: segue falando
      this.speaking = 0;
      this.spokeAt = Date.now();
      this.echoUntil = Date.now() + 200;
      this.rest();
    });
  }

  private play(samples: Float32Array, rate: number, text: string): Promise<void> {
    const ctx = this.out;
    if (!ctx || !samples?.length) return Promise.resolve();
    return new Promise(resolve => {
      const buf = ctx.createBuffer(1, samples.length, rate);
      buf.copyToChannel(new Float32Array(samples), 0);
      const src = ctx.createBufferSource();
      src.buffer = buf; src.connect(this.volume ?? ctx.destination);
      const end = () => { clearTimeout(stuck); if (this.playing === src) this.playing = null; resolve(); };
      const stuck = setTimeout(end, buf.duration * 1000 + 3000);   // saída de som sumiu: segue a conversa
      src.onended = end;
      this.playing = src;
      src.start();
      this.words?.({ by: 'bah', text, ms: buf.duration * 1000 });
    });
  }

  cancelSpeech() {
    this.words?.({ by: 'bah', text: '' });
    this.turn++;
    this.speaking = this.queued = 0;
    this.held = [];
    try { this.playing?.stop(); } catch {}
    this.playing = null;
    this.rest();
  }
}
