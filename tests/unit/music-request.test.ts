import { test } from 'node:test';
import assert from 'node:assert/strict';
import { musicOrder, musicRequest, songTitle } from '../../src/shared/music-request.ts';

test('pedir uma música: só o som', () => {
  const yes: Array<[string, string]> = [
    ['toca uma música do Tupac', 'música do Tupac'], ['Toca uma música do YouTube do Tupac.', 'música do Tupac'], ['abre uma música do Tupac', 'música do Tupac'],
    ['toca Bohemian Rhapsody', 'Bohemian Rhapsody'], ['bota um som do Racionais aí', 'som do Racionais'], ['coloca a música Garota de Ipanema', 'música Garota de Ipanema'],
    ['quero ouvir Legião Urbana', 'Legião Urbana'], ['play some music by Eminem', 'music by Eminem'], ['play Lose Yourself', 'Lose Yourself'], ['pon una canción de Shakira', 'canción de Shakira'],
    ['Toco uma música do cantor Chupeck.', 'música do Chupeck'], ['toca uma música da banda Legião Urbana', 'música da Legião Urbana'], ['play a song by the band Oasis', 'song by Oasis'], ['toque uma música da Anitta', 'música da Anitta'],
    ['Muda a música. Bota outra música do Cupac.', 'música do Cupac'], ['Pode mudar para outra música do T-Pec?', 'música do T-Pec'], ['muda a música, toca outra música do Tupac', 'música do Tupac'],
    ['toca outra música do Tupac', 'música do Tupac'], ['change the song to another song by Eminem', 'song by Eminem'],
    ['toca uma música', 'música'], ['Bah, toca uma música calma', 'música calma'], ['toca a música Evidências, por favor', 'música Evidências'],
  ];
  for (const [m, want] of yes) assert.equal(musicRequest(m), want, m);
});
test('o que não é isso', () => {
  for (const m of ['toca no botão azul', 'toca o vídeo', 'toca um vídeo de gatinhos', 'coloca no carrinho', 'coloca uma foto', 'abre a música', 'toca a música', 'toca', 'toca a segunda', 'play the game', 'toca essa música',
    'abre uma aba nova com uma música do Tupac', 'baixa uma música do Tupac', 'cria uma playlist do Tupac', 'toca minha playlist', 'toca Tupac no Spotify', 'quem toca essa música?', 'toca a próxima', 'Play another one.', 'toca outra aí', 'toca outra música', 'bota outra música', 'muda a música', 'muda a música, bota outra',
    'toca Tupac e me manda um e-mail', 'abre o youtube', 'qual música está tocando?', 'faz um jogo de música', 'abre uma conta', 'põe o volume no máximo'])
    assert.equal(musicRequest(m), null, m);
});
test('mandar na música que está tocando', () => {
  const want: Array<[string, string]> = [['pausa', 'pause'], ['para a música', 'pause'], ['stop the music', 'pause'], ['continua', 'resume'], ['dá play', 'resume'], ['toca a música', 'resume'],
    ['próxima', 'next'], ['toca outra', 'next'], ['Play another one.', 'next'], ['toca outra aí', 'next'], ['pula essa', 'next'], ['troca de música', 'next'], ['next song', 'next'], ['desliga a música', 'close'], ['tira o som', 'close']];
  for (const [m, o] of want) assert.equal(musicOrder(m), o, m);
  for (const m of ['para o jogo', 'próxima página', 'continua o texto', 'fecha a aba', 'pausa o vídeo', 'toca uma música do Tupac', 'outra aba']) assert.equal(musicOrder(m), null, m);
});
test('nome limpo', () => {
  assert.equal(songTitle('(3) 2Pac - Changes (Official Video) - YouTube'), '2Pac - Changes');
  assert.equal(songTitle('Evidências [Ao Vivo] - YouTube'), 'Evidências [Ao Vivo]');
});
