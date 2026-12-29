// Motor de voz ISOLADO (utilityProcess): detecta fala, transcreve (Parakeet) e fala (Kokoro), tudo no
// processador. Fica fora do processo principal porque o código nativo trava a thread enquanto calcula
// e, se cair, não leva o navegador junto. Nada de áudio sai do computador.
import * as path from 'path';
import type { VoiceFiles } from './voice-files';
import { isUnfinished } from '../../shared/spoken-text';

export type EngineFiles = VoiceFiles & { vad: string; engine: string };

let sherpa: any;
const port = (process as any).parentPort;
const send = (m: any) => port.postMessage(m);

const RATE = 16000;
const WINDOW = 512;   // o Silero só aceita blocos deste tamanho a 16 kHz
// Falante por idioma, na ordem do voices.bin do Kokoro v1.0 (pt = dora, es = dora, en = bella).
const VOICES: Record<string, { sid: number; espeak: string }> = {
  en: { sid: 2, espeak: 'en-us' }, pt: { sid: 42, espeak: 'pt-br' }, es: { sid: 28, espeak: 'es' },
};

let files: EngineFiles;
let threads = 4;
let recognizer: any = null;
let vad: any = null;
let pending = new Float32Array(0);
let talking = false;
// Últimos 30 s ouvidos: o detector corta a primeira palavrinha ("E a...", "And...") quando ela é fraca,
// então a transcrição começa um pouco antes do ponto que ele marcou.
const HIST = 30 * RATE;
const PRE_ROLL = 0.4 * RATE;
const hist = new Float32Array(HIST);
let fed = 0;
// Parou no meio da frase: este pedaço é ouvido de novo junto com o resto. Sozinho, o finzinho de uma frase
// ("…quinze") sai errado; com o começo, sai certo. `parts` diz à tela quantos pedaços estão aí dentro.
let half: { audio: Float32Array; end: number; parts: number } | null = null;
const HALF_GAP = 4.5 * RATE, HALF_MAX = 25 * RATE;
let tts: any = null;
let ttsLang = '';

function init(where: EngineFiles, numThreads: number) {
  files = where; threads = numThreads;
  // O pacote sherpa-onnx-node procura o motor ao lado dele; o nosso está na pasta da voz (foi baixado).
  const slot = require.resolve('sherpa-onnx-node/addon.js');
  require.cache[slot] = { id: slot, filename: slot, loaded: true, exports: require(files.engine) } as any;
  sherpa = require('sherpa-onnx-node');
  const p = files.hear;
  recognizer = new sherpa.OfflineRecognizer({
    featConfig: { sampleRate: RATE, featureDim: 80 },
    modelConfig: {
      transducer: { encoder: path.join(p, 'encoder.int8.onnx'), decoder: path.join(p, 'decoder.int8.onnx'), joiner: path.join(p, 'joiner.int8.onnx') },
      tokens: path.join(p, 'tokens.txt'), numThreads: threads, provider: 'cpu', modelType: 'nemo_transducer', debug: 0,
    },
  });
  vad = new sherpa.Vad({
    sileroVad: { model: files.vad, threshold: 0.5, minSpeechDuration: 0.25, minSilenceDuration: 0.7, maxSpeechDuration: 25, windowSize: WINDOW },
    sampleRate: RATE, numThreads: 1, provider: 'cpu', debug: 0,
  }, 60);
  transcribe(new Float32Array(RATE));   // aquece: a 1ª transcrição é bem mais lenta
}

function transcribe(samples: Float32Array): string {
  const s = recognizer.createStream();
  s.acceptWaveform({ sampleRate: RATE, samples });
  recognizer.decode(s);
  return String(recognizer.getResult(s)?.text || '').trim();
}

function hear(chunk: Float32Array) {
  if (!vad) return;
  const all = new Float32Array(pending.length + chunk.length);
  all.set(pending); all.set(chunk, pending.length);
  let i = 0;
  for (; i + WINDOW <= all.length; i += WINDOW) {
    const w = all.slice(i, i + WINDOW);
    for (let k = 0; k < WINDOW; k++) hist[(fed + k) % HIST] = w[k];
    fed += WINDOW;
    vad.acceptWaveform(w);
  }
  pending = all.slice(i);
  const now = vad.isDetected();
  if (now !== talking) { talking = now; send({ t: 'talking', on: now }); }
  while (!vad.isEmpty()) {
    const seg = vad.front(false);   // false: o Electron não aceita memória externa
    vad.pop();
    const t0 = Date.now();
    const from = Math.max(0, fed - HIST, seg.start - PRE_ROLL);
    const lead = new Float32Array(Math.max(0, seg.start - from));
    for (let k = 0; k < lead.length; k++) lead[k] = hist[(from + k) % HIST];
    const whole = new Float32Array(lead.length + seg.samples.length);
    whole.set(lead); whole.set(seg.samples, lead.length);
    const text = transcribe(whole);
    const end = seg.start + seg.samples.length;
    let joined: string | undefined, audio = whole, parts = 1;
    if (half && seg.start - half.end < HALF_GAP && half.audio.length + whole.length < HALF_MAX) {
      audio = new Float32Array(half.audio.length + RATE * 0.25 + whole.length);
      audio.set(half.audio); audio.set(whole, audio.length - whole.length);
      joined = transcribe(audio); parts = half.parts + 1;
    }
    half = isUnfinished(joined ?? text) ? { audio, end, parts } : null;
    send({ t: 'heard', text, joined, parts, ms: Date.now() - t0, seconds: seg.samples.length / RATE });
  }
}

function resetHearing() {
  pending = new Float32Array(0);
  fed = 0; half = null;
  if (vad) vad.reset();
  if (talking) { talking = false; send({ t: 'talking', on: false }); }
}

// Frases curtas ficam prontas ("Já vou!"): na segunda vez saem na hora.
const ready = new Map<string, { samples: Float32Array; sampleRate: number }>();

// Gera fora desta thread: enquanto ele prepara a próxima frase, continua ouvindo a pessoa.
let saying: Promise<void> = Promise.resolve();

async function say(id: number, text: string, lang: string, speed: number) {
  const v = VOICES[lang] || VOICES.en;
  const key = text.length <= 40 && speed === 1.05 ? `${v.sid}|${text}` : '';
  const hit = key && ready.get(key);
  if (hit) { send({ t: 'speech', id, samples: hit.samples, sampleRate: hit.sampleRate, ms: 0 }); return; }
  if (!tts || ttsLang !== v.espeak) {
    const p = files.speak;
    // O espeak-ng não abre caminho com acento (C:\Users\José\...): entra na pasta e usa só o nome dela.
    process.chdir(p);
    tts = new sherpa.OfflineTts({
      model: {
        kokoro: { model: path.join(p, files.speakModel), voices: path.join(p, 'voices.bin'), tokens: path.join(p, 'tokens.txt'), dataDir: 'espeak-ng-data', lang: v.espeak },
        numThreads: threads, provider: 'cpu', debug: 0,
      },
      maxNumSentences: 1,
    });
    ttsLang = v.espeak;
  }
  const t0 = Date.now();
  const a = await tts.generateAsync({ text, sid: v.sid, speed, enableExternalBuffer: false });
  if (key && a.samples.length) { if (ready.size >= 30) ready.clear(); ready.set(key, { samples: a.samples, sampleRate: a.sampleRate }); }
  send({ t: 'speech', id, samples: a.samples, sampleRate: a.sampleRate, ms: Date.now() - t0 });
}

port.on('message', (e: any) => {
  const m = e.data;
  try {
    if (m.t === 'init') { init(m.files, m.threads); send({ t: 'ready' }); }
    else if (m.t === 'audio') hear(m.samples);
    else if (m.t === 'write') {
      const t0 = Date.now();
      try { send({ t: 'written', id: m.id, text: m.samples.length ? transcribe(m.samples) : '', ms: Date.now() - t0, seconds: m.samples.length / RATE }); }
      catch (err: any) { send({ t: 'written', id: m.id, error: String(err?.message || err) }); }
    }
    else if (m.t === 'reset') resetHearing();
    else if (m.t === 'say') saying = saying.then(() => say(m.id, m.text, m.lang, m.speed)).catch((err: any) => send({ t: 'speech', id: m.id, error: String(err?.message || err) }));
  } catch (err: any) {
    send({ t: 'error', error: String(err?.message || err) });
  }
});
