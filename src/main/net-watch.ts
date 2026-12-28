// Liga o acompanhamento de rede de uma aba só enquanto a IA trabalha nela; parado há 1 min, desliga sozinho.
import { ipcMain, webContents, type WebContents } from 'electron';
import { NetTracker } from '../shared/net-tracker';

const watching = new Map<number, { tracker: NetTracker; idle: ReturnType<typeof setTimeout>; stop: () => void }>();

async function watch(wc: WebContents, ensureDebugger: (wc: WebContents, id: number) => Promise<void>): Promise<NetTracker> {
  const id = wc.id;
  const rest = () => setTimeout(() => watching.get(id)?.stop(), 60_000);
  const had = watching.get(id);
  if (had) { clearTimeout(had.idle); had.idle = rest(); return had.tracker; }
  await ensureDebugger(wc, id);
  const tree = await wc.debugger.sendCommand('Page.getFrameTree') as any;
  const again = watching.get(id);
  if (again) return again.tracker;
  const tracker = new NetTracker(tree?.frameTree?.frame?.id);
  const onMessage = (_e: unknown, method: string, params: any, sessionId?: string) => { if (!sessionId) tracker.on(method, params, Date.now()); };
  const stop = () => {
    const w = watching.get(id);
    if (!w) return;
    watching.delete(id); clearTimeout(w.idle);
    if (wc.isDestroyed()) return;
    wc.debugger.off('message', onMessage); wc.debugger.off('detach', stop); wc.off('destroyed', stop);
    if (wc.debugger.isAttached()) wc.debugger.sendCommand('Network.disable').catch(() => {});
  };
  watching.set(id, { tracker, idle: rest(), stop });
  wc.debugger.on('message', onMessage);
  wc.debugger.on('detach', stop);
  wc.once('destroyed', stop);
  // Sem guardar o conteúdo das respostas: só interessa se chegaram.
  await wc.debugger.sendCommand('Network.enable', { maxTotalBufferSize: 100_000, maxResourceBufferSize: 10_000 });
  return tracker;
}

export function setupNetWatch(ensureDebugger: (wc: WebContents, id: number) => Promise<void>): void {
  ipcMain.handle('cdp:net', async (_e, wcId: number, since: number) => {
    const wc = webContents.fromId(wcId);
    if (!wc) return null;
    try { return (await watch(wc, ensureDebugger)).since(since, Date.now()); } catch { return null; }
  });
}
