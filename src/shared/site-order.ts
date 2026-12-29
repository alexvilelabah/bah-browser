// "Abre o YouTube", "pesquisa violão no YouTube", "mostra fotos de capivara": não há o que decidir, é só
// abrir. Aqui sai o que foi pedido, sem IA. Se depois de abrir ainda há serviço, devolve null e a IA faz.

const POLITE = String.raw`(?:(?:bah|ok|ei|oi|agora|ent[aã]o|por favor|please|now|pode|poderia|consegue|voc[eê]|quero|queria|can you|could you|i want to|puedes|quiero|e|and|y)[\s,]+)*`;
const END = String.raw`(?:\s+(?:pra|para)\s+mim|\s+a[ií]|\s+for me|[\s,]+por favor|[\s,]+please)?\s*[.!]*\s*$`;
const OPEN = String.raw`(?:abr(?:e|a|ir|es)|[aá]breme|entra(?:r)?|acessa(?:r)?|vai|vá|ir|open|go|visit|ve|entrar)(?:\s+(?:pra|para)\s+mim|\s+me)?`;
const FIND = String.raw`(?:pesquis(?:a|e|ar)|procur(?:a|e|ar)|busc(?:a|ar)|busque|search|look\s+up|find)(?:\s+(?:pra|para)\s+mim|\s+me)?(?:\s+(?:por|for))?`;
const AT = String.raw`(?:(?:no|na|em|ao|à|pro|pra|para|on|in|at|to|en|al?)\s+)?(?:(?:o|a|the|el|la)\s+)?(?:(?:site|website|p[aá]gina|page|sitio)\s+(?:(?:oficial\s+)?(?:do|da|de|of|del)\s+)?(?:the\s+)?)?`;
const IN = String.raw`(?:no|na|on|in|en)\s+(?:(?:o|a|the|el|la)\s+)?(?:(?:site|website|p[aá]gina|sitio)\s+(?:do|da|de|of|del)\s+)?`;

const OPEN_IT = new RegExp(String.raw`^\s*${POLITE}${OPEN}\s+${AT}(\S.{0,30}?)(?:\s+(?:site|website))?${END}`, 'iu');
const FIND_THERE = new RegExp(String.raw`^\s*${POLITE}${FIND}\s+(\S.*?)\s+${IN}(\S.{0,24}?)${END}`, 'iu');
const THERE_FIND = new RegExp(String.raw`^\s*${POLITE}(?:${OPEN}\s+${AT}(\S.{0,24}?)\s*,?\s+(?:e|and|y)\s+${FIND}|${FIND}\s+${IN}(\S.{0,24}?)\s*,?)\s+(?:(?:por|for)\s+)?(\S.*?)${END}`, 'iu');
const PICTURES = new RegExp(String.raw`^\s*${POLITE}(?:(?:me\s+)?mostr(?:a|e|ar)|show|quero\s+ver|ver|mu[eé]strame|${FIND})(?:\s+(?:pra|para)\s+mim|\s+me)?\s+(?:(?:umas?|algumas?|some|as|the|unas|algunas)\s+)?(?:fotos?|imagens|imagem|figuras|photos?|pictures|images|pics|im[aá]genes)\s+(?:de|do|da|dos|das|of|del)\s+(\S.*?)${END}`, 'iu');
/** Pedido que continua depois de abrir, ou que pede escolha: quem faz é a IA. */
const MORE = /(?<![\p{L}])(?:e|and|y|depois|then|luego)\s+(?:me|a[ií]|clica|abre|compra|baixa|compara|resume|manda|envia|faz|escreve|escolhe|acha|v[eê]|diz|diga|conta|toca|l[eê]|click|open|buy|download|compare|send|tell|write|pick|play|read|descarga|haz|dime|abre)(?![\p{L}])|(?:mais\s+(?:barat|car|nov|vist|recent)|melhor|cheap|newest|best|latest|m[aá]s\s+(?:barat|nuev)|mejor|onde\s+algu[eé]m|where\s+some)/iu;
const POINTS = /(?<![\p{L}])(?:ess[ae]s?|est[ae]s?|dess[ae]s?|dest[ae]s?|aqui|isso|minhas?|meus?|this|that|these|here|my|aqu[ií])(?![\p{L}])/iu;

const CAN_YOU = /^\s*(?:(?:ol[aá]|oi|ei|bah|ok|hi|hey|hola|por favor|please)[\s,!.]+)*(?:(?:voc[eê]|vc|c[eê]|tu|usted)\s+)?(?:pode(?:s|ria|rias)?|consegue[s]?|can\s+you|could\s+you|would\s+you|will\s+you|puedes?|podr[ií]as?)\s+(?:please\s+|por favor\s+)?(?=\p{L})/iu;
/** "Você pode abrir o YouTube para mim?" é um pedido educado, não uma pergunta: fica "abrir o YouTube para mim". */
export function politeOrder(msg: string): string {
  const text = String(msg || '').trim(), order = text.replace(CAN_YOU, '');
  return order === text ? text : order.replace(/[?\s]+$/, '');
}

export type SiteOrder = { kind: 'open'; site: string } | { kind: 'search'; site: string; what: string } | { kind: 'images'; what: string };

const OPEN_FIRST = new RegExp(String.raw`^\s*${POLITE}${OPEN}\s+${AT}(\S.*)$`, 'iu');
/** "Open Wikipedia in English and search for…": começa mandando abrir um site conhecido, então é para FAZER no
 *  navegador. A palavra "search" lá no meio mandava para a pesquisa do chat, que dizia ter aberto e não abria. */
export function startsByOpening(msg: string, known: (name: string) => boolean): boolean {
  const text = String(msg || '').trim();
  if (/[?]\s*$/.test(text)) return false;
  const words = (OPEN_FIRST.exec(text)?.[1] ?? '').split(/\s+/).slice(0, 3).map(w => w.replace(/[.,;:!]+$/, ''));
  return words.some((_, i) => known(words.slice(0, i + 1).join(' ')));
}

/** known = "este nome é um site que o navegador conhece?" */
export function siteOrder(msg: string, known: (name: string) => boolean): SiteOrder | null {
  const text = politeOrder(msg);
  if (!text || text.length > 160 || /[?\n]/.test(text)) return null;
  const clear = (what: string) => what.length > 1 && !MORE.test(what) && !POINTS.test(what);
  const open = OPEN_IT.exec(text);
  if (open && known(open[1])) return { kind: 'open', site: open[1] };
  const there = THERE_FIND.exec(text), site = there?.[1] || there?.[2];
  if (there && site && known(site) && clear(there[3])) return { kind: 'search', site, what: there[3] };
  const find = FIND_THERE.exec(text);
  if (find && known(find[2]) && clear(find[1])) return { kind: 'search', site: find[2], what: find[1] };
  const pics = PICTURES.exec(text);
  if (pics && clear(pics[1])) return { kind: 'images', what: pics[1] };
  return null;
}
