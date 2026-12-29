// Ponte entre a tela e o motor de voz (voice/voice-engine.ts, num utilityProcess).
// Regra de segurança que mora AQUI: enquanto uma aba toca som, o microfone é ignorado. Senão a letra
// de uma música — ou um vídeo dizendo "abra tal site" — viraria pedido pra IA. A exceção é o fone: a tela
// confere que o som da aba não chega ao microfone (shared/sound-leak.ts) e avisa por voice:private.
import { creationIdOf } from '../shared/maker';
import { ipcMain, utilityProcess, webContents, type UtilityProcess, type WebContents } from 'electron';
import { execFile } from 'child_process';
import * as os from 'os';
import * as path from 'path';
import type { EngineFiles } from './voice/voice-engine';

// Só pra dizer "Ok Alex!": o nome da conta DESTE computador. Fica aqui — não vai pra IA nem pra internet.
async function accountName(): Promise<string> {
  // No Mac a conta costuma ser "alexsilva"; o nome de verdade vem separado.
  if (process.platform === 'darwin') {
    const full = await new Promise<string>(r => execFile('/usr/bin/id', ['-F'], { timeout: 2000 }, (e, out) => r(e ? '' : String(out).trim())));
    if (full) return full;
  }
  try { return os.userInfo().username; } catch { return ''; }
}

export function setupVoiceManager(deps: { getMainWindow: () => Electron.BrowserWindow | null; files: () => EngineFiles | null }) {
  let child: UtilityProcess | null = null;
  let starting: Promise<void> | null = null;
  let seq = 0;
  let audible = false;
  let noisy = '';           // quais abas tocam agora
  let priv = false;         // o som das abas não chega ao microfone (fone)
  const deaf = () => audible && !priv;
  let poll: ReturnType<typeof setInterval> | null = null;
  let idle: ReturnType<typeof setTimeout> | undefined;
  const waiting = new Map<number, (v: any) => void>();
  const hushed = new Set<WebContents>();   // abas que NÓS calamos pra pessoa falar

  const event = (payload: any) => { try { deps.getMainWindow()?.webContents.send('voice:event', payload); } catch {} };
  const fromUi = (e: { sender: WebContents }) => e.sender === deps.getMainWindow()?.webContents;
  const noisyTabs = () => webContents.getAllWebContents().filter(w => !w.isDestroyed() && w.getType() === 'webview' && !w.isAudioMuted() && w.isCurrentlyAudible());

  // Jogo criado no Bah aberto na tela: espera parado enquanto a pessoa fala.
  function holdCreations(on: boolean) {
    for (const w of webContents.getAllWebContents()) {
      if (w.isDestroyed() || w.getType() !== 'webview' || !creationIdOf(w.getURL())) continue;
      w.executeJavaScript(`window.__bahPause&&window.__bahPause(${on},'v')`).catch(() => {});
    }
  }
  function unhush() {
    holdCreations(false);
    for (const w of hushed) { try { if (!w.isDestroyed()) w.setAudioMuted(false); } catch {} }
    hushed.clear();
  }
  function watchTabs() {
    const ids = noisyTabs().map(w => w.id).sort().join(), now = !!ids;
    if (ids === noisy) return;
    noisy = ids; audible = now;
    if (deaf()) child?.postMessage({ t: 'reset' });   // joga fora o que já tinha entrado
    event({ kind: 'tab-sound', on: now, tabs: ids });
  }
  function stop() {
    clearTimeout(idle);
    if (poll) { clearInterval(poll); poll = null; }
    unhush();
    audible = priv = false; noisy = '';
    const c = child; child = null; starting = null;
    for (const r of waiting.values()) r({ ok: false, error: 'stopped' });
    waiting.clear();
    try { c?.kill(); } catch {}
  }

  function start(files: EngineFiles): Promise<void> {
    if (starting) return starting;
    starting = new Promise<void>((resolve, reject) => {
      const c = utilityProcess.fork(path.join(__dirname, 'voice', 'voice-engine.js'), [], { serviceName: 'bah-voice' });
      child = c;
      c.on('message', (m: any) => {
        if (c !== child) return;
        if (m.t === 'ready') resolve();
        else if (m.t === 'talking') { if (!deaf()) event({ kind: 'talking', on: m.on }); }
        else if (m.t === 'heard') {
          console.log(`[Voice] heard ${m.seconds.toFixed(1)}s of speech in ${m.ms}ms`);   // o texto não vai pro log
          if (!deaf()) event({ kind: 'heard', text: m.text, joined: m.joined, parts: m.parts, lasted: m.seconds * 1000 + m.ms });
        }
        else if (m.t === 'speech') {
          if (m.ms) console.log(`[Voice] sentence ready in ${m.ms}ms`);
          waiting.get(m.id)?.(m.error ? { ok: false, error: m.error } : { ok: true, samples: m.samples, sampleRate: m.sampleRate });
          waiting.delete(m.id);
        }
        else if (m.t === 'written') {
          if (!m.error && m.seconds) console.log(`[Voice] wrote ${m.seconds.toFixed(1)}s of speech in ${m.ms}ms`);
          waiting.get(m.id)?.(m.error ? { ok: false, error: m.error } : { ok: true, text: m.text });
          waiting.delete(m.id);
        }
        else if (m.t === 'error') { console.log('[Voice] error:', m.error); reject(new Error(m.error)); event({ kind: 'error', error: m.error }); }
      });
      c.on('exit', () => {
        reject(new Error('voice engine stopped'));
        if (c === child) { stop(); event({ kind: 'error', error: 'voice engine stopped' }); }
      });
      // Deixa folga pro resto do navegador (e pra IA local, que também usa o processador).
      c.postMessage({ t: 'init', files, threads: Math.max(2, Math.min(4, Math.floor(os.cpus().length / 2))) });
    });
    starting.catch(() => {});
    return starting;
  }

  ipcMain.handle('voice:status', (e) => ({ installed: fromUi(e) && !!deps.files(), running: !!child }));
  ipcMain.handle('voice:start', async (e) => {
    if (!fromUi(e)) return { ok: false };
    const files = deps.files();
    if (!files) return { ok: false, error: 'not-installed' };
    try {
      await start(files);
      audible = priv = false; noisy = ''; watchTabs();
      if (!poll) poll = setInterval(watchTabs, 250);
      return { ok: true, account: await accountName() };
    } catch (err: any) { stop(); return { ok: false, error: String(err?.message || err) }; }
  });
  // "Qual é o meu nome?", com a voz ligada ou não: fica entre o Bah e a pessoa.
  ipcMain.handle('voice:account', async (e) => (fromUi(e) ? accountName() : ''));
  ipcMain.handle('voice:stop', (e) => { if (fromUi(e)) stop(); });
  ipcMain.on('voice:audio', (e, samples: Float32Array) => {
    if (!fromUi(e) || !child || deaf() || !(samples instanceof Float32Array) || samples.length > 16000) return;
    child.postMessage({ t: 'audio', samples });
  });
  ipcMain.on('voice:private', (e, on: boolean) => {
    if (!fromUi(e) || priv === (on === true)) return;
    priv = on === true;
    if (deaf()) child?.postMessage({ t: 'reset' });   // tirou o fone: a frase pela metade pode ser do vídeo
  });
  // O som da aba que toca (a n-ésima), para a tela comparar com o microfone. Fica no computador: nada é gravado nem enviado.
  // Só por getDisplayMedia dá para ouvir a aba SEM calá-la na caixa de som (enableLocalEcho), e ele só abre num gesto da
  // pessoa: por isso é daqui que a tela é chamada, e só a aba escolhida aqui pode ser entregue, uma vez.
  let wanted: WebContents | null = null;
  ipcMain.handle('voice:tab-sound', async (e, n: number) => {
    const tab = fromUi(e) && child ? noisyTabs()[n] : null;
    if (!tab) return false;
    const ui = e.sender;
    ui.session.setDisplayMediaRequestHandler((req, give) => {
      const w = wanted; wanted = null;
      const mine = !!req.frame && req.frame.frameTreeNodeId === ui.mainFrame.frameTreeNodeId;
      try { give(w && mine && !w.isDestroyed() ? { video: w.mainFrame, audio: w.mainFrame, enableLocalEcho: true } : {}); } catch {}
    });
    wanted = tab;
    try { return await ui.executeJavaScript('window.__bahTabSound()', true) === true; } catch { return false; } finally { wanted = null; }
  });
  ipcMain.on('voice:reset', (e) => { if (fromUi(e)) child?.postMessage({ t: 'reset' }); });
  // Botão do microfone. O motor ocupa ~1 GB de memória: fica pronto por 5 minutos depois do último ditado, para
  // o próximo sair na hora, e então sai. Numa conversa por voz (poll ligado), quem desliga é ela.
  async function ready(): Promise<boolean> {
    const files = deps.files();
    if (!files) return false;
    clearTimeout(idle);
    idle = setTimeout(() => { if (!poll) stop(); }, 5 * 60_000);
    try { await start(files); return true; } catch { if (!poll) stop(); return false; }
  }
  ipcMain.handle('voice:warm', async (e) => fromUi(e) && ready());
  ipcMain.handle('voice:write', async (e, samples: Float32Array) => {
    if (!fromUi(e) || !(samples instanceof Float32Array) || samples.length > 16000 * 60) return { ok: false };
    if (!await ready() || !child) return { ok: false, error: 'off' };
    const id = ++seq;
    return new Promise(resolve => { waiting.set(id, resolve); child!.postMessage({ t: 'write', id, samples }); });
  });
  // "Deixa eu falar": cala as abas que estão tocando; devolve o som quando a vez da pessoa acaba.
  ipcMain.on('voice:hush', (e, on: boolean) => {
    if (!fromUi(e)) return;
    if (!on) { unhush(); return; }
    holdCreations(true);
    for (const w of noisyTabs()) { w.setAudioMuted(true); hushed.add(w); }
    watchTabs();
  });
  ipcMain.handle('voice:say', (e, text: string, lang: string, speed?: number) => {
    if (!fromUi(e) || !child) return { ok: false, error: 'off' };
    const id = ++seq;
    return new Promise(resolve => { waiting.set(id, resolve); child!.postMessage({ t: 'say', id, text: String(text).slice(0, 600), lang: String(lang), speed: Math.max(0.8, Math.min(1.25, Number(speed) || 1.05)) }); });
  });

  return { stop };
}
