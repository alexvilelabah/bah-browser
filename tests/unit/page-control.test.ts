import test from 'node:test';
import assert from 'node:assert/strict';
import { setPageControl } from '../../src/shared/page-control.ts';

class FakeInput extends EventTarget {
  tagName = 'INPUT'; type: string; checked = false; #v = ''; events: string[] = [];
  constructor(type: string) { super(); this.type = type; for (const n of ['input', 'change']) this.addEventListener(n, () => this.events.push(n)); }
  // Como o navegador: data ou hora em formato errado deixa o campo vazio.
  set value(v: string) { this.#v = this.type === 'date' ? (/^\d{4}-\d\d-\d\d$/.test(v) ? v : '') : this.type === 'time' ? (/^\d\d:\d\d$/.test(v) ? v : '') : v; }
  get value() { return this.#v; }
  focus() {}
  click() { this.checked = !this.checked; }
}
(globalThis as any).HTMLInputElement = FakeInput;

function list(...names: string[]) {
  const el: any = new EventTarget();
  Object.assign(el, { tagName: 'SELECT', selectedIndex: 0, focus() {}, options: names.map((n, index) => ({ text: n, value: `v${index}`, index })) });
  return el;
}

test('lista: escolhe pelo texto, sem ligar para acento e maiúscula', () => {
  const el = list('Básico', 'Família', 'Empresa');
  assert.deepEqual(setPageControl(el, 'familia'), { handled: true, ok: true, now: 'Família' });
  assert.equal(el.selectedIndex, 1);
});

test('lista: opção que não existe não muda nada e devolve as que existem', () => {
  const el = list('Básico', 'Família');
  assert.deepEqual(setPageControl(el, 'Ouro'), { handled: true, ok: false, options: ['Básico', 'Família'] });
  assert.equal(el.selectedIndex, 0);
});

test('data e hora: aceita o jeito que as pessoas escrevem', () => {
  const date = (v: string) => setPageControl(new FakeInput('date'), v).now;
  assert.equal(date('2026-12-31'), '2026-12-31');
  assert.equal(date('31/12/2026'), '2026-12-31');
  assert.equal(date('12/31/2026'), '2026-12-31');
  const time = (v: string) => setPageControl(new FakeInput('time'), v).now;
  assert.equal(time('14:30'), '14:30');
  assert.equal(time('2:30 pm'), '14:30');
  assert.equal(time('9h'), '09:00');
  assert.equal(time('12 am'), '00:00');
});

test('data que o campo recusa não vira "deu certo"', () => {
  assert.equal(setPageControl(new FakeInput('date'), 'amanhã').ok, false);
});

test('barra e caixa de marcar', () => {
  const bar = new FakeInput('range');
  assert.equal(setPageControl(bar, '70').now, '70');
  assert.deepEqual(bar.events, ['input', 'change']);
  const box = new FakeInput('checkbox');
  assert.equal(setPageControl(box, 'true').now, 'checked');
  assert.equal(setPageControl(box, 'true').now, 'checked');
  assert.equal(setPageControl(box, 'false').now, 'unchecked');
});

test('campo de texto comum fica para quem digita', () => {
  assert.deepEqual(setPageControl(new FakeInput('text'), 'oi'), { handled: false });
});
