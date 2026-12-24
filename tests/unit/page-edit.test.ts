import test from 'node:test';
import assert from 'node:assert/strict';
import { asksToMakeHere } from '../../src/shared/page-edit.ts';

test('ordem de montar algo na página aberta', () => {
  for (const m of ['cria uma casa aqui', 'Faz uma casa simples aqui neste editor', 'desenha um gato nesse quadro', 'por favor, coloca uma esfera na cena',
    'você consegue criar uma casa aqui?', 'aumenta o cubo aqui', 'build a house here', 'can you draw a tree on this canvas', 'crea una casa aquí', 'monta uma mesa nesta cena',
    'nesta página: escolhe o plano Família e põe o volume em 70', 'preenche o formulário aqui com nome Zeca', 'marca todas as caixinhas nesta página', 'arrasta o cartão A para Feito aqui', 'on this page, choose the family plan', 'clica no botão azul desta tela aqui', 'nesta página: dá dois cliques na célula'])
    assert.equal(asksToMakeHere(m), true, m);
});
test('logo depois de a IA mexer na página, não precisa dizer "aqui"', () => {
  for (const m of ['remove o cubo e coloca uma bola', 'tira o telhado', 'aumenta a porta', 'remove the cube and add a ball']) {
    assert.equal(asksToMakeHere(m), false, m);
    assert.equal(asksToMakeHere(m, true), true, m);
  }
  for (const m of ['ficou bom?', 'o que é um cubo?', 'faz um resumo', 'obrigado']) assert.equal(asksToMakeHere(m, true), false, m);
});
test('conversa, pergunta e texto não viram ação', () => {
  for (const m of ['faz um resumo aqui', 'cria uma lista dos preços desta página', 'como criar uma casa aqui?', 'o que tem aqui?', 'faz uma casa', 'cria um poema sobre o mar',
    'make a summary of this page', 'traduz isso aqui', 'quem fez esta página?', 'me explica como faz aqui',
    'marca do produto que aparece aqui', 'nesta página tem o preço?', 'nesta página, qual é o plano mais barato?', 'here is a question'])
    assert.equal(asksToMakeHere(m), false, m);
});
