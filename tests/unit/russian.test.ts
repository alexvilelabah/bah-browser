import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildAsked, changeAsked, creationAsked, isRussian, musicSaid, pauseAsked, quickAsked, routeOf, saidInRussian, saveAsked, saysYes, siteAsked, siteUrl, songAsked, stopAsked, tabAsked, vagueAsked } from '../../src/shared/russian.ts';
import { musicRequest } from '../../src/shared/music-request.ts';
import { asksToBuild, mightAskToBuild } from '../../src/shared/maker.ts';
import { asksWhatItDoes } from '../../src/shared/about-bah.ts';
import { chosenFrom, findVisited, visitedRequest, wantsOther } from '../../src/shared/visited.ts';
import { pickRecentFile, splitOpenAfter, wantsDownloadedFile } from '../../src/shared/recent-files.ts';
import { asksMyName, wantsOtherLang } from '../../src/shared/spoken-text.ts';
import { classifyRisk, socialActionToBlock } from '../../src/renderer/risk.ts';
import { looksLikeTextReadIntent, looksLikeVisualIntent } from '../../src/shared/vision.ts';
import { showsHumanCheck } from '../../src/renderer/agent-login-policy.ts';

const src = (f: string) => fs.readFileSync(path.join(import.meta.dirname, '../../src', f), 'utf8');

test('todo texto traduzido guarda as mesmas {variáveis} do inglês', () => {
  for (const f of ['renderer/i18n.ts', 'main/main.ts']) {
    const text = src(f).replace(/\r/g, '');
    const block = (l: string) => {
      const from = text.indexOf(`\n  ${l}: {\n`), to = text.indexOf('\n  },\n', from), out = new Map<string, string>();
      for (const m of text.slice(from, to).matchAll(/'([A-Za-z][\w.-]*)':\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")/g)) out.set(m[1], m[2]);
      return out;
    };
    const vars = (s = '') => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join();
    const en = block('en');
    assert.ok(en.size > 100);
    for (const l of ['pt', 'es', 'ru']) for (const [k, v] of en) assert.equal(vars(block(l).get(k)), vars(v), `${l} ${k}`);
  }
});

test('abre, procura e mostra fotos sem IA', () => {
  const open: Record<string, string> = {
    'открой ютуб': 'YouTube', 'Открой, пожалуйста, YouTube': 'YouTube', 'Привет! Можешь открыть яндекс?': 'Яндекс', 'зайди на озон': 'Ozon',
    'перейди на сайт википедии': 'Википедия', 'открой вк': 'ВКонтакте', 'открой мне кинопоиск': 'Кинопоиск', 'открой яндекс карты': 'Яндекс Карты', 'открыть телеграм': 'Telegram',
  };
  for (const [s, site] of Object.entries(open)) { const r = siteAsked(s); assert.equal(r?.say, 'open', s); assert.equal(r?.site, site, s); }
  const find: Record<string, [string, string]> = {
    'найди на ютубе уроки гитары': ['YouTube', 'уроки гитары'], 'найди уроки гитары на ютубе': ['YouTube', 'уроки гитары'],
    'открой ютуб и найди уроки гитары': ['YouTube', 'уроки гитары'], 'поищи в яндексе рецепт борща': ['Яндекс', 'рецепт борща'],
    'найди мне наушники на вайлдберриз': ['Wildberries', 'наушники'], 'загугли погоду в Казани': ['Google', 'погоду в Казани'], 'найди в википедии Юрий Гагарин': ['Википедия', 'Юрий Гагарин'], 'открой википедию и найди статью про Байкал': ['Википедия', 'Байкал'],
  };
  for (const [s, [site, what]] of Object.entries(find)) { const r = siteAsked(s); assert.equal(r?.site, site, s); assert.equal(r?.what, what, s); assert.ok(r!.url.endsWith(encodeURIComponent(what)), r!.url); }
  assert.deepEqual([siteAsked('покажи мне фото капибары')?.say, siteAsked('покажи мне фото капибары')?.what], ['images', 'капибары']);
  // Tem mais serviço, aponta para a tela ou é pergunta: quem faz é a IA.
  for (const s of ['открой ютуб и включи первое видео', 'найди самые дешевые наушники на озоне', 'открой эту страницу в яндексе', 'как открыть ютуб?', 'открой окно', 'найди на озоне чайник и добавь в корзину', 'покажи фото на этой странице', 'что такое яндекс', 'открой мой заказ на озоне'])
    assert.equal(siteAsked(s), null, s);
  assert.equal(siteUrl('ютуб'), 'https://www.youtube.com/');
  assert.equal(siteUrl('погоду'), null);
});

test('aba nova', () => {
  assert.deepEqual(tabAsked('открой новую вкладку'), { kind: 'blank', what: '' });
  assert.deepEqual(tabAsked('Открой ещё одну вкладку, пожалуйста'), { kind: 'blank', what: '' });
  assert.deepEqual(tabAsked('открой новую вкладку с ютубом'), { kind: 'site', what: 'ютубом' });
  assert.deepEqual(tabAsked('открой в новой вкладке википедию'), { kind: 'site', what: 'википедию' });
  assert.deepEqual(tabAsked('открой новую вкладку и найди билеты в Сочи'), { kind: 'search', what: 'билеты в Сочи' });
  for (const s of ['закрой вкладку', 'открой вкладку с ютубом и включи музыку', 'что такое вкладка']) assert.equal(tabAsked(s), null, s);
});

test('música', () => {
  assert.equal(songAsked('включи песню Кино'), 'Кино');
  assert.equal(songAsked('Поставь музыку группы Сплин, пожалуйста'), 'Сплин');
  assert.equal(songAsked('включи какую-нибудь музыку для сна'), 'музыка для сна');
  assert.equal(musicRequest('хочу послушать песню Adele Hello'), 'Adele Hello');
  for (const s of ['включи песню', 'включи видео про котов', 'включи эту песню', 'скачай песню Кино', 'кто поёт песню Группа крови?']) assert.equal(songAsked(s), null, s);
  for (const [s, o] of Object.entries({ 'пауза': 'pause', 'поставь на паузу': 'pause', 'останови музыку': 'pause', 'продолжай': 'resume', 'следующая': 'next', 'включи следующую песню': 'next', 'дальше': 'next', 'выключи музыку': 'close' })) assert.equal(musicSaid(s), o, s);
  for (const s of ['выключи свет', 'останови задачу и открой ютуб', 'следующая страница каталога']) assert.equal(musicSaid(s), null, s);
});

test('atalhos: fotos, desenho, vídeo, playlist', () => {
  assert.deepEqual(quickAsked('скачай 10 фото Эвереста'), { type: 'harvest_images', query: 'Эвереста', count: 10, min_width: 600 });
  assert.deepEqual(quickAsked('скачай пять красивых картинок с котами в хорошем качестве'), { type: 'harvest_images', query: 'котами', count: 5, min_width: 1000 });
  assert.deepEqual(quickAsked('нарисуй кота-космонавта'), { type: 'generate_image', prompt: 'кота-космонавта', count: 1 });
  assert.deepEqual(quickAsked('создай картинку с пляжем на закате'), { type: 'generate_image', prompt: 'пляжем на закате', count: 1 });
  assert.deepEqual(quickAsked('открой видео о том, как складывать оригами'), { type: 'open_video', query: 'как складывать оригами' });
  assert.deepEqual(quickAsked('скачай песню Группа крови'), { type: 'download_video', query: 'Группа крови', audio_only: true, count: 1 });
  assert.deepEqual(quickAsked('создай плейлист из 5 песен Adele', true), { type: 'create_playlist', songs: [], artist: 'Adele', count: 5 });
  assert.deepEqual(quickAsked('сделай плейлист с роком', true), { type: 'create_playlist', songs: [], artist: 'роком', count: 10 });
  assert.deepEqual(quickAsked('плейлист'), null);
  assert.equal(quickAsked('создай плейлист из 5 песен Adele'), null);   // na nuvem é a IA quem escolhe as músicas
  for (const s of ['скачай эту картинку', 'скачай фото с этой страницы', 'сколько стоит аэрогриль', 'скачай видео https://youtu.be/x', 'как скачать видео?', 'Adobe Acrobat Reader не открывает PDF', 'это не та картинка']) assert.equal(quickAsked(s), null, s);
  for (const [s, k] of Object.entries({ 'включи музыку': 'play', 'скачай видео': 'download', 'нарисуй картинку': 'image', 'сколько стоит?': 'price', 'найди': 'search', 'создай плейлист': 'playlist' })) assert.equal(vagueAsked(s), k, s);
  for (const s of ['включи музыку Кино', 'найди рецепт борща']) assert.equal(vagueAsked(s), null, s);
});

test('criar, mudar e guardar uma criação', () => {
  for (const s of ['создай игру про космос', 'Сделай мне простую игру в стиле Марио', 'напиши калькулятор', 'можешь сделать красивый сайт для кофейни?', 'придумай новую головоломку', 'Привет, создай, пожалуйста, 3D игру с гонками']) assert.ok(asksToBuild(s), s);
  for (const s of ['хочу игру про драконов', 'мне нужен таймер на 10 минут']) { assert.ok(!asksToBuild(s), s); assert.ok(mightAskToBuild(s), s); }
  for (const s of ['создай страницу в facebook', 'сделай скриншот', 'создай плейлист с роком', 'как создать игру?', 'найди игру про космос', 'создай аккаунт на сайте', 'обзор новой игры']) { assert.ok(!asksToBuild(s), s); assert.ok(!mightAskToBuild(s), s); }
  for (const s of ['сделай машину быстрее', 'добавь врагов', 'поменяй цвет фона на синий', 'слишком сложно, сделай проще', 'круто, но добавь музыку']) assert.ok(changeAsked(s), s);
  for (const s of ['очень круто!', 'спасибо', 'открой ютуб', 'как играть?', 'какой сегодня день', 'найди рецепт борща']) assert.ok(!changeAsked(s), s);
  assert.ok(stopAsked('стоп') && stopAsked('Остановись!') && !stopAsked('останови музыку'));
  assert.equal(pauseAsked('пауза'), true); assert.equal(pauseAsked('продолжай'), false); assert.equal(pauseAsked('добавь паузу'), null);
  assert.ok(saveAsked('сохрани игру') && saveAsked('сохрани') && !saveAsked('сохрани 10 фото котов'));
  assert.ok(creationAsked('открой мою игру') && !creationAsked('открой ютуб'));
  assert.equal(buildAsked('draw a cat'), false);
});

test('conversa, pesquisa, página ou tarefa', () => {
  const want: Array<[string, string | null, boolean?]> = [
    ['привет', 'chat'], ['Спасибо большое!', 'chat'], ['Что ты умеешь?', 'chat'], ['как дела?', 'chat'],
    ['закрой все вкладки', 'action'], ['купи билеты в кино', 'action'], ['Можешь заполнить форму?', 'action'], ['скачай этот файл', 'action', true], ['нажми на кнопку войти', 'action', true], ['войди в почту', 'action'], ['пауза', 'action', true], ['Продолжай', 'action', true], ['сделай погромче', 'action', true], ['пауза', null],
    ['о чём эта страница?', 'page', true], ['Переведи страницу', 'page', true], ['перескажи кратко', 'page', true], ['сколько стоит этот ноутбук?', 'page', true], ['что здесь написано?', 'page', true],
    ['сколько стоит аэрогриль?', 'web', true], ['кто такой Юрий Гагарин', 'web'], ['найди рецепт борща', 'web'], ['какая погода в Москве', 'web'], ['последние новости', 'web'], ['расскажи про Байкал', 'web'],
    ['мне сегодня грустно', null], ['ясно', null],
  ];
  for (const [s, r, open] of want) assert.equal(routeOf(s, !!open), r, s);
  assert.ok(asksWhatItDoes('Что ты умеешь делать?') && !asksWhatItDoes('что может собака'));
  for (const s of ['да', 'Давай!', 'конечно', 'ок', 'хорошо']) assert.ok(saysYes(s), s);
  for (const s of ['да нет, не надо', 'хорошо бы найти билеты', 'нет']) assert.ok(!saysYes(s), s);
  assert.ok(!isRussian('abre o youtube') && !isRussian('米津玄師') && isRussian('привет'));
});

test('freio de segurança em site russo', () => {
  for (const s of ['Оплатить', 'Оформить заказ', 'Купить сейчас', 'Подтвердить перевод', 'Купить в 1 клик']) assert.equal(classifyRisk('click_ref', s)?.kind, 'payment', s);
  for (const s of ['Удалить', 'Удалить аккаунт', 'Очистить корзину']) assert.equal(classifyRisk('click_ref', s)?.kind, 'deletion', s);
  for (const s of ['Доставка и оплата', 'Удалить фильтр', 'Удалить из избранного', 'В корзину', 'Перевести', 'Подробнее', 'Найти']) assert.equal(classifyRisk('click_ref', s), null, s);
  assert.equal(classifyRisk('fill_ref', 'Номер карты')?.kind, 'card data');
  const button = (text: string) => ({ text, tag: 'button' });
  assert.equal(socialActionToBlock({ type: 'click_ref' }, button('Нравится'), 'открой видео про котов'), 'like');
  assert.equal(socialActionToBlock({ type: 'click_ref' }, button('Like this video'), 'открой видео про котов и лайкни'), null);
  assert.equal(socialActionToBlock({ type: 'click_ref' }, button('Не нравится'), 'открой видео'), 'dislike');
  assert.equal(socialActionToBlock({ type: 'click_ref' }, button('Подписаться'), 'подпишись на канал'), null);
  assert.equal(socialActionToBlock({ type: 'click_ref' }, button('Поделиться'), 'найди видео'), 'share');
  const page = (title: string, text: string, els: any[] = []) => ({ title, text_sample: text, interactive_elements: els, url: 'https://ya.ru/' }) as any;
  assert.ok(showsHumanCheck(page('Вы не робот?', 'Подтвердите, что запросы отправляли вы, а не робот', [{ role: 'checkbox', tag: 'input', text: 'Я не робот' }])));
  assert.ok(!showsHumanCheck(page('Кинопоиск', 'Фильмы и сериалы. '.repeat(80))));
});

test('avisos do agente em russo', () => {
  assert.match(saidInRussian('⚠️ Safety pause — this involves payment. I will click "Оплатить". Do you want me to continue?')!, /это оплата.*«Оплатить»/);
  assert.match(saidInRussian('Magic done! 10 images of "Эвереста" saved to Downloads/Эвереста/')!, /^Фото скачано: 10, «Эвереста»\. Папка: Downloads\/Эвереста\/$/);
  assert.match(saidInRussian('1 image of "кота" generated and saved to Downloads/x/')!, /^Картинок создано: 1/);
  assert.equal(saidInRussian('Step 3: thinking...'), 'Шаг 3: думаю…');
  assert.equal(saidInRussian('Success — видео открыто'), 'Получилось: видео открыто');
  assert.equal(saidInRussian('Failed. Страница не изменилась'), 'Не вышло: Страница не изменилась');
  assert.equal(saidInRussian('pulling 3f2a 42%'), 'Скачивание 42%');
  assert.equal(saidInRussian('На странице нашлось три варианта.'), null);
});

test('pergunta sobre uma imagem leva a foto da tela', () => {
  for (const s of ['что на картинке?', 'какого цвета машина', 'опиши фотографию']) assert.ok(looksLikeVisualIntent(s), s);
  assert.ok(looksLikeTextReadIntent('прочитай текст на картинке') && !looksLikeTextReadIntent('прочитай статью'));
});

test('achar o que a pessoa já abriu', () => {
  const now = new Date(2027, 0, 2, 20).getTime(), h = 3_600_000;
  const list = [
    { url: 'https://www.kinopoisk.ru/film/258687/', title: 'Интерстеллар (2014) — смотреть онлайн — Кинопоиск', ts: now - 30 * h },
    { url: 'https://www.youtube.com/watch?v=1', title: 'Смешные котики 2026 - YouTube', ts: now - 3 * h },
    { url: 'https://eda.ru/recepty/supy/borsch', title: 'Борщ классический: пошаговый рецепт', ts: now - 50 * h },
    { url: 'https://www.ozon.ru/product/1', title: 'Кроссовки Nike мужские беговые купить', ts: now - 26 * h },
    { url: 'https://ru.wikipedia.org/wiki/x', title: 'Гагарин, Юрий Алексеевич — Википедия', ts: now - 5 * h },
    { url: 'https://yandex.ru/search/?text=x', title: 'кроссовки nike — Яндекс: нашлось 2 млн', ts: now - 27 * h },
  ];
  const want: Array<[string, number]> = [
    ['открой тот фильм, который мы смотрели, Интерстеллар', 0], ['найди то видео про котиков, которое я смотрел сегодня', 1], ['где я видел те кроссовки?', 3],
    ['вернись на страницу с рецептом борща, которую я читал', 2], ['открой статью про Гагарина, которую я читал утром', 4], ['покажи вчерашние кроссовки', -1], ['Открой, пожалуйста, сайт с кроссовками, на котором я был вчера', 3],
    ['найди в истории борщ', 2], ['открой тот фильм Интерстеллар', 0], ['открой рецепт борща снова', 2],
  ];
  for (const [s, at] of want) { const r = visitedRequest(s, now); if (at < 0) { assert.equal(r, null, s); continue; } assert.ok(r, s); assert.equal(findVisited(list, r!).hits[0]?.url, list[at].url, s); }
  for (const s of ['открой ютуб', 'найди рецепт борща', 'включи песню, которую мы слушали', 'открой файл, который я скачал', 'где купить кроссовки?', 'найди фильм про космос', 'создай игру, которую я видел', 'что ты нашел?', 'где находится Байкал', 'какой фильм посмотреть', 'открой эту страницу в новой вкладке', 'расскажи историю России', 'какая была погода вчера?'])
    assert.equal(visitedRequest(s, now), null, s);
  assert.ok(wantsOther('не тот') && wantsOther('нет, другой') && wantsOther('следующий') && !wantsOther('не открывай'));
  assert.equal(chosenFrom('второй', list), 1); assert.equal(chosenFrom('номер 3', list), 2); assert.equal(chosenFrom('привет', list), -1);
  assert.ok(asksMyName('Как меня зовут?') && !asksMyName('как его зовут?'));
});

test('baixados, outro idioma e avisos finais', () => {
  assert.deepEqual(splitOpenAfter('скачай фото Эвереста и открой его'), { command: 'скачай фото Эвереста', open: true });
  assert.equal(splitOpenAfter('открой ютуб и открой видео').open, false);
  assert.ok(wantsDownloadedFile('открой фото, которое ты скачал') && !wantsDownloadedFile('открой фото котов'));
  const files = [{ path: 'D:/x/эверест.jpg', byAi: true, isPrivate: false }, { path: 'D:/x/Кино.mp3', byAi: true, isPrivate: false }];
  assert.equal(pickRecentFile(files, 'песню, которую ты скачал', false)?.path, 'D:/x/Кино.mp3');
  assert.equal(pickRecentFile(files, 'последнее фото', false)?.path, 'D:/x/эверест.jpg');
  assert.ok(wantsOtherLang('напиши письмо на английском') && !wantsOtherLang('напиши письмо маме'));
  assert.equal(saidInRussian('3 images of "Эвереста"'), 'Фото: «Эвереста», 3 шт.');
  assert.equal(saidInRussian('✅ 12 news for "космос". Top: Ракета (lenta.ru). Panel opened in a tab.'), 'Новостей по запросу «космос»: 12. Главная: Ракета (lenta.ru). Список открыт во вкладке.');
});
