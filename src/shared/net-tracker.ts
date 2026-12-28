// O que a página ainda está esperando da internet. A IA só olha a página depois que as respostas à ação dela chegaram.
const WAIT_FOR = new Set(['Document', 'Script', 'Stylesheet', 'XHR', 'Fetch']);
/** Medição de audiência e anúncio: não muda o que a pessoa vê. */
const NOISE = /(^|\.)(google-analytics|googletagmanager|doubleclick|googlesyndication|googleadservices|scorecardresearch|hotjar|clarity|segment|amplitude|mixpanel|sentry|newrelic|nr-data|datadoghq|chartbeat|parsely|criteo|taboola|outbrain|quantserve|adsrvr|amazon-adsystem|cloudflareinsights)\.[a-z.]+$/i;

export class NetTracker {
  private open = new Map<string, { at: number; doc: boolean }>();
  private last = 0;
  private mainFrame: string;
  constructor(mainFrame = '') { this.mainFrame = mainFrame; }

  on(method: string, p: any, now: number): void {
    if (method === 'Network.requestWillBeSent') {
      if (!WAIT_FOR.has(p?.type)) return;
      let host = '';
      try { host = new URL(p.request?.url).hostname; } catch { return; }
      if (NOISE.test(host)) return;
      // Página nova na aba: o que a anterior esperava morreu com ela.
      const doc = p.type === 'Document' && p.frameId === this.mainFrame;
      if (doc) this.open.clear();
      this.open.set(p.requestId, { at: now, doc });
    } else if (method === 'Network.loadingFinished' || method === 'Network.loadingFailed') {
      if (this.open.delete(p?.requestId)) this.last = now;
    }
  }

  /** Pedidos feitos depois de `since` e ainda sem resposta. Os de antes (conversa aberta com o servidor) não contam. */
  since(since: number, now: number): { pending: number; quiet: number } {
    let pending = 0;
    for (const r of this.open.values()) if (r.at >= since && (r.doc || now - r.at < 6000)) pending++;
    return { pending, quiet: now - Math.max(this.last, since) };
  }
}

/** O pulso da página: há quanto tempo nada muda e quantos avisos de "carregando" estão à vista. */
export type PageBeat = { ready: string; quiet: number; busy: number };
/** `waited` = ms desde o fim da ação. */
export type ReadyInput = { beat: PageBeat | null; net: { pending: number; quiet: number } | null; waited: number; busyBefore: number };

export function readiness(i: ReadyInput): 'ready' | 'wait' {
  if (!i.beat || i.beat.ready === 'loading' || i.waited < 240) return 'wait';
  if (i.net?.pending) return 'wait';
  if (i.net && i.net.quiet < 120) return 'wait';
  // Relógio, placar e anúncio mexem para sempre: com a rede parada, 1,2 s bastam.
  if (i.beat.quiet < 220 && i.waited < 1200) return 'wait';
  if (i.beat.busy > i.busyBefore && i.waited < 4000) return 'wait';
  return 'ready';
}
