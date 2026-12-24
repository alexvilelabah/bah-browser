// "Toca uma música do Tupac": o som sai de uma aba que ninguém vê, e a tela não muda. A pessoa navega,
// fecha abas, troca de site, e a música continua. O controle fica na barra de cima (MusicChip).
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { songTitle, type MusicOrder } from '../shared/music-request';

export interface Music { tabId: string; query: string; name: string; playing: boolean; finding: boolean }

interface Deps {
  tabs: Array<{ id: string; title: string }>;
  webviewRefs: MutableRefObject<Map<string, any>>;
  addHiddenTab: (url: string) => string;
  closeTab: (id: string) => void;
  /** Força o play: o player do YouTube monta com atraso. */
  play: (wv: any) => Promise<void>;
  onFail: (query: string) => void;
}

const api = () => (window as any).electronAPI;
// Ninguém vê o vídeo: a menor imagem gasta menos internet e menos placa de vídeo. O som é o mesmo.
const SMALL = `(function(n){var t=setInterval(function(){var p=document.getElementById('movie_player');if(p&&p.setPlaybackQualityRange){try{p.setPlaybackQualityRange('tiny','tiny')}catch(e){}}if(++n>8)clearInterval(t)},1500)})(0)`;
const FULL = `(function(){var p=document.getElementById('movie_player');if(p&&p.setPlaybackQualityRange)try{p.setPlaybackQualityRange('default','default')}catch(e){}})()`;

export function useMusic(deps: Deps) {
  const [music, setMusic] = useState<Music | null>(null);
  const now = useRef<Music | null>(null);
  const d = useRef(deps); d.current = deps;
  const heard = useRef<Set<string>>(new Set());   // "próxima" não repete
  const turn = useRef(0);

  const put = (m: Music | null) => { now.current = m; setMusic(m); };
  const view = () => (now.current ? d.current.webviewRefs.current.get(now.current.tabId) : null);

  const close = useCallback(() => {
    turn.current++;
    const m = now.current;
    put(null);
    if (m?.tabId) d.current.closeTab(m.tabId);
  }, []);

  /** wanted pode ser uma promessa (o nome ainda está sendo acertado); shown é o que aparece enquanto isso. */
  const start = useCallback(async (wanted: string | Promise<string>, again = false, shown = '') => {
    const mine = ++turn.current;
    const old = now.current;
    const first = typeof wanted === 'string' ? wanted : shown;
    put({ tabId: old?.tabId ?? '', query: first, name: old && again ? old.name : first, playing: false, finding: true });
    const query = await wanted;
    if (mine !== turn.current) return;
    const many = again || heard.current.size ? (await api()?.resolveManyVideos?.(query, 12))?.videos ?? [] : [];
    const hit = many.find((v: any) => !heard.current.has(v.url)) ?? await api()?.resolveVideo?.(query);
    if (mine !== turn.current) return;   // pediu outra, ou fechou, enquanto procurava
    if (!hit?.url) {
      if (old?.tabId) d.current.closeTab(old.tabId);
      put(null);
      d.current.onFail(query);
      return;
    }
    heard.current.add(hit.url);
    const tabId = d.current.addHiddenTab(hit.url);
    if (old?.tabId) d.current.closeTab(old.tabId);
    put({ tabId, query, name: songTitle(hit.title || query), playing: false, finding: false });
    for (let i = 0; i < 60 && mine === turn.current; i++) {
      const wv = d.current.webviewRefs.current.get(tabId);
      let ready = false;
      try { ready = !!wv && await wv.executeJavaScript(`!!document.querySelector('video')`, false); } catch {}   // ainda carregando
      if (ready) { void wv.executeJavaScript(SMALL, false).catch(() => {}); await d.current.play(wv); return; }
      await new Promise(r => setTimeout(r, 250));
    }
  }, []);

  const order = useCallback((o: MusicOrder) => {
    if (!now.current) return;
    if (o === 'close') return close();
    if (o === 'next') { void start(now.current.query, true); return; }
    const wv = view();
    if (o === 'pause') void wv?.executeJavaScript(`document.querySelectorAll('video').forEach(v=>v.pause())`, false).catch(() => {});
    else if (wv) void d.current.play(wv);
  }, [close, start]);

  /** Quer ver o clipe: a aba escondida vira uma aba normal. Devolve qual é. */
  const reveal = useCallback((): string | null => {
    const m = now.current;
    if (!m?.tabId) return null;
    void view()?.executeJavaScript(FULL, false).catch(() => {});
    turn.current++;
    put(null);
    return m.tabId;
  }, []);

  // Tocando ou parada: quem diz é a própria página (vale também para o anúncio e para o fim da música).
  const id = music?.tabId;
  useEffect(() => {
    if (!id) return;
    let wv: any = null, tries = 0;
    const set = (playing: boolean) => { if (now.current?.tabId === id && now.current.playing !== playing) put({ ...now.current, playing }); };
    const on = () => set(true), off = () => set(false);
    const wait = setInterval(() => {
      wv = d.current.webviewRefs.current.get(id);
      if (!wv) { if (++tries > 100) clearInterval(wait); return; }
      clearInterval(wait);
      wv.addEventListener('media-started-playing', on);
      wv.addEventListener('media-paused', off);
    }, 50);
    return () => { clearInterval(wait); wv?.removeEventListener('media-started-playing', on); wv?.removeEventListener('media-paused', off); };
  }, [id]);

  // O YouTube emenda a próxima sozinho: o nome acompanha. Aba fechada por fora: o controle some.
  const tab = id ? deps.tabs.find(t => t.id === id) : undefined;
  useEffect(() => {
    if (!id || !now.current) return;
    if (!tab) { const t = setTimeout(() => { if (now.current?.tabId === id && !d.current.tabs.some(x => x.id === id)) put(null); }, 500); return () => clearTimeout(t); }
    const name = / - YouTube$/.test(tab.title) ? songTitle(tab.title) : '';
    if (name && name !== now.current.name) put({ ...now.current, name });
  }, [id, tab?.title, !tab]);

  return { music, start, order, reveal, current: () => now.current };
}
