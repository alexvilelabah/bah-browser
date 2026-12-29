import { test } from 'node:test';
import { asksToClick } from '../../src/shared/voice-intent.ts';
import assert from 'node:assert';
import { ackPhrase, cleanForSpeech, detectSpokenLang, firstNameFrom, isEchoOf, isForeign, isNoiseUtterance, isUnfinished, joinSpoken, wantsOtherLang, isSpokenNo, nextWait, soundsLikeOrder, spokenDone, spokenThought, spokenTitle, toSpokenSentences, SpeechStream } from '../../src/shared/spoken-text.ts';

test('idioma vem da frase; sem pista, vale o da interface', () => {
  assert.strictEqual(detectSpokenLang("Done! I created a playlist and it's playing now.", 'pt'), 'en');
  assert.strictEqual(detectSpokenLang('Pronto! Criei uma playlist com dez músicas.', 'en'), 'pt');
  assert.strictEqual(detectSpokenLang('Listo, creé la lista con las canciones.', 'en'), 'es');
  assert.strictEqual(detectSpokenLang('Nirvana', 'pt'), 'pt');
});
test('não fala link, emoji nem markdown', () => {
  assert.strictEqual(cleanForSpeech('✅ **Done!** See [the page](https://x.com/a) or https://y.com/b'), 'Done! See the page or');
  assert.strictEqual(cleanForSpeech('Found:\n- one\n- two'), 'Found: one. two');
});
test('frases curtas, com limite; a primeira nunca some', () => {
  assert.deepStrictEqual(toSpokenSentences('I found three mice under fifty dollars. The cheapest one costs nineteen.'), ['I found three mice under fifty dollars.', 'The cheapest one costs nineteen.']);
  assert.deepStrictEqual(toSpokenSentences('Pronto! Criei a playlist.'), ['Pronto! Criei a playlist.']);
  const longo = toSpokenSentences(Array(40).fill('This is one more sentence here.').join(' '), 100);
  assert.ok(longo.join(' ').length <= 110 && longo.length >= 2);
  assert.ok(toSpokenSentences('word '.repeat(300), 100)[0].length <= 100);
  assert.deepStrictEqual(toSpokenSentences('🎉'), []);
});
test('ruído não vira pedido; "no", "stop" e "não" viram', () => {
  for (const s of ['', '.', 'Hum.', 'uh', 'Mm-hmm', 'ah']) assert.ok(isNoiseUtterance(s), s);
  for (const s of ['no', 'Stop.', 'Não', 'Oi', 'mais']) assert.ok(!isNoiseUtterance(s), s);
});
test('eco da própria voz é descartado; pedido sobre o mesmo assunto não', () => {
  const falou = 'The Eiffel Tower is 330 metres tall, including the antenna. Want me to compare it with another one?';
  assert.ok(isEchoOf('tower is 330 metres tall including', falou));
  assert.ok(isEchoOf('the antenna', falou));
  const pt = 'O Cristo Redentor tem 30 metros de altura, e 38 metros contando o pedestal. Quer saber mais?';
  assert.ok(isEchoOf('Cristo redento tem 30 metro de altura e', pt));
  for (const s of ['Para, para', 'E qual é a altura da torre Eiffel?', 'Quero saber quem fez']) assert.ok(!isEchoOf(s, pt), s);
  for (const s of ['Stop', 'And how old is the Eiffel Tower?', 'Yes, compare it with Big Ben', 'Open YouTube']) assert.ok(!isEchoOf(s, falou), s);
  assert.ok(!isEchoOf('hello', ''));
});
test('frase pronta em inglês é dita no idioma da conversa', () => {
  const v = "Opened the video: Snoop Dogg - Drop It Like It's Hot (Official Music Video) ft. Pharrell Williams";
  assert.strictEqual(spokenDone(v, 'pt'), "Tá na mão: Snoop Dogg, Drop It Like It's Hot.");
  assert.strictEqual(spokenDone(v, 'en'), "Here you go: Snoop Dogg, Drop It Like It's Hot.");
  assert.strictEqual(spokenTitle('KYA BAAT AY | TWEC | FULL HD MUSIC VIDEO'), 'KYA BAAT AY');
  assert.match(spokenDone('✅ Playlist "Rock" (private) created in your account with 7 of 8 songs (the others were not found or failed to add). Playing now.', 'pt')!, /7 das 8/);
  assert.match(spokenDone('✅ Playlist "Rock" created in your account with 8 of 8 songs. Playing now.', 'es')!, /las 8 canciones/);
  assert.match(spokenDone('12 offers for "mouse". Cheapest: Mouse X — R$ 49,90 (Loja). Comparison table opened in a tab.', 'pt')!, /49,90 reais/);
  assert.strictEqual(spokenDone('A Torre Eiffel tem 330 metros.', 'pt'), null);
});
test('título em inglês no meio da resposta não troca a voz', () => {
  assert.strictEqual(detectSpokenLang("Prontinho, tocando Drop It Like It's Hot", 'pt', 3), 'pt');
  assert.strictEqual(detectSpokenLang("Done! I created a playlist and it's playing now.", 'pt', 3), 'en');
});
test('"já vou" só quando pedem pra fazer algo', () => {
  for (const s of ['Abre o YouTube para mim.', 'Pode abrir uma música do Snoop Dogg?', 'Toca Nirvana', 'Cria uma playlist', 'Open Wikipedia', 'Play some jazz', 'Can you find me a mouse?', 'Pon música']) assert.ok(soundsLikeOrder(s), s);
  for (const s of ['Oi, tudo bem?', "I'm bored today", 'Qual a altura da Torre Eiffel?', 'Obrigado', 'How do I open a jar?', 'Abril foi bom']) assert.ok(!soundsLikeOrder(s), s);
});
test('pensamento curto é dito; relatório interno não', () => {
  assert.strictEqual(spokenThought('Abrindo o YouTube pra você. Depois vejo o resto.'), 'Abrindo o YouTube pra você.');
  assert.strictEqual(spokenThought('O usuário pediu para abrir o YouTube.'), null);
  assert.strictEqual(spokenThought('The user wants a video.'), null);
  assert.strictEqual(spokenThought('x'.repeat(120)), null);
});
test('nome da conta vira nome falado; conta genérica não', () => {
  assert.strictEqual(firstNameFrom('alex'), 'Alex');
  assert.strictEqual(firstNameFrom('Maria Souza'), 'Maria');
  assert.strictEqual(firstNameFrom('joao.silva'), 'Joao');
  assert.strictEqual(firstNameFrom('bruno92'), 'Bruno');
  for (const s of ['User', 'Administrator', 'DESKTOP-9KX', 'pc', 'xptz', '1234', 'usuario', 'alexandresouzasilva', '']) assert.strictEqual(firstNameFrom(s), '', s);
  assert.strictEqual(ackPhrase('pt', 0, 'Alex'), 'Ok Alex, deixa comigo!');
  assert.ok(!ackPhrase('pt', 1, 'Alex').includes('Alex'));
  assert.ok(!ackPhrase('en', 0).includes('undefined'));
});
test('idioma dos pedidos do dia a dia, com a tela em qualquer idioma', () => {
  const casos: Record<string, string[]> = {
    pt: ['Abre a Wikipédia e me diz a altura do Cristo Redentor.', 'Abre o YouTube para mim.', 'Pode abrir uma música do Snoop Dogg?', 'E a da Torre Eiffel?', 'Olá, tudo bem?', 'Cria uma playlist com dez músicas do Nirvana'],
    en: ['Open Wikipedia and tell me how tall the Eiffel Tower is.', 'And the Statue of Liberty?', "Hey, I'm a bit bored today.", "Thanks, that's all.", 'Play some jazz', 'Can you find me a mouse?'],
    es: ['Abre el YouTube y pon una canción de Shakira', '¿Cuál es la altura de la torre?', 'Hola, busca un ratón para mí'],
  };
  for (const l of ['pt', 'en', 'es'] as const) for (const tela of ['pt', 'en', 'es'] as const) for (const s of casos[l]) assert.strictEqual(detectSpokenLang(s, tela), l, `${tela}: ${s}`);
});
test('"só um momento" varia, não repete e vai espaçando', () => {
  const used: string[] = [];
  for (let i = 0; i < 6; i++) { const w = nextWait('pt', used); assert.ok(!used.includes(w.text)); assert.ok(w.speed >= 0.85 && w.speed <= 1.15); used.push(w.text); }
  assert.notStrictEqual(nextWait('pt', used).text, used[5]);
  assert.ok(nextWait('en', [], () => 0).afterMs >= 8000);
  assert.ok(nextWait('en', used, () => 0).afterMs > nextWait('en', [], () => 0.99).afterMs);
  assert.ok(nextWait('es', used, () => 0.999).text.length > 0);
});
test('pausa de segurança é falada no idioma da pessoa e pede clique', () => {
  const aviso = '⚠️ Safety pause — this involves opening a file that can run programs on your computer. I will open "x.exe". Do you want me to continue?';
  assert.match(spokenDone(aviso, 'pt')!, /programas.*clica no botão/);
  assert.match(spokenDone('⚠️ Safety pause — this involves payment. I will click "Pagar".', 'es')!, /clic en el botón/);
});
test('downloads terminados são falados no idioma da pessoa', () => {
  assert.match(spokenDone('Downloaded and opened: img-001.jpg', 'pt')!, /baixei e já abri/);
  assert.match(spokenDone('Magic done! 1 images of "gato" saved to Downloads/gato/', 'pt')!, /a imagem está/);
  assert.match(spokenDone('Magic done! 11 images of "gato" saved to Downloads/gato/', 'pt')!, /11 imagens de gato/);
  assert.match(spokenDone('Song downloaded and saved to Downloads: x.mp3', 'pt')!, /Baixei/);
});
test('recusar por voz vale; autorizar por voz, não', () => {
  for (const s of ['Não.', 'não, cancela', 'No', 'Cancel that', "Don't", 'Deixa pra lá', 'cancela']) assert.ok(isSpokenNo(s), s);
  for (const s of ['Sim', 'pode', 'yes', 'ok', 'notícias de hoje', 'claro que sim', 'não sei o que é isso mas pode abrir sim']) assert.ok(!isSpokenNo(s), s);
});
test('sempre há uma frase de "já vou"', () => {
  for (const l of ['en', 'pt', 'es'] as const) for (const n of [0, 1, 7, -3]) assert.ok(ackPhrase(l, n).length > 3);
});

test('a primeira parte falada é curta; as outras são frases', () => {
  const p = toSpokenSentences('O dólar comercial tá em R$ 5,65 hoje, com o G1 marcando uns R$ 5,68 no fechamento. Quer que eu veja o histórico?');
  assert.deepStrictEqual(p, ['O dólar comercial tá em R$ 5,65 hoje,', 'com o G1 marcando uns R$ 5,68 no fechamento.', 'Quer que eu veja o histórico?']);
});

test('resposta aos pedaços: fala o que já fechou e segura comando e pensamento', () => {
  const run = (text: string) => { const s = new SpeechStream(/^(?:SEARCH|BROWSER)/); const out: string[] = []; for (const c of text) out.push(...s.push(c)); return [...out, ...s.end()]; };
  assert.deepStrictEqual(run('Ele nasceu em Palmira, em Minas. Hoje a cidade tem o nome dele!'), ['Ele nasceu em Palmira, em Minas.', 'Hoje a cidade tem o nome dele!']);
  assert.deepStrictEqual(run('SEARCH: onde nasceu Santos Dumont'), []);
  assert.deepStrictEqual(run('BROWSER'), []);
  assert.deepStrictEqual(run('<think>Hmm, vou ver. Pode ser.</think>Foi em 1906, em Paris.'), ['Foi em 1906, em Paris.']);
  assert.deepStrictEqual(run('Sim.'), ['Sim.']);
  assert.ok(run('Uma frase bem comprida que não acaba nunca mesmo. '.repeat(20)).join('').length < 330);
});

test('parou no meio da frase: espera o resto', () => {
  for (const s of ['Procura um', 'Liga pra minha...', 'Me lembra de ligar para a minha, hum', 'Quero saber o preço do', 'Abre o site da Amazon e', 'Toca uma música do.', 'Eu queria,',
    'Remind me to call my um', 'Search for a cheap mouse with', 'Find the', 'Busca un', 'Quiero escuchar la', 'Procura.', 'Abre um site para', 'Me diz quanto é 12 vezes 1.', 'Qual é a capital da?', 'What is the?', 'Cuál es la capital del?'])
    assert.equal(isUnfinished(s), true, s);
});
test('frase inteira e ordem curta não esperam', () => {
  for (const s of ['Que dia cai o Natal do ano que vem?', 'Para!', 'Para.', 'Bah, para.', 'Para, para', 'Sim', 'Não', 'Abre.', 'Quero.', 'Where are you from?', 'What is it for?', 'Turn it on.', 'Log in', 'Zoom in',
    'Toca uma música do Tupac', 'O que é isso', 'Abre a página 1', 'What do you want to look at?', '¿Es bueno, no?', 'Vai com quem?', 'Por que?', 'Quem é', 'Essa ideia é minha.', 'É assim que é', 'Stop', 'Pausa', 'Abre o primeiro', 'Pode ser', 'Next', 'Play it'])
    assert.equal(isUnfinished(s), false, s);
});
test('junta as duas metades sem o "hum" do meio', () => {
  assert.equal(joinSpoken('Liga pra minha... hum...', 'mãe amanhã às nove.'), 'Liga pra minha mãe amanhã às nove.');
  assert.equal(joinSpoken('Procura um.', 'Mouse sem fio'), 'Procura um Mouse sem fio');
  assert.equal(joinSpoken('', 'Toca Nirvana.'), 'Toca Nirvana.');
  assert.equal(joinSpoken('Procura um...', ''), 'Procura um');
});

test('aviso pronto do Bah nunca sai em inglês numa conversa em português', () => {
  for (const s of ['Solve the captcha/verification manually in this tab. When you are done, click Continue so I can resume the task.',
    'Log in or create the account manually on the site itself. I do not need to see your password. Once the page is logged in, click Continue so I can take it from here.',
    'If you have access, sign in manually. Then click Continue. If you do not, stop the task or ask me to find another source.',
    'filmes.example is asking for its app, an extension or SMS/2FA before showing the content. Handle it in this tab, then click Continue.'])
    for (const l of ['pt', 'es'] as const) assert.equal(detectSpokenLang(spokenDone(s, l) || s, l, 3), l, s);
  assert.equal(spokenDone('Some sites ask you to solve a captcha; this one has a paywall.', 'pt'), null);   // resposta da IA, não um pedido
});
test('percebe resposta no idioma errado, sem confundir título com idioma', () => {
  assert.ok(isForeign('The movie is now playing on the page, enjoy it with your friends.', 'pt'));
  assert.ok(!isForeign('Achei! Já está tocando Back to the Future, de 1985.', 'pt'));
  assert.ok(!isForeign('Back to the Future', 'pt'));
  assert.ok(!isForeign('The film is playing now, so sit back and enjoy it.', 'en'));
  assert.ok(wantsOtherLang('como se diz isso em inglês?') && !wantsOtherLang('acha o filme De Volta para o Futuro'));
});

test('"clica no botão X" é clique na página, não um vídeo com esse nome', () => {
  for (const c of ['Clica no botão assistir filme.', 'Aperta o botão de assistir', 'por favor clique em assistir filme', 'Click the watch video button', 'Haz clic en ver video', 'aperta o play'])
    assert.ok(asksToClick(c), c);
  for (const c of ['Abre um vídeo de gato', 'toca uma música do Pink Floyd', 'abre o trailer do filme Click'])
    assert.ok(!asksToClick(c), c);
});
