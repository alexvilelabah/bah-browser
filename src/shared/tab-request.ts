// "Abre uma nova aba" dito na conversa: a aba abre lá em cima e a pessoa continua onde está, com o
// mesmo chat. Só o pedido direto entra aqui; "abre uma aba e compra X" é tarefa, e segue para a IA.

import { isRussian, tabAsked } from './russian.ts';

const NUMBERS: Record<string, number> = {
  uma: 1, um: 1, a: 1, an: 1, one: 1, una: 1, outra: 1, another: 1, otra: 1, duas: 2, two: 2, dos: 2, 'três': 3, tres: 3, three: 3,
  quatro: 4, four: 4, cuatro: 4, cinco: 5, five: 5, seis: 6, six: 6, sete: 7, seven: 7, siete: 7, oito: 8, eight: 8, ocho: 8,
  nove: 9, nine: 9, nueve: 9, dez: 10, ten: 10, diez: 10,
};
const MOST = 10;
const HOW_MANY = `${Object.keys(NUMBERS).sort((a, b) => b.length - a.length).join('|')}|\\d{1,2}`;
const POLITE = String.raw`(?:(?:bah|ok|ei|oi|agora|ent[aã]o|tipo|[eé]|por favor|please|now|pode|poderia|consegue|voc[eê]|can you|could you|puedes|e|and|y)[\s,]+)*`;
const OPEN = String.raw`(?:abr(?:e|a|ir|es)|cria|open|create|[aá]breme)(?:\s+(?:pra|para)\s+mim|\s+me)?`;
const END = String.raw`(?:\s+(?:pra|para)\s+mim|\s+a[ií]|\s+for me|[\s,]+por favor|[\s,]+please)?\s*[.!?]*\s*$`;
const TAB = String.raw`(?:abas?|guias?|tabs?|pesta[nñ]as?)`;
const ARTICLE = String.raw`(?:(?:o|a|the|el|la)\s+)?`;
// "com o YouTube", "no Gmail" · "e toca uma música" · "e pesquisa passagem para Recife"
const WITH = String.raw`(?:(?:(?:,\s*)?(?:e|and|y)\s+(?:a[ií]\s+)?)?(?:(toca|bota|coloca|p[oõ]e|play|put\s+on|pon)|(pesquisa|procura|busca|search(?:\s+for)?|look\s+up)|abre|open|entra|vai|acessa|go)(?:\s+(?:no|na|em|to|on|en))?|com|no|na|do|da|with|on|at|to|con|en|del|de)\s+${ARTICLE}(?:site\s+(?:do|da|de)\s+${ARTICLE})?`;

const NEW_TAB = new RegExp(String.raw`^\s*${POLITE}(?:${OPEN}\s+)?(?:mais\s+)?(?:(${HOW_MANY})\s+)?(?:(?:mais|more|new|novas?|nova|nuevas?|outras?|otras?)\s+)*${TAB}(?:\s+(?:novas?|nuevas?|vazias?|em\s+branco|en\s+blanco|m[aá]s|a\s+mais))?(?:\s+${WITH}(\S.*?))?${END}`, 'iu');
const ONE_MORE = new RegExp(String.raw`^\s*${POLITE}(?:${OPEN}\s+)?(?:(?:mais|m[aá]s)\s+(${HOW_MANY})|(outra|another|otra)(?:\s+one)?|(${HOW_MANY})\s+(?:more|m[aá]s|a\s+mais))(?:\s+${WITH}(\S.*?))?${END}`, 'iu');
/** Depois de abrir ainda há serviço a fazer: é tarefa, e quem faz é a IA. */
const TASK = /(?:,|(?<![\p{L}])(?:e|and|y))\s+(?:depois|a[ií]|me|clica|compra|baixa|compara|resume|manda|envia|faz|escreve|acha|v[eê]|then|click|buy|download|compare|send|tell|write|find|luego|descarga|haz|compara|env[ií]a|dime)(?![\p{L}])/iu;
const MEDIA = /(?<![\p{L}])(?:m[uú]sicas?|can[cç][aã]o|canci[oó]n|songs?|v[ií]deos?|clipes?|trailers?|youtube)(?![\p{L}])/iu;
const ON_YOUTUBE = /\s*(?<![\p{L}])(?:do|no|pelo|from|on|in|del?|en)?\s*(?:the\s+)?(?:you\s?tube)(?![\p{L}])/iu;

const count = (word: string | undefined): number => Math.min(MOST, Math.max(1, NUMBERS[(word || '').toLowerCase()] ?? (Number(word) || 1)));

export interface TabRequest {
  count: number;
  /** O que carregar nela: nada, um site (nome ou endereço), um vídeo/música ou uma busca. */
  kind: 'blank' | 'site' | 'video' | 'search';
  what: string;
  /** "toca uma música": já começa a tocar. Sem isso, começa quando a pessoa clicar na aba. */
  play?: boolean;
}

/** last = o pedido anterior deste chat, se também foi de aba nova: aí "mais uma" e "outra" bastam. */
export function newTabRequest(msg: string, last: TabRequest | null = null): TabRequest | null {
  const text = String(msg || '').trim();
  const ru = isRussian(text) ? tabAsked(text) : null;
  if (ru) return { count: 1, ...ru };
  let m = /\s/.test(text) ? NEW_TAB.exec(text) : null;   // "abas", sozinho, não pede nada
  let n = m ? count(m[1]) : 1, tail = m ? m.slice(2) : [];
  if (!m && last) {
    m = ONE_MORE.exec(text);
    if (m) { n = count(m[1] || m[2] || m[3]); tail = m.slice(4); }
  }
  if (!m) return null;
  const [toca, busca, rest] = tail;
  const what = (rest || '').trim();
  // "Mais uma", depois de uma aba com música do Tupac: outra música do Tupac.
  if (!what) return !/(?:aba|guia|tab|pesta)/i.test(text) && last ? { ...last, count: n } : { count: n, kind: 'blank', what: '' };
  if (TASK.test(what) || what.length > 120) return null;
  if (busca) return n > 1 ? null : { count: 1, kind: 'search', what };
  const song = what.replace(ON_YOUTUBE, ' ').replace(/^\s*(?:uma?|an?|una?|some|algum[a]?)\s+/i, '').replace(/\s+/g, ' ').trim();
  if ((toca || MEDIA.test(what)) && song && !/^(?:canal|channel|site|p[aá]gina)$/i.test(song)) return { count: n, kind: 'video', what: song, ...(toca ? { play: true } : {}) };
  return n > 1 ? null : { count: 1, kind: 'site', what };
}

const PLAY = new RegExp(String.raw`^\s*${POLITE}(?:toca|tocar|d[aá](?:r)?\s+(?:o\s+)?play|play|come[cç]a|solta|start|reproduce|pon)(?:\s+(?:n[ao]|nel[ae]|ness[ae]|em|the|a|o|el[ae]|isso|ess[ae]|it|that|la|lo))*` +
  String.raw`(?:\s+(?:(primeir[ao]|first|primer[ao]?)|(segund[ao]|second)|(terceir[ao]|third|tercer[ao]?)|([uú]ltim[ao]|last)))?(?:\s+(?:m[uú]sica|v[ií]deo|song|canci[oó]n|aba|tab|one))?${END}`, 'iu');
const HUSH = new RegExp(String.raw`^\s*${POLITE}(?:pausa|pause|para|pare|stop|desliga|det[eé]n|cala)(?:r)?\s+(?:(?:a|o|the|la|el|ess[ae]|that)\s+)?(?:m[uú]sica|v[ií]deo|som|song|music|sound|canci[oó]n)${END}`, 'iu');

/** Sobre as abas de vídeo já abertas: "dá play" → 'next'; "toca a segunda" → 1; "toca a última" → -1; "pausa a música" → 'hush'. */
export function videoTabOrder(msg: string): 'next' | 'hush' | number | null {
  if (HUSH.test(msg)) return 'hush';
  const m = PLAY.exec(msg);
  if (!m) return null;
  return m[1] ? 0 : m[2] ? 1 : m[3] ? 2 : m[4] ? -1 : 'next';
}

/** Pediu um site pelo nome e a busca deu uma página de dentro dele: vai para a inicial ("Detran" → detran.sp.gov.br). */
export function homeIfNamed(url: string, what: string): string {
  try {
    const u = new URL(url), plain = (s: string) => s.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
    const name = plain(what);
    return name.length > 2 && u.hostname.split('.').some(part => plain(part) === name) ? `${u.origin}/` : url;
  } catch { return url; }
}

/** "reddit.com", "https://…" → endereço; nome de site → null (quem chama procura). */
export function addressIn(what: string): string | null {
  const w = what.trim().replace(/[.,;!?]+$/, '');
  if (/\s/.test(w)) return null;
  if (/^https?:\/\/[^\s/]+/i.test(w)) return w;
  return /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?$/i.test(w) ? `https://${w}` : null;
}
