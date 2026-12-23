import { test } from 'node:test';
import assert from 'node:assert';
import { parseSongList, songListPrompt } from '../../src/shared/playlist-songs.ts';

test('gênero: cada linha vira a busca inteira, sem o gênero na frente', () => {
  assert.deepStrictEqual(parseSongList('Here are 3 songs:\n1. Coolio - Gangsta\'s Paradise\n2) 2Pac – Changes\n- Nas - N.Y. State of Mind', 'hip hop', 10),
    ['Coolio - Gangsta\'s Paradise', '2Pac – Changes', 'Nas - N.Y. State of Mind']);
});
test('artista que começa com número não perde o número', () => {
  assert.deepStrictEqual(parseSongList('50 Cent - In Da Club\n2Pac - Dear Mama', 'hip hop', 10), ['50 Cent - In Da Club', '2Pac - Dear Mama']);
});
test('só o título: o artista do pedido entra na frente; repetida sai; respeita a quantidade', () => {
  assert.deepStrictEqual(parseSongList('Lose Yourself\nlose yourself\nStan\nMockingbird', 'Eminem', 2), ['Eminem Lose Yourself', 'Eminem Stan']);
});
test('o pedido cita o tema e a quantidade', () => {
  const p = songListPrompt('hip hop', 10);
  assert.ok(p.includes('"hip hop"') && p.includes('exactly 10'));
});
