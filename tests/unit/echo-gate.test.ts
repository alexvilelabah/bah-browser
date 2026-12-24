import { test } from 'node:test';
import assert from 'node:assert';
import { EchoGate } from '../../src/shared/echo-gate.ts';

// Fala de mentira: volume que sobe e desce como sílabas, com pausas. O eco chega 200 ms depois.
const voice = (i: number) => (i % 11 > 8 ? -60 : -22 + 6 * Math.sin(i * 1.7) + 3 * Math.sin(i * 0.6));
const add = (a: number, b: number) => 10 * Math.log10(10 ** (a / 10) + 10 ** (b / 10));
/** Devolve em que bloco o portão abriu (-1 = nunca). `person` = volume da pessoa naquele bloco. */
function run(g: EchoGate, blocks: number, echo: number, person: (i: number) => number = () => -90): number {
  g.begin();
  for (let i = 0; i < blocks; i++) {
    const wobble = 2.5 * Math.sin(i * 2.9);
    const mic = add(add(i >= 2 ? voice(i - 2) + echo + wobble : -90, -62), person(i));
    if (g.feed(mic, voice(i))) return i;
  }
  return -1;
}

test('eco sozinho nunca abre: caixa alta, média, baixa e fone', () => {
  for (const echo of [6, 0, -10, -25, -60]) { const g = new EchoGate(); for (let k = 0; k < 4; k++) assert.strictEqual(run(g, 150, echo), -1, `eco ${echo} dB, fala ${k}`); }
});
test('pessoa mais alta que o eco interrompe em menos de 1 s', () => {
  for (const echo of [-15, -25, -60]) {
    const g = new EchoGate();
    const at = run(g, 150, echo, i => (i >= 60 ? -18 + 3 * Math.sin(i * 1.3) : -90));
    assert.ok(at >= 60 && at <= 69, `eco ${echo}: abriu em ${at}`);
  }
});
test('no começo, sem ter aprendido, não abre', () => {
  assert.strictEqual(run(new EchoGate(), 10, 0), -1);
});
test('aumentou a caixa de som no meio: não vira interrupção sem fim', () => {
  const g = new EchoGate();
  run(g, 150, -20);
  let opened = 0;
  for (let k = 0; k < 8; k++) if (run(g, 100, -14) >= 0) opened++;
  assert.strictEqual(opened, 0);
});
