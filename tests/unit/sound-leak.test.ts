import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LeakGate, findLeak } from '../../src/shared/sound-leak.ts';
import { TabCut } from '../../src/shared/tab-cut.ts';

let seed = 7;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1; };
// Música: acordes que mudam, com batida e chiado. Voz: tons que sobem e descem, em sílabas.
const music = (n: number) => { const o = new Float32Array(n); let f = 220; for (let i = 0; i < n; i++) { if (i % 6000 === 0) f = 150 + 300 * Math.abs(rnd()); const t = i / 16000, beat = Math.exp(-(i % 8000) / 900); o[i] = 0.12 * (Math.sin(6.283 * f * t) + Math.sin(6.283 * f * 1.5 * t) + Math.sin(6.283 * f * 3 * t)) + 0.25 * beat * rnd() + 0.01 * rnd(); } return o; };
const voice = (n: number) => { const o = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { p += 6.283 * (130 + 40 * Math.sin(i / 5000)) / 16000; const on = Math.max(0, Math.sin(i / 1300)); o[i] = 0.2 * on * (Math.sin(p) + 0.6 * Math.sin(3 * p) + 0.4 * Math.sin(9 * p) + 0.2 * rnd()); } return o; };
const mix = (n: number, ...p: Array<[Float32Array, number, number]>) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) { o[i] = 0.001 * rnd(); for (const [s, g, d] of p) if (i >= d) o[i] += g * s[i - d]; } return o; };
const run = (g: LeakGate, mic: Float32Array, tab: Float32Array) => { for (let i = 0; i + 1600 <= mic.length; i += 1600) g.feed(mic.subarray(i, i + 1600), tab.subarray(i, i + 1600)); return g.open; };
const S = 16000;

test('headphones: the microphone stays on, also while the person speaks', () => {
  const tab = music(8 * S);
  assert.equal(run(new LeakGate(), mix(8 * S), tab), true);
  assert.equal(run(new LeakGate(), mix(8 * S, [voice(8 * S), 1, 0]), tab), true);
});
test('speakers: the microphone stays off, even when the music arrives late, low and under a voice', () => {
  const tab = music(8 * S);
  assert.equal(run(new LeakGate(), mix(8 * S, [tab, 0.5, 900]), tab), false);
  assert.equal(run(new LeakGate(), mix(8 * S, [tab, 0.05, 6000]), tab), false);
  assert.equal(run(new LeakGate(), mix(8 * S, [tab, 0.2, 900], [voice(8 * S), 1, 0]), tab), false);
});
test('taking the headphones off closes the microphone again', () => {
  const g = new LeakGate(), tab = music(8 * S);
  assert.equal(run(g, mix(8 * S), tab), true);
  assert.equal(run(g, mix(3 * S, [tab, 0.3, 900]), tab.subarray(0, 3 * S)), false);
  g.reset(); assert.equal(g.open, false);
});
test('a silent tab proves nothing', () => { assert.equal(run(new LeakGate(), mix(8 * S), new Float32Array(8 * S)), false); });
test('by chance the score stays well below the limit', () => {
  let top = 0; for (let k = 0; k < 12; k++) top = Math.max(top, findLeak(mix(32768, [voice(32768), 1, k * 97]), music(32768)).score);
  assert.ok(top < 12, String(top));
});
test('music on the speakers: the tab is taken out and the person stays', () => {
  const T = 16, tab = music(T * S), who = voice(T * S), said = new Float32Array(T * S);
  for (let i = 12 * S; i < 14 * S; i++) said[i] = who[i];
  const cut = new TabCut(), mic = mix(T * S, [tab, 0.5, 300], [tab, 0.2, 700], [said, 0.7, 0]), out: number[] = [];
  for (let i = 0; i < mic.length; i += 1600) out.push(...cut.feed(mic.subarray(i, i + 1600), tab.subarray(i, i + 1600)));
  const level = (a: ArrayLike<number>, from: number, to: number) => { let e = 0; for (let i = from * S; i < to * S; i++) e += a[i] * a[i]; return 10 * Math.log10(e / ((to - from) * S) + 1e-12); };
  assert.ok(cut.ready && level(out, 0, 11.5) < level(mic, 0, 11.5) - 25, 'music gone');
  assert.ok(level(out, 12.3, 13.8) > level(said, 12.3, 13.8) - 9, 'voice kept');
});
