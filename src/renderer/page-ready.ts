// Quando a página terminou de responder? Em vez de pausas fixas: as respostas à ação chegaram, o que está na tela
// parou de mudar e não há aviso de "carregando" novo. Página rápida segue na hora; a lenta espera só o necessário.
import { readiness, type PageBeat } from '../shared/net-tracker';
import { inPage } from './page-probes';

/** Roda na página. `quiet` = há quanto tempo nada muda; `busy` = avisos de carregando à vista (só conta quando pedido). */
export function pageBeat(countBusy: boolean): PageBeat {
  const w = window as any, KEY = '__bahBeat';
  if (!w[KEY] || w[KEY].doc !== document) {
    const beat = { at: performance.now(), doc: document, notes: [] as string[] };
    Object.defineProperty(w, KEY, { value: beat, configurable: true, enumerable: false });
    // Avisos que aparecem e somem ("Reserva feita, código 318"): anotados aqui, senão a IA acha que o clique falhou e repete.
    const LIVE = '[role="status"],[role="alert"],[role="log"],[aria-live="polite"],[aria-live="assertive"],output,[class*="toast" i],[class*="snack" i],[class*="notif" i],[class*="flash" i],[class*="alert" i]';
    const fresh = new Set<Element>();
    let timer = 0;
    const floats = (e: Element) => { for (let p: Element | null = e, up = 0; p && p !== document.body && up < 4; p = p.parentElement, up++) if (getComputedStyle(p).position === 'fixed') return true; return false; };
    const note = () => {
      timer = 0;
      const list = Array.from(fresh); fresh.clear();
      for (const e of list) {
        const long = (e.textContent || '').length > 400;
        for (const n of long ? Array.from(e.querySelectorAll(LIVE)).slice(0, 5) : [e]) {
          if (!n.isConnected || (n.textContent || '').length > 400 || !(n as any).checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || !(n.closest(LIVE) || floats(n))) continue;
          const t = ((n as HTMLElement).innerText || '').split('\n').map(l => l.trim()).filter(Boolean).join(' / ');
          if (t.length > 3 && t.length <= 240 && !beat.notes.some(o => o.includes(t))) { beat.notes = beat.notes.filter(o => !t.includes(o)); beat.notes.push(t); if (beat.notes.length > 12) beat.notes.shift(); }
        }
      }
    };
    new MutationObserver(list => {
      let changed = false;
      for (const m of list.slice(0, 300)) {
        if (m.type === 'attributes' && m.oldValue === (m.target as Element).getAttribute(m.attributeName!)) continue;
        changed = true;
        if (fresh.size > 60) break;
        if (m.type === 'childList') for (const n of Array.from(m.addedNodes)) { const e = n.nodeType === 1 ? n as Element : n.parentElement; if (e) fresh.add(e); }
        else { const e = m.type === 'attributes' ? m.target as Element : m.target.parentElement; if (e) fresh.add(e); }
      }
      if (changed) beat.at = performance.now();
      if (fresh.size && !timer) timer = window.setTimeout(note, 200);
    }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'hidden', 'disabled', 'open', 'aria-expanded', 'aria-hidden', 'aria-busy', 'aria-disabled'] });
  }
  let busy = 0;
  if (countBusy) {
    const seen = (e: Element) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && (e as any).checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }); };
    for (const e of Array.from(document.querySelectorAll('[aria-busy="true"],[role="progressbar"]:not([aria-valuenow]),[class*="spinner" i],[class~="loading" i],[class~="loader" i],[class*="skeleton" i]')).slice(0, 200)) if (seen(e)) busy++;
    const words = /^(loading|checking|processing|searching|sending|saving|please wait|carregando|verificando|processando|buscando|enviando|salvando|aguarde|cargando|procesando|enviando|guardando|espere)\b.{0,30}(\.\.\.|…)$/i;
    const texts = document.createTreeWalker(document.body || document, NodeFilter.SHOW_TEXT);
    for (let n = texts.nextNode(), i = 0; n && i < 6000; n = texts.nextNode(), i++) {
      const t = (n.nodeValue || '').trim();
      if (t.length > 4 && t.length < 60 && words.test(t) && n.parentElement && seen(n.parentElement)) busy++;
    }
  }
  return { ready: document.readyState, quiet: performance.now() - w[KEY].at, busy };
}

type Tab = { executeJavaScript: (code: string, gesture?: boolean) => Promise<any>; getWebContentsId?: () => number };
const race = <T,>(p: Promise<T>, ms: number): Promise<T | null> => Promise.race([p.catch(() => null), new Promise<null>(r => setTimeout(() => r(null), ms))]);
export const beatOf = (wv: Tab, countBusy = false): Promise<PageBeat | null> => race(wv.executeJavaScript(inPage(pageBeat, countBusy), false), 1500);

/** Os avisos que a página mostrou desde a última pergunta, mesmo os que já sumiram. */
export const pageNotes = async (wv: Tab): Promise<string[]> => (await race(wv.executeJavaScript('(function(){var b=window.__bahBeat;if(!b||!b.notes)return [];var n=b.notes;b.notes=[];return n})()', false), 1500)) || [];

/** Espera a página responder ao que aconteceu em `since`. Devolve false se desistiu no limite. */
export async function untilReady(wv: Tab, since: number, o: { max: number; busyBefore?: number; cancelled?: () => boolean }): Promise<boolean> {
  const id = wv.getWebContentsId?.(), api = (window as any).electronAPI, start = Date.now();
  let mute = 0;
  while (Date.now() - start < o.max) {
    if (o.cancelled?.()) return false;
    const [beat, net] = await Promise.all([beatOf(wv), typeof id === 'number' ? race<any>(api?.netSince?.(id, since) ?? Promise.resolve(null), 1500) : null]);
    // Página que não responde (script desligado, travada): só a rede diz algo; não vale esperar até o limite.
    mute = beat ? 0 : mute + 1;
    if (mute >= 3 && !net?.pending && Date.now() - start > 1500) return false;
    const input = { beat, net, waited: Date.now() - start, busyBefore: o.busyBefore ?? 0 };
    if (readiness(input) === 'ready') {
      const full = await beatOf(wv, true);
      if (readiness({ ...input, beat: full, waited: Date.now() - start }) === 'ready') return true;
    }
    await new Promise(r => setTimeout(r, 80));
  }
  return false;
}
