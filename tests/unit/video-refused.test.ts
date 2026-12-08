// Aviso "o site recusou" e o registro do erro sem dizer qual vídeo.
import { test } from 'node:test';
import assert from 'node:assert';
import { looksRefused, videoErrorForLog } from '../../src/main/video-formats.ts';

const BOT = 'ERROR: [youtube] 4Hu7di-YWDE: Sign in to confirm you\u2019re not a bot. See  https://github.com/yt-dlp/x  for help';

test('recusa do site é reconhecida, com qualquer apóstrofo', () => {
  assert.ok(looksRefused(BOT));
  assert.ok(looksRefused(BOT.replace('\u2019', '\uFFFD')));
  assert.ok(looksRefused('ERROR: HTTP Error 429: Too Many Requests'));
  assert.ok(!looksRefused('ERROR: [youtube] abc: Video unavailable'));
  assert.ok(!looksRefused(undefined));
});

test('registro não guarda id do vídeo nem endereço', () => {
  const l = videoErrorForLog(BOT);
  assert.ok(!l.includes('4Hu7di-YWDE') && !l.includes('http'));
  assert.match(l, /not a bot/);
  assert.strictEqual(videoErrorForLog(undefined), 'unknown error');
});
