import test from 'node:test';
import assert from 'node:assert/strict';
import { restorableUrl } from '../../src/shared/session-restore.ts';
import { asksToBuild, buildOrFind, mightAskToBuild, saysBuild, asksToChange, asksToOpenCreation, asksToPause, asksToSave, asksToStop, closePage, creationFileName, creationIdOf, creationUrl, cutStages, keepMissingParts, liveText, MAKER_PROMPT, drawIdea, applyParts, partsRequest, isFinished, pageFromAnswer, partInProgress, splitLive, withTitle } from '../../src/shared/maker.ts';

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
  for (const m of ['deixa o pulo mais alto', 'muda a cor do céu', 'coloca mais inimigos', 'make it faster', 'o herói tem que ser verde', 'Quando a raposa anda, o chão some. Conserta.', 'when I jump, the hero disappears, fix it']) assert.equal(asksToChange(m), true, m);
  for (const m of ['quantas fases tem?', 'abre o youtube', 'pesquisa preço de tênis', 'obrigado', 'como eu pulo', 'quando saiu o primeiro Mario', 'open gmail', 'legal', 'cria uma playlist de rock', 'manda um e-mail para o contador']) assert.equal(asksToChange(m), false, m);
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
test('mudança cortada no meio: as partes que faltaram voltam da página anterior', () => {
  const pt = (n: string, c: string) => `<script data-part="${n}">${c}</script>`;
  const before = `<!DOCTYPE html><html><body><canvas></canvas>${pt('Cena', 'a1')}${pt('Heroi', 'b1')}${pt('Inimigos', 'c1')}${pt('Fim', 'd1')}</body></html>`;
  const start = `<!DOCTYPE html><html><body><canvas></canvas>${pt('Cena', 'a2')}${pt('Heroi', 'b2')}`;
  for (const tail of ['', '\n<script data-part="Inimigos">c2 pela met']) {
    const { parts } = cutStages(keepMissingParts(before, start + tail));
    assert.deepEqual(parts.map(p => `${p.name}:${p.code}`), ['Cena:a2', 'Heroi:b2', 'Inimigos:c1', 'Fim:d1']);
  }
  const whole = `${start}</body></html>`;
  assert.equal(keepMissingParts(before, whole), whole);   // terminou: tirar uma parte foi escolha
  assert.equal(keepMissingParts('<html><body><script>x</script></body></html>', start), start);
});
test('desenho, arte e 3D também são criados', () => {
  for (const m of ['desenha um gato astronauta', 'me desenha uma paisagem em pixel art', 'draw a castle', 'dibuja un perro', 'faz um desenho de um dragão', 'cria uma cena 3D de uma cidade', 'make a 3D solar system']) assert.equal(asksToBuild(m) || mightAskToBuild(m), true, m);
  for (const m of ['procura um desenho do Naruto', 'abre o desenho da Peppa', 'quero ver um desenho', 'desenha um círculo aqui', 'faz uma lista de desenhos']) assert.equal(asksToBuild(m) || mightAskToBuild(m), false, m);
});
test('a regra de criar não puxa para um tipo de jogo', () => {
  assert.doesNotMatch(MAKER_PROMPT, /hero|platform|enem|coin|collect|obstacle|scenery|\bground\b|\blives\b|\bfall\b/i);
});
test('pedido aberto: o número da ideia é sorteado pelo Bah, e o pedido vai inteiro', () => {
  const m = drawIdea('me surpreenda com um jogo', 7);
  assert.ok(m.startsWith('me surpreenda com um jogo\n') && /build number 7\b/.test(m) && /already says what to make, ignore/.test(m));
});
test('conserto troca só as partes que vieram, e recusa parte cortada', () => {
  const sc = (n: string, c: string) => `<script data-part="${n}">${c}</script>`;
  const page = `<!DOCTYPE html><html><head><style>a{}</style></head><body><canvas></canvas>${sc('Base', '\nfunction loop(){}\nloop();\n')}\n${sc('Som', '\nfunction bip(){}\nbip();\n')}</body></html>`;
  assert.match(partsRequest(page, 'conserta'), /The parts now are: Base, Som\./);
  assert.equal(partsRequest('<html><body><script>x</script></body></html>', 'x'), '');
  const novo = sc('som', "\nfunction bip(){ return '$&'; }\nbip();\n");
  const out = applyParts(page, '<think>vou mudar <script data-part="Base">nada</script></think>\n```html\n' + novo + '\n```')!;
  assert.ok(out.includes("return '$&'") && out.includes('function loop(){}') && (out.match(/data-part/g) || []).length === 2 && isFinished(out));
  assert.ok(applyParts(page, '<style>b{}</style>')!.includes('<style>b{}</style>'));
  const extra = applyParts(page, sc('Chuva', 'chove=1'))!;
  assert.deepEqual(cutStages(extra).parts.map(p => p.name), ['Base', 'Som', 'Chuva']);
  assert.equal(applyParts(page, sc('Som', '\nbip();\n// the rest stays the same\n')), null);   // sumiu a função que ainda é usada
  assert.equal(applyParts(page, 'Pronto, consertei!'), null);
  const swap = (o: string, n: string) => `<swap>\n<old>\n${o}\n</old>\n<new>\n${n}\n</new>\n</swap>`;
  assert.ok(applyParts(page, swap('function bip(){}', "function bip(){ som('$1'); }"))!.includes("som('$1')"));
  assert.ok(applyParts(page, swap('   function loop(){}\n     loop();', 'function loop(){ a(); }\nloop();'))!.includes('a();'));   // recuo diferente
  assert.equal(applyParts(page, swap('function nada(){}', 'x')), null);   // trecho que não existe
  assert.equal(applyParts(page, swap('();', 'x')), null);   // mais de um igual
  assert.equal(applyParts(page, page), null);   // veio a página inteira: é o outro caminho
});
