import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elementLine, pageFlow, renderPage } from '../../src/shared/page-view.ts';

let id = 0;
type N = { nodeId: string; parentId?: string; childIds: string[]; [k: string]: unknown };
const tree = (role: string, name = '', kids: any[] = [], extra: any = {}): any => ({ role, name, kids, extra });
const flat = (t: any, parentId?: string, out: N[] = []): N[] => {
  const n: N = { nodeId: String(++id), parentId, childIds: [], role: { value: t.role }, name: { value: t.name }, backendDOMNodeId: id, ...t.extra };
  out.push(n);
  for (const k of t.kids) { const at = out.length; flat(k, n.nodeId, out); n.childIds.push(out[at].nodeId); }
  return out;
};
const text = (s: string) => tree('StaticText', s);
const draw = (t: any, lines: string[], o: any = {}) => {
  const nodes = flat(t), flow = pageFlow(nodes, lines);
  const els = nodes.filter(n => /button|link|textbox/.test((n.role as any).value)).map((n, i) => ({ id: i, tag: 'x', role: (n.role as any).value, text: (n.name as any).value, backendNodeId: n.backendDOMNodeId as number }));
  return renderPage(flow, els, { isNew: () => false, max: 14000, ...o }).split('\n');
};

test('text and controls come in reading order, so each price sits beside its button', () => {
  assert.deepEqual(draw(tree('RootWebArea', 'Shop', [tree('main', '', [
    tree('heading', 'Lamp', [text('Lamp')]), tree('paragraph', '', [text('$42')]), tree('button', 'Add', [text('Add')]),
    tree('heading', 'Chair', [text('Chair')]), tree('paragraph', '', [text('$90')]), tree('button', 'Add', [text('Add')])])]), ['Lamp', '$42', 'Add', 'Chair', '$90', 'Add']),
  ['## Lamp', '$42', '[0] button "Add"', '## Chair', '$90', '[1] button "Add"']);
});
test('invisible text is left out, a dialog comes first, menus come last', () => {
  assert.deepEqual(draw(tree('RootWebArea', '', [
    tree('navigation', '', [tree('link', 'Home', [text('Home')])]), tree('paragraph', '', [text('Hello')]), tree('paragraph', '', [text('Sent successfully')]),
    tree('dialog', 'Cookies', [text('We use cookies'), tree('button', 'OK', [text('OK')])])]), ['We use cookies', 'OK', 'Hello', 'Home']),
  ['--- on top of the page ---', 'We use cookies', '[1] button "OK"', '--- the page ---', 'Hello', '--- menus and footer ---', '[0] link "Home"']);
});
test('a field is not preceded by its own label, and a title that is a link is one line', () => {
  assert.deepEqual(draw(tree('RootWebArea', '', [
    tree('LabelText', '', [text('City'), tree('textbox', 'City')]), tree('heading', 'News', [tree('link', 'News', [text('News')])])]), ['City', 'News']),
  ['[0] textbox "City"', '## [1] link "News"']);
});
test('screen text the tree does not have is still told', () => {
  assert.ok(draw(tree('RootWebArea', '', [tree('paragraph', '', [text('Hello')])]), ['Hello', 'Inside a frame']).includes('Inside a frame'));
});
test('a long page keeps its beginning and end; a scrolled one starts at what is on screen', () => {
  const lines = Array.from({ length: 400 }, (_, i) => `Paragraph number ${i} of the page`);
  const page = tree('RootWebArea', '', lines.map(l => tree('paragraph', '', [text(l)])));
  const cut = draw(page, lines, { max: 3000 });
  assert.equal(cut[0], lines[0]); assert.equal(cut.at(-1), lines[399]); assert.ok(cut.some(l => /lines not shown here/.test(l)));
  const moved = draw(page, lines, { max: 3000, from: lines[200] });
  assert.match(moved[0], /200 lines above/); assert.equal(moved[1], lines[200]);
  // Cabendo tudo, nada some: o aviso de erro lá em cima é justamente o que a IA precisa ver.
  const small = draw(tree('RootWebArea', '', ['Phone is invalid', 'Save'].map(l => tree('paragraph', '', [text(l)]))), ['Phone is invalid', 'Save'], { from: 'Save' });
  assert.deepEqual(small, ['Phone is invalid', "--- the user's screen starts here ---", 'Save']);
});
test('a control line says what is in it', () => {
  assert.equal(elementLine({ id: 3, tag: 'input', role: 'textbox', text: 'From', value: 'Porto' }, true), '*[3] textbox "From" = "Porto"');
  assert.equal(elementLine({ id: 4, tag: 'input', role: 'textbox', text: 'Code', filled: true }, false), '[4] textbox "Code" (has text)');
});
test('an embedded form is listed with its own text, fields and buttons', () => {
  const inner = flat(tree('RootWebArea', '', [tree('textbox', 'Plate', [text('KTR901')], { value: { value: 'KTR901' } }), tree('button', 'Look up', [text('Look up')]), tree('paragraph', '', [text('Amount due: $51')])]));
  const flow = [...pageFlow(flat(tree('RootWebArea', '', [tree('paragraph', '', [text('Pay here')])])), ['Pay here']), ...pageFlow(inner, [], { key: 'oopif:A', label: 'pay.test' })];
  const el = (n: number, role: string, name: string) => ({ id: n, tag: 'x', role, text: name, filled: role === 'textbox' || undefined, frame: 'pay.test', frameNode: { key: 'oopif:A', id: inner.find(i => (i.role as any).value === role)!.backendDOMNodeId as number } });
  assert.deepEqual(renderPage(flow, [el(0, 'textbox', 'Plate'), el(1, 'button', 'Look up')], { isNew: () => false, max: 9000 }).split('\n'),
    ['Pay here', '--- embedded in the page (pay.test) ---', '[0] textbox "Plate" (has text)', '[1] button "Look up"', 'Amount due: $51']);
});
