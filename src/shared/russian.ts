// Pedidos escritos em russo. O que o Bah faz sem IA (abrir um site, tocar uma música, baixar fotos, criar um jogo) ele
// reconhece por listas de palavras em pt/en/es espalhadas pelo código; as do russo ficam juntas aqui, e cada reconhecedor
// pergunta primeiro se a frase está em cirílico. \b não enxerga letra russa: a borda da palavra é L e R.
// Não achou? Devolve null e a IA cuida, como em qualquer outra língua.

const L = String.raw`(?<![\p{L}])`, R = String.raw`(?![\p{L}])`;
const words = (alts: string): RegExp => new RegExp(`${L}(?:${alts})${R}`, 'iu');

/** Junta as palavras em russo a uma lista que já existe (as listas do Bah usam \b, que não serve para cirílico). */
export const withRussian = (re: RegExp, ru: string): RegExp => new RegExp(`${re.source}|(?<![а-яё])(?:${ru})(?![а-яё])`, re.flags);

export const isRussian = (msg: string | undefined): boolean => /[а-яё]/i.test(msg || '');

const LEAD = new RegExp(String.raw`^(?:(?:bah|бах|привет|здравствуй(?:те)?|добрый день|слушай(?:те)?|эй|ок(?:ей)?|ну|а|и|так|теперь|давай(?:те)?|пожалуйста|плиз|ты|вы|я|мне|не\s+мог(?:ла|ли)?\s+бы(?:\s+(?:ты|вы))?|мог(?:ла|ли)?\s+бы(?:\s+(?:ты|вы))?|можешь|можете|можно|хочу|хотел(?:а)?\s+бы|нужно|надо|будь(?:те)?\s+добр[аы]?)[\s,!.]+)+`, 'iu');
const ASKS_NICELY = words(String.raw`можешь|можете|можно|мог(?:ла|ли)?\s+бы`);

const bare = (s: string): string => s.replace(/[\s,]*(?<!\p{L})(?:пожалуйста|плиз)(?!\p{L})[\s,]*/giu, ' ').trim()
  .replace(/[\s.!?…]+$/, '').replace(LEAD, '').replace(/[\s,]+для меня$/iu, '').trim();

/** A ordem sem a cortesia em volta ("Привет! Можешь открыть ютуб?" → "открыть ютуб"). null = é pergunta ou texto longo. */
function order(msg: string): string | null {
  let s = String(msg || '').replace(/ё/g, 'е').replace(/Ё/g, 'Е').replace(/\s+/g, ' ').trim();
  if (!s || s.length > 200 || /\n/.test(msg.trim())) return null;
  if (/\?\s*$/.test(s) && !ASKS_NICELY.test(s.slice(0, 40))) return null;
  return bare(s) || null;
}

const ME = String.raw`(?:\s+(?:мне|нам|для меня|пожалуйста|быстро|там|тут))*`;
/** Depois de abrir ou achar ainda há serviço, ou é preciso escolher: quem faz é a IA. */
const MORE = new RegExp(String.raw`(?:,|${L}(?:и|а|затем|потом))\s+(?:(?:потом|затем|там|мне)\s+)*(?:нажми|кликни|купи|закажи|скачай|сравни|отправь|напиши|расскажи|скажи|выбери|включи|открой|прочитай|переведи|добавь|сохрани|покажи|посмотри|сделай|найди|поищи)${R}|${L}сам(?:ый|ая|ое|ые|ую)${R}|${L}(?:лучш|дешевл|последн|новейш)\p{L}*`, 'iu');
/** Aponta para o que está na tela ou é da pessoa. */
const THIS = words(String.raw`эт(?:от|а|о|и|у|ого|ой|ом|им|их|ими)|здесь|тут|сюда|отсюда|мо(?:й|я|е|и|ю|его|ей|их|ем|им|ими)|н[её]м|ней`);
export const pointsHere = (msg: string): boolean => THIS.test(msg) || words(String.raw`на (?:экране|странице|сайте)|текущ\p{L}+`).test(msg);
const clear = (what: string): boolean => what.length > 1 && !MORE.test(what) && !THIS.test(what);

const NUMBERS: Record<string, number> = { один: 1, одну: 1, одно: 1, два: 2, две: 2, пару: 2, три: 3, четыре: 4, пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9, десять: 10, двенадцать: 12, пятнадцать: 15, двадцать: 20, тридцать: 30, пятьдесят: 50, сто: 100, несколько: 12, много: 20 };
const HOW_MANY = String.raw`(?:(\d{1,3}|${Object.keys(NUMBERS).join('|')})\s+)?`;
const count = (said: string | undefined, usual: number, most: number): number => Math.min(most, Math.max(1, said ? NUMBERS[said.toLowerCase()] ?? Number(said) : usual));

// ── Sites ───────────────────────────────────────────────────────────────────────────────────────────
interface Site { label: string; name: string; url: string; find?: string }
const SITES: Site[] = [
  { label: 'YouTube', name: String.raw`(?:you\s?tube|ют[уюь]б\p{L}{0,2})`, url: 'https://www.youtube.com/', find: 'https://www.youtube.com/results?search_query=' },
  { label: 'Google', name: String.raw`(?:google|гугл\p{L}{0,2})`, url: 'https://www.google.com/webhp?hl=ru&pws=0', find: 'https://www.google.com/search?hl=ru&pws=0&q=' },
  { label: 'Яндекс Маркет', name: String.raw`(?:яндекс[\s.]*маркет\p{L}{0,2}|yandex[\s.]*market)`, url: 'https://market.yandex.ru/', find: 'https://market.yandex.ru/search?text=' },
  { label: 'Яндекс Карты', name: String.raw`(?:яндекс[\s.]*карт\p{L}{0,2}|yandex[\s.]*maps)`, url: 'https://yandex.ru/maps/', find: 'https://yandex.ru/maps/?text=' },
  { label: 'Яндекс', name: String.raw`(?:yandex|яндекс\p{L}{0,2})`, url: 'https://ya.ru/', find: 'https://yandex.ru/search/?text=' },
  { label: 'Википедия', name: String.raw`(?:wikipedia|википеди\p{L}{1,2}|вики)`, url: 'https://ru.wikipedia.org/', find: 'https://ru.wikipedia.org/w/index.php?search=' },
  { label: 'ВКонтакте', name: 'vk|вк|вконтакте', url: 'https://vk.com/' },
  { label: 'Rutube', name: String.raw`(?:rutube|рут[уюь]б\p{L}{0,2})`, url: 'https://rutube.ru/', find: 'https://rutube.ru/search/?query=' },
  { label: 'Ozon', name: String.raw`(?:ozon|озон\p{L}{0,2})`, url: 'https://www.ozon.ru/', find: 'https://www.ozon.ru/search/?text=' },
  { label: 'Wildberries', name: String.raw`(?:wildberries|ва[ий]лдбер\p{L}*|вб)`, url: 'https://www.wildberries.ru/', find: 'https://www.wildberries.ru/catalog/0/search.aspx?search=' },
  { label: 'Авито', name: 'avito|авито', url: 'https://www.avito.ru/', find: 'https://www.avito.ru/all?q=' },
  { label: 'AliExpress', name: 'aliexpress|али\\s?экспресс?\\p{L}?', url: 'https://aliexpress.ru/' },
  { label: 'Кинопоиск', name: String.raw`(?:kinopoisk|кинопоиск\p{L}{0,2})`, url: 'https://www.kinopoisk.ru/', find: 'https://www.kinopoisk.ru/index.php?kp_query=' },
  { label: 'Дзен', name: String.raw`(?:dzen|дзен\p{L}{0,2})`, url: 'https://dzen.ru/' },
  { label: 'Telegram', name: String.raw`(?:telegram|телеграм\p{L}{0,2}|телег[ауе])`, url: 'https://web.telegram.org/' },
  { label: 'Instagram', name: String.raw`(?:instagram|инстаграм\p{L}{0,2}|инст[ауе])`, url: 'https://www.instagram.com/' },
  { label: 'Facebook', name: String.raw`(?:facebook|фе[ий]сбук\p{L}{0,2})`, url: 'https://www.facebook.com/' },
  { label: 'X', name: String.raw`(?:twitter|твиттер\p{L}{0,2})`, url: 'https://x.com/', find: 'https://x.com/search?q=' },
  { label: 'TikTok', name: String.raw`(?:tiktok|тик\s?ток\p{L}{0,2})`, url: 'https://www.tiktok.com/' },
  { label: 'GitHub', name: String.raw`(?:github|гитхаб\p{L}{0,2})`, url: 'https://github.com/', find: 'https://github.com/search?q=' },
  { label: 'Reddit', name: String.raw`(?:reddit|реддит\p{L}{0,2})`, url: 'https://www.reddit.com/', find: 'https://www.reddit.com/search/?q=' },
  { label: 'Gmail', name: String.raw`(?:gmail|г[ем]{1,2}[аэе]?[ий]л\p{L}{0,2}|джимейл\p{L}{0,2})`, url: 'https://mail.google.com/' },
];
const AT = String.raw`(?:(?:на|в|во)\s+)?(?:(?:сайт\p{L}{0,2}|страниц\p{L}{1,2}|портал\p{L}{0,2})\s+)?`;
const named = (said: string): Site | undefined => SITES.find(s => new RegExp(`^${AT}(?:${s.name})$`, 'iu').test(said.trim()));
const ANY_SITE = `(?:${SITES.map(s => s.name).join('|')})`;

const OPEN = String.raw`(?:откро(?:й|йте)|открыть|открывай|зайди(?:те)?|зайти|перейди(?:те)?|перейти|запусти(?:ть)?|покажи)`;
const FIND = String.raw`(?:найди(?:те)?|найти|поищи(?:те)?|ищи|искать|поискать|посмотри)`;
const OPEN_IT = new RegExp(String.raw`^${OPEN}${ME}\s+(${AT}${ANY_SITE})$`, 'iu');
const THERE_FIND = new RegExp(String.raw`^(?:${OPEN}${ME}\s+(${AT}${ANY_SITE})[\s,]+(?:и\s+|там\s+|потом\s+)*${FIND}|${FIND}${ME}\s+((?:на|в)\s+(?:сайте\s+)?${ANY_SITE}))${ME}[\s,:]+(\S.*)$`, 'iu');
const FIND_THERE = new RegExp(String.raw`^${FIND}${ME}\s+(\S.*?)\s+((?:на|в)\s+(?:сайте\s+)?${ANY_SITE})$`, 'iu');
const GOOGLE_IT = /^(?:за|по)гугли(?:те|ть)?\s+(\S.*)$/iu;
const PICTURES = new RegExp(String.raw`^(?:покажи|показать|посмотреть|${FIND})${ME}\s+(?:(?:какие-нибудь|красивые|разные)\s+)?(?:картинки|фото|фотографии|фотки|изображения)\s+(?:(?:с|со|про|на\s+тему)\s+)?(\S.*)$`, 'iu');

export interface SiteAsked { url: string; say: 'open' | 'search' | 'images'; site: string; what: string }
/** "Открой ютуб", "найди гитару на озоне", "покажи фото котов": o endereço pronto. */
export function siteAsked(msg: string): SiteAsked | null {
  const s = order(msg);
  if (!s) return null;
  const go = (site: Site | undefined, what: string): SiteAsked | null => {
    // "Найди статью про Байкал": procura por Байкал.
    const q = what.replace(/^(?:стать\p{L}+|страниц\p{L}+|информаци\p{L}+|видео|ролики?)\s+(?:про|о|об)\s+/iu, '').replace(/^["«“]+|["»”]+$/g, '').trim();
    return site?.find && clear(q) ? { url: site.find + encodeURIComponent(q), say: 'search', site: site.label, what: q } : null;
  };
  const open = OPEN_IT.exec(s), site = open && named(open[1]);
  if (site) return { url: site.url, say: 'open', site: site.label, what: '' };
  const there = THERE_FIND.exec(s);
  if (there) return go(named(there[1] || there[2]), there[3]);
  const find = FIND_THERE.exec(s);
  if (find) return go(named(find[2]), find[1]);
  const google = GOOGLE_IT.exec(s);
  if (google) return go(SITES[1], google[1]);
  const pics = PICTURES.exec(s);
  return pics && clear(pics[1]) ? { url: `https://www.google.com/search?hl=ru&pws=0&udm=2&q=${encodeURIComponent(pics[1])}`, say: 'images', site: 'Google', what: pics[1] } : null;
}
/** "Ютуб", "сайт озон" → o endereço dele. */
export const siteUrl = (name: string): string | null => named(name.replace(/[.,;!?]+$/, ''))?.url ?? null;

const NEW_TAB = [
  new RegExp(String.raw`^(?:открой(?:те)?|открыть|создай|создать)${ME}(?:\s+(?:еще|одну|новую|пустую))*\s+вкладку(?:\s+(?:и\s+)?(?:с|со|(${FIND}))\s+(\S.*))?$`, 'iu'),
  new RegExp(String.raw`^(?:открой(?:те)?|открыть)${ME}()\s+в\s+(?:новой|другой|отдельной)\s+вкладке\s+(\S.*)$`, 'iu'),
  new RegExp(String.raw`^(?:открой(?:те)?|открыть)${ME}()\s+(\S.*?)\s+в\s+(?:новой|другой|отдельной)\s+вкладке$`, 'iu'),
];
export function tabAsked(msg: string): { kind: 'blank' | 'site' | 'search'; what: string } | null {
  const s = order(msg), m = s && NEW_TAB.map(re => re.exec(s)).find(Boolean);
  if (!m) return null;
  const what = (m[2] || '').replace(new RegExp(`^${AT}`, 'iu'), '').trim();
  if (!what) return { kind: 'blank', what: '' };
  return clear(what) ? { kind: m[1] ? 'search' : 'site', what } : null;
}

// ── Música e vídeo ──────────────────────────────────────────────────────────────────────────────────
const PLAY = String.raw`(?:включи(?:те|ть)?|поставь(?:те)?|поставить|сыграй|проиграй|воспроизведи|послушать|запусти(?:ть)?)`;
const SONG = new RegExp(String.raw`^${PLAY}${ME}\s+(?:(?:какую-нибудь|какую-то|любую|другую|одну)\s+)?(песн\p{L}+|музык\p{L}+|трек\p{L}*|композици\p{L}+|саундтрек\p{L}*)\s+(\S.*)$`, 'iu');
/** "Включи песню Кино" → "Кино". Sem dizer qual, null. */
export function songAsked(msg: string): string | null {
  const s = order(msg), m = s && SONG.exec(s);
  if (!m || !clear(m[2])) return null;
  const what = m[2].replace(/^(?:группы|исполнител[яь]|певц?[аы]|певицы|под названием|от)\s+/iu, '').replace(/\s+(?:на|в|с)\s+(?:you\s?tube|ют[уюь]б\p{L}*)$/iu, '').replace(/^["«“]+|["»”]+$/g, '').trim();
  return /^(?:для|из|про|о|об|в|на|с|со)\s/iu.test(what) ? `музыка ${what}` : what || null;
}
const MUSIC = String.raw`(?:\s+(?:музыку|песню|песни|трек|звук|ее|его))?`;
const MUSIC_ORDERS: Array<['pause' | 'resume' | 'next' | 'close', RegExp]> = [
  ['pause', new RegExp(String.raw`^(?:пауза|(?:поставь|поставить)${MUSIC}\s+на\s+паузу|останови(?:ть)?${MUSIC}|приостанови(?:ть)?${MUSIC}|стоп)$`, 'iu')],
  ['resume', new RegExp(String.raw`^(?:продолж(?:и|ить|ай)${MUSIC}|играй(?:\s+дальше)?|сними\s+с\s+паузы|включи\s+(?:снова|обратно|опять))$`, 'iu')],
  ['next', new RegExp(String.raw`^(?:дальше|следующ\p{L}+${MUSIC}|(?:включи|поставь|давай)\s+(?:следующую|другую)${MUSIC}|переключи${MUSIC}|пропусти${MUSIC}|друг(?:ую|ая)${MUSIC})$`, 'iu')],
  ['close', /^(?:выключи(?:ть)?|выруби|закрой|убери)\s+(?:музыку|песню|звук)$/iu],
];
export const musicSaid = (msg: string): 'pause' | 'resume' | 'next' | 'close' | null => { const s = order(msg); return (s && MUSIC_ORDERS.find(([, re]) => re.test(s))?.[0]) || null; };

// ── O que o Bah faz direto (os mesmos atalhos do pt/en/es, para a IA local) ─────────────────────────
const SAVE = String.raw`(?:(?:найди\s+и\s+)?скача(?:й|йте|ть)|загрузи(?:ть)?|сохрани(?:ть)?)`;
const PHOTOS = new RegExp(String.raw`^${SAVE}${ME}\s+${HOW_MANY}(?:(красивы|больши|разны|качественны|хороши)(?:х|е)\s+)?(?:фото|фотографи\p{L}+|фотк\p{L}+|фоток|картин\p{L}+|изображени\p{L}+|обо(?:и|ев))\s+(?:(?:с|со|про|на\s+тему)\s+)?(\S.*)$`, 'iu');
const DRAW = new RegExp(String.raw`^(?:(?:нарисуй|нарисовать)${ME}(?:\s+(?:картинку|рисунок|изображение)(?:\s+(?:с|со))?)?|(?:создай|создать|сделай|сделать|сгенерируй|придумай)${ME}\s+(?:картинку|изображение|рисунок|иллюстрацию|арт|обои)(?:\s+(?:с|со|на\s+тему))?)\s+(\S.*)$`, 'iu');
const MEDIA = new RegExp(String.raw`^${SAVE}${ME}\s+(?:(песн\p{L}+|музык\p{L}+|трек\p{L}*|mp3|аудио)|видео|клип|ролик|видеоролик)\s+(?:(?:с|со|про|о|об)\s+)?(\S.*)$`, 'iu');
const VIDEO = new RegExp(String.raw`^(?:${PLAY}|${OPEN}|${FIND}|посмотреть)${ME}\s+(?:видео|ролик|клип|видеоролик)\s+((?:о\s+том,?\s+)?\S.*)$`, 'iu');
const PLAYLIST = new RegExp(String.raw`^(?:создай|создать|сделай|сделать|собери|собрать|составь)${ME}\s+плейлист\s+(?:из\s+)?${HOW_MANY}(?:песен|песни|треков|трека)?\s*(?:(?:с|со|группы|исполнителя|в\s+стиле|из\s+песен)\s+)?(\S.*)$`, 'iu');

export type Quick =
  | { type: 'harvest_images'; query: string; count: number; min_width: number }
  | { type: 'generate_image'; prompt: string; count: number }
  | { type: 'download_video'; query: string; audio_only?: boolean; count: number }
  | { type: 'open_video'; query: string }
  | { type: 'create_playlist'; songs: string[]; artist: string; count: number };
/** weak = só a IA local precisa da playlist montada por fora. */
export function quickAsked(msg: string, weak = false): Quick | null {
  const s = order(msg);
  if (!s || /https?:\/\/|www\./i.test(s)) return null;
  let m = PHOTOS.exec(s);
  if (m) {
    const query = m[3].replace(/[\s,]+(?:в\s+)?(?:хорошем|высоком|лучшем)\s+качестве$|[\s,]+(?:в\s+)?(?:hd|4k)$/iu, '').trim();
    return clear(query) ? { type: 'harvest_images', query, count: count(m[1], 12, 100), min_width: m[2] || query !== m[3] ? 1000 : 600 } : null;
  }
  if ((m = DRAW.exec(s))) return clear(m[1]) ? { type: 'generate_image', prompt: m[1], count: 1 } : null;
  if ((m = MEDIA.exec(s))) return clear(m[2]) ? { type: 'download_video', query: m[2], ...(m[1] ? { audio_only: true } : {}), count: 1 } : null;
  if ((m = PLAYLIST.exec(s))) return weak && clear(m[2]) ? { type: 'create_playlist', songs: [], artist: m[2], count: count(m[1], 10, 12) } : null;
  if ((m = VIDEO.exec(s))) {
    const query = m[1].replace(/^(?:о\s+том,?\s+|(?:о|об|про|с|со|на\s+тему)\s+)/iu, '');
    return clear(query) && !named(query) ? { type: 'open_video', query } : null;
  }
  return null;
}

const VAGUE: Array<[string, RegExp]> = [
  ['playlist', /^(?:создай|создать|сделай|сделать|собери|составь)(?:\s+мне)?\s+плейлист$/iu],
  ['download', /^(?:скачай|скачать|загрузи)(?:\s+мне)?(?:\s+(?:песню|музыку|видео|клип|фильм|фото|картинку|картинки|файл|что-нибудь))?$/iu],
  ['play', /^(?:включи|включить|поставь|открой|запусти)(?:\s+мне)?(?:\s+(?:какую-нибудь|какое-нибудь|какой-нибудь))?\s+(?:песню|музыку|видео|клип|фильм|что-нибудь)$/iu],
  ['image', /^(?:нарисуй|создай|сделай|сгенерируй)(?:\s+мне)?\s+(?:картинку|изображение|рисунок|что-нибудь)$/iu],
  ['price', /^(?:сколько\s+(?:это\s+)?стоит|сравни\s+цены|узнай\s+цену|цена)$/iu],
  ['search', /^(?:найди|поищи|ищи)(?:\s+мне)?(?:\s+(?:что-нибудь|кое-что))?$/iu],
];
/** Faltou dizer o quê ("включи музыку"): o Bah pergunta, na hora. */
export function vagueAsked(msg: string): string | null {
  const s = order(msg.replace(/\?\s*$/, ''));
  return (s && VAGUE.find(([, re]) => re.test(s))?.[0]) || null;
}

// ── Criar numa aba ──────────────────────────────────────────────────────────────────────────────────
const MAKE = String.raw`(?:созда(?:й|йте|ть)|сдела(?:й|йте|ть)|напиши(?:те)?|написать|придума(?:й|ть)|разработа(?:й|ть)|построй|собери|сгенерируй|запрограммируй)`;
const THING = String.raw`(?:(?:мини-?)?(?:игр(?:у|а|ушку)|сайт|страниц[уа]|страничк[уа]|веб-?страниц[уа]|лендинг|приложение|калькулятор|таймер|секундомер|часы|анимаци[юя]|симулятор|конвертер|викторин[уа]|головоломк[уа]|рисовалк[уа]|тетрис|змейк[уа]|платформер|шутер|сап[её]р|судоку|пазл|пианино|метроном|гонк[уи]|аркад[уа]))`;
const ADJECTIVES = String.raw`(?:(?:какую-нибудь|какой-нибудь|еще|одну|один|свою|свой|2d|3d|[\p{L}-]+(?:ую|юю|ый|ий|ой|ое|ее|ая|яя|ые|ие))\s+){0,4}`;
const BUILDS = new RegExp(String.raw`^${MAKE}${ME}\s+${ADJECTIVES}${THING}${R}`, 'iu');
const WANTS = new RegExp(String.raw`^(?:хочу|хотел(?:а)?\s+бы|нуж(?:на|ен|но)|мне\s+нуж(?:на|ен|но))${ME}\s+${ADJECTIVES}${THING}${R}`, 'iu');
const ELSEWHERE = new RegExp(String.raw`https?:\/\/|\b[\w-]+\.[a-z]{2,6}(?=[\s/]|$)|${L}(?:на|в|во)\s+(?:${ANY_SITE}|wix|тильд\p{L}*|notion|canva|figma|scratch|roblox)${R}|${L}в\s+этом\s+(?:редакторе|проекте)${R}|${L}на\s+этой\s+странице${R}`, 'iu');
/** "Создай игру про космос": true. "Хочу игру про космос": 'maybe', a IA decide se é criar ou achar pronto. */
export function buildAsked(msg: string): boolean | 'maybe' {
  const raw = String(msg || '').replace(/ё/g, 'е').trim(), s = bare(raw);
  if (ELSEWHERE.test(raw)) return false;
  return BUILDS.test(s) ? true : raw.length < 500 && !/\?\s*$/.test(raw) && WANTS.test(raw) ? 'maybe' : false;
}
/** Olhando uma criação, o que se escreve é uma mudança nela, a não ser elogio, pergunta ou outra tarefa. */
export function changeAsked(msg: string): boolean {
  const s = String(msg || '').trim();
  if (/\?\s*$/.test(s) || /https?:\/\//i.test(s) || words(String.raw`плейлист\p{L}*|почт\p{L}+|gmail|телеграм\p{L}*|whats\s?app`).test(s)) return false;
  if (/^(?:очень\s+|как\s+)?(?:круто|класс\p{L}*|супер|отлично|здорово|спасибо|молодец|красиво|нравится|мне\s+нравится|идеально|хорошо|ок(?:ей)?|привет|ого|вау)(?![\p{L}])[^,]{0,30}$/iu.test(s)) return false;
  return !new RegExp(String.raw`^(?:${OPEN}|${FIND}|${PLAY}|${SAVE}|закрой|закрыть|переведи|перескажи|расскажи|что|кто|как|где|когда|почему|зачем|какой|какая|какие|сколько)${R}`, 'iu').test(s);
}
export const stopAsked = (msg: string): boolean => /^(?:стоп|останови(?:сь|те|ть)?|хватит|прекрати|отмена|отмени)[\s.!]*$/iu.test(msg.trim());
export const pauseAsked = (msg: string): boolean | null => { const m = musicSaid(msg); return m === 'pause' ? true : m === 'resume' ? false : null; };
export const saveAsked = (msg: string): boolean => new RegExp(String.raw`^${SAVE}${ME}(?:\s+(?:ее|его|это|эту|этот|мою|мой))?(?:\s+${THING})?(?:\s+(?:на|в)\s+\p{L}[\p{L}\s]{0,25})?$`, 'iu').test(order(msg) ?? '');
export const creationAsked = (msg: string): boolean => new RegExp(String.raw`^(?:${OPEN}|верни|поиграть\s+в)${ME}(?:\s+(?:мою|мой|эту|этот|последнюю))?\s+${THING}(?:\s+(?:снова|опять|еще\s+раз))?$`, 'iu').test(order(msg) ?? '');

// ── O que a pessoa já abriu ("открой тот фильм, который мы смотрели") ───────────────────────────────
const TIMES = String.raw`(?:позавчера|вчера(?:\s+(?:вечером|утром|днем|ночью))?|сегодня(?:\s+(?:утром|днем|ночью))?|утром|недавно|только\s+что|на\s+прошлой\s+неделе|в\s+прошлом\s+месяце|на\s+днях|раньше|до\s+этого|в\s+прошлый\s+раз|уже|тогда)`;
const SEEN = String.raw`(?:(?:по|у|про|до)?(?:смотре|виде|чита|открыва|иска|находи|посеща|заходи|игра|выбира|сравнива|листа|изуча|слуша)л[аи]?|наш(?:ел|ла|ли)|был[аи]?|закрыл[аи]?|начал[аи]?(?:\s+(?:смотреть|читать))?|потерял[аи]?|остановил(?:ся|ась|ись))`;
const WHICH = String.raw`(?:(?:на|в|о|об|про|с)\s+)?(?:котор\p{L}{2,3}|что|где|чем)`;
const WE = String.raw`(?:я|мы)`;
const DONE = new RegExp(String.raw`${L}(?:${WHICH}\s+(?:${TIMES}\s+)*(?:${WE}\s+)?(?:${TIMES}\s+)*${SEEN}(?:\s+${WE})?|${WE}\s+(?:${TIMES}\s+)*${SEEN})(?:\s+(?:там|тут|здесь))?${R}`, 'iu');
const SEEN_OPEN = new RegExp(String.raw`^(?:(?:давай|хочу)\s+)?(?:${OPEN}|${FIND}|верни(?:сь|те)?|вернуться|вернемся|продолж(?:и|им|ай|ить)|досмотр\p{L}+|дочита\p{L}+|включи|напомни|помнишь)(?:\s+(?:смотреть|читать))?${ME}${R}`, 'iu');
const SEEN_WHERE = new RegExp(String.raw`^(?:а\s+)?(?:где|куда|как\s+называ\p{L}+|как(?:ой|ую|ая|ое|ие)|на\s+каком|в\s+каком|что\s+за)${R}`, 'iu');
const THAT_ONE = words(String.raw`т(?:от|а|о|у|е|ой|ом|ем|ех|еми)(?:\s+сам\p{L}+)?`);
const WHAT_KIND = String.raw`(?:фильм\p{L}*|видео|ролик\p{L}*|сериал\p{L}*|мультфильм\p{L}*|мультик\p{L}*|сайт\p{L}*|страниц\p{L}*|страничк\p{L}*|стат(?:ья|ью|ьи|ье|ей)|рецепт\p{L}*|новост\p{L}*|игр(?:а|у|ы|е|ой)|магазин\p{L}*|товар\p{L}*|курс\p{L}*|урок\p{L}*|ссылк\p{L}*|форум\p{L}*|обзор\p{L}*)`;
const DAY_SAID = new RegExp(String.raw`${L}(?:(позавчера(?:шн\p{L}+)?)|(вчера(?:шн\p{L}+)?(?:\s+(?:вечером|утром|днем|ночью))?)|(сегодня(?:шн\p{L}+)?(?:\s+(?:утром|днем))?|только\s+что)|(на\s+прошлой\s+неделе|на\s+днях|недавно)|(в\s+прошлом\s+месяце))${R}`, 'iu');
const IN_HISTORY = words(String.raw`(?:(?:в|из)\s+)?(?:мо\p{L}+\s+)?истори(?:и|ю)(?:\s+(?:просмотров|браузера))?`);
const ONCE_MORE = words(String.raw`снова|опять|еще\s+раз|заново|обратно|в\s+прошлый\s+раз`);
const NOT_SEEN = new RegExp(String.raw`https?:\/\/|${L}(?:файл\p{L}*|папк\p{L}+|загруз\p{L}+|скача\p{L}+|почт\p{L}+|письм\p{L}+|сообщени\p{L}+|вкладк\p{L}+|телеграм\p{L}*|корзин\p{L}+|песн\p{L}+|музык\p{L}+|трек\p{L}*|альбом\p{L}*|плейлист\p{L}*|ты|вы)${R}|(?:,|${L}и)\s+(?:потом\s+)?(?:нажми|купи|скачай|сравни|перескажи|переведи|отправь|напиши|сделай|заполни|закажи|добавь)${R}`, 'iu');
const LINKING = new Set('я мы ты он она оно они мне нам меня нас это этот эта эту эти тот та то ту те той том тем тех самый самую самое самая и или а но да же ли бы в во на о об обо про с со к ко по за из от до у для при над под что кто где как какой какая какую какое какие каком который которая которую которое которые котором которой которых там тут здесь был была было были есть быть очень еще уже снова опять раз один одна одну одно открой открыть найди найти покажи включи вернись верни продолжим продолжи вчера позавчера сегодня недавно вчерашний вчерашнюю вчерашнее назывался называлась называется помнишь пожалуйста'.split(' '));
export const isLinking = (w: string): boolean => LINKING.has(w);
/** "Звёздные войны" e "звёздных войн", "Гагарина" e "Гагарин": a mesma palavra com outro final. */
export function sameRussian(a: string, b: string): boolean {
  if (!isRussian(a) || !isRussian(b)) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const long = Math.max(a.length, b.length);
  return i >= 3 && i >= long - (long > 5 ? 3 : 2);
}
export interface SeenAsked { subject: string; page: boolean; soft: boolean; day?: 1 | 2 | 3 | 4 | 5 }
export function seenAsked(msg: string): SeenAsked | null {
  const s = order(String(msg || '').replace(/\?\s*$/, '')) ?? '';
  if (s.length < 8 || s.length > 200 || NOT_SEEN.test(s)) return null;
  const open = SEEN_OPEN.test(s), where = SEEN_WHERE.test(s), past = DONE.test(s), that = THAT_ONE.test(s);
  const thing = words(WHAT_KIND).test(s), day = DAY_SAID.exec(s), history = IN_HISTORY.test(s), again = ONCE_MORE.test(s);
  const yes = open ? past || (thing && !!day && (that || /шн/.test(day[0]))) || (history && /\s/.test(s)) : where && past && (that || thing || !!day);
  const soft = !yes && open && ((that && thing) || (again && thing));
  if (!yes && !soft) return null;
  let rest = s;
  for (const re of [DONE, SEEN_OPEN, IN_HISTORY, DAY_SAID, SEEN_WHERE, ONCE_MORE, THAT_ONE]) rest = rest.replace(re, ' ');
  return { subject: rest.replace(/[,;:!?«»"]+/g, ' ').replace(/\s+/g, ' ').trim(), page: words(String.raw`сайт\p{L}*|страни\p{L}+|магазин\p{L}*|товар\p{L}*`).test(s), soft, ...(day ? { day: (day.slice(1).findIndex(Boolean) + 1) as 1 | 2 | 3 | 4 | 5 } : {}) };
}
export const isKind = (w: string): boolean => new RegExp(`^${WHAT_KIND}$`, 'iu').test(w);
/** "Не тот", "другой": a próxima da lista. */
export const otherAsked = (msg: string): boolean => /^(?:нет[\s,]+)?(?:(?:это\s+)?не\s+(?:тот|та|то|те|этот|эта|это)(?:\s+\p{L}+)?|(?:открой\s+|покажи\s+)?(?:друг(?:ой|ая|ое|ую)|следующ(?:ий|ая|ее|ую)))[\s.!]*$/iu.test(String(msg || '').trim());
/** "Второй", "номер 2", "первую": a posição na lista, ou -1. */
export function numberAsked(msg: string): number {
  const m = /^(?:(?:давай|открой|покажи|наверное|кажется|это)\s+)*(?:номер\s+)?(\S+?)(?:\s+(?:вариант|сайт|страница|ссылка))?[\s.!]*$/iu.exec(String(msg || '').trim().replace(/ё/g, 'е'));
  return m ? [/^(?:1|один|перв\p{L}+)$/iu, /^(?:2|два|втор\p{L}+)$/iu, /^(?:3|три|трет\p{L}+)$/iu, /^(?:4|четыре|четверт\p{L}+)$/iu, /^(?:5|пять|пят(?:ый|ая|ую|ое))$/iu].findIndex(re => re.test(m[1])) : -1;
}
export const myNameAsked = (msg: string): boolean => /^(?:а\s+)?(?:ты\s+(?:знаешь|помнишь)[\s,]+)?как\s+меня\s+зовут[\s?!.]*$/iu.test(String(msg || '').trim());

// ── Conversa, pesquisa ou tarefa? (IA local; na nuvem tudo é tarefa e ela decide) ───────────────────
const HELLO = /^(?:привет\p{L}*|здравствуй(?:те)?|добрый\s+(?:день|вечер)|доброе\s+утро|спасибо(?:\s+большое)?|благодарю|пока|до\s+свидания|как\s+дела)[\s!.,?)]*$/iu;
const ABOUT_ME = new RegExp(String.raw`^(?:что|кто|как)\s+(?:(?:ты|вы|тебя|вас)\s+)?(?:(?:еще\s+)?(?:умее(?:шь|те)|може(?:шь|те)|зовут|така?я?о?й|такие))(?:\s+(?:ты|вы|делать|тебя|вас))*[\s?.!]*$`, 'iu');
const PAGE = new RegExp(String.raw`${L}(?:эт(?:а|у|ой|от|ом|о)\s+(?:страниц\p{L}+|вкладк\p{L}+|стать\p{L}+|видео|текст\p{L}*|сайт\p{L}*)|о\s+ч[её]м\s+(?:здесь|тут|страница|статья|видео|текст|сайт)|перескажи|резюмируй|кратко|вкратце|переведи\s+(?:страницу|статью|текст|это))${R}`, 'iu');
const ACTS = new RegExp(String.raw`^(?:${OPEN}|${PLAY}|${SAVE}|${MAKE}|закро(?:й|йте)|закрыть|нажми(?:те)?|нажать|кликни|купи(?:ть)?|закажи|заказать|добавь|добавить|убери|удали(?:ть)?|заполни(?:ть)?|введи|отправь|отправить|опубликуй|подпишись|отпишись|войди|войти|выйди|зарегистрируй\p{L}*|забронируй|забронировать|оформи(?:ть)?|прокрути|листай|поставь|нарисуй|перемести|перетащи|переименуй|лайкни|прокомментируй|ответь\s+на\s+(?:письмо|комментарий)|проверь\s+почту|повтори)${R}`, 'iu');
/** Mexer no vídeo que está aberto: "пауза", "продолжай", "сделай погромче". */
const PLAYER = /^(?:пауза|останови(?:те)?|приостанови|продолж(?:ай|и|ить)|дальше|следующее\s+видео|(?:вы|в)ключи(?:те)?\s+(?:звук|видео|субтитры)|перемотай|(?:сделай\s+)?(?:по)?(?:громче|тише))(?![\p{L}])/iu;
const WH = /^(?:что|кто|как|какой|какая|какое|какие|каков\p{L}*|сколько|когда|где|куда|откуда|почему|зачем|чей|чья|чье|можно\s+ли|правда\s+ли|есть\s+ли)(?![\p{L}])/iu;
const LOOKS_UP = new RegExp(String.raw`^(?:${FIND}|узнай|расскажи|объясни|покажи|сравни|посоветуй|подскажи|порекомендуй|проверь)${R}|${L}(?:новост\p{L}+|погод\p{L}+|курс\s+\p{L}+|лучш\p{L}+|цен[аыу]|стоимость|расписание|рецепт\p{L}*|отзыв\p{L}*)${R}`, 'iu');

/** pageOpen = há uma página de verdade aberta na aba. null = papo ou não deu para saber. */
export function routeOf(msg: string, pageOpen: boolean): 'action' | 'page' | 'web' | 'chat' | null {
  const raw = String(msg || '').replace(/ё/g, 'е').trim();
  if (HELLO.test(raw) || ABOUT_ME.test(raw)) return 'chat';
  const s = order(raw) ?? raw;
  if (ACTS.test(s) || (pageOpen && PLAYER.test(s))) return 'action';
  if (pageOpen && PAGE.test(raw)) return 'page';
  const asks = WH.test(s) || /\?\s*$/.test(raw);
  if (asks && pageOpen && pointsHere(raw)) return 'page';
  if (asks && words('ты|вы|тебе|тебя|твой|твоя').test(raw)) return 'chat';
  return asks || LOOKS_UP.test(s) ? 'web' : null;
}
export const asksAboutBah = (msg: string): boolean => /умее|може/i.test(msg) && ABOUT_ME.test(String(msg).replace(/ё/g, 'е').trim());
export const saysYes = (msg: string): boolean => /^(?:да(?:\s+(?:пожалуйста|конечно|давай))?|давай(?:те)?|ага|угу|конечно|хорошо|ладно|ок(?:ей)?|можно|сделай|делай|хочу|поехали|именно|верно|точно)[\s.!,)]*$/iu.test(msg.trim()) && msg.trim().length <= 28;

// ── Avisos do agente (escritos em inglês no código) ─────────────────────────────────────────────────
// Só o que pede algo à pessoa ou fecha a tarefa. O resto é a própria IA quem escreve, já em russo.
const SAID: Array<[RegExp, string | ((m: RegExpMatchArray) => string)]> = [
  [/^Solve the captcha\/verification manually|^Human\/captcha verification detected on /, 'Сайт хочет убедиться, что вы не робот. Пройдите проверку на странице и нажмите «Продолжить».'],
  [/^Log in or create the account manually|^This site \(.*?\) requires login|^Login form detected on |^Google login was not completed/, 'Сайт просит войти в аккаунт. Войдите на странице и нажмите «Продолжить».'],
  [/^If you have access, sign in manually|^Content blocked by a paywall on /, 'Эта страница только для подписчиков. Если у вас есть аккаунт, войдите и нажмите «Продолжить». Если нет, можно поискать на другом сайте.'],
  [/^\S+ is asking for its app, an extension or SMS\/2FA /, 'Сайт просит приложение, расширение или код. Посмотрите на страницу, а потом нажмите «Продолжить».'],
  [/^⚠️ Safety pause .*?involves (.+?)\. I will (?:click|fill in|open) "(.*)"\. Do you want me to continue/s, m => `⚠️ Нужно ваше разрешение: ${RISK[m[1]] ?? 'это действие нельзя отменить'}. Кнопка или файл: «${m[2]}». Продолжить?`],
  [/^Task time limit reached \((\d+) min\)/, m => `Время на задачу вышло (${m[1]} мин), работа остановлена.`],
  [/^Stopped: the AI kept repeating/, 'ИИ повторял одно и то же действие и не продвинулся. Попробуйте сформулировать задачу иначе или откройте нужную страницу сами и попросите снова.'],
  [/^(?:Task cancell?ed|Cancell?ed before acting|✖️ (?:You )?cancell?ed)/i, 'Отменено.'],
  [/^(?:✅ )?Opened the video: (.+)$/s, m => `Открыто видео: ${m[1]}`],
  [/^(?:✅ )?(?:▶️ )?Played the video on this page/, '▶️ Видео на странице включено.'],
  [/^(?:✅ )?Playlist "(.+?)".*? with (\d+) of (\d+) songs/s, m => `✅ Плейлист «${m[1]}» создан в вашем аккаунте. Песен: ${m[2]} из ${m[3]}. Уже играет.`],
  [/^(?:✅ )?Opened (\d+) tab\(s\) with videos of "(.+?)"/, m => `Видео по запросу «${m[2]}» открыты во вкладках: ${m[1]}.`],
  [/^(?:✅ )?(?:Magic done! )?(\d+) images? of "(.+?)" (generated and )?saved to (Downloads\/.*)$/s, m => `${m[3] ? 'Картинок создано' : 'Фото скачано'}: ${m[1]}, «${m[2]}». Папка: ${m[4]}`],
  [/^(?:✅ )?(Song|Video) downloaded and saved to Downloads: (.+)$/s, m => `${m[1] === 'Song' ? 'Песня скачана' : 'Видео скачано'} в «Загрузки»: ${m[2]}`],
  [/^(?:✅ )?(\d+) (songs|videos) downloaded and saved to Downloads: (.+)$/s, m => `${m[2] === 'songs' ? 'Песен' : 'Видео'} скачано в «Загрузки»: ${m[1]}. ${m[3]}`],
  [/^Downloaded and opened: (.+)$/s, m => `Скачано и открыто: ${m[1]}`],
  [/^💾 Downloaded: (.+)$/s, m => `💾 Скачано: ${m[1]}`],
  [/^Step (\d+): observing the page/, m => `Шаг ${m[1]}: смотрю на страницу…`],
  [/^Step (\d+): thinking/, m => `Шаг ${m[1]}: думаю…`],
  [/^Recognized intent: (.+)$/s, 'Понятно, приступаю.'],
  [/^Paused for manual help/, 'Пауза: нужна ваша помощь.'],
  [/^(?:▶️ continuing after your help|Continuing after the manual)/, '▶️ Продолжаю после вашей помощи.'],
  [/^Canceling task/, 'Останавливаю…'],
  [/^✅ You confirmed/, '✅ Вы разрешили, продолжаю.'],
  [/^🚪 Closed a cookie/, '🚪 Закрыто уведомление о файлах cookie.'],
  [/^Loop detected/, 'Действие повторяется, пробую иначе.'],
  [/^🎬 Looking for (?:a video|(\d+) videos) of "(.+?)"/, m => `🎬 Ищу видео: «${m[2]}»…`],
  [/^🎵 (?:Building the playlist|Picking|Finding|Top)/, '🎵 Подбираю песни…'],
  [/^🎶 Creating the playlist "(.+?)"/, m => `🎶 Создаю плейлист «${m[1]}»…`],
  [/^🎨 Generating .*? of "(.+)"…$/s, m => `🎨 Рисую: «${m[1]}»…`],
  [/^🪄 Harvesting (\d+) images of "(.+?)"/, m => `🪄 Ищу фото: «${m[2]}», ${m[1]} шт…`],
  [/^🪄 Topping up/, '🪄 Ищу ещё фото…'],
  [/^⬇️ Downloading (\d+) images/, m => `⬇️ Скачиваю фото: ${m[1]}…`],
  [/^📁 Looking for file \((.+?)\): "(.+)"$/s, m => `📁 Ищу файл ${m[1]}: «${m[2]}»`],
  [/^(\d+) images?(?:\(s\))? of "(.+)"$/s, m => `Фото: «${m[2]}», ${m[1]} шт.`],
  [/^(?:✅ )?(\d+) news for "(.+?)"\. Top: (.+)\. Panel opened in a tab\.$/s, m => `Новостей по запросу «${m[2]}»: ${m[1]}. Главная: ${m[3]}. Список открыт во вкладке.`],
  [/^(?:✅ )?Done: "(.+)" opened in a new tab/s, m => `Готово: «${m[1]}», открыто в новой вкладке.`],
  [/^(?:✅ )?(\d+) offers for "(.+?)"\. Cheapest: (.+)\. Comparison table opened in a tab\.$/s, m => `Предложений по запросу «${m[2]}»: ${m[1]}. Самое дешёвое: ${m[3]}. Таблица открыта во вкладке.`],
  [/^(?:✅ )?(\d+) tab\(s\) opened in the background, paused at the exact second where "(.+?)" is said/, m => `Вкладок открыто: ${m[1]}. Каждое видео стоит на паузе там, где говорят «${m[2]}»: откройте вкладку, и оно включится.`],
  [/^🎶 I lined up (\d+) songs/, m => `🎶 Песен в очереди: ${m[1]}, они уже играют, но сохранить плейлист в аккаунт не удалось. Войдите в YouTube (меню ⋮ → «Войти в Google») и попросите ещё раз.`],
  [/^Media downloaded directly from the page \(fallback\): (.+)$/s, m => `Скачано прямо со страницы: ${m[1]}`],
  [/^Sensitive action detected/, 'Это важное действие (покупка, оплата или удаление). Без вашего разрешения я его не выполняю.'],
  [/^Persistent overlay\/popup on (\S+)/, m => `На сайте ${m[1]} открыто окно, которое не закрывается. Закройте его и попросите ещё раз.`],
  [/^🔁 Automation: "(.*?)" — (\d+) step\(s\) × (\S+)/s, m => `🔁 Повторяю без ИИ: «${m[1]}». Шагов: ${m[2]}, раз: ${m[3]}.`],
  [/^Automation broke on repeat (\d+), step (\d+)/, m => `Повтор ${m[1]} остановился на шаге ${m[2]}: на странице нет нужного элемента. Похоже, открыт другой сайт или он изменился. Выполните задачу ещё раз, и я запомню её заново.`],
  [/^Automation ran (\d+) time/, m => `Готово. Повторов без ИИ: ${m[1]}.`],
  [/^Could not extract the main text/, 'На этой странице не удалось найти основной текст.'],
  [/^Email sent via Gmail/, 'Письмо отправлено через Gmail.'],
  [/^Comment (?:already )?sent .*?: "(.*)"$/s, m => `Комментарий отправлен: «${m[1]}»`],
  [/^(?:✖️ )?(?:You canceled|Canceled by you)/, 'Отменено: я этого не сделал.'],
  [/^📰 Searching news for "(.+?)"/, m => `📰 Ищу новости: «${m[1]}»…`],
  [/^🛒 Comparing prices for "(.+?)"/, m => `🛒 Сравниваю цены: «${m[1]}»…`],
  [/^🖼️ Searching images .*?: "(.+)"$/s, m => `🖼️ Ищу картинки: «${m[1]}»…`],
  [/^🔎 Did not find it directly/, '🔎 Сразу не нашлось, открываю поиск на YouTube.'],
  [/^🔎 Looking for "(.+)" on the page/s, m => `🔎 Ищу на странице: «${m[1]}»…`],
  [/^🔊 Reading aloud/, '🔊 Читаю вслух…'],
  [/^🔁 Repeat (\S+)$/, m => `🔁 Повтор ${m[1]}`],
  [/^Error \[.*?\]: (.*)$/s, m => `Ошибка: ${m[1]}`],
  [/^Malformed model response/, 'ИИ ответил неразборчиво, пробую ещё раз…'],
  // O julgamento do passo anterior: a IA escreve o motivo em russo, mas a 1ª palavra é fixa do protocolo.
  [/^success\p{L}*[\s.:,;—–-]*(.*)$/isu, m => `Получилось${m[1] ? `: ${m[1]}` : ''}`],
  [/^fail\p{L}*[\s.:,;—–-]*(.*)$/isu, m => `Не вышло${m[1] ? `: ${m[1]}` : ''}`],
  [/^(?:unclear|uncertain|unknown)[\s.:,;—–-]*(.*)$/isu, m => `Пока неясно${m[1] ? `: ${m[1]}` : ''}`],
  // Gerenciador de modelos do Ollama.
  [/^canceled$/, 'Отменено.'],
  [/^error: (.*)$/s, m => `Ошибка: ${m[1]}`],
  [/^✅ Downloaded!/, '✅ Скачано!'],
  [/^✅ imported!/, '✅ Импортировано!'],
  [/^(?:downloading|pulling)\b.*?(\d+%)?$/s, m => `Скачивание${m[1] ? ` ${m[1]}` : '…'}`],
  [/^(?:verifying|writing|removing)\b/, 'Проверка файла…'],
  [/^Preparing Ollama/, 'Подготовка Ollama…'],
  [/^Ollama started/, 'Ollama запущена ✓'],
  [/^Ollama is not installed/, 'Ollama не установлена. Нажмите «Установить Ollama» выше, установите, откройте её и попробуйте снова.'],
  [/^Could not start Ollama/, 'Не удалось запустить Ollama. Откройте её сами (значок рядом с часами) и снова нажмите «Скачать».'],
  [/^Starting the download/, 'Начинаю скачивание…'],
  [/^Could not reach Ollama at (\S+)\. /, m => `Ollama не отвечает: ${m[1]}. Откройте Ollama и попробуйте снова.`],
  [/^Canceling…/, 'Останавливаю…'],
  [/^Importing \.gguf/, 'Импорт файла .gguf…'],
  [/^🧠 Sequence recorded/, '🧠 Шаги запомнены. Напишите «повтори» или «повтори 5 раз», чтобы выполнить их снова без ИИ.'],
];
const RISK: Record<string, string> = { payment: 'это оплата', deletion: 'это удаление', 'card data': 'это данные карты' };
export function saidInRussian(text: string | undefined): string | null {
  const s = String(text || '').trim();
  for (const [re, say] of SAID) { const m = s.match(re); if (m) return typeof say === 'string' ? say : say(m); }
  return null;
}
