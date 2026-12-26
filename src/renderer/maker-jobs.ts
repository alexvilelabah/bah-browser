// "Faz um jogo": conduz a criação de uma página numa aba do Bah, com a IA que estiver conectada.
// A IA escreve em partes; cada parte pronta entra na página que já está aberta, sem recarregar. No fim o
// Bah experimenta a página, devolve os erros para a IA consertar e deixa a criação aberta.
import { applyParts, changeRequest, drawIdea, IDEAS, closePage, continueRequest, creationIdOf, creationUrl, cutStages, finishRequest, fixWish, isFinished, keepMissingParts, liveText, pageFromAnswer, partInProgress, partsRequest, withTitle, type Cut } from '../shared/maker';

export type MakerPhase = 'planning' | 'writing' | 'testing' | 'fixing' | 'ready' | 'stopped' | 'failed';
export interface MakerJob {
  id: string; tabId: string; keep: boolean;
  phase: MakerPhase; working: boolean;
  parts: string[]; current: string;    // as partes prontas e a que está sendo escrita
  raw: string; used: number; since: number; /* letras das rodadas anteriores deste pedido, e quando esta começou a escrever */                         // tudo o que a IA escreveu nesta rodada (planejamento e código)
  prefix: string;                      // o que já estava pronto quando esta rodada começou (a pessoa pediu algo no meio)
  code: string;                        // a página como está guardada
  round: number;                       // muda a cada rodada: o painel recomeça o código do zero
}
interface Live extends MakerJob {
  gone?: boolean;   // fecharam a aba
  request: string; asked: string[];    // o pedido original e o que a pessoa foi pedindo durante a construção
  wish: string;                        // pediu agora, no meio: a rodada é interrompida para atender
  reset: boolean; atLeast: number;     // a IA recomeçou a página: a prévia troca quando a nova alcançar a que está na tela
  streamId: string; stopped: boolean; next: string[]; head: string; shown: number; painted: number; painting: boolean; born: number;
}

export interface MakerDeps {
  webview: (tabId: string) => any;
  useLocal: () => boolean;
  say: (job: MakerJob, key: 'ready' | 'changed' | 'stopped' | 'noPage' | 'errors' | 'failed', detail?: string) => void;
}

const FINISH_ROUNDS = 2;   // pedidos do resto, quando a IA para antes do fim
const FIX_ROUNDS = 2;
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const api = () => (window as any).electronAPI;

// Página de espera: fundo de planta baixa com blocos acendendo, em poucos quadros (não pesa na placa de vídeo).
export const waitingPage = (title: string): string => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title.replace(/[<&]/g, '')}</title><style>
html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#1f1e1c linear-gradient(#ffffff0a 1px,transparent 1px) 0 0/100% 32px,#1f1e1c;background-image:linear-gradient(#ffffff0a 1px,transparent 1px),linear-gradient(90deg,#ffffff0a 1px,transparent 1px);background-size:32px 32px}
div{display:grid;grid-template-columns:repeat(4,28px);gap:6px}i{height:28px;border-radius:6px;background:#6fd3ad;opacity:.12;animation:b 2.4s steps(6) infinite}body.off i{animation:none}@keyframes b{40%{opacity:.9}80%{opacity:.12}}
</style></head><body><div>${Array.from({ length: 12 }, (_, i) => `<i style="animation-delay:${((i * 7) % 12) * 0.2}s"></i>`).join('')}</div></body></html>`;

// Rodam dentro da página da criação.
const setHead = (html: string) => `(h=>{const d=new DOMParser().parseFromString(h,'text/html'),r=document.documentElement;for(const a of d.documentElement.attributes)r.setAttribute(a.name,a.value);document.head.replaceWith(document.adoptNode(d.head));document.body.replaceWith(document.adoptNode(d.body));scrollTo(0,r.scrollHeight)})(${JSON.stringify(html)})`;
const addPart = (code: string) => `(c=>{const s=document.createElement('script');s.textContent=c;document.body.appendChild(s)})(${JSON.stringify(code)})`;
// Mexe um pouco, como uma pessoa mexeria: muito erro de jogo só aparece quando alguém anda e pula.
const TRY_IT = `(async()=>{const w=t=>new Promise(r=>setTimeout(r,t)),k=(t,key,code,n)=>{const e=new KeyboardEvent(t,{key,code,bubbles:true,cancelable:true});Object.defineProperty(e,'keyCode',{get:()=>n});(document.activeElement||document.body).dispatchEvent(e)};
await w(500);if(document.querySelector('canvas')){k('keydown','Enter','Enter',13);k('keyup','Enter','Enter',13);await w(150);k('keydown',' ','Space',32);await w(80);k('keyup',' ','Space',32);await w(300);k('keydown','ArrowRight','ArrowRight',39);await w(900);k('keydown',' ','Space',32);await w(150);k('keyup',' ','Space',32);await w(700);k('keyup','ArrowRight','ArrowRight',39)}await w(400);return window.__bahErr||[]})()`;

export class Maker {
  private jobs = new Map<string, Live>();
  private listeners = new Set<() => void>();
  private version = 0;
  private last: { id: string; keep: boolean } | null = null;
  constructor(private deps: () => MakerDeps) {}

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  snapshot = () => this.version;
  private changed(): void { this.version++; for (const fn of this.listeners) fn(); }

  get(id: string | null | undefined): MakerJob | undefined { return id ? this.jobs.get(id) : undefined; }
  /** A criação para "abre o jogo": a que está sendo feita, a última que ficou pronta ou, com o Bah recém-aberto, a última guardada. */
  async latest(keep: boolean): Promise<string | null> {
    const now = [...this.jobs.values()].reverse().find(j => j.working && j.keep === keep);
    if (now) return now.id;
    if (this.last?.keep === keep) return this.last.id;
    return keep ? await api()?.creationLatest?.() ?? null : null;
  }

  private fresh(id: string, tabId: string, keep: boolean, request: string): Live {
    return { id, tabId, keep, request, asked: [], wish: '', reset: false, atLeast: 0, phase: 'planning', working: false, parts: [], current: '', raw: '', used: 0, since: 0, prefix: '', code: '', round: 0, streamId: '', stopped: false, next: [], head: '', shown: 0, painted: 0, painting: false, born: Date.now() };
  }

  /** Alguma criação em andamento? (a voz descansa enquanto isso) */
  busy(): boolean { for (const j of this.jobs.values()) if (j.working) return true; return false; }

  /** Criação nova. A aba já está indo para creationUrl(id), com a página de espera. */
  async begin(id: string, tabId: string, request: string, keep: boolean): Promise<void> {
    const job = this.fresh(id, tabId, keep, request);
    this.jobs.set(id, job);
    this.changed();
    await this.run(job, request, true);
  }

  /** Mudança numa criação que já existe (também a de outro dia, lida do disco). false = não achei a página. */
  async change(id: string, tabId: string, wish: string, keep: boolean): Promise<'started' | 'midway' | 'queued' | 'missing'> {
    let job = this.jobs.get(id);
    if (job?.working) {
      // Ainda escrevendo: interrompe, e a IA segue do ponto em que estava já com o pedido. Testando ou consertando: em seguida.
      if (job.phase !== 'planning' && job.phase !== 'writing') { job.next.push(wish); return 'queued'; }
      job.wish = [job.wish, wish].filter(Boolean).join('\n');
      try { api()?.chatCancel?.(job.streamId); } catch {}
      return 'midway';
    }
    const code = job?.code || await api()?.creationRead?.(id);
    if (!code) return 'missing';
    if (!job) {
      job = this.fresh(id, tabId, keep, '');
      this.jobs.set(id, job);
    }
    job.tabId = tabId; job.code = code; job.stopped = false;
    void this.run(job, wish, false);
    return 'started';
  }

  stop(id: string): void {
    const job = this.jobs.get(id);
    if (!job?.working) return;
    job.stopped = true; job.next = [];
    try { api()?.chatCancel?.(job.streamId); } catch {}
  }

  /** Fecharam a aba: ninguém mais está esperando. */
  tabsAlive(ids: Set<string>): void {
    for (const job of this.jobs.values()) {
      if (ids.has(job.tabId) || Date.now() - job.born < 3000) continue;   // aba recém-criada: ainda não entrou na lista
      job.gone = true;
      this.stop(job.id);
      this.jobs.delete(job.id);
      if (job.keep) continue;
      void api()?.creationPut?.(job.id, '', false);   // aba anônima: fechou, some da memória
      if (this.last?.id === job.id) this.last = null;
    }
  }

  private async run(job: Live, request: string, fresh: boolean): Promise<void> {
    const { say } = this.deps();
    Object.assign(job, { working: true, request, asked: [], wish: '', raw: '', used: 0 });
    try {
      let page = await this.compose(job, fresh);
      if (job.wish) { job.next.push(job.wish); job.wish = ''; }   // o pedido chegou quando a página já tinha acabado
      let errors = await this.show(job, page);
      for (let i = 0; i < FIX_ROUNDS && errors.length && !job.stopped; i++) {
        const fixed = await this.edit(job, fixWish(errors), 'fixing').catch(e => { if (job.stopped) throw e; return null; });
        if (!fixed) break;
        const left = await this.show(job, fixed);
        if (left.length > errors.length) { await this.show(job, page); break; }   // piorou: fica a anterior
        page = fixed; errors = left;
      }
      job.phase = 'ready';
      if (errors.length) say(job, 'errors', errors[0]); else say(job, fresh ? 'ready' : 'changed');
    } catch (e: any) {
      const why = String(e?.message ?? e);
      // Parou ou falhou no meio: o que já rodava continua na aba.
      const so = fresh && !job.code ? liveText(job.prefix, job.raw).code : '';
      const cut = so ? cutStages(so) : null;
      if (cut?.end) { job.code = closePage(so); await api()?.creationPut?.(job.id, job.code, job.keep && !job.gone); }   // largada no meio: não vai para o disco
      if (!job.code) try { this.here(job)?.executeJavaScript(`document.body.classList.add('off')`); } catch {}
      job.phase = job.stopped ? 'stopped' : 'failed';
      if (job.stopped) say(job, 'stopped'); else say(job, why === 'NO_PAGE' ? 'noPage' : 'failed', why);
    }
    job.working = false; job.current = '';
    if (job.code && !job.gone) this.last = { id: job.id, keep: job.keep };
    this.changed();
    const wish = job.next.join('\n');
    job.next = [];
    if (wish && job.code && !job.stopped) await this.run(job, wish, false);
  }

  /** Escreve a página. Se a pessoa pede algo no meio, para e segue do mesmo ponto com o pedido junto. */
  private async compose(job: Live, fresh: boolean): Promise<string> {
    const wanted = () => `The person asks for this change: ${[job.request, ...job.asked].join('\n')}`;
    const idea = 1 + Math.floor(Math.random() * IDEAS);   // o mesmo número se a pessoa completar o pedido no começo
    let message = drawIdea(job.request, idea);
    let goOn = false;
    let half = '', more = 0;   // página que a IA largou no meio, e quantas vezes já pedi o resto
    for (;;) {
      try {
        if (!fresh) return await this.edit(job, wanted(), 'planning');
        const page = await this.write(job, message, half ? 'writing' : 'planning', true, goOn);
        const { code } = liveText(job.prefix, job.raw);
        const end = !isFinished(code) ? cutStages(code).end : 0;
        if (!end || job.stopped || job.wish || more >= FINISH_ROUNDS || (half && page.length <= half.length)) return page;
        more++; half = page; goOn = true;
        job.prefix = `${code.slice(0, end)}\n`;
        message = finishRequest([job.request, ...job.asked].join('\n'), job.prefix);
      } catch (e) {
        if (half && !job.wish && !job.stopped) return half;   // não deu para completar: fica o que já roda
        if (!job.wish || job.stopped) throw e;
        const wish = job.wish;
        job.wish = '';
        const { code } = liveText(job.prefix, job.raw);
        const end = fresh && code ? cutStages(code).end : 0;
        goOn = end > 0;
        if (goOn) {
          job.prefix = `${code.slice(0, end)}\n`;
          message = continueRequest([job.request, ...job.asked].join('\n'), job.prefix, wish);
          job.asked.push(wish);
        } else {
          job.asked.push(wish);
          message = drawIdea([job.request, ...job.asked].join('\n'), idea);
        }
      }
    }
  }

  /** Muda a página pronta: primeiro só as partes que mudam (rápido, e o resto não tem como estragar); se não deu, ela inteira. */
  private async edit(job: Live, wish: string, phase: MakerPhase): Promise<string> {
    const parts = partsRequest(job.code, wish);
    if (parts) try { return await this.write(job, parts, phase, false); } catch (e: any) {
      if (job.stopped || job.wish || e?.message !== 'NO_PAGE') throw e;
    }
    return this.write(job, changeRequest(job.code, wish), phase, false);
  }

  /** Uma rodada de escrita. live: mostra a página nascendo; senão a atual continua na tela até a nova ficar pronta. */
  private async write(job: Live, message: string, phase: MakerPhase, live: boolean, goOn = false): Promise<string> {
    if (job.stopped) throw new Error('STOPPED');
    const streamId = `mk_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    Object.assign(job, { streamId, used: job.used + job.raw.length, since: 0, raw: '', current: '', phase }, goOn ? {} : { prefix: '', parts: [], head: '', shown: 0, painted: 0, reset: false });
    job.round++;
    this.changed();
    const off = api()?.onChatDelta?.((d: { streamId: string; delta: string }) => { if (d.streamId === streamId) { job.since ||= Date.now(); job.raw += d.delta; } });
    const timer = setInterval(() => this.tick(job, live), 350);
    try {
      const r = await api()?.aiMake?.(message, this.deps().useLocal(), streamId);
      if (job.stopped) throw new Error('STOPPED');
      if (job.wish && (!r || r.error)) throw new Error('INTERRUPTED');
      if (!r || r.error) throw new Error(r?.error || 'no answer');
      if (!job.raw) job.raw = r.text || '';
      this.tick(job, false);
      const swapped = live ? null : applyParts(job.code, job.raw);
      if (swapped) { job.parts = cutStages(swapped).parts.map((p, i) => p.name || String(i + 1)); job.current = ''; job.used += job.raw.length; job.raw = ''; return swapped; }
      const page = pageFromAnswer(liveText(job.prefix, job.raw).code || String(r.text || ''));
      if (!page) throw new Error('NO_PAGE');
      return withTitle(closePage(live ? page : keepMissingParts(job.code, page)), job.request);
    } finally {
      clearInterval(timer);
      try { off?.(); } catch {}
    }
  }

  private tick(job: Live, live: boolean): void {
    const { code, whole } = liveText(job.prefix, job.raw);
    if (whole) Object.assign(job, { prefix: '', reset: true, atLeast: job.shown, shown: 0, head: '' });
    if (!code && !live) {   // troca de partes: não vem página, só as partes que mudam
      const current = partInProgress(job.raw.slice(job.raw.lastIndexOf('</think>') + 1));
      if (current && current !== job.current) { job.current = current; if (job.phase === 'planning') job.phase = 'writing'; this.changed(); }
      return;
    }
    if (!code || (job.prefix && code.length === job.prefix.length)) return;
    const cut = cutStages(code);
    const parts = cut.parts.map((p, i) => p.name || String(i + 1));
    const current = partInProgress(code);
    const phase: MakerPhase = job.phase === 'planning' ? 'writing' : job.phase;
    if (parts.length !== job.parts.length || current !== job.current || phase !== job.phase) {
      Object.assign(job, { parts, current, phase });
      this.changed();
    }
    if (live && !job.painting) {
      job.painting = true;
      void this.paint(job, code, cut).catch(() => {}).finally(() => { job.painting = false; });
    }
  }

  /** A aba ainda está nesta criação? (a pessoa pode ter ido para outro site nela) */
  private here(job: Live): any {
    const wv = this.deps().webview(job.tabId);
    try { return wv && creationIdOf(wv.getURL()) === job.id && !wv.isLoading() ? wv : null; } catch { return null; }
  }

  private async paint(job: Live, code: string, cut: Cut): Promise<void> {
    const wv = this.here(job);
    if (!wv || !cut.head) return;
    const now = Date.now();
    if (job.reset && cut.parts.length < Math.max(1, job.atLeast)) return;
    const more = cut.parts.length > job.shown;
    // Script no meio do HTML, ou a parte anterior quebrou (o jogo parou): somar a parte nova não basta, a página
    // recomeça com tudo o que já chegou (no máximo a cada 3 s).
    if (more && (job.reset || !cut.plain || /<script/i.test(cut.head) || (job.shown > 0 && await wv.executeJavaScript('(window.__bahErr||[]).length')))) {
      if (now - job.painted < 3000) return;
      job.shown = cut.parts.length; job.painted = now; job.head = cut.head; job.reset = false;
      await api()?.creationPut?.(job.id, code.slice(0, cut.end), false);
      wv.reload();
      return;
    }
    if (cut.head !== job.head && (cut.parts.length || now - job.painted > 900)) {
      await wv.executeJavaScript(setHead(cut.head));
      job.head = cut.head; job.painted = now;
    }
    while (job.shown < cut.parts.length && !job.stopped) await wv.executeJavaScript(addPart(cut.parts[job.shown++].code));
  }

  /** Guarda a página, abre do começo e experimenta. Devolve os erros que apareceram. */
  private async show(job: Live, page: string): Promise<string[]> {
    job.code = page;
    await api()?.creationPut?.(job.id, page, job.keep);
    const wv = this.here(job) || (await wait(1200), this.here(job));
    if (!wv) return [];
    job.phase = 'testing';
    this.changed();
    let errors: string[] = [];
    const muted = (() => { try { return wv.isAudioMuted(); } catch { return true; } })();
    try {
      if (!muted) wv.setAudioMuted(true);
      await this.load(wv, job.id);
      const got = await Promise.race([wv.executeJavaScript(TRY_IT), wait(9000).then(() => null)]);
      errors = Array.isArray(got) ? got.map(String) : [];
      await this.load(wv, job.id);   // recomeça limpo para a pessoa
    } catch { /* a pessoa saiu da página no meio */ }
    finally { if (!muted) try { wv.setAudioMuted(false); } catch {} }
    return errors;
  }

  private async load(wv: any, id: string): Promise<void> {
    if (creationIdOf(wv.getURL()) !== id) throw new Error('LEFT');
    await Promise.race([wv.loadURL(creationUrl(id)), wait(5000)]);
  }
}
