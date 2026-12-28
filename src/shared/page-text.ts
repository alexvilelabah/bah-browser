// O que a IA lê da página: só o texto que a pessoa enxerga (nada transparente ou escondido), janelas e avisos
// primeiro, depois o conteúdo, e por último menus e rodapés. Devolve linhas, para saber o que apareceu após um clique.
export const PAGE_TEXT = `(() => {
  const groups = [[], [], []], ends = performance.now() + 120, rank = new Map(), shown = new Map(), block = new Map();
  const SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TEXTAREA|SELECT|OPTION|TITLE)$/;
  const rankOf = e => {
    if (e.closest('dialog[open],[role=dialog],[role=alertdialog],[role=alert],[aria-modal=true]')) return 0;
    if (e.closest('main,article,[role=main]')) return 1;
    return e.closest('nav,header,footer,aside,[role=navigation],[role=banner],[role=contentinfo]') ? 2 : 1;
  };
  const blockOf = e => { let b = e; while (b.parentElement && /^(inline|contents)$/.test(getComputedStyle(b).display)) b = b.parentElement; return b; };
  const visible = e => { let b = e; while (b.parentElement && getComputedStyle(b).display === 'contents') b = b.parentElement; return b.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }); };
  let last = null, size = 0;
  const walk = root => {
    const w = document.createTreeWalker(root, 5);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (size > 60000 || performance.now() > ends) return;
      if (n.nodeType === 1) {
        if (n.shadowRoot) walk(n.shadowRoot);
        if (n.tagName === 'IFRAME') { let d = null; try { d = n.contentDocument; } catch {} if (d && d.body && visible(n)) walk(d.body); }
        continue;
      }
      const t = n.data.replace(/\\s+/g, ' '), e = n.parentElement;
      if (!t.trim() || !e || SKIP.test(e.tagName)) continue;
      if (!shown.has(e)) { shown.set(e, visible(e)); block.set(e, blockOf(e)); }
      if (!shown.get(e)) continue;
      const b = block.get(e);
      if (!rank.has(b)) rank.set(b, rankOf(b));
      const g = groups[rank.get(b)];
      if (last === b && g.length) g[g.length - 1] += t; else g.push(t);
      last = b; size += t.length;
    }
  };
  if (document.body) walk(document.body);
  return groups.flat().map(s => s.trim()).filter(Boolean);
})()`;

/** Linhas que existem agora e não existiam antes (repetidas contam: a segunda "Adicionado" também é nova). */
export function newLines(before: string[], after: string[]): string[] {
  const left = new Map<string, number>();
  for (const l of before) left.set(l, (left.get(l) || 0) + 1);
  return after.filter(l => { const n = left.get(l) || 0; if (n) left.set(l, n - 1); return !n; });
}

/** O estado dos controles numa frase só, para notar uma caixa marcada ou um botão que surgiu. */
export function controlsKey(els: Array<{ role?: string; tag?: string; text?: string; aria?: string; value?: string; pressed?: boolean; checked?: boolean; options?: string[] }>): string {
  return els.map(e => [e.role || e.tag, e.text, e.aria, e.value, e.pressed, e.checked, e.options?.join('/')].join('~')).join('|');
}

/** O que contar à IA sobre a última ação. "movedOnly": a imagem mudou, mas pode ser só animação ou foco. */
export function actionOutcome(o: { newPage: string | false; added: string[]; controls: boolean; moved: boolean }): string {
  if (o.newPage) return `a new page opened: ${o.newPage}`;
  if (o.added.length) return `new text on the page: "${o.added.join(' / ').slice(0, 300)}"`;
  if (o.controls) return 'controls on the page changed, no new text';
  if (o.moved) return 'the picture changed a little, but no text or control changed: it may have done nothing';
  return 'page did not change';
}
