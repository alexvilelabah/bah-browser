// Baixar a conversa por voz (ou usar os arquivos que a pessoa já tem). Nada começa sem um clique; fechou o
// Bah no meio, continua sozinho na próxima vez. Quem pausou ou cancelou decide quando voltar.
import { app, dialog, ipcMain, net, type WebContents } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { bytesOnDisk, fetchFile } from './voice/fetch-file';
import { unpackTgz } from './voice/unpack';
import type { EngineFiles } from './voice/voice-engine';
import { ENGINE_FILE, engineItem, findVoice, isComplete, voiceItems, type VoiceItem, type VoiceKind } from './voice/voice-files';

interface Saved { kind?: VoiceKind; want?: VoiceKind; hidden?: boolean; dirs?: string[] }
interface Job { kind: VoiceKind; state: 'downloading' | 'paused' | 'error'; done: number; total: number; error?: 'network' | 'space' | 'disk' | 'damaged'; need?: number }

const SPARE = 300 * 1024 * 1024;   // folga: não deixar o disco da pessoa no zero

export function setupVoiceFiles(deps: { getMainWindow: () => Electron.BrowserWindow | null; dir: string }) {
  const saveFile = path.join(deps.dir, 'voice.json');
  const vad = app.isPackaged ? path.join(process.resourcesPath, 'voice', 'silero_vad.onnx') : path.join(__dirname, '..', '..', 'build', 'voice', 'silero_vad.onnx');
  const host = (!app.isPackaged && process.env.BAH_VOICE_HOST) || undefined;   // só nos testes: servidor local
  let saved: Saved = {};
  try { saved = JSON.parse(fs.readFileSync(saveFile, 'utf8')) || {}; } catch { /* primeira vez */ }
  let job: Job | null = null;
  let abort: AbortController | null = null;
  let running: Promise<void> | null = null;

  const save = (change: Partial<Saved>) => {
    saved = { ...saved, ...change };
    try { fs.mkdirSync(deps.dir, { recursive: true }); fs.writeFileSync(saveFile, JSON.stringify(saved)); } catch (e: any) { console.log('[Voice] could not save choice:', e?.code); }
  };
  // O motor é um programa nativo: sem versão pra este computador, a voz nem é oferecida.
  const engine = engineItem(process.platform, process.arch, host);
  const enginePath = engine ? path.join(deps.dir, engine.unpack!, ENGINE_FILE) : '';
  // No Mac ainda não: ninguém testou, e são 1 GB de download.
  const supported = () => (process.platform !== 'darwin' || process.env.BAH_VOICE_MAC === '1') && !!engine && fs.existsSync(vad);
  const roots = () => [...(saved.dirs || []), deps.dir];
  const found = () => findVoice(roots(), saved.kind);
  const files = (): EngineFiles | null => {
    const f = found();
    return supported() && isComplete(f) && fs.existsSync(enginePath) ? { ...f, vad, engine: enginePath } : null;
  };
  /** Tudo desta voz que mora na pasta do Bah: fica de fora a parte que a pessoa tem em outro lugar. */
  const missing = (kind: VoiceKind): VoiceItem[] => {
    const f = found(), away = (d?: string) => !!d && !d.startsWith(deps.dir);
    const rest = voiceItems(kind, host).filter(i => !away(/parakeet/.test(i.to) ? f.hear : f.speak));
    return engine ? [engine, ...rest] : rest;
  };
  const at = (i: VoiceItem) => path.join(deps.dir, i.to);
  const unpacked = (i: VoiceItem) => !!i.unpack && fs.existsSync(path.join(deps.dir, i.unpack, ENGINE_FILE));
  const sum = (kind: VoiceKind) => missing(kind).reduce((n, i) => n + i.bytes, 0);
  const view = () => ({ supported: supported(), installed: !!files(), hidden: !!saved.hidden, sizes: { light: sum('light'), full: sum('full') }, job });
  let last = 0;
  const tell = (now = false) => {
    if (!now && Date.now() - last < 250) return;
    last = Date.now();
    try { deps.getMainWindow()?.webContents.send('voice:event', { kind: 'setup', setup: view() }); } catch { /* janela fechando */ }
  };

  async function halt() { abort?.abort(); try { await running; } catch { /* já contado em job */ } }

  async function run(kind: VoiceKind) {
    await halt();
    const list = missing(kind), mine = new AbortController();
    abort = mine;
    const have = new Map(list.map(i => [i.to, unpacked(i) ? i.bytes : bytesOnDisk(at(i))]));
    const total = list.reduce((n, i) => n + i.bytes, 0);
    const count = () => [...have.values()].reduce((n, b) => n + b, 0);
    const me: Job = job = { kind, state: 'downloading', done: count(), total };
    save({ want: kind, hidden: false });
    tell(true);
    try {
      fs.mkdirSync(deps.dir, { recursive: true });
      const need = total - me.done + SPARE, disk = await fs.promises.statfs(deps.dir);
      if (disk.bavail * disk.bsize < need) { me.need = need - disk.bavail * disk.bsize; throw Object.assign(new Error('no space'), { code: 'ENOSPC' }); }
      for (const i of list) {
        if (unpacked(i)) continue;
        await fetchFile({
          url: i.url, to: at(i), bytes: i.bytes, sum: i.sum, signal: mine.signal,
          fetch: (url, init) => net.fetch(url, { ...init, credentials: 'omit' }) as unknown as Promise<Response>,
          onBytes: n => { have.set(i.to, n); me.done = count(); tell(); },
        });
        if (i.unpack) { await unpackTgz(at(i), path.join(deps.dir, i.unpack)); fs.unlinkSync(at(i)); }
        have.set(i.to, i.bytes);
      }
      if (mine.signal.aborted) return;
      job = null;
      save({ want: undefined, kind });
      console.log(`[Voice] ${kind} voice ready`);
    } catch (e: any) {
      if (mine.signal.aborted) return;   // pausou, cancelou ou trocou de voz: quem pediu já cuidou
      me.state = 'error';
      me.error = e?.code === 'ENOSPC' ? 'space' : e?.code ? 'disk' : /match/.test(String(e?.message)) ? 'damaged' : 'network';
      console.log('[Voice] download failed:', e?.message);
    }
    tell(true);
  }
  const start = (kind: VoiceKind) => { running = run(kind); return running; };

  const fromUi = (e: { sender: WebContents }) => e.sender === deps.getMainWindow()?.webContents;
  ipcMain.handle('voice:setup', (e) => (fromUi(e) ? view() : null));
  ipcMain.handle('voice:get', (e, kind: unknown) => { if (fromUi(e) && supported()) void start(kind === 'light' ? 'light' : 'full'); });
  ipcMain.handle('voice:pause', async (e) => {
    if (!fromUi(e) || job?.state !== 'downloading') return;
    job.state = 'paused'; save({ want: undefined });
    await halt(); tell(true);
  });
  ipcMain.handle('voice:cancel', async (e) => {
    if (!fromUi(e) || !job) return;
    const kind = job.kind;
    save({ want: undefined });
    await halt();
    job = null;
    // Só o que ficou pela metade e o que é desta voz: uma peça já pronta que outra voz usa continua valendo.
    const keep = files();
    for (const i of missing(kind)) {
      const f = at(i), dir = path.dirname(f);
      if (keep && (i.unpack || dir.startsWith(keep.hear) || dir.startsWith(keep.speak))) continue;
      if (i.unpack) { try { fs.rmSync(path.join(deps.dir, i.unpack), { recursive: true, force: true }); } catch { /* em uso */ } }
      for (const x of [f, `${f}.part`]) { try { fs.unlinkSync(x); } catch { /* não existe */ } }
    }
    tell(true);
  });
  ipcMain.handle('voice:hide', (e, on: boolean) => { if (fromUi(e)) { save({ hidden: on === true }); tell(true); } });
  // "Já tenho os arquivos": a pessoa aponta a pasta; servem os arquivos dentro dela, sem copiar nada.
  ipcMain.handle('voice:pick', async (e) => {
    const win = deps.getMainWindow();
    if (!fromUi(e) || !win) return { ok: false };
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return { ok: false };
    const f = findVoice([r.filePaths[0]], saved.kind);
    if (!f.hear && !f.speak) return { ok: false, error: 'not-found' };
    save({ dirs: [f.hear, f.speak].filter((d): d is string => !!d) });
    await halt(); job = null; save({ want: undefined });
    if (files()) { tell(true); return { ok: true }; }
    if (isComplete(f)) { void start(saved.kind || 'full'); return { ok: true }; }   // só falta o motor, que é pequeno
    tell(true);
    return { ok: false, error: 'partial' };
  });

  // Fechou o Bah no meio do download: continua, sem disputar com a abertura.
  if (saved.want && !files()) setTimeout(() => { if (saved.want && !job && supported()) void start(saved.want); }, 6000).unref?.();
  return { files, stop: () => abort?.abort() };
}
