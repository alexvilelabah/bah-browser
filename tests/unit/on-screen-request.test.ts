import test from 'node:test';
import assert from 'node:assert/strict';
import { dropOpener, onlyWantsAnswer, pointsAtListed } from '../../src/shared/voice-intent.ts';
import { saidInNote } from '../../src/shared/spoken-text.ts';
import { detectManualHelpNeed, goesPastHumanCheck, manualHelpHistoryNote, showsHumanCheck } from '../../src/renderer/agent-login-policy.ts';

test('"o segundo vídeo" é da lista na tela', () => {
  for (const s of ['Play the second video.', 'Toca o segundo vídeo', 'open the first result', 'Abre o último link.', 'Click the third one', 'play the first video on the list'])
    assert.ok(pointsAtListed(s), s);
  for (const s of ['Play Changes by Tupac', 'toca Segundo Sol da Cássia Eller', 'open the first video of the Beatles', 'Me mostra um vídeo de gato'])
    assert.ok(!pointsAtListed(s), s);
});

test('elogio e "agora" não entram na busca', () => {
  assert.equal(dropOpener('Nice, now find good mechanical keyboards.'), 'find good mechanical keyboards.');
  assert.equal(dropOpener('Legal. Agora acha um teclado'), 'acha um teclado');
  assert.equal(dropOpener('Now search for headphones'), 'search for headphones');
  for (const s of ['Good morning', 'Cool Runnings trailer', 'Boa noite', 'Perfect, by Ed Sheeran', 'Okay', 'Nowhere Man', 'Agora sim']) assert.equal(dropOpener(s), s, s);
});

test('procurar com um site aberto é procurar nele', () => {
  assert.ok(onlyWantsAnswer('Search for funny cats.'));
  assert.ok(!onlyWantsAnswer('Search for funny cats.', true));
  assert.ok(onlyWantsAnswer('Quem foi Santos Dumont?', true));
});

const page = (n: number, text: string, extra: any[] = []) => ({ url: 'https://www.youtube.com/watch?v=1', title: 'Video', text_sample: text,
  interactive_elements: [...Array(n)].map((_, id) => ({ id, tag: 'a', text: `Item ${id}`, x: 0, y: 0, w: 9, h: 9 })).concat(extra) }) as any;
test('a palavra "Cloudflare" numa página cheia não é verificação humana', () => {
  assert.equal(detectManualHelpNeed('pause the video', page(60, 'Cloudflare is down again. '.repeat(60)), 1, 0), null);
  assert.equal(detectManualHelpNeed('pause the video', page(3, 'Verify you are human'), 1, 0)?.kind, 'captcha');
  assert.equal(detectManualHelpNeed('pause the video', page(60, 'x'.repeat(2000), [{ id: 99, tag: 'div', role: 'checkbox', text: "I'm not a robot", x: 0, y: 0, w: 9, h: 9 }]), 1, 0)?.kind, 'captcha');
});

test('a IA fica sabendo o idioma do pedido, quando ele é claro', () => {
  assert.match(saidInNote('What does this project do?'), /English/);
  assert.match(saidInNote('O que esse projeto faz?'), /Portuguese/);
  assert.equal(saidInNote('Tupac'), '');
  assert.equal(saidInNote('Quel temps fait-il demain'), '');
});

test('verificação humana na tela: ninguém segue no site por outro caminho', () => {
  const url = 'https://www.amazon.com/checkpoint/continue?token=1';
  const check = { ...page(119, 'x'.repeat(2000), [{ id: 200, tag: 'input', role: 'checkbox', text: 'I am human', x: 0, y: 0, w: 9, h: 9 }]), url };
  assert.ok(showsHumanCheck(check));
  assert.ok(!showsHumanCheck(page(60, 'x'.repeat(2000), [{ id: 200, tag: 'input', role: 'checkbox', text: 'Free shipping', x: 0, y: 0, w: 9, h: 9 }])));
  assert.ok(!showsHumanCheck(page(60, 'x'.repeat(2000), [{ id: 200, tag: 'input', role: 'checkbox', text: 'Human Resources', x: 0, y: 0, w: 9, h: 9 }])));
  for (const a of [{ type: 'fill_ref', ref: 24, value: 'keyboard' }, { type: 'press', key: 'Enter' }, { type: 'click_ref', ref: 200 }, { type: 'navigate', url: 'https://www.amazon.com/s?k=mouse' }] as any[])
    assert.ok(goesPastHumanCheck(a, url), a.type);
  for (const a of [{ type: 'navigate', url: 'https://www.google.com/search?q=x' }, { type: 'report', summary: '' }, { type: 'web_search', query: 'x' }] as any[])
    assert.ok(!goesPastHumanCheck(a, url), a.type);
  const req = { kind: 'captcha', reason: 'r', instruction: 'i' } as const;
  assert.match(manualHelpHistoryNote(req, url, url, false), /did not solve/);
  assert.match(manualHelpHistoryNote(req, url, url), /TOOK OVER/);
});
