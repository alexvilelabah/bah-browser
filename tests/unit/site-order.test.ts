import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browseSearch, googleOrder, politeOrder, siteOrder } from '../../src/shared/site-order.ts';
import { onlyThisProduct, sameProduct } from '../../src/shared/price-match.ts';

const SITES = ['youtube', 'google', 'wikipedia', 'mercado livre', 'gmail', 'amazon', 'reddit', 'github'];
const known = (n: string) => SITES.includes(n.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase());
const ask = (m: string) => siteOrder(m, known);

test('abrir um site conhecido', () => {
  for (const m of ['abre o youtube', 'Abre o YouTube.', 'abre o site da Wikipédia', 'bah, abre o gmail pra mim', 'vai no reddit', 'entra no site do Mercado Livre por favor',
    'open youtube', 'open the wikipedia website', 'go to reddit', 'abre la página de Wikipedia']) assert.equal(ask(m)?.kind, 'open', m);
});

test('pesquisar dentro dele', () => {
  assert.deepEqual(ask('pesquisa violão para iniciantes no youtube'), { kind: 'search', site: 'youtube', what: 'violão para iniciantes' });
  assert.deepEqual(ask('pesquisa tênis de corrida no mercado livre'), { kind: 'search', site: 'mercado livre', what: 'tênis de corrida' });
  assert.deepEqual(ask('search for lofi beats on YouTube'), { kind: 'search', site: 'YouTube', what: 'lofi beats' });
  assert.deepEqual(ask('abre o youtube e procura aula de bateria'), { kind: 'search', site: 'youtube', what: 'aula de bateria' });
  assert.deepEqual(ask('procura no github por electron'), { kind: 'search', site: 'github', what: 'electron' });
});

test('disse "no Google": abre o Google com aquilo pesquisado', () => {
  for (const m of ['pesquisar por filmes online grátis no Google', 'Pesquisa filmes online grátis. No Google.', 'pesquisa aí no Google: filmes online grátis', 'abre o Google e digita filmes online grátis',
    'Eu quero que você pesquise no Google filmes online grátis', 'você pode pesquisar filmes online grátis no Google para mim?',
    'Pesquisa por filmes online no Google. Não, filmes online grátis.', 'Abre o Google para mim e busca filmes online grátis.', 'Dá um Google em filmes online grátis'])
    assert.deepEqual(ask(m), { kind: 'search', site: 'google', what: 'filmes online grátis' }, m);
  for (const m of ['Search for free online movies on Google', 'search google for free online movies', 'google free online movies', 'do a google search for free online movies']) assert.equal(googleOrder(m)?.what, 'free online movies', m);
  assert.equal(googleOrder('Búscame en Google hoteles en Madrid')?.what, 'hoteles en Madrid');
  assert.equal(googleOrder('pesquisa no Google o melhor celular')?.what, 'o melhor celular');
  // Depende da conversa ou tem mais serviço: a IA completa, mas no Google.
  for (const m of ['pesquisa isso no Google', 'pesquisa no Google tênis e me diz o mais barato']) { assert.deepEqual(googleOrder(m), { what: null }, m); assert.equal(ask(m), null, m); }
  // "Isso" é a pergunta de antes.
  assert.equal(googleOrder('Pesquisa isso no Google.', 'quem fundou a Petrobras?')?.what, 'quem fundou a Petrobras');
  assert.equal(googleOrder('search it on google', 'who founded Petrobras?')?.what, 'who founded Petrobras');
  assert.equal(googleOrder('pesquisa isso no Google', 'e onde ele nasceu?')?.what, null);
  for (const m of ['o que é o Google?', 'pesquisei no Google e não achei', 'procura no Google Maps uma padaria', 'Google Drive', 'google is down', 'pesquisa capivaras']) assert.equal(googleOrder(m), null, m);
  assert.equal(ask('abre o Google')?.kind, 'open');
});

test('por voz, sem dizer Google: coisa para escolher abre; fato simples se responde', () => {
  assert.equal(browseSearch('Pesquisa filmes online grátis.'), 'filmes online grátis');
  assert.equal(browseSearch('find hotels in Miami'), 'hotels in Miami');
  assert.equal(browseSearch('busca películas gratis'), 'películas gratis');
  for (const m of ['pesquisa a cotação do dólar', 'pesquisa as notícias de hoje', 'procura quem ganhou o jogo', 'pesquisa sobre vulcões', 'search the news', 'qual a cotação do dólar?', 'procura outro', 'pesquisa isso',
    'procura o vídeo do gato', 'procura um tênis e compra', 'filmes online grátis', 'pesquisa violão no youtube']) assert.equal(browseSearch(m), null, m);
});

test('fotos', () => {
  assert.deepEqual(ask('mostra fotos de capivara'), { kind: 'images', what: 'capivara' });
  assert.deepEqual(ask('me mostra umas fotos do Pão de Açúcar'), { kind: 'images', what: 'Pão de Açúcar' });
  assert.deepEqual(ask('show me pictures of red pandas'), { kind: 'images', what: 'red pandas' });
});

test('o que tem mais serviço, pergunta ou site desconhecido fica com a IA', () => {
  for (const m of ['abre o youtube e me diz o primeiro vídeo', 'pesquisa tênis no mercado livre e compra o mais barato', 'pesquisa o tênis mais barato no mercado livre',
    'o que é o youtube?', 'abre o site da padaria do Zé', 'abre a foto', 'mostra fotos dessa página', 'mostra as minhas fotos', 'abre o jogo', 'pesquisa capivaras',
    'abre um vídeo de receita', 'pesquisa violão', 'mostra fotos de capivara e baixa todas', 'cria uma playlist no youtube', '']) assert.equal(ask(m), null, m);
});

test('comparar preço: só o produto pedido', () => {
  const list = [{ title: 'Celular LG G360 Dual Sim' }, { title: 'Capinha iPhone 17 silicone' }, { title: 'Apple iPhone 17 256GB' }, { title: 'iPhone 17 Pro 256 GB' }, { title: 'iPhone 16 128GB' }];
  assert.deepEqual(onlyThisProduct(list, 'iPhone 17').map(x => x.title), ['Apple iPhone 17 256GB', 'iPhone 17 Pro 256 GB']);
  assert.ok(sameProduct('Tênis Olympikus Corre 3', 'tênis olympikus'));
  assert.ok(sameProduct('Smart TV 50" 4K Samsung', 'tv 50 polegadas samsung') === false);
  assert.ok(sameProduct('Capinha para iPhone 17', 'capinha iphone 17'));
  assert.equal(onlyThisProduct([{ title: 'a' }, { title: 'b' }], 'geladeira').length, 2);
});

test('"Você pode abrir o YouTube para mim?" é um pedido, não uma busca por "Você pode"', () => {
  for (const m of ['Você pode abrir o YouTube para mim?', 'Olá, tu consegue abrir o YouTube?', 'Can you open YouTube for me?', 'could you please open youtube?', '¿Puedes abrir YouTube?'.replace('¿', '')])
    assert.equal(ask(m)?.kind, 'open', m);
  assert.deepEqual(ask('Você pode procurar tênis de corrida no Mercado Livre?'), { kind: 'search', site: 'Mercado Livre', what: 'tênis de corrida' });
  for (const m of ['O que é o YouTube?', 'Como abrir o YouTube?', 'Pode me dizer o que é o YouTube?', 'Você pode abrir o YouTube e me dizer o primeiro vídeo?']) assert.notEqual(ask(m)?.kind, 'open', m);
  assert.equal(politeOrder('Quem pode votar?'), 'Quem pode votar?');
});
