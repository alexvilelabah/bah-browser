import test from 'node:test';
import assert from 'node:assert/strict';
import { asksForScreen, firstSearch, onlyWantsAnswer, searchQueryOf } from '../../src/shared/voice-intent.ts';

test('pergunta por voz só quer a resposta', () => {
  for (const q of ['Qual a cotação do dólar?', 'Hã, qual a cotação do dólar?', 'Quem foi Santos Dumont?', 'Me conta a história do Cristo Redentor.',
    'Você sabe quanto custa um iPhone 17?', 'Que horas abre o shopping no domingo?', 'Vai chover amanhã em São Paulo?', 'Vai chover amanhã em São Paulo.', 'Tem jogo do Flamengo hoje.', 'Pesquisa a altura da torre Eiffel.',
    'Como abrir uma conta no banco?', 'What is the dollar rate?', 'Tell me who won the game yesterday.', '¿Cuál es la capital de Perú?', 'E em que cidade ele nasceu?'])
    assert.ok(onlyWantsAnswer(q), q);
});

test('quem pede pra abrir ou fazer algo quer a tela', () => {
  for (const q of ['Abre o YouTube.', 'Vai no site da Receita.', 'Vai na Amazon e vê o preço do Kindle.', 'Entra no G1 e me diz as notícias.', 'Abre a Wikipédia e me conta a história do Cristo Redentor.',
    'Toca uma música do Tupac.', 'Compra um fone de ouvido.', 'Me mostra fotos de gatos.', 'Baixa uma foto de um cachorro.', 'Open YouTube.', 'Go to Amazon.',
    'Qual é o portal da Receita? Abre pra mim.', 'Ábreme el periódico.', 'Procura um fone bluetooth na Amazon.']) {
    assert.ok(asksForScreen(q), q);
    assert.equal(onlyWantsAnswer(q), false, q);
    assert.equal(firstSearch(q), null, q);
  }
});

test('mudou de ideia no meio: "abre" ganha', () => {
  assert.ok(asksForScreen('Qual a cotação do dólar?\nUSER UPDATE, sent while you were working - the user\'s NEWEST wish; where it conflicts with the request above, the update wins: "abre o Banco Central"'));
});

test('assunto pessoal, da página ou com o Bah não vai pra busca', () => {
  for (const q of ['Qual é o meu último pedido?', 'O que é isso aqui?', 'Você gosta de música?', 'Tudo bem?', 'Quanto custa esse tênis?', 'Tô cansado hoje.'])
    assert.equal(firstSearch(q), null, q);
});

test('a busca adiantada só sai quando a pergunta se basta', () => {
  assert.equal(firstSearch('Hã, qual a cotação do dólar?'), 'qual a cotação do dólar');
  assert.equal(firstSearch('Me diz quem foi Santos Dumont.'), 'quem foi Santos Dumont');
  assert.equal(firstSearch('E em que cidade ele nasceu?'), null);
  assert.equal(firstSearch('E a cotação do euro?'), 'a cotação do euro');
  assert.equal(firstSearch('Qual a altura dela?'), null);
  assert.equal(firstSearch('Quando nasceu?'), null);
});

test('reconhece endereço de busca de texto', () => {
  assert.equal(searchQueryOf('https://www.google.com/search?q=quem+foi+Santos+Dumont&hl=pt'), 'quem foi Santos Dumont');
  assert.equal(searchQueryOf('https://www.bing.com/search?q=dolar'), 'dolar');
  assert.equal(searchQueryOf('https://duckduckgo.com/?q=dolar'), 'dolar');
  for (const u of ['https://www.google.com/search?q=gato&udm=2', 'https://www.google.com/maps?q=x', 'https://pt.wikipedia.org/wiki/X', 'lixo']) assert.equal(searchQueryOf(u), null, u);
});
