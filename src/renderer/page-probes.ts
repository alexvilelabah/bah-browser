// Funções que rodam DENTRO da página (vão como texto pelo executeJavaScript): não podem usar nada de fora delas.

export const inPage = (fn: (...args: any[]) => unknown, ...args: unknown[]): string => `(${fn.toString()})(${args.map(a => JSON.stringify(a ?? null)).join(',')})`;

export type BareField = { x: number; y: number; name: string; value: string };

/** Campos da tela com o texto escrito ao lado deles: "Position (2 of 3)" = segunda caixinha da linha Position. */
export function readFieldNames(): BareField[] {
  const FIELDS = 'input,textarea,select';
  const seen = (e: Element) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight; };
  const fields = Array.from(document.querySelectorAll<HTMLInputElement>(FIELDS))
    .filter(e => e.type !== 'hidden' && e.type !== 'password' && seen(e)).slice(0, 300)
    .map(e => {
      const tick = e.type === 'checkbox' || e.type === 'radio';
      let name = '', row: Element | null = e;
      for (let up = 0; up < 4 && !name; up++) {
        row = row!.parentElement;
        if (!row || row === document.body || row.querySelectorAll(FIELDS).length > 8) break;
        const texts = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
        let before = '', after = '';
        for (let n = texts.nextNode(); n; n = texts.nextNode()) {
          const t = (n.nodeValue || '').replace(/\s+/g, ' ').trim();
          if (!t || n.parentElement!.closest('select,textarea,button,script,style') || !seen(n.parentElement!)) continue;
          if (e.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_PRECEDING) before = t; else after = after || t;
        }
        name = tick ? after || before : before || after;
      }
      const r = e.getBoundingClientRect(), v = String(e.value || '').trim();
      // O número que está no campo ajuda a IA a conferir o que fez. Dado de cartão ou código, nunca.
      const number = !tick && /^-?\d{1,6}([.,]\d{1,4})?\s*[°%a-z]{0,3}$/i.test(v) && !/^(cc-|one-time)/.test(e.autocomplete || '');
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), name: name.slice(0, 40), value: number ? v : '', row };
    }).filter(f => f.name);
  return fields.map(f => {
    const same = fields.filter(g => g.row === f.row && g.name === f.name);
    return { x: f.x, y: f.y, value: f.value, name: same.length > 1 ? `${f.name} (${same.indexOf(f) + 1} of ${same.length})` : f.name };
  });
}

export type TextTarget = { x: number; y: number; text: string; tag: string } | { negated: true; text: string } | { missing: true; menu: string[] };

/** Onde clicar para "clicar no texto X". Com o texto repetido na página, ganha o do menu que está aberto sob o mouse. */
export function findTextTarget(text: string, nth: number | null): TextTarget | null {
  const needle = String(text || '').toLowerCase().trim();
  if (!needle) return null;
  const NEG = ['não ', 'nao ', 'no ', 'un', 'dis', "don't ", 'do not ', 'desfazer ', 'remover ', 'cancelar '];
  const NEG_SCORE = 900;
  const label = (e: Element) => ((e as HTMLElement).innerText || e.textContent || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
  const score = (l: string) => { l = l.toLowerCase(); return !l.includes(needle) ? 999 : NEG.some(n => l.includes(n + needle)) ? NEG_SCORE : l === needle ? 0 : 5; };
  const hovered = Array.from(document.querySelectorAll('body :hover')).filter(h => h.clientWidth * h.clientHeight < innerWidth * innerHeight / 4);
  const inMenu = (e: Element) => hovered.some(h => h.contains(e)) || !!e.closest('[role=menu],[role=listbox],[role=dialog]');
  const sel = 'a,button,[role=button],[role=link],input,textarea,select,[contenteditable="true"],[role=textbox],[tabindex]:not([tabindex="-1"]),span,div,p';
  const els = Array.from(document.querySelectorAll(sel)).filter(e => {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && s.pointerEvents !== 'none' && r.top < innerHeight && r.bottom > 0;
  });
  const found = els.map(e => ({ e, l: label(e) })).filter(c => c.l.toLowerCase().includes(needle)).map(c => ({ ...c, s: score(c.l), m: inMenu(c.e) ? 0 : 1 }))
    .sort((a, b) => a.s - b.s || a.m - b.m || a.l.length - b.l.length);
  // nth conta LUGARES diferentes: o <div> e o <span> do mesmo botão são um só.
  const spots: { target: Element; l: string; s: number; x: number; y: number }[] = [];
  for (const c of found) {
    const target = c.e.closest('a,button,[role=button],[role=link]') || c.e, r = target.getBoundingClientRect();
    const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2);
    if (!spots.some(p => p.target.contains(target) || target.contains(p.target))) spots.push({ target, l: c.l, s: c.s, x, y });
    if (spots.length >= Math.max(1, nth || 1)) break;
  }
  const hit = spots[Math.max(1, nth || 1) - 1] || (nth ? undefined : spots[0]);
  if (!hit) {
    // Não existe: devolve o que há no menu aberto, para a IA escolher outra coisa em vez de adivinhar a posição.
    const menu = els.filter(e => inMenu(e) && !e.children.length).map(label).filter(Boolean);
    return { missing: true, menu: Array.from(new Set(menu)).slice(0, 50) };
  }
  if (hit.s >= NEG_SCORE) return { negated: true, text: hit.l.slice(0, 80) };
  return { x: hit.x, y: hit.y, text: label(hit.target).slice(0, 80), tag: hit.target.tagName };
}
