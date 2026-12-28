// A página como uma pessoa a lê: títulos, textos, campos e botões numa lista só, na ordem da tela, com o que está em cada
// campo. Antes iam duas listas (controles e, à parte, texto) e a IA tinha de adivinhar qual preço era de qual botão.

/** Um pedaço da página: texto solto, título ou controle (pelo número do nó). `top` = janela ou aviso por cima do resto; `menu` = menus e rodapé; `frame` = dentro de um quadro embutido. */
export type FlowItem = { text?: string; heading?: boolean; node?: number | string; name?: string; top?: boolean; menu?: boolean; frame?: string };

export type ViewElement = {
  id: number; tag: string; text: string; role?: string; aria?: string; placeholder?: string; href?: string; value?: string; filled?: boolean;
  pressed?: boolean; checked?: boolean; options?: string[]; frame?: string; repeatNote?: number; backendNodeId?: number;
  frameNode?: { key: string; id: number };
};

const CONTROLS = new Set(['button', 'link', 'textbox', 'searchbox', 'combobox', 'listbox', 'option', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'checkbox', 'radio', 'slider', 'spinbutton', 'switch', 'tab', 'treeitem']);
// Dentro destes o texto é uma linha só; de um para o outro, não.
const BLOCKS = new Set(['paragraph', 'listitem', 'row', 'LabelText', 'article', 'section', 'region', 'form', 'list', 'table', 'main', 'navigation', 'banner', 'contentinfo', 'figure', 'blockquote', 'term', 'definition', 'DescriptionListTerm', 'DescriptionListDetail']);
const CLOSED = new Set(['Date', 'DateTime', 'InputTime', 'ColorWell']);
const MENU = new Set(['navigation', 'banner', 'contentinfo']);
const TOP = new Set(['dialog', 'alertdialog', 'alert', 'status']);
const clean = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim();
const fold = (s: string) => s.toLowerCase();

/** `lines` = o texto que está mesmo à vista (page-text.ts). O que a árvore da página tem e não está nele é invisível.
 *  `frame` = os nós são de um quadro embutido: de fora não dá para conferir o que está à vista, vale a árvore dele. */
export function pageFlow(nodes: any[], lines: string[], frame?: { key: string; label: string }): FlowItem[] {
  const byId = new Map<string, any>(nodes.map(n => [n.nodeId, n]));
  const seen = fold(lines.join('\n').replace(/[^\S\n]+/g, ' '));
  let cursor = 0;
  const visible = (t: string): boolean => {
    if (frame) return true;
    let at = seen.indexOf(t, cursor);
    if (at < 0 || at > cursor + 4000) { const any = seen.indexOf(t); at = any < 0 ? at : at < 0 ? any : at; }
    if (at < 0) return false;
    cursor = at;
    return true;
  };
  const body: FlowItem[] = [], over: FlowItem[] = [], menus: FlowItem[] = [];
  let out = body, text: string[] = [];
  const flush = () => { if (text.length) out.push({ text: text.join(' ') }); text = []; };
  const walk = (n: any, inside: string, depth: number): void => {
    if (!n || depth > 900) return;
    const role = String(n.role?.value ?? ''), name = clean(n.name?.value), kids: string[] = n.childIds || [];
    const down = (within: string) => { for (const k of kids) walk(byId.get(k), within, depth + 1); };
    if (n.ignored) return down(inside);
    if (role === 'StaticText') {
      const t = fold(name);
      if (t && !inside.includes(t) && visible(t)) text.push(name);
      return;
    }
    if (out === body && (TOP.has(role) || MENU.has(role))) {
      flush(); out = TOP.has(role) ? over : menus; down(inside); flush(); out = body;
      return;
    }
    if (role === 'heading' && name) {
      flush();
      if (visible(fold(name)) || kids.length) out.push({ text: name, heading: true });
      return down(fold(name));
    }
    const prop = (k: string) => n.properties?.find((p: any) => p.name === k)?.value?.value;
    const focusable = prop('focusable') === true && role !== 'RootWebArea' && (!!name || !!prop('editable'));
    if (n.backendDOMNodeId && (CONTROLS.has(role) || CLOSED.has(role) || focusable)) {
      flush();
      const last = out[out.length - 1];
      // O rótulo escrito ao lado do campo já é o nome dele; o título que é um link vira uma linha só.
      const label = !!last?.text && fold(last.text) === fold(name);
      const heading = label && last.heading;
      if (label) out.pop();
      out.push({ node: frame ? `${frame.key}:${n.backendDOMNodeId}` : n.backendDOMNodeId, name, heading });
      if (CLOSED.has(role) || kids.some(k => byId.get(k)?.role?.value === 'MenuListPopup')) return;
      down(`${inside} ${fold(name)} ${fold(clean(n.value?.value))}`);
      return flush();
    }
    if (!BLOCKS.has(role)) return down(inside);
    flush(); down(inside); flush();
  };
  walk(nodes.find(n => !n.parentId) ?? nodes[0], '', 0);
  flush();
  if (frame) return [...over, ...body, ...menus].map(i => ({ ...i, frame: frame.label }));
  // O que a árvore não trouxe (quadros do mesmo site, componentes): entra no fim, para nunca haver menos texto que na tela.
  const bare = (s: string) => fold(s).replace(/[^\p{L}\p{N}]/gu, '');
  const told = bare([...over, ...body, ...menus].map(i => i.text ?? i.name ?? '').join(''));
  const missing = lines.filter(l => !told.includes(bare(l).slice(0, 60)));
  return [...over.map(i => ({ ...i, top: true })), ...body, ...missing.map(text => ({ text })), ...menus.map(i => ({ ...i, menu: true }))];
}

const quote = (s: string, n: number) => `"${s.length > n ? s.slice(0, n - 1) + '…' : s}"`;

export function elementLine(e: ViewElement, isNew: boolean, heading = false): string {
  const label = clean(e.text || e.aria), parts = [`${heading ? '## ' : ''}${isNew ? '*' : ''}[${e.id}] ${e.role || e.tag}`];
  if (label) parts.push(quote(label, 90));
  if (e.value) parts.push(`= ${quote(e.value, 80)}`); else if (e.filled) parts.push('(has text)');
  if (e.checked !== undefined) parts.push(e.checked ? 'checked' : 'unchecked');
  if (e.pressed !== undefined) parts.push(e.pressed ? 'pressed' : 'not pressed');
  if (e.placeholder && clean(e.placeholder) !== label) parts.push(`placeholder ${quote(e.placeholder, 40)}`);
  if (e.options?.length) parts.push(`options: ${e.options.join(' | ')}`);
  if (e.frame) parts.push(`frame="${e.frame}"`);
  if (e.repeatNote) parts.push(`[+${e.repeatNote} more like this]`);
  return parts.join(' ');
}

/** A lista que a IA lê. `from` = a primeira linha de texto à vista quando a página está rolada.
 *  O que ficou acima continua na lista (o aviso de erro costuma estar lá); só sai se a página não couber. */
export function renderPage(flow: FlowItem[], elements: ViewElement[], o: { isNew: (e: ViewElement) => boolean; max: number; from?: string }): string {
  const byNode = new Map<number | string | undefined, ViewElement>(elements.filter(e => e.frameNode || e.backendNodeId != null).map(e => [e.frameNode ? `${e.frameNode.key}:${e.frameNode.id}` : e.backendNodeId, e]));
  const items = flow.filter(i => !i.top && !i.menu && i.frame == null), top = flow.filter(i => i.top);
  let here = 0;
  if (o.from) {
    const want = fold(clean(o.from)).slice(0, 60);
    const at = items.findIndex(i => { const t = fold(i.text ?? i.name ?? ''); return t.length > 2 && (t.startsWith(want) || want.startsWith(t)); });
    const first = items.findIndex(i => i.node != null && byNode.has(i.node));
    here = at < 0 ? 0 : first >= 0 && first < at ? first : at;
  }
  const size = (list: string[]) => list.reduce((n, l) => n + l.length + 1, 0);
  const fit = (list: string[], n: number) => { let s = 0, i = 0; while (i < list.length && (s += list[i].length + 1) <= n) i++; return i; };
  const used = new Set<number>();
  const lines = (list: FlowItem[]) => {
    const out: string[] = [];
    for (const i of list) {
      const e = i.node != null ? byNode.get(i.node) : undefined;
      if (e && !used.has(e.id)) { used.add(e.id); out.push(elementLine(e, o.isNew(e), i.heading)); continue; }
      const t = clean(i.text ?? i.name);
      if (!/[\p{L}\p{N}]/u.test(t) || (!i.text && out.length && out[out.length - 1].includes(t.slice(0, 60)))) continue;
      out.push(i.heading ? `## ${t}` : t.slice(0, 600));
    }
    return out;
  };
  const over = lines(top), above = lines(items.slice(0, here)), page = lines(items.slice(here)), menus = lines(flow.filter(i => i.menu));
  const frames = [...new Set(flow.map(i => i.frame).filter(f => f != null))].flatMap(f => {
    const inside = lines(flow.filter(i => i.frame === f)).map(l => l.replace(` frame="${f}"`, ''));
    const n = fit(inside, 3000);
    return inside.length ? [`--- embedded in the page (${f}) ---`, ...inside.slice(0, n), ...(n < inside.length ? [`… ${inside.length - n} more lines in it`] : [])] : [];
  });
  const rest = elements.filter(e => !used.has(e.id)).map(e => elementLine(e, o.isNew(e)));
  const menu = menus.slice(0, fit(menus, Math.max(1500, Math.min(4000, o.max - size(over) - size(rest) - size(frames) - size(above) - size(page)))));
  const room = Math.max(1500, o.max - size(over) - size(rest) - size(frames) - size(menu));
  const all = size(above) + size(page) <= room;
  let body = page;
  if (!all && fit(page, room) < page.length) {
    // Corta no meio: o começo e o fim (o botão Enviar costuma ser a última linha).
    const head = fit(page, room * 0.85), tail = fit([...page].reverse(), room * 0.15);
    body = [...page.slice(0, head), `… ${page.length - head - tail} lines not shown here (find_text or scroll to reach them)`, ...page.slice(page.length - tail)];
  }
  return [
    ...(over.length ? ['--- on top of the page ---', ...over, '--- the page ---'] : []),
    ...(above.length ? all ? [...above, '--- the user\'s screen starts here ---'] : [`… ${above.length} lines above (scroll up)`] : []),
    ...body,
    ...frames,
    ...(rest.length ? ['--- also on the page ---', ...rest] : []),
    ...(menu.length ? ['--- menus and footer ---', ...menu] : []),
    ...(menu.length < menus.length ? [`… ${menus.length - menu.length} more menu lines`] : []),
  ].join('\n');
}
