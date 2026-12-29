import React, { useEffect, useRef, useState } from 'react';
import type { Spoken } from '../voice-chat';
import { captionPages, captionTail, type CaptionWord } from '../../shared/captions';

export type WordsFrom = (show: (s: Spoken) => void) => () => void;

/** Uma frase na tela. `ends`: quando a última palavra já apareceu (daí ela começa a se desmanchar); sem ele, fica. */
interface Page { id: number; words: CaptionWord[]; ends?: number; leaving?: boolean }

const REST = 1100;      // a frase inteira fica um instante…
const MELT = 1500;      // …e se desmancha, uma palavra depois da outra
const FADE = 1100;      // cada palavra (wordOut, no CSS)
const LEAVE = 320;      // a próxima frase chegou: a velha sai depressa (pageOut, no CSS)…
const AFTER = 170;      // …e a nova espera ela sair do lugar

/** As palavras em volta do anel: em cima o que o Bah diz, na hora em que diz; embaixo o que a pessoa fala. */
export function useSpoken(from?: WordsFrom) {
  const [bah, setBah] = useState<Page[]>([]);
  const [me, setMe] = useState<Page[]>([]);
  useEffect(() => {
    let id = 0, turn = 0, liveId = 0;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (ms: number, f: () => void) => { const t = setTimeout(() => { timers.delete(t); f(); }, ms); timers.add(t); };
    type Put = typeof setBah;
    const leave = (put: Put) => {
      put(old => (old.some(p => !p.leaving) ? old.map(p => ({ ...p, leaving: true })) : old));
      later(LEAVE, () => put(old => (old.some(p => p.leaving) ? old.filter(p => !p.leaving) : old)));
    };
    const melt = (put: Put, page: number, ends: number) => later(ends + REST + MELT + FADE, () => put(old => old.filter(p => p.id !== page)));
    const off = from?.(s => {
      if (s.by === 'me') {
        const text = captionTail(s.text);
        if (!text) { liveId = 0; leave(setMe); return; }
        // Enquanto a pessoa fala, a mesma frase vai crescendo; pronta, ela pode se desmanchar.
        const page: Page = { id: liveId || ++id, words: text.split(' ').map(w => ({ text: w, at: 0 })), ends: s.live ? undefined : 0 };
        if (!liveId) { leave(setMe); liveId = page.id; }
        setMe(old => (old.some(p => p.id === page.id) ? old.map(p => (p.id === page.id ? page : p)) : [...old, page]));
        if (!s.live) { melt(setMe, page.id, 0); liveId = 0; }
        return;
      }
      const mine = ++turn;
      if (!s.text) { leave(setBah); return; }
      for (const words of captionPages(s.text, s.ms ?? 0)) later(words[0].at, () => {
        if (mine !== turn) return;
        const start = words[0].at, page: Page = { id: ++id, words: words.map(w => ({ ...w, at: w.at - start + AFTER })), ends: words[words.length - 1].at - start + AFTER + 300 };
        leave(setBah);
        setBah(old => [...old, page]);
        melt(setBah, page.id, page.ends!);
      });
    });
    return () => { timers.forEach(clearTimeout); off?.(); };
  }, [from]);
  return { bah, me };
}

const sizeOf = (letters: number) => (letters <= 34 ? 'large' : letters <= 64 ? '' : 'small');

export function VoiceWords({ by, pages }: { by: 'bah' | 'me'; pages: Page[] }) {
  return (
    <div className={`voice-words ${by}`} data-testid={`voice-words-${by}`} aria-hidden="true">
      {pages.map(p => (
        <p key={p.id} className={`${sizeOf(p.words.reduce((n, w) => n + w.text.length + 1, 0))}${p.leaving ? ' leaving' : ''}`}>
          {p.words.map((w, i) => (
            <React.Fragment key={i}>
              <span className={p.ends === undefined ? '' : 'melts'} style={{
                '--in': `${w.at}ms`, '--out': `${(p.ends ?? 0) + REST + (MELT * i) / p.words.length}ms`, '--drift': `${((i * 7) % 5 - 2) * 4}px`,
              } as React.CSSProperties}>{w.text}</span>{' '}
            </React.Fragment>
          ))}
        </p>
      ))}
    </div>
  );
}
