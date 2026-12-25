import test from 'node:test';
import assert from 'node:assert/strict';
import { restorableUrl } from '../../src/shared/session-restore.ts';
import { asksToBuild, buildOrFind, mightAskToBuild, saysBuild, asksToChange, asksToOpenCreation, asksToPause, asksToSave, asksToStop, closePage, creationFileName, creationIdOf, creationUrl, cutStages, liveText, pageFromAnswer, partInProgress, splitLive, withTitle } from '../../src/shared/maker.ts';

test('pedido de criar algo do zero', () => {
  for (const m of ['faz um jogo estilo Mario Brother', 'cria um joguinho da cobrinha', 'Bah, faz um jogo de corrida', 'monta uma calculadora bonita', 'cria um site para a minha padaria', 'você consegue criar um jogo de nave?',
    'eu quero que você faça um jogo', 'cria uma página sobre gatos', 'faz pra mim um relógio', 'make a simple snake game', 'build me a mario-style platform game', 'create a pomodoro timer', 'haz un juego de carreras', 'faz um aplicativo de lista de tarefas'])
    assert.equal(asksToBuild(m), true, m);
});
test('o que não é criar do zero', () => {
  for (const m of ['faz uma lista de jogos', 'faz um resumo do jogo', 'abre um jogo', 'baixa um jogo', 'cria uma playlist de jogo', 'cria uma página no Facebook', 'cria um jogo neste editor', 'cria uma conta no site', 'faz uma pesquisa sobre jogos',
    'make a list of games', 'make a game review', 'como faz um jogo?', 'faz um jogo em scratch.mit.edu', 'cria uma imagem de um jogo', 'quem ganhou o jogo?', 'cria uma casa aqui'])
    assert.equal(asksToBuild(m), false, m);
});
test('falando: outros jeitos de pedir para criar', () => {
  for (const m of ['Me faz um jogo de pixel art', 'Olá, faz um jogo estilo pixel art.', 'Tá, faz aí pra mim um jogo', 'Pode fazer um jogo de pixel arte pra mim', 'Queria que você fizesse um jogo', 'Dá pra fazer um jogo estilo pixel art?',
    'Bora criar um jogo', 'Hoje eu quero criar um jogo', 'Fais um jogo', 'Faz uma versão do jogo da cobrinha', 'I want you to make a pixel art game', "Let's make a game", 'Quiero que hagas un juego', 'Hazme un juego'])
    assert.equal(asksToBuild(m), true, m);
});
test('na dúvida entre criar e achar pronto, a IA decide', () => {
  for (const m of ['Quero um jogo de nave', 'Um jogo estilo pixel arte.', 'Eu queria um joguinho de plataforma', 'Preciso de um cronômetro de 5 minutos', 'I want a pixel art game', 'Me gustaría un juego', 'Quero jogar um jogo de corrida', 'Quero comprar um relógio',
    'Can you create a space shooter with explosions and sound?', 'Build me a drum machine I can play with the mouse.', 'Cria um sistema solar interativo', 'Quero um tetris', 'Make a fireworks show', 'Faz uma árvore de natal piscando'])
    assert.equal(mightAskToBuild(m), true, m);
  for (const m of ['faz um jogo', 'abre o jogo', 'Quero que o jogo fique mais rápido', 'como eu faço um jogo?', 'quem criou um jogo assim?', 'cria um jogo neste editor', 'qual a cotação do dólar?', 'toca uma música do Tupac', 'quero ouvir Djavan',
    'Faz um resumo desta página', 'cria uma playlist de rock', 'create a small red house here', 'cria uma casa aqui', 'write an email to John', 'Me faz um favor', 'cria uma imagem de um gato', 'faz uma comparação de preço', 'Make this text bold'])
    assert.equal(mightAskToBuild(m), false, m);
  assert.match(buildOrFind('cria um cubo', 'three.js editor'), /Page open now: "three\.js editor"\nThey said/);
  assert.match(buildOrFind('quero um "jogo"'), /They said: "quero um \\"jogo\\"" ->$/);
  for (const r of ['BUILD', ' **BUILD**.', '<think>hm, OTHER?</think>\nBUILD']) assert.equal(saysBuild(r), true, r);
  for (const r of ['OTHER', '', null, 'REBUILD', 'I would BUILD']) assert.equal(saysBuild(r), false, String(r));
});
test('tira a conversa e a cerca em volta da página', () => {
  assert.equal(pageFromAnswer('Claro!\n```html\n<!DOCTYPE html><html><body><p>a</p></body></html>\n```\nPronto.'), '<!DOCTYPE html><html><body><p>a</p></body></html>');
  assert.equal(pageFromAnswer('Não posso fazer isso.'), null);
});
test('mostra só o que já chegou inteiro', () => {
  const head = '<!DOCTYPE html><html><head><style>b{}</style></head><body><canvas id="c"></canvas>';
  assert.equal(cutStages('<!DOCTYPE html><html><head><style>b{co').head, '');
  assert.equal(cutStages(head + '<p>me').head, head + '<p>');
  const a = '<script data-part="Cenário">let g=1;</script>', b = '<script data-part="Herói">g=2;</script>';
  assert.deepEqual(cutStages(head + a + '\n' + b + '<script data-part="Moedas">if(g'), { head, parts: [{ name: 'Cenário', code: 'let g=1;' }, { name: 'Herói', code: 'g=2;' }], plain: true, end: (head + a + '\n' + b).length });
  assert.equal(cutStages(head + a + '<div>oi</div>' + b).plain, false);
});
test('olhando uma criação: mudança, pergunta, parar e abrir', () => {
  for (const m of ['deixa o pulo mais alto', 'muda a cor do céu', 'coloca mais inimigos', 'make it faster', 'o herói tem que ser verde']) assert.equal(asksToChange(m), true, m);
  for (const m of ['quantas fases tem?', 'abre o youtube', 'pesquisa preço de tênis', 'obrigado', 'como eu pulo', 'open gmail', 'legal', 'cria uma playlist de rock', 'manda um e-mail para o contador']) assert.equal(asksToChange(m), false, m);
  for (const m of ['para', 'Parar', 'stop', 'cancela isso']) assert.equal(asksToStop(m), true, m);
  assert.equal(asksToStop('para o inimigo cair devagar'), false);
  for (const m of ['abre o jogo', 'abra o jogo de novo', 'open the game', 'roda o jogo aí']) assert.equal(asksToOpenCreation(m), true, m);
  for (const m of ['abre o jogo do flamengo', 'abre o site do banco', 'abre a foto']) assert.equal(asksToOpenCreation(m), false, m);
});
test('texto ao vivo: planejamento, código e a parte que está saindo', () => {
  assert.deepEqual(splitLive('<think>vou fazer <!DOCTYPE html> um ra'), { thinking: 'vou fazer <!DOCTYPE html> um ra', code: '' });
  assert.deepEqual(splitLive('<think>plano</think>```html\n<!DOCTYPE html><bo'), { thinking: 'plano', code: '<!DOCTYPE html><bo' });
  assert.equal(partInProgress('<body><script data-part="A">1</script><script data-part="Moedas">let'), 'Moedas');
  assert.equal(partInProgress('<body><script data-part="A">1</script>'), '');
});
test('resposta cortada no meio: fica o que já roda', () => {
  assert.equal(closePage('<html><body><script>1</script><script>let a='), '<html><body><script>1</script>\n</body></html>');
  assert.equal(closePage('<html><body>a</body></html>'), '<html><body>a</body></html>');
});
test('endereço e nome de arquivo', () => {
  assert.equal(restorableUrl(creationUrl('0b6f3c1a-aaaa')), true);
  assert.equal(restorableUrl('bah-app://../x'), false);
  assert.equal(creationIdOf(creationUrl('0b6f3c1a-aaaa')), '0b6f3c1a-aaaa');
  assert.equal(creationIdOf('https://bah-app.com/0b6f3c1a'), null);
  assert.equal(creationFileName('Pulo: a "Fuga"/2?'), 'Pulo a Fuga 2.html');
  assert.equal(creationFileName('../..'), 'creation.html');
});
test('elogio não é pedido; elogio com pedido é', () => {
  for (const m of ['ficou muito bom', 'adorei', 'nossa, que legal', 'uau, perfeito!', 'great job', 'muito bom']) assert.equal(asksToChange(m), false, m);
  for (const m of ['ficou bom, mas deixa mais rápido', 'está muito rápido', 'tá muito difícil', 'muito escuro, clareia', 'love it but make it blue', 'falta um som quando pega moeda']) assert.equal(asksToChange(m), true, m);
});
test('pausar e continuar', () => {
  for (const m of ['pausa', 'Pausa o jogo.', 'pause', 'pause the game', 'para o jogo']) assert.equal(asksToPause(m), true, m);
  for (const m of ['continua', 'continue', 'despausa o jogo', 'resume']) assert.equal(asksToPause(m), false, m);
  for (const m of ['continua a fase com mais inimigos', 'coloca um botão de pausa']) assert.equal(asksToPause(m), null, m);
});
test('pediu algo no meio: segue do ponto em que estava, ou recomeça se a IA preferir', () => {
  const done = '<!DOCTYPE html><body><script data-part="A">1</script>\n';
  assert.deepEqual(liveText(done, '<think>vou'), { thinking: 'vou', code: done, whole: false });
  assert.equal(liveText(done, '<think>x</think>```html\n<script data-part="B">2').code, done + '<script data-part="B">2');
  assert.deepEqual(liveText(done, '<!DOCTYPE html><bo'), { thinking: '', code: '<!DOCTYPE html><bo', whole: true });
  assert.equal(liveText('', '<!DOCTYPE html>').whole, false);
});
test('aba com nome mesmo sem <title>', () => {
  assert.match(withTitle('<!DOCTYPE html><html><head></head><body></body></html>', 'faz um quiz'), /<head><title>faz um quiz<\/title>/);
  assert.match(withTitle('<!DOCTYPE html><html><body></body></html>', 'a<b'), /<html><head><title>a b<\/title><\/head>/);
  assert.equal(withTitle('<html><head><title>x</title></head></html>', 'y'), '<html><head><title>x</title></head></html>');
});
test('salvar o que foi criado', () => {
  for (const m of ['salva o jogo', 'Salvar o jogo.', 'salva isso', 'save the game', 'salva o jogo numa pasta', 'guarda el juego', 'baixa o jogo']) assert.equal(asksToSave(m), true, m);
  for (const m of ['salva a pontuação máxima do jogador', 'coloca um botão de salvar', 'baixa um vídeo de gato']) assert.equal(asksToSave(m), false, m);
});
