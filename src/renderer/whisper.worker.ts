// ─────────────────────────────────────────────────────────────────────────────
// WHISPER LOCAL — transcreve áudio no PRÓPRIO PC (Transformers.js, WASM/CPU).
// Sem nuvem, sem chave: o áudio NUNCA sai da máquina. Roda num WebWorker pra não
// travar a UI. Modelo `whisper-tiny` (multilíngue pt/en/es) baixa 1x e fica em cache.
// ─────────────────────────────────────────────────────────────────────────────
import { pipeline, env } from '@huggingface/transformers';

// Sem modelos locais empacotados — baixa do HuggingFace (cache do navegador) no 1º uso.
env.allowLocalModels = false;

type ASR = (audio: Float32Array, opts?: any) => Promise<{ text: string } | Array<{ text: string }>>;
// Cacheia a PROMISE (não o valor resolvido): se 'transcribe' chegar enquanto o 'load'
// ainda baixa o modelo (~50MB no 1º uso), os dois aguardam o MESMO pipeline. Antes,
// ambos viam null e criavam DUAS sessões ONNX (2× memória + erro de criação de sessão).
let transcriberPromise: Promise<ASR> | null = null;

function getTranscriber(): Promise<ASR> {
  if (!transcriberPromise) {
    // fp32 GLOBAL e device 'wasm' (CPU). As variantes quantizadas (q4/q8/int8/uint8) batem numa
    // REGRESSÃO do ONNX Runtime 1.25 que quebra a criação de sessão no WASM com
    // "TransposeDQWeightsForMatMulNBits Missing required scale" (onnxruntime#28306, transformers.js#1707).
    // fp32 é a única que carrega no CPU. Maior no disco, mas é o que funciona aqui.
    transcriberPromise = (pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny', {
      dtype: 'fp32', device: 'wasm',
    } as any) as Promise<unknown>).then(p => p as ASR);
    // Falhou (rede caiu no download)? Zera o cache pra próxima tentativa recomeçar —
    // sem isto uma Promise rejeitada envenenaria o mic pra sempre.
    transcriberPromise.catch(() => { transcriberPromise = null; });
  }
  return transcriberPromise;
}

// Um de cada vez: o ditado longo manda um trecho enquanto o anterior (ou o aquecimento) ainda roda.
let turn: Promise<void> = Promise.resolve();
self.onmessage = (e: MessageEvent) => { turn = turn.then(() => work(e)); };

async function work(e: MessageEvent) {
  const { type, id, audio, language } = (e.data || {}) as { type: string; id?: number; audio?: Float32Array; language?: string };
  try {
    if (type === 'load') {
      const t = await getTranscriber();
      await t(new Float32Array(16000));   // aquece: a 1ª transcrição é 3x mais lenta
      self.postMessage({ type: 'ready' });
      return;
    }
    if (type === 'transcribe' && audio) {
      const t = await getTranscriber();
      const out = await t(audio, { language: language || undefined, task: 'transcribe', chunk_length_s: 30 });
      const text = (Array.isArray(out) ? out.map((o) => o.text).join(' ') : out?.text) || '';
      self.postMessage({ type: 'result', id, text: text.trim() });
    }
  } catch (err) {
    self.postMessage({ type: 'error', id, error: String((err as Error)?.message || err) });
  }
}
