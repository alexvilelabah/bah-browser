// Funções que rodam DENTRO da página (vão como texto pelo executeJavaScript): não podem usar nada de fora delas.

export const inPage = (fn: (...args: any[]) => unknown, ...args: unknown[]): string => `(${fn.toString()})(${args.map(a => JSON.stringify(a ?? null)).join(',')})`;

import { setPageControl, type ControlResult } from '../shared/page-control';

export type BareField = { x: number; y: number; name: string; value: string; options?: string[] };

/** Campos da tela com o texto escrito ao lado deles: "Position (2 of 3)" = segunda caixinha da linha Position. */
export function readFieldNames(): BareField[] {
  const FIELDS = 'input,textarea,select,[contenteditable=""],[contenteditable="true"]';
  // O número que está no campo só vai para a IA em editor (página com área de desenho), para ela conferir o que fez.
  // Num site comum pode ser um código de segurança ou de verificação que a pessoa digitou.
  const editor = Array.from(document.querySelectorAll('canvas')).some(c => c.clientWidth * c.clientHeight > innerWidth * innerHeight / 4);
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
          if (!t || e.contains(n) || n.parentElement!.closest('select,textarea,button,script,style') || !seen(n.parentElement!)) continue;
          if (e.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_PRECEDING) before = t; else after = after || t;
        }
        name = tick ? after || before : before || after;
      }
      // Editor de texto sem nome: o começo do que está escrito nele diz qual é.
      if (!name && e.isContentEditable) name = `text: ${(e.innerText || '(empty)').replace(/\s+/g, ' ').trim()}`;
      const r = e.getBoundingClientRect(), v = String(e.value || '').trim();
      const number = editor && !tick && /^-?\d{1,6}([.,]\d{1,4})?\s*[°%a-z]{0,3}$/i.test(v) && !/^(cc-|one-time)/.test(e.autocomplete || '');
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), name: name.slice(0, 40), value: number ? v : '', row,
        options: e.tagName === 'SELECT' ? Array.from((e as unknown as HTMLSelectElement).options).slice(0, 15).map(o => `${o.selected ? '*' : ''}${o.text.replace(/\s+/g, ' ').trim().slice(0, 30)}`) : undefined };
    }).filter(f => f.name || f.options);
  return fields.map(f => {
    const same = fields.filter(g => g.row === f.row && g.name === f.name);
    return { x: f.x, y: f.y, value: f.value, options: f.options, name: same.length > 1 && f.name ? `${f.name} (${same.indexOf(f) + 1} of ${same.length})` : f.name };
  });
}

export type ClickSpot = { x: number; y: number; w: number; h: number; name: string };

/** Coisas de clicar que o site fez com <div> comum (cursor de mãozinha): não têm papel na árvore da página e a IA não as via. */
export function readClickSpots(): ClickSpot[] {
  const REAL = 'a[href],button,input,select,textarea,label,summary,[role=button],[role=link],[role=checkbox],[role=switch],[role=tab],[role=menuitem],[role=option],[role=combobox],[role=slider],[contenteditable=true]';
  const hand = (e: Element | null) => !!e && getComputedStyle(e).cursor === 'pointer';
  const out: ClickSpot[] = [];
  // A página e os quadros dela do mesmo site (os de outro site o navegador não deixa ler).
  const places = [{ doc: document, left: 0, top: 0 }];
  for (const f of Array.from(document.querySelectorAll('iframe')).slice(0, 8)) {
    try { const b = f.getBoundingClientRect(); if (f.contentDocument?.body && b.width > 40 && b.height > 40) places.push({ doc: f.contentDocument, left: b.left + f.clientLeft, top: b.top + f.clientTop }); } catch { /* outro site */ }
  }
  const all = places.flatMap(p => Array.from(p.doc.body.querySelectorAll<HTMLElement>('*')).slice(0, 4000).map(e => ({ e, p })));
  for (const { e, p: place } of all) {
    if (out.length >= 25) break;
    const b = e.getBoundingClientRect(), r = new DOMRect(b.x + place.left, b.y + place.top, b.width, b.height);
    if (r.width < 8 || r.height < 8 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth || r.width * r.height > innerWidth * innerHeight / 3) continue;
    if (!(hand(e) && !hand(e.parentElement)) && e.getAttribute('draggable') !== 'true' || e.closest(REAL) || e.querySelector(REAL)) continue;
    const clean = (s: string | null | undefined) => (s || '').replace(/\s+/g, ' ').trim();
    const img = e.querySelector('img[alt]');
    let name = clean(e.innerText) || clean(e.getAttribute('aria-label')) || clean(e.title) || clean(img?.getAttribute('alt'));
    // Sem texto (chavinha, ícone): o que está escrito logo antes dela na mesma linha.
    for (let p = e.parentElement, up = 0; !name && p && p !== place.doc.body && up < 3; p = p.parentElement, up++) {
      const texts = place.doc.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      for (let n = texts.nextNode(); n; n = texts.nextNode()) if (e.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_PRECEDING) name = clean(n.nodeValue) || name;
    }
    out.push({ x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: Math.round(r.width), h: Math.round(r.height), name: name.slice(0, 80) });
  }
  return out;
}

/** "Clicar no texto X" quando X é opção de uma lista suspensa: escolhe na lista. */
export const chooseInList = (text: string): string => `(function(t){
  var set=${setPageControl.toString()};
  var lists=[].filter.call(document.querySelectorAll('select'),function(s){var r=s.getBoundingClientRect();return r.width>0&&r.height>0&&!s.disabled});
  var here=document.activeElement;lists.sort(function(a,b){return (b===here)-(a===here)});
  for(var i=0;i<lists.length;i++){var r=set(lists[i],t);if(r.ok)return r}
  return null})(${JSON.stringify(text)})`;
export type { ControlResult };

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
  const sel = 'a,button,[role=button],[role=link],input,textarea,select,[contenteditable="true"],[role=textbox],[tabindex]:not([tabindex="-1"]),span,div,p,li,td,th,dt,dd,section,article';
  const els = Array.from(document.querySelectorAll(sel)).filter(e => {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && s.pointerEvents !== 'none' && r.top < innerHeight && r.bottom > 0;
  });
  const all = els.map(e => ({ e, l: label(e) })).filter(c => c.l.toLowerCase().includes(needle));
  // Caixas (linha de lista, célula, seção) só valem pelo texto escrito direto nelas: o meio de uma caixa grande é outra coisa.
  const own = (e: Element) => Array.from(e.childNodes).filter(n => n.nodeType === 3).map(n => n.nodeValue).join(' ').replace(/\s+/g, ' ').toLowerCase().includes(needle);
  const found = all.filter(c => !/^(LI|TD|TH|DT|DD|SECTION|ARTICLE)$/.test(c.e.tagName) || own(c.e)).map(c => ({ ...c, s: score(c.l), m: inMenu(c.e) ? 0 : 1 }))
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

/** Página pronta que tem mesmo poucos botões. Na dúvida (esqueleto cinza, rodinha, pouco texto num site feito por script) responde não. */
export function isPlainPage(): Promise<boolean> {
  const shown = (e: Element) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const busy = () => document.readyState !== 'complete'
    || Array.from(document.querySelectorAll('[aria-busy="true"],progress,[role="progressbar"],[class*="skeleton" i],[class*="spinner" i],[class*="loading" i],[class*="shimmer" i]')).some(shown);
  const text = (document.body?.innerText || '').trim().length;
  if (busy() || !text || (text < 200 && document.querySelector('script[src],script[type="module"]'))) return Promise.resolve(false);
  const size = () => document.getElementsByTagName('*').length;
  const before = size();
  return new Promise(done => setTimeout(() => done(!busy() && size() === before && (document.body?.innerText || '').trim().length === text), 400));
}

/** Procura um texto na página (também nos componentes fechados do site) e rola até ele. `loose` = as palavras soltas, no mesmo bloco. */
export function findOnPage(text: string, loose: boolean): string[] {
  const flat = (s: string | null | undefined) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const wanted = flat(text), words = wanted.split(' ').filter(w => w.length > 2);
  if (!wanted || (loose && words.length < 2)) return [];
  const match = (t: string) => loose ? words.every(w => t.includes(w)) : t.includes(wanted);
  const has = (e: Element) => match(flat(e.textContent));
  const kids = (e: Element) => [...Array.from(e.children), ...Array.from(e.shadowRoot?.children || [])];
  const shown = (e: Element) => e.getClientRects().length > 0 && (e as any).checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  const hits: Element[] = [];
  const dig = (e: Element): boolean => {
    let deeper = false;
    for (const k of kids(e)) {
      if (hits.length >= 40) return true;
      if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(k.tagName) || (!k.shadowRoot && !k.querySelector('*') && !has(k))) continue;
      if ((has(k) || k.shadowRoot) && dig(k)) deeper = true;
    }
    if (deeper) return true;
    if (e === document.body || !shown(e)) return false;
    // Só o que está escrito na tela: muita loja guarda a lista inteira de produtos no código da página.
    const t = flat((e as HTMLElement).innerText);
    if (!match(t) || (loose && t.length > 400)) return false;
    hits.push(e);
    return true;
  };
  dig(document.body);
  if (!hits.length) return [];
  // O preço costuma estar ao lado do nome, não dentro dele: conta o bloco em volta.
  const around = (e: Element) => {
    let box = e;
    for (let up = 0; up < 5 && box.parentElement && box.parentElement !== document.body; up++) {
      const t = (box.parentElement as HTMLElement).innerText || '';
      if (t.length > 500) break;
      box = box.parentElement;
      if (t.length > 160) break;
    }
    const t = ((box as HTMLElement).innerText || e.textContent || '').replace(/\s*\n\s*/g, ' / ').replace(/[ \t]+/g, ' ').trim();
    const at = Math.max(0, flat(t).indexOf(loose ? words[0] : wanted) - 200);
    return t.slice(at, at + 500);
  };
  const main = hits.filter(e => !e.closest('nav,header,footer,aside'));
  const best = main.length ? main : hits;
  best[0].scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
  return Array.from(new Set(best.map(around))).slice(0, 5);
}

export type PageMove = { tall: number; end: boolean; seen: string[] };

/** Rola a página, ou a lista que rola dentro dela, e diz até onde ela vai. `seen` = o que estava à vista antes. */
export function movePage(to: 'top' | 'end' | 'step' | 'stay'): PageMove {
  const page = document.scrollingElement || document.documentElement;
  let box: Element = page;
  if (page.scrollHeight <= innerHeight + 50) {
    const lists = Array.from(document.querySelectorAll('main,div,ul,section,table')).filter(e => e.clientHeight > 150 && e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY));
    box = lists.sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)[0] || page;
  }
  const view = box === page ? innerHeight : box.clientHeight;
  const seen: string[] = [];
  const texts = document.createTreeWalker(box === page ? document.body : box, NodeFilter.SHOW_TEXT);
  for (let n = texts.nextNode(), i = 0; n && i < 5000 && seen.length < 8; n = texts.nextNode(), i++) {
    const t = (n.nodeValue || '').trim(), r = t.length > 5 ? n.parentElement!.getBoundingClientRect() : null;
    if (r && r.height > 0 && r.top > innerHeight * 0.3 && r.bottom < innerHeight) seen.push(t);
  }
  if (to !== 'stay') box.scrollTo({ top: to === 'top' ? 0 : to === 'end' ? box.scrollHeight : box.scrollTop + view * 0.85, behavior: 'instant' as ScrollBehavior });
  return { tall: box.scrollHeight, end: box.scrollTop + view >= box.scrollHeight - 5, seen };
}

/** Quantos destes textos ainda existem na página. */
export function stillThere(texts: string[]): number {
  const all = document.body.innerText || '';
  return texts.filter(t => all.includes(t)).length;
}
