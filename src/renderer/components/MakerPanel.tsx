// A metade de baixo da aba enquanto a IA cria: o código passando. Em cima fica a própria página da criação.
// A barra entre as duas se arrasta: tudo para cima = só o código, tudo para baixo = só a página.
import React, { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { liveText } from '../../shared/maker';
import type { MakerJob, MakerPhase } from '../maker-jobs';

export const MAKER_BAR = 36;   // altura da barra: ela nunca some da tela enquanto o painel existe
const FLUSH_MS = 90;           // o código entra em blocos, ~11 vezes por segundo (não pesa e parece correr)
const MAX_LINES = 1200;

const TOKENS = /(\/\/.*$|<!--.*?-->|\/\*.*?\*\/)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|(<\/?[a-zA-Z][\w-]*|\/?>)|\b(const|let|var|function|return|if|else|for|while|do|new|class|of|in|break|continue|switch|case|default|true|false|null|this|=>|async|await|try|catch)\b|(#[0-9a-fA-F]{3,8}\b|\b\d+(?:\.\d+)?)/g;
const KINDS = ['', 'c', 's', 't', 'k', 'n'];

function lineEl(text: string, plan: boolean): HTMLDivElement {
  const el = document.createElement('div');
  if (plan) { el.className = 'mk-plan'; el.textContent = text || ' '; return el; }
  let at = 0;
  for (const m of text.slice(0, 400).matchAll(TOKENS)) {
    if (m.index! > at) el.append(text.slice(at, m.index));
    const span = document.createElement('span');
    span.className = `mk-${KINDS[m.slice(1).findIndex(g => g !== undefined) + 1]}`;
    span.textContent = m[0];
    el.append(span);
    at = m.index! + m[0].length;
  }
  el.append(text.slice(at) || (at ? '' : ' '));
  return el;
}

/** O código ao vivo, direto no DOM: por React seriam centenas de linhas redesenhadas a cada pedaço. */
function CodeView({ job, hold }: { job: MakerJob; hold: boolean }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const jobRef = useRef(job);
  jobRef.current = job;
  const holdRef = useRef(hold);   // a pessoa está falando: o código para na tela até ela terminar
  holdRef.current = hold;
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.textContent = '';
    let planDone = 0, codeDone = 0;
    let open: HTMLDivElement | null = null;   // a linha ainda incompleta
    const flush = () => {
      if (holdRef.current || box.clientHeight < 24) return;   // arrastaram tudo para baixo: ninguém está vendo o código
      const { raw } = jobRef.current;
      const live = liveText(jobRef.current.prefix, raw || jobRef.current.code);
      const { thinking } = live;
      // Num conserto não vem página, vêm só os trechos que mudam: mostra esses.
      const code = live.code || (/^[\s`]*(?:html)?\s*<(?:swap|script|style)/i.test(raw.slice(raw.lastIndexOf('</think>') < 0 ? 0 : raw.lastIndexOf('</think>') + 8)) ? raw.slice(raw.lastIndexOf('</think>') < 0 ? 0 : raw.lastIndexOf('</think>') + 8) : '');
      const follow = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
      const frag = document.createDocumentFragment();
      const feed = (text: string, from: number, plan: boolean): number => {
        const end = text.lastIndexOf('\n') + 1;
        if (end > from) for (const l of text.slice(from, end - 1).split('\n')) frag.append(lineEl(l, plan));
        return Math.max(from, end);
      };
      open?.remove(); open = null;
      planDone = feed(thinking, planDone, true);
      if (code) codeDone = feed(code, codeDone, false);
      const tail = code ? code.slice(codeDone) : thinking.slice(planDone);
      if (tail) { open = lineEl(tail, !code); frag.append(open); }
      box.append(frag);
      while (box.childElementCount > MAX_LINES) box.firstElementChild!.remove();
      if (follow) box.scrollTop = box.scrollHeight;
    };
    flush();
    box.scrollTop = box.scrollHeight;
    if (!job.working) return;
    const timer = setInterval(flush, FLUSH_MS);
    return () => { clearInterval(timer); flush(); };
  }, [job.id, job.round, job.working]);
  return <div ref={boxRef} className="mk-code" />;
}

/** Quantos tokens este pedido já usou, e a velocidade agora. Pelas letras que chegam (como no resto do Bah), então vale para qualquer IA. */
function TokenCount({ job }: { job: MakerJob }) {
  const [, again] = useState(0);
  useEffect(() => {
    if (!job.working) return;
    const timer = setInterval(() => again(n => n + 1), 700);
    return () => clearInterval(timer);
  }, [job.id, job.working]);
  const tokens = Math.round((job.used + job.raw.length) / 3.5);
  if (!tokens) return null;
  const secs = job.since ? (Date.now() - job.since) / 1000 : 0;
  const speed = job.working && secs > 1 ? Math.round(job.raw.length / 3.5 / secs) : 0;
  return <span className="mk-tokens">~{tokens.toLocaleString()} tok{speed > 0 && ` · ${speed} tok/s`}</span>;
}

const PHASE: Record<MakerPhase, string> = { planning: 'make.planning', writing: 'make.writing', testing: 'make.testing', fixing: 'make.fixing', ready: 'make.phaseReady', stopped: 'make.phaseStopped', failed: 'make.phaseStopped' };

export default function MakerPanel({ job, split, paused, listening, onSplit, onStop, onPause, onRestart, onSave, onClose }: {
  job: MakerJob;
  split: number;                       // quanto da área é da página, de 0 a 100
  onSplit: (pct: number) => void;
  paused: boolean; listening: boolean;   // a página pausada; a pessoa falando no meio da construção
  onStop: () => void; onPause: () => void; onRestart: () => void; onSave: () => void; onClose: () => void;
}) {
  const [dragging, setDragging] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);

  const startDrag = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    const area = barRef.current?.closest('.webview-area') as HTMLElement | null;
    if (!area) return;
    e.preventDefault();
    const bar = e.currentTarget as HTMLElement;
    const grab = e.clientY - bar.getBoundingClientRect().top;
    const box = area.getBoundingClientRect();
    bar.setPointerCapture(e.pointerId);
    setDragging(true);
    let frame = 0, y = e.clientY;
    const move = (ev: PointerEvent) => {
      y = ev.clientY;
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        const pct = ((y - grab - box.top) / Math.max(1, box.height - MAKER_BAR)) * 100;
        onSplit(pct < 4 ? 0 : pct > 96 ? 100 : pct);   // perto da ponta, encosta
      });
    };
    const end = () => { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', end); bar.removeEventListener('pointercancel', end); setDragging(false); };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    const step = e.key === 'ArrowUp' ? -5 : e.key === 'ArrowDown' ? 5 : 0;
    if (step) { e.preventDefault(); onSplit(Math.min(100, Math.max(0, split + step))); }
  };
  // Enquanto arrasta, a página não pode engolir o mouse (webview come os eventos em cima dela).
  useEffect(() => {
    const area = barRef.current?.closest('.webview-area');
    area?.classList.toggle('mk-dragging', dragging);
    return () => { area?.classList.remove('mk-dragging'); };
  }, [dragging]);

  return (
    <div className="mk-panel" style={{ top: `calc((100% - ${MAKER_BAR}px) * ${split / 100})` }}>
      <div ref={barRef} className={`mk-bar${job.working ? ' working' : ''}`} role="separator" aria-orientation="horizontal" aria-valuenow={Math.round(split)} tabIndex={0}
        title={t('make.drag')} onPointerDown={startDrag} onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest('button')) onSplit(50); }} onKeyDown={onKey}>
        <span className="mk-grip" aria-hidden="true" />
        <span className="mk-phase">{t(listening && job.working ? 'make.listening' : paused && !job.working ? 'make.phasePaused' : PHASE[job.phase])}</span>
        <TokenCount job={job} />
        <span className="mk-parts">
          {job.parts.map((p, i) => <span key={i} className="mk-part done">✓ {p}</span>)}
          {job.working && job.current && <span className="mk-part">{job.current}…</span>}
        </span>
        {job.working
          ? <button onClick={onStop}>{t('make.stop')}</button>
          : <>
              <button onClick={() => onSplit(split >= 90 ? 50 : 100)}>{t(split >= 90 ? 'make.showCode' : 'make.hideCode')}</button>
              <button onClick={onPause}>{t(paused ? 'make.resume' : 'make.pause')}</button>
              <button onClick={onRestart}>{t('make.restart')}</button>
              <button onClick={onSave}>{t('make.save')}</button>
              <button className="mk-x" onClick={onClose} title={t('make.close')} aria-label={t('make.close')}>✕</button>
            </>}
      </div>
      <CodeView job={job} hold={listening} />
    </div>
  );
}
