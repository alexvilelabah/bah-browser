import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addressIn, homeIfNamed, newTabRequest, videoTabOrder, type TabRequest } from '../../src/shared/tab-request.ts';

const short = (r: TabRequest | null) => r && `${r.count} ${r.kind}${r.play ? '+play' : ''} ${r.what}`.trim();
const is = (msg: string, want: string | null, last: TabRequest | null = null) => assert.equal(short(newTabRequest(msg, last)), want, msg);

test('aba nova pedida na conversa', () => {
  for (const m of ['abre uma nova aba', 'Abre uma aba nova.', 'abre outra aba', 'abre mais uma aba', 'pode abrir uma nova aba pra mim?', 'nova aba', 'open a new tab', 'open another tab please', 'abre otra pestaña', 'abre uma aba em branco']) is(m, '1 blank');
  is('abre três abas', '3 blank'); is('abre mais duas abas', '2 blank'); is('open 4 new tabs', '4 blank'); is('abre 90 abas', '10 blank');
});
test('com um site, uma busca ou um vídeo', () => {
  is('abre uma nova aba com o YouTube', '1 site YouTube');
  is('Abre uma aba no Gmail.', '1 site Gmail');
  is('open a new tab with wikipedia', '1 site wikipedia');
  is('abre outra aba e entra no reddit.com', '1 site reddit.com');
  is('abre uma aba nova no site do Detran', '1 site Detran');
  is('É, tipo, abre uma aba nova com uma música do YouTube do Tupac.', '1 video música do Tupac');
  is('abre uma aba nova com um vídeo de gatinhos', '1 video vídeo de gatinhos');
  is('abre uma nova aba e toca Tupac', '1 video+play Tupac');
  is('open a new tab and play a song by Eminem', '1 video+play song by Eminem');
  is('abre uma nova aba e pesquisa passagem para Recife', '1 search passagem para Recife');
});
test('"mais uma" só vale logo depois de outra aba, e repete o que ela tinha', () => {
  const blank: TabRequest = { count: 1, kind: 'blank', what: '' }, tupac: TabRequest = { count: 1, kind: 'video', what: 'música do Tupac' };
  for (const m of ['mais uma', 'abre mais uma', 'outra', 'e mais uma', 'another one', 'one more', 'otra']) { is(m, '1 blank', blank); is(m, '1 video música do Tupac', tupac); is(m, null); }
  is('mais três', '3 blank', blank);
  is('abre outra com uma música do Eminem', '1 video música do Eminem', tupac);
  is('abre mais uma aba', '1 blank', tupac);
});
test('o que não é pedido de aba nova, ou é tarefa para a IA', () => {
  const last: TabRequest = { count: 1, kind: 'blank', what: '' };
  for (const m of ['fecha a aba', 'o que é uma aba?', 'vai para a outra janela', 'abre o youtube', 'abre a foto', 'como abrir uma nova aba?', 'aba', 'quantas abas eu tenho?', 'resume as abas', 'abre uma conta',
    'abre uma nova aba no gmail e manda um e-mail pro João', 'abre uma nova aba, pesquisa notebook e me diz o mais barato', 'abre uma aba na amazon e compra um livro']) is(m, null, last);
});
test('endereço', () => {
  assert.equal(addressIn('reddit.com'), 'https://reddit.com');
  assert.equal(addressIn('https://x.com/a'), 'https://x.com/a');
  assert.equal(addressIn('Detran'), null);
  assert.equal(homeIfNamed('https://www.detran.pr.gov.br/Pagina/Mais-Servicos', 'Detran'), 'https://www.detran.pr.gov.br/');
  assert.equal(homeIfNamed('https://www.casasbahia.com.br/tv/p', 'Casas Bahia'), 'https://www.casasbahia.com.br/');
  assert.equal(homeIfNamed('https://ge.globo.com/futebol/times/flamengo/', 'notícias do Flamengo'), 'https://ge.globo.com/futebol/times/flamengo/');
});
test('play só quando pede', () => {
  for (const m of ['dá play', 'Dá play.', 'pode dar play', 'toca', 'toca a música', 'play it', 'pode tocar', 'dá play nela']) assert.equal(videoTabOrder(m), 'next', m);
  assert.equal(videoTabOrder('toca a primeira'), 0);
  assert.equal(videoTabOrder('dá play na segunda aba'), 1);
  assert.equal(videoTabOrder('play the last one'), -1);
  for (const m of ['pausa a música', 'para o vídeo', 'stop the music']) assert.equal(videoTabOrder(m), 'hush', m);
  for (const m of ['toca Tupac', 'toca uma música do Tupac', 'para o jogo', 'começa o download', 'pausa', 'abre o youtube']) assert.equal(videoTabOrder(m), null, m);
});
