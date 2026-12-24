// O que a IA cria a pedido da pessoa (jogo, site, calculadora) abre em bah-app://<id>/.
// Endereço próprio, e não file://: a página roda separada de tudo. Não enxerga logins nem outros sites,
// não lê arquivos do computador e não fala com a internet (a CSP abaixo). O que ela guarda é só dela.
import { app, BrowserWindow, dialog, ipcMain, protocol } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { CREATION_ID, CREATION_SCHEME, creationFileName } from '../shared/maker';

const KEEP = 60;                    // criações guardadas em disco; as mais antigas saem
const MAX_CHARS = 5_000_000;
const inMemory = new Map<string, string>();   // a desta sessão, e a única cópia quando a aba é anônima

const CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; worker-src blob:; form-action 'none'; base-uri 'none'";
// Duas coisas que o Bah põe só na cópia servida, nunca no código guardado: anota os erros da página (a IA
// conserta) e sabe pausá-la. Pausar segura os quadros e os intervalos e para o relógio que o jogo lê, senão
// na volta ele daria um pulo do tamanho da pausa. Quem pausa: a pessoa ('u') ou a vez de ela falar ('v').
const PROBE = `<script>window.__bahErr=[];(function(){var a=function(m,l){m=String(m||'').slice(0,300);var k=m+(l?' (line '+l+')':'');if(m&&window.__bahErr.length<6&&window.__bahErr.indexOf(k)<0)window.__bahErr.push(k)};addEventListener('error',function(e){a(e.message,e.lineno)});addEventListener('unhandledrejection',function(e){a(e.reason&&e.reason.message||e.reason)})
var W={},P=false,Q=[],at=0,lost=0,raf=requestAnimationFrame.bind(window),iv=setInterval.bind(window),now=performance.now.bind(performance);
performance.now=function(){return(P?at:now())-lost};
window.requestAnimationFrame=function(f){return raf(function(t){P?Q.push(f):f(t-lost)})};
window.setInterval=function(f,ms){var x=[].slice.call(arguments,2);return typeof f==='function'?iv(function(){if(!P)f.apply(window,x)},ms):iv(f,ms)};
window.__bahPause=function(on,who){W[who||'u']=!!on;var p=!!(W.u||W.v);if(p!==P){P=p;document.documentElement.style.filter=p?'brightness(.6) saturate(.6)':'';if(p)at=now();else{lost+=now()-at;var q=Q;Q=[];q.forEach(function(f){requestAnimationFrame(f)})}}return!!W.u}})()</script>`;

const dir = () => path.join(app.getPath('userData'), 'creations');
const fileOf = (id: string) => path.join(dir(), `${id}.html`);

/** Antes do 'ready': endereço com origem própria (assim cada criação tem o canto dela). */
export function registerCreationScheme(): void {
  protocol.registerSchemesAsPrivileged([{ scheme: CREATION_SCHEME, privileges: { standard: true, secure: true } }]);
}

function read(id: string): string | null {
  const live = inMemory.get(id);
  if (live !== undefined) return live;
  try { return fs.readFileSync(fileOf(id), 'utf8'); } catch { return null; }
}

function put(id: string, html: string, opts: { keep: boolean }): boolean {
  if (!CREATION_ID.test(id) || typeof html !== 'string' || html.length > MAX_CHARS) return false;
  inMemory.set(id, html);
  if (!opts.keep) return true;
  try {
    fs.mkdirSync(dir(), { recursive: true });
    fs.writeFileSync(fileOf(id), html, 'utf8');
    fs.readdirSync(dir()).map(f => ({ f, t: fs.statSync(path.join(dir(), f)).mtimeMs })).sort((a, b) => b.t - a.t).slice(KEEP)
      .forEach(x => { try { fs.unlinkSync(path.join(dir(), x.f)); } catch {} });
  } catch (e) { console.warn('[creations] could not save:', e); }
  return true;
}

/** A última guardada em disco, de hoje ou de outro dia: "abre o jogo" funciona também depois de reabrir o Bah. */
function newest(): string | null {
  try {
    return fs.readdirSync(dir()).filter(f => f.endsWith('.html') && CREATION_ID.test(f.slice(0, -5)))
      .map(f => ({ id: f.slice(0, -5), t: fs.statSync(path.join(dir(), f)).mtimeMs })).sort((a, b) => b.t - a.t)[0]?.id ?? null;
  } catch { return null; }
}

export function setupCreations(sessions: Electron.Session[], getWindow: () => BrowserWindow | null): void {
  const serve = (req: Request): Response => {
    const id = new URL(req.url).hostname;
    const html = CREATION_ID.test(id) ? read(id) : null;
    if (html === null) return new Response('Not found', { status: 404 });
    // Depois do doctype: antes dele a página cairia no modo antigo dos navegadores.
    const page = /^\s*<!doctype[^>]*>/i.test(html) ? html.replace(/^\s*<!doctype[^>]*>/i, m => m + PROBE) : PROBE + html;
    return new Response(page, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': CSP, 'cache-control': 'no-store' } });
  };
  for (const ses of sessions) ses.protocol.handle(CREATION_SCHEME, serve);

  ipcMain.handle('creation:put', (_e, id: string, html: string, keep: boolean) => put(id, html, { keep: keep === true }));
  ipcMain.handle('creation:read', (_e, id: string) => (CREATION_ID.test(id) ? read(id) : null));
  ipcMain.handle('creation:latest', () => newest());
  ipcMain.handle('creation:save', async (_e, id: string, title: string) => {
    const html = CREATION_ID.test(id) ? read(id) : null;
    const win = getWindow();
    if (html === null || !win) return { ok: false };
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), creationFileName(title)), filters: [{ name: 'HTML', extensions: ['html'] }] });
    if (r.canceled || !r.filePath) return { ok: false, canceled: true };
    try { fs.writeFileSync(r.filePath, html, 'utf8'); return { ok: true, file: r.filePath }; } catch (e: any) { return { ok: false, error: String(e?.message ?? e) }; }
  });
}
