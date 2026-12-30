import test from 'node:test';
import assert from 'node:assert/strict';
import { chosenFrom, findVisited, keywords, pickedNumber, visitedRequest, wantsOther, type Visit } from '../../src/shared/visited.ts';

const NOW = new Date(2026, 11, 30, 15, 0).getTime(), H = 3_600_000, D = 24 * H;
const v = (title: string, url: string, ago: number, ask?: string): Visit => ({ title, url, ts: NOW - ago, ask });
const HISTORY: Visit[] = [
  v('Tênis Corrida Olympikus Corre 4 | Netshoes', 'https://www.netshoes.com.br/p/tenis-corre-4', 2 * H),
  v('YouTube', 'https://www.youtube.com/', 3 * H),
  v('De Volta para o Futuro - Pesquisa Google', 'https://www.google.com/search?q=de+volta+para+o+futuro', 23 * H),
  v('De Volta Para o Futuro 1985 dublado', 'https://www.tokyvideo.com/br/video/de-volta-para-o-futuro', 23.5 * H, 'abre em outro site'),
  v('De Volta para o Futuro (1985) curiosidades - YouTube', 'https://www.youtube.com/watch?v=abc', 24 * H),
  v('Bolo de cenoura fofinho - TudoGostoso', 'https://www.tudogostoso.com.br/receita/23-bolo-de-cenoura.html', 3 * D),
  v('Assistir online', 'https://ucinema.example/player/9912', 5 * D, 'localiza o filme O Poderoso Chefão'),
  v('Kabum | Placa de vídeo RTX 5070 Ti', 'https://www.kabum.com.br/produto/1', 9 * D),
  v('G1 - O portal de notícias da Globo', 'https://g1.globo.com/', 1 * H),
];
const best = (msg: string) => { const r = visitedRequest(msg, NOW); assert.ok(r, `não entendeu: ${msg}`); const f = findVisited(HISTORY, r); return { site: f.hits[0]?.url.split('/')[2] ?? '', sure: f.sure, n: f.hits.length }; };

test('acha o que a pessoa já abriu, do jeito que ela falar', () => {
  for (const m of ['Abre aquele filme que a gente viu, De Volta para o Futuro', 'abre aquele filme que a gente viu de volta para o futuro', 'onde é que eu vi aquele filme do De Volta para o Futuro?',
    'Onde eu vi o De Volta para o Futuro?', 'em que site eu assisti De Volta para o Futuro ontem', 'lembra daquele filme De Volta para o Futuro que você abriu pra mim?', 'quero ver de novo aquele filme que a gente assistiu ontem, o de volta para o futuro'])
    assert.deepEqual({ m, ...best(m), n: 0 }, { m, site: 'www.tokyvideo.com', sure: true, n: 0 });
  assert.equal(best('qual era aquele site de tênis que eu vi hoje?').site, 'www.netshoes.com.br');
  assert.equal(best('volta naquela receita de bolo que eu abri').site, 'www.tudogostoso.com.br');
  assert.equal(best('abre aquele filme que a gente viu, o Poderoso Chefão').site, 'ucinema.example', 'o título não diz o nome, mas o pedido dizia');
  assert.equal(best('open that video card page I saw, rtx 5070').site, 'www.kabum.com.br');
  assert.equal(best('abre aquella receta que vimos de bolo de cenoura').site, 'www.tudogostoso.com.br');
});
test('inglês e espanhol do dia a dia', () => {
  for (const [m, site] of [['Pull up that video card I was checking out, the RTX 5070', 'www.kabum.com.br'], ['¿Cuál era la página esa de la receta de bolo de cenoura que estaba mirando?', 'www.tudogostoso.com.br'], ['Which RTX card was I looking at the other day?', 'www.kabum.com.br'], ['¿En qué página vi lo del bolo de cenoura?', 'www.tudogostoso.com.br']])
    assert.equal(best(m).site, site, m);
  for (const m of ['Say that again', 'Do it again but in blue', 'Go back', 'Inténtalo otra vez', 'Escríbelo otra vez pero más corto', 'Play some Tupac', 'Pon una canción de Shakira', '¿Dónde puedo comprar un taladro?'])
    assert.equal(visitedRequest(m, NOW), null, m);
});
test('erra o dia, chama de arquivo: acha igual', () => {
  assert.equal(best('A gente viu um filme do De Volta para o Futuro, acho que faz uns 2 dias. Verifica para mim se tu encontra nos arquivos.').site, 'www.tokyvideo.com');
  assert.equal(best('abre aquele bolo de cenoura que eu vi ontem').site, 'www.tudogostoso.com.br', 'foi há 3 dias, mas o nome é este');
  assert.equal(best('abre a página de tênis que eu vi hoje').site, 'www.netshoes.com.br');
  assert.equal(visitedRequest('abre aquele arquivo que eu baixei', NOW), null);
});
test('sem palavra que ajude, não abre no chute', () => {
  assert.equal(best('abre o site que eu vi ontem').sure, false);
  const none = findVisited(HISTORY, visitedRequest('abre aquele filme que a gente viu, Matrix', NOW)!);
  assert.deepEqual(none, { hits: [], sure: false });
  const only = findVisited(HISTORY.filter(x => !/tokyvideo|watch/.test(x.url)), visitedRequest('onde eu vi De Volta para o Futuro?', NOW)!);
  assert.equal(only.sure, false, 'só a busca do Google sobrou: ela não é o filme');
  assert.match(findVisited(HISTORY, visitedRequest('onde eu vi De Volta para o Futuro?', NOW)!).hits.at(-1)!.url, /google/);
});
test('o assunto sai como a pessoa falou, para procurar na internet', () => {
  for (const [m, what] of [['Abre aquele filme que a gente viu, De Volta para o Futuro', 'filme De Volta para o Futuro'], ['qual era aquele site de tênis que eu vi hoje?', 'tênis'], ['onde é que eu vi aquele filme do Poderoso Chefão?', 'filme do Poderoso Chefão'], ['abre o site que eu vi ontem', 'site']])
    assert.equal(visitedRequest(m, NOW)!.what, what, m);
});
test('o que é outra coisa segue o caminho de sempre', () => {
  for (const m of ['abre o youtube', 'abre um filme de ação', 'procura o filme De Volta para o Futuro', 'onde fica a Torre Eiffel?', 'onde você achou esse preço?', 'abre aquela foto que eu baixei', 'abre aquele e-mail que eu li ontem',
    'volta', 'volta para a página anterior', 'qual é o melhor site de viagens?', 'faz um jogo que a gente viu', 'abre aquele tênis que eu vi e compra', 'o que é aquele botão nesta página?', 'vi um filme ontem', 'toca aquela música do Tupac',
    'abre a aba que eu abri ontem', 'where is that place?', 'open google', 'que filme bom', 'qual filme passa hoje no cinema?', 'pesquisa na internet filme matrix'])
  {
    const r = visitedRequest(m, NOW);
    assert.ok(!r || r.guess, m);   // guess: só a IA local pode dizer que é
  }
});
test('"não é esse" pede a próxima', () => {
  for (const m of ['não é esse', 'Não, é o outro.', 'o outro', 'não era essa', 'outro', 'not that one', 'the other one', 'abre o outro', 'Não é esse aí.', 'não é essa não', 'Não era esse que eu queria.', 'errado', 'wrong one', 'Não, não é esse.']) assert.equal(wantsOther(m), true, m);
  for (const m of ['é esse', 'esse', 'outro filme de ação', 'não', 'sim', 'abre o outro site da lista e compra', 'Não, é esse mesmo.', 'não quero mais', 'fecha isso', 'não sei']) assert.equal(wantsOther(m), false, m);
});
test('responder à lista: pela ordem ou pelo site', () => {
  const list = [HISTORY[3], HISTORY[4], HISTORY[5]];
  for (const [m, n] of [['a segunda', 1], ['É o primeiro.', 0], ['2', 1], ['abre o terceiro', 2], ['foi a do YouTube', 1], ['the second one', 1], ['número 3', 2], ['a quinta', -1], ['o da Netflix', -1], ['faz um jogo', -1], ['a receita de bolo', -1], ['sim', -1], ['toca a segunda música', -1]] as const)
    assert.equal(chosenFrom(m, list), n, m);
});
test('a escolha da IA e as palavras', () => {
  assert.equal(pickedNumber('<think>PAGE: 5</think>WANT: again\nPAGE: 3', 9, true), 3); assert.equal(pickedNumber('WANT: talk\nPAGE: 4', 9, true), 0); assert.equal(pickedNumber('WANT: new\nPAGE: 4', 9), 4);
  assert.equal(pickedNumber('WANT: again\nPAGE: 0', 9), 0); assert.equal(pickedNumber('PAGE: 12', 9), 0); assert.equal(pickedNumber('7', 9), 0);
  assert.deepEqual(keywords('Eu quero o Tênis da Nike'), ['tenis', 'nike']);
});
