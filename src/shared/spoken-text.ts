// Texto da IA → frases pra FALAR. Tela aguenta link, lista e emoji; ouvido não. Também decide o
// idioma pela própria frase (a pessoa pode falar inglês com o Bah em português).

import { myNameAsked } from './russian.ts';

export type SpokenLang = 'en' | 'pt' | 'es';

// Palavras comuns de cada idioma. As que existem em mais de um ("a", "me", "no") ficam de fora ou nos
// dois lados: só o que distingue decide. ("Abre a Wikipédia e me diz a altura" já passou por inglês.)
const set = (w: string) => new Set(w.split(' '));
const HINTS: Record<SpokenLang, Set<string>> = {
  pt: set('o os um uma uns umas do da dos das ao aos na nas nos pelo pela em no e de que se não você vocês eu ele ela eles isso isto esse essa este esta aqui aí ali lá com sem para pra por mais mas já foi é são está estou tá tô tem ter vai vou quero quer pode qual quais quanto quando onde quem como diz diga fala abre abra abrir toca tocar cria criar crie coloca bota procura acha música músicas vídeo pronto prontinho criei abri achei seu sua meu minha oi olá obrigado obrigada tudo bem bom boa agora depois hoje também muito só outro outra'),
  es: set('el la los las un una unos unas del al en no y de que se usted tú yo él ella eso esto ese esa este esta aquí ahí allí con sin para por más pero ya fue es son está estoy tiene tener va voy quiero quiere puede cuál cuáles cuánto cuándo dónde quién cómo dime di habla abre abrir pon poner crea crear busca buscar canción canciones vídeo listo creé abrí encontré su mi hola gracias todo bien bueno buena ahora después hoy también muy sólo solo otro otra lo'),
  en: set('the an of to is are was were be been and or but with without for from in on at by about it its this that these those here there what which who when where why how you your he she we they my i\'m it\'s don\'t can could would should will do does did have has not please open play find show tell make create want get put look search give done opened created found now hi hello hey thanks thank just some any'),
};

/** Idioma mais provável; empate ou texto sem pista fica com o `fallback`. `margin`: quantas pistas a mais
 *  outro idioma precisa ter (um título em inglês no meio da resposta não troca a voz). */
export function detectSpokenLang(text: string, fallback: SpokenLang = 'en', margin = 1): SpokenLang {
  const s = String(text || '').toLowerCase();
  const words = s.replace(/’/g, "'").split(/[^\p{L}']+/u).filter(Boolean);
  const marks: Record<SpokenLang, RegExp> = { pt: /[ãõçêôâ]/, es: /[ñ¿¡]/, en: /^\b$/ };
  const score = (l: SpokenLang) => words.filter(w => HINTS[l].has(w)).length + (marks[l].test(s) ? 2 : 0);
  let best = fallback, top = score(fallback) + margin - 1;
  for (const l of ['en', 'pt', 'es'] as SpokenLang[]) { const n = score(l); if (n > top) { best = l; top = n; } }
  return best;
}

const OTHER_LANG = /ingl[eê]s|english|espanhol|espa[nñ]ol|spanish|portugu|franc[eê]s|french|alem[aã]|german|italian|japon|japan|idioma|l[ií]ngua|language|tradu|translat|английск|португальск|испанск|французск|немецк|итальянск|японск|китайск|украинск|перевед|перевод|язык/i;
/** A pessoa falou de outro idioma ("como se diz isso em inglês?")? Então a resposta pode vir nele. */
export const wantsOtherLang = (request: string): boolean => OTHER_LANG.test(request);

/** O texto está claramente em outro idioma que não o da conversa? Título ou nome solto não conta. */
export const isForeign = (text: string, lang: SpokenLang): boolean =>
  (text.match(/\p{Script=Cyrillic}/gu)?.length ?? 0) * 2 > (text.match(/\p{L}/gu)?.length ?? 0) ||   // nenhuma voz do Bah lê russo
  text.split(/\s+/).length >= 4 && detectSpokenLang(text, lang, 3) !== lang;

export const translatePrompt = (text: string, lang: SpokenLang): string =>
  `Say this to the user in ${{ en: 'English', pt: 'Brazilian Portuguese', es: 'Spanish' }[lang]}, the way people really talk, in 1 or 2 short sentences. Keep names, numbers and titles. ` +
  `Reply with only what is said.\n\n${text.slice(0, 900)}`;

/** Idioma do pedido, em inglês ("English"), só quando é claro; '' na dúvida. */
export function clearLangName(text: string): string {
  const l = detectSpokenLang(text, 'en');
  if (detectSpokenLang(text, 'pt') !== l || detectSpokenLang(text, 'es') !== l) return '';
  return { en: 'English', pt: 'Portuguese', es: 'Spanish' }[l];
}

/** Diz à IA em que idioma responder: com a página ou a busca noutra língua, o modelo local trocava no meio.
 *  Só quando o idioma do pedido é claro (os três fallbacks concordam); senão '' e a IA decide. */
export function saidInNote(text: string): string {
  const name = clearLangName(text);
  if (!name) return '';
  return ` The user just spoke ${name}: write every word you say in ${name}, even if the page or the web text is in another language.`;
}

/** Tira o que não se fala: código, markdown, links, emoji. */
export function cleanForSpeech(text: string): string {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+|\bwww\.\S+/gi, ' ')
    .replace(/^\s*(?:[-*•]|\d+[.)]|#+)\s+/gm, '')
    .replace(/[*_`~#|>]+/g, '')
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u200d\ufe0f\u20e3]/gu, '')
    .replace(/([^\s.!?…:;,])[ \t]*\n+/g, '$1. ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .trim();
}

/**
 * Onde cortar o que já dá pra falar (0 = ainda não). Preparar a voz demora 1/3 do tempo da fala: uma frase
 * comprida inteira custava 3,5 s de silêncio. A 1ª sai na primeira vírgula razoável; as outras, na frase.
 */
function speechCut(s: string, first: boolean): number {
  for (const m of s.matchAll(/(?:([.!?…]+["”')]*)|[,;:]|\s—)\s+/gu)) {
    const end = m.index! + m[0].length;
    // Pedacinho ("Ok.", "Dr.") espera o vizinho: sozinho soa picotado.
    if (end > (m[1] ? 12 : first ? 28 : 80)) return end;
  }
  return 0;
}

/** Frases curtas, na ordem: a primeira sai logo, e o resto é gerado enquanto ela toca. Para no
 *  limite de caracteres — a resposta inteira continua escrita na tela. */
export function toSpokenSentences(text: string, maxChars = 220): string[] {
  const out: string[] = [];
  let rest = cleanForSpeech(text), used = 0;
  while (rest) {
    const cut = speechCut(rest, !out.length) || rest.length;
    const s = rest.slice(0, cut).trim();
    rest = rest.slice(cut);
    if (!/[\p{L}\p{N}]/u.test(s)) continue;
    // Passou do limite: só para no fim de uma frase, nunca no meio.
    if (out.length && used + s.length > maxChars && /[.!?…]["”')]*$/.test(out[out.length - 1])) break;
    out.push(s.length > maxChars ? s.slice(0, maxChars).replace(/\s+\S*$/, '') : s);
    used += s.length;
  }
  return out;
}

/** Resposta chegando aos pedaços da IA → trechos prontos pra falar, sem esperar o fim. */
export class SpeechStream {
  private buf = '';
  private raw = '';
  private taken = 0;
  private spoken = 0;
  /** `hold`: começo que não é fala (um comando pro navegador) — segura até dar pra saber. */
  private readonly hold: RegExp;
  private readonly maxChars: number;
  constructor(hold: RegExp, maxChars = 260) { this.hold = hold; this.maxChars = maxChars; }
  get said() { return this.spoken > 0; }
  push(delta: string): string[] { this.raw += delta; return this.take(false); }
  end(): string[] { return this.take(true); }
  private take(final: boolean): string[] {
    // Pensamento de modelo de raciocínio não se fala: espera ele fechar.
    const text = this.raw.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^[\s\S]*<\/think>/, '').replace(/\[\[[\s\S]*?(?:\]\]|$)/g, '').trimStart();
    if (text.includes('<think>') || (!final && text.length < 10) || this.hold.test(text)) return [];
    this.buf = text.slice(this.taken);
    const out: string[] = [];
    for (;;) {
      const cut = speechCut(this.buf, !this.spoken) || (final ? this.buf.length : 0);
      if (!cut) break;
      const s = this.buf.slice(0, cut).trim();
      this.buf = this.buf.slice(cut);
      this.taken += cut;
      if (!/[\p{L}\p{N}]/u.test(s) || this.done) continue;
      out.push(s);
      this.spoken += s.length;
      if (this.spoken > this.maxChars && /[.!?…]["”')]*$/.test(s)) this.done = true;   // o resto fica só escrito
    }
    return out;
  }
  private done = false;
}

const ACKS: Record<SpokenLang, string[]> = {
  en: ['On it!', 'Sure, let me do that.', 'Okay, working on it.'],
  pt: ['Deixa comigo!', 'Certo, já estou fazendo.', 'Pode deixar, um instante.'],
  es: ['¡Voy con eso!', 'Claro, ya lo hago.', 'Vale, un momento.'],
};
const ACK_NAME: Record<SpokenLang, (n: string) => string> = {
  en: n => `Okay ${n}, on it!`, pt: n => `Ok ${n}, deixa comigo!`, es: n => `Vale ${n}, ¡voy!`,
};
/** Os "já vou" na ordem de uso. O nome entra no primeiro e depois só de vez em quando: repetido, cansa. */
export const ackPhrases = (lang: SpokenLang, name = ''): string[] => (name ? [ACK_NAME[lang](name), ...ACKS[lang]] : ACKS[lang]);
export const ackPhrase = (lang: SpokenLang, n: number, name = ''): string => { const a = ackPhrases(lang, name); return a[Math.abs(n) % a.length]; };

// Não deu para traduzir a tempo: melhor isto do que falar noutro idioma.
export const ON_SCREEN: Record<SpokenLang, string> = { en: "It's on the screen, take a look.", pt: 'Deixei escrito aí na tela, dá uma olhada.', es: 'Lo dejé escrito en la pantalla, échale un vistazo.' };

export const GOT_IT: Record<SpokenLang, string> = { en: 'Got it.', pt: 'Entendi.', es: 'Entendido.' };

/** "não", "cancela"... Recusar por voz pode; AUTORIZAR é só com clique. */
export function isSpokenNo(text: string): boolean {
  const s = String(text || '').toLowerCase().replace(/[^\p{L}\s']/gu, ' ').trim();
  return s.split(/\s+/).length <= 5 && /^(?:n[aã]o|no|nope|don't|cancel\p{L}*|deixa|para|stop|nem)(?![\p{L}])/u.test(s);
}

const WAITS: Record<SpokenLang, string[]> = {
  en: ['Just a moment.', 'Hang on, still on it.', 'Almost there.', 'One sec.', 'Bear with me, this page is a bit slow.', 'Still working on it.'],
  pt: ['Só um momento.', 'Espera aí, tô vendo.', 'Tô quase lá.', 'Só mais um pouquinho.', 'Calma aí, essa página é meio lenta.', 'Ainda tô nisso, já te falo.'],
  es: ['Un momento.', 'Espera, sigo en ello.', 'Ya casi está.', 'Un poquito más.', 'Paciencia, esta página va lenta.', 'Sigo con eso, ya te digo.'],
};
export interface WaitLine { text: string; speed: number; afterMs: number }
/** Próximo "só um momento" de uma tarefa demorada. Frase, ritmo e intervalo variam — igual toda vez soa
 *  a gravação — e o intervalo cresce, pra não virar tagarela. `used` = frases já ditas nesta tarefa. */
export function nextWait(lang: SpokenLang, used: string[], rnd: () => number = Math.random): WaitLine {
  const all = WAITS[lang];
  let left = all.filter(w => !used.includes(w));
  if (!left.length) left = all.filter(w => w !== used[used.length - 1]);
  return {
    text: left[Math.floor(rnd() * left.length) % left.length],
    speed: 0.88 + rnd() * 0.24,
    afterMs: Math.round((8000 + rnd() * 7000) * Math.min(3, 1 + used.length * 0.5)),
  };
}

const NOT_A_NAME = /^(?:user|users|usuario|usuária|admin|administrator|administrador|root|owner|guest|convidado|invitado|default|test|teste|pc|desktop|laptop|notebook|home|casa|office|windows|mac|macbook|dell|asus|acer|lenovo|hp|gamer|win\d*|runner|ubuntu|local|empresa|cliente|conta|account|me|eu)$/i;
/** Nome de usuário do computador → primeiro nome pra dizer em voz alta, ou '' se não parecer nome. */
export function firstNameFrom(account: string): string {
  const w = String(account || '').trim().replace(/@.*$/, '').split(/[\s._-]+/)[0].replace(/\d+$/, '');
  if (!/^\p{L}{2,12}$/u.test(w) || NOT_A_NAME.test(w)) return '';
  if (!/[aeiouyáéíóúâêôãõàäëïöüаеёиоуыэюя]/i.test(w)) return '';   // "xptz" não se pronuncia
  return w[0].toUpperCase() + w.slice(1).toLowerCase();
}

/** Título de vídeo como a pessoa o diria: sem "(Official Music Video) ft. Fulano | Full HD". */
export function spokenTitle(title: string): string {
  const s = String(title || '').replace(/[([【].*?[)\]】]/g, ' ').replace(/\s(?:ft|feat)\.?\s.*$/i, '').split(/\s[|•]\s/)[0].replace(/\s[-–—]\s/g, ', ').replace(/\s+/g, ' ').trim();
  return (s || String(title || '')).slice(0, 80);
}

// Frases prontas do agente (escritas em inglês, pra tela) → como dizer em voz alta no idioma da conversa.
const DONE: Array<[RegExp, Record<SpokenLang, (m: RegExpMatchArray) => string>]> = [
  [/^Opened the video: (.+)$/s, { en: m => `Here you go: ${spokenTitle(m[1])}.`, pt: m => `Tá na mão: ${spokenTitle(m[1])}.`, es: m => `Aquí tienes: ${spokenTitle(m[1])}.` }],
  [/Played the video on this page/, { en: () => 'Playing!', pt: () => 'Dei o play!', es: () => '¡Reproduciendo!' }],
  [/Playlist "(.+?)".*? with (\d+) of (\d+) songs/s, {
    en: m => (m[2] === m[3] ? `Your playlist ${m[1]} is ready, all ${m[2]} songs. Enjoy!` : `Your playlist ${m[1]} is ready, but I only got ${m[2]} of the ${m[3]} songs.`),
    pt: m => (m[2] === m[3] ? `Prontinho, a playlist ${m[1]} está pronta, com as ${m[2]} músicas. Aproveita!` : `A playlist ${m[1]} está pronta, mas só consegui ${m[2]} das ${m[3]} músicas.`),
    es: m => (m[2] === m[3] ? `Listo, la lista ${m[1]} ya tiene las ${m[2]} canciones. ¡Disfruta!` : `La lista ${m[1]} está lista, pero solo conseguí ${m[2]} de las ${m[3]} canciones.`) }],
  [/^⚠️ Safety pause .*can run programs/s, { en: () => 'This file can run programs on your computer. If you trust it, click the button to open it.', pt: () => 'Esse arquivo pode rodar programas no seu computador. Se você confia nele, clica no botão pra abrir.', es: () => 'Este archivo puede ejecutar programas en tu ordenador. Si confías en él, haz clic en el botón para abrirlo.' }],
  [/^⚠️ Download question/, { en: () => "This is a program, so I need your click. The question is on your screen.", pt: () => 'Isso é um programa, então preciso do seu clique. A pergunta está na sua tela.', es: () => 'Esto es un programa, así que necesito tu clic. La pregunta está en tu pantalla.' }],
  // Pedidos de ajuda no meio da tarefa. Presos ao começo da frase pronta: uma resposta da IA que só fala de captcha não é um pedido.
  [/^Solve the captcha\/verification manually|^Human\/captcha verification detected on /, { en: () => "The site wants to check you're not a robot. Do it on the page, then click Continue.", pt: () => 'O site quer confirmar que você não é um robô. Resolve ali na página e clica em Continuar.', es: () => 'El sitio quiere comprobar que no eres un robot. Hazlo en la página y haz clic en Continuar.' }],
  [/^Log in or create the account manually|^This site \(.*?\) requires login|^Login form detected on |^Google login was not completed/, { en: () => 'This site wants you to sign in. Do it on the page, then click Continue.', pt: () => 'Esse site pede login. Entra com a sua conta ali na página e clica em Continuar.', es: () => 'Este sitio pide iniciar sesión. Entra con tu cuenta en la página y haz clic en Continuar.' }],
  [/^If you have access, sign in manually|^Content blocked by a paywall on /, { en: () => 'This page is for subscribers. If you have an account, sign in and click Continue. If not, I can look for another site.', pt: () => 'Essa página é só pra assinante. Se você tem conta, entra e clica em Continuar. Se não, posso procurar em outro site.', es: () => 'Esta página es solo para suscriptores. Si tienes cuenta, entra y haz clic en Continuar. Si no, puedo buscar en otro sitio.' }],
  [/^\S+ is asking for its app, an extension or SMS\/2FA /, { en: () => 'The site is asking for an app, an extension or a code before going on. Have a look at the page, then click Continue.', pt: () => 'O site está pedindo um aplicativo, uma extensão ou um código pra continuar. Dá uma olhada na página e depois clica em Continuar.', es: () => 'El sitio pide una aplicación, una extensión o un código para seguir. Mira la página y luego haz clic en Continuar.' }],
  [/^⚠️ Voice problem/, { en: () => 'Something went wrong here. Want to try again?', pt: () => 'Deu um problema aqui. Tenta de novo?', es: () => 'Algo falló. ¿Lo intentas otra vez?' }],
  [/^⚠️ Safety pause/, { en: () => 'I need your okay for this one. Click the button if I can go ahead.', pt: () => 'Preciso do seu ok pra isso. Clica no botão se eu puder continuar.', es: () => 'Necesito tu permiso para esto. Haz clic en el botón si puedo seguir.' }],
  [/couldn't SAVE the playlist/, { en: () => "The songs are playing, but I couldn't save the playlist. Check if you're signed in to YouTube.", pt: () => 'As músicas estão tocando, mas não consegui salvar a playlist. Vê se você está com a conta do YouTube aberta.', es: () => 'Las canciones suenan, pero no pude guardar la lista. Mira si tienes la cuenta de YouTube abierta.' }],
  [/^Opened (\d+) tab\(s\) with videos/, { en: m => `I opened ${m[1]} videos for you to pick from.`, pt: m => `Abri ${m[1]} vídeos pra você escolher.`, es: m => `Abrí ${m[1]} vídeos para que elijas.` }],
  [/^(\d+) offers for ".*?"\. Cheapest: (.+?) — R\$ ([\d.,]+)/s, { en: m => `I compared ${m[1]} offers. The cheapest is ${m[3]} reais, and the table is open for you.`, pt: m => `Comparei ${m[1]} ofertas. A mais barata sai por ${m[3]} reais, e a tabela está aberta aí.`, es: m => `Comparé ${m[1]} ofertas. La más barata cuesta ${m[3]} reales y la tabla está abierta.` }],
  [/^(\d+) news for "/, { en: m => `I found ${m[1]} stories and put them in a tab.`, pt: m => `Achei ${m[1]} notícias e deixei tudo numa aba.`, es: m => `Encontré ${m[1]} noticias y las dejé en una pestaña.` }],
  [/^Downloaded and opened: /, { en: () => 'Done! I downloaded it and opened it for you.', pt: () => 'Prontinho, baixei e já abri pra você.', es: () => 'Listo, lo descargué y ya te lo abrí.' }],
  [/(?:^|\D)1 images? of "(.+?)" (?:generated and )?saved/, { en: () => 'Done, the image is in your downloads.', pt: () => 'Pronto, a imagem está nos seus downloads.', es: () => 'Listo, la imagen está en tus descargas.' }],
  [/(\d+) images? of "(.+?)" (?:generated and )?saved/, { en: m => `Done, ${m[1]} images of ${m[2]} are in your downloads.`, pt: m => `Pronto, ${m[1]} imagens de ${m[2]} nos seus downloads.`, es: m => `Listo, ${m[1]} imágenes de ${m[2]} en tus descargas.` }],
  [/^(?:Media downloaded|Downloaded|Download|(?:Song|Video|\d+ (?:songs|videos)) downloaded)/i, { en: () => 'Downloaded, check your downloads.', pt: () => 'Baixei, está nos seus downloads.', es: () => 'Descargado, está en tus descargas.' }],
  [/time limit reached/i, { en: () => 'I ran out of time on this one, so I stopped.', pt: () => 'Estourou o tempo dessa tarefa, então parei por aqui.', es: () => 'Se acabó el tiempo de esta tarea, así que paré.' }],
  [/kept repeating|could not make progress/i, { en: () => "I got stuck on this one. Try asking in another way.", pt: () => 'Travei nessa. Tenta pedir de outro jeito?', es: () => 'Me atasqué con esto. ¿Me lo pides de otra forma?' }],
  [/cancell?ed/i, { en: () => 'Okay, stopped.', pt: () => 'Beleza, parei.', es: () => 'Vale, paré.' }],
];

/** Se for uma frase pronta do agente, devolve a versão falada; senão null (texto da própria IA). */
export function spokenDone(text: string, lang: SpokenLang): string | null {
  const s = String(text || '').trim();
  for (const [re, say] of DONE) { const m = s.match(re); if (m) return say[lang](m); }
  return null;
}

const ORDER = /(?:^|[^\p{L}])(?:abr(?:e|a|ir|am)|toc[ae]r?|coloc\p{L}*|bot[ae]r?|p[oõ]e|cri[ae]r?|mont[ae]r?|faz|fa[cç]a|baix[ae]r?|procur\p{L}*|busc\p{L}*|busqu\p{L}*|pesquis\p{L}*|ach[ae]r?|entr[ae]r?|v[aá]\s+(?:para|pra|no|na)|volt[ae]r?|fech[ae]r?|clic\p{L}*|cliqu\p{L}*|mand[ae]r?|envi[ae]r?|compar[ae]r?|adicion\p{L}*|salv[ae]r?|open|play|put\s+on|create|make|build|download|find|search|look\s+up|go\s+(?:to|back)|close|click|send|compare|add|save|show\s+me|pon(?:er|me)?|reproduc\p{L}*|crea\p{L}*|hazme|descarg\p{L}*|cierra|ve\s+a)(?![\p{L}])/iu;
const ASKING = /^(?:o que|qual|quais|quem|quando|onde|por ?qu[eê]|como|what|which|who|when|where|why|how|qu[eé]|cu[aá]l|qui[eé]n|cu[aá]ndo|d[oó]nde|c[oó]mo)(?![\p{L}])/iu;
/** Pediram pra FAZER algo? Só decide se vale um "já vou" na hora; quem interpreta o pedido é a IA. */
export function soundsLikeOrder(text: string): boolean {
  const s = String(text || '').trim();
  return ORDER.test(s) && !ASKING.test(s);
}

/** O pensamento da IA dá pra dizer enquanto ela age? Só a 1ª frase, se for curta. */
export function spokenThought(thought: string): string | null {
  const first = cleanForSpeech(thought).split(/(?<=[.!?…])\s+/)[0] || '';
  return first && first.length <= 90 && !/\b(?:usu[aá]rio|the user|usuario)\b/i.test(first) ? first : null;
}

/** O que o microfone devolve quando só houve ruído, tosse ou "hum". */
export function isNoiseUtterance(text: string): boolean {
  const s = String(text || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').trim();
  return s.length < 2 || /^(?:(?:u+h+|u+m+|h+u*m+|m+|a+h+|e+h+|é+|hã+|ãh+)\s*)+$/u.test(s);
}

// Palavras que pedem continuação: ninguém termina um pedido em "pra", "with" ou "una". Ficam de fora as que fecham
// frase em inglês ("turn it on", "log in"); o "é" e o "quê" têm acento e não se confundem com "e" e "que".
const HANGING = new Set(('um uma uns umas o a os as de do da dos das em no na nos nas num numa pra pro pras pros para por pelo pela com sem e ou que se mas como quando porque sobre entre tipo então ao aos à às meu minha meus minhas seu sua ' +
  'the an my your his their our to of at for from with and or but because about into than like um uh uhm hum hmm hm ãh ahn hã eh ' +
  'un una unos unas el la lo los las del al en con sin y pero mi tu su cuando este').split(' '));

// Destas nem uma pergunta termina: a transcrição põe "?" até em "Qual é a capital da".
const NEVER_LAST = new Set(('um uma uns umas o a os as do da dos das na nos nas num numa pra pro pras pros pelo pela meu minha meus minhas seu sua the an my your their our un una unos unas el los las del al').split(' '));

/** A pessoa parou no meio da frase ("liga pra minha… hum…")? Então vale esperar o resto antes de responder. */
export function isUnfinished(text: string): boolean {
  const s = String(text || '').trim().toLowerCase();
  if (/(?:,|…|\.\.\.|-)$/.test(s)) return true;
  if (/!$/.test(s)) return false;   // "Para!"
  const w = s.replace(/[^\p{L}\p{N}\s,']/gu, ' ').trim().split(/\s+/), last = w[w.length - 1], before = w[w.length - 2] || '';
  if (w.length < 2) return /^(?:procura|procure|pesquisa|pesquise|busca|search|find)$/.test(last);
  if (last === '1') return !/^(?:n[úu]mero|p[áa]gina|parte|volume|cap[íi]tulo|epis[óo]dio|temporada|number|page|part|chapter|episode|season|es|is|é)$/.test(before);   // "hum" e "um" às vezes saem "1"
  if (last === 'para' && (w.length < 3 || /,$|^(?:bah|para|agora|já|ya)$/.test(before))) return false;   // "Bah, para" é uma ordem
  if (/^(?:meu|minha|meus|minhas|seu|sua)$/.test(last) && /^(?:é|são|era|foi)$/.test(before)) return false;   // "a ideia é minha"
  return (/\?$/.test(s) ? NEVER_LAST : HANGING).has(last);   // "where are you from?" está inteira
}

/** Junta o começo da frase com o resto, sem o "hum…" e a pontuação do meio. */
export function joinSpoken(half: string, rest: string): string {
  const tail = (s: string) => s.replace(/[\s.,…-]+$/, '');
  if (!half.trim() || !rest.trim()) return (half.trim() || rest.trim()).replace(/(?:\s*(?:\.\.\.|…|,))+$/, '');
  return `${tail(tail(half).replace(/[\s,.…]+(?:h+u+m+|1|h+m+|u+h+m*|ã+h+n*|a+h+n+|h+ã+|e+h+)$/i, ''))} ${rest.trim()}`;
}

/** Letras em comum em sequência, 0 a 1: "redento" ≈ "redentor". */
function alike(a: string, b: string): number {
  if (a === b) return 1;
  let prev = new Array(b.length + 1).fill(0);
  for (const x of a) { const cur = [0]; for (let k = 1; k <= b.length; k++) cur[k] = x === b[k - 1] ? prev[k - 1] + 1 : Math.max(prev[k], cur[k - 1]); prev = cur; }
  return (2 * prev[b.length]) / (a.length + b.length);
}

/** O microfone pegou a PRÓPRIA fala do Bah pela caixa de som? O eco repete a SEQUÊNCIA do que ele disse,
 *  às vezes mal entendida; uma pergunta sobre o mesmo assunto usa outra ordem. */
export function isEchoOf(heard: string, spoken: string): boolean {
  const words = (s: string) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const h = words(heard), s = words(spoken);
  if (!h.length || !s.length) return false;
  if (h.length < 3) return ` ${s.join(' ')} `.includes(` ${h.join(' ')} `);
  const same = (a: string, b: string) => alike(a, b) >= (Math.min(a.length, b.length) < 4 ? 1 : 0.75);
  let pairs = 0;
  for (let i = 1; i < h.length; i++) if (s.some((w, k) => k > 0 && same(h[i], w) && same(h[i - 1], s[k - 1]))) pairs++;
  return pairs / (h.length - 1) >= 0.5;
}

/** Vai junto do pedido quando a pessoa está FALANDO: a resposta será ouvida, não lida. */
export const SPOKEN_CHAT_NOTE = 'VOICE CONVERSATION: the user is talking to you and will HEAR your final answer. ' +
  'You are Bah: a cheerful, quick-witted friend who knows the web inside out. Speak the language the user spoke, ' +
  'casually, the way people really talk. Say the result first, in 1 or 2 short sentences, 35 words at most, even when you found a lot: offer to tell more instead. When you have a real ' +
  'opinion or noticed something useful (a better price, a bad rating, a great pick), say it in a few words; light ' +
  'humor is welcome, never forced. If something failed, say so plainly, without long apologies, and never invent. ' +
  'Refer back to what the user asked before when it fits. If the user is just chatting, or asks something you know for sure, just answer: no web task needed. ' +
  'No lists, links, markdown or emoji. Ask a short question back only if you really need the answer. ' +
  'The request came from speech recognition, so words, and above all names, may be misheard: ' +
  'if a name looks odd, use the famous one that sounds like it and fits the conversation, and say which you chose. If you cannot tell who or what they mean, ask.';

/** Pro agente: além de responder, ele fala enquanto age. (No papo não: ele escrevia "thought:" na resposta.) */
export const SPOKEN_REPLY_NOTE = `${SPOKEN_CHAT_NOTE} ` +
  'Your "thought" is ALSO spoken while you act: make it one natural sentence said to the user, in the language the user spoke, ' +
  '10 words at most, about what you are doing right now. Never write "the user". Keep any reasoning in "evaluation". ' +
  'To look something up use {"action":"web_search","query":"..."}: it reads the web out of sight and nothing changes on screen. ' +
  'A question gets a spoken answer, never an opened site. navigate and new_tab are ONLY for when the user asks to open, see or use a site. ';

/** "Tu sabe qual é o meu nome?": quem responde é o Bah, com o nome da conta do computador. A IA não recebe esse nome. */
export const asksMyName = (msg: string): boolean => myNameAsked(msg) ||
  /^\s*(?:(?:bah|ei|oi|ok|hey|e|ent[aã]o|me\s+diz|(?:(?:tu|voc[eê]|vc)\s+)?(?:sabe|sabes|lembra)(?:\s+me\s+dizer)?|do\s+you\s+(?:know|remember)|can\s+you\s+tell\s+me|(?:t[uú]\s+)?sabes)[\s,]+)*(?:(?:qual\s+(?:[eé]\s+|que\s+[eé]\s+)?)?(?:o\s+)?meu\s+nome|como\s+(?:[eé]\s+que\s+)?(?:eu\s+)?me\s+chamo|quem\s+(?:eu\s+sou|sou\s+eu)|(?:what(?:'s|\s+is)\s+)?my\s+name(?:\s+is)?|who\s+(?:i\s+am|am\s+i)|(?:cu[aá]l\s+es\s+)?mi\s+nombre|c[oó]mo\s+me\s+llamo|qui[eé]n\s+soy)\s*[?.!]*\s*$/iu.test(msg);
