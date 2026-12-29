// Conversa por voz: a pessoa quer OUVIR a resposta ou quer VER um site? Regra do dono do Bah: sem
// "abre", "vai no", "entra no" (ou outra ordem), pergunta se responde falando e a tela não muda.
// Aqui só se decide isso; o que responder continua sendo da IA.

const has = (words: string) => new RegExp(`(?:^|[^\\p{L}])(?:${words})(?![\\p{L}])`, 'iu');

/** Ordens que mexem na tela ou no computador. */
const DO = has(String.raw`abr(?:e|a|ir|am)|abre(?:me|lo|la)|[aá]breme|acess[ae]r?|naveg[ae]r?|entr[ae]r?|v[aá]\s+(?:para|pra|no|na|em)|vai\s+(?:para|pra|no|na|em|l[aá])|me\s+lev[ae]|volt[ae]r?|fech[ae]r?|mostr[ae]r?|toc[ae]r?|coloc\p{L}*|bot[ae]r?|p[oõ]e|cri[ae]r?|mont[ae]r?|faz|fa[cç]a|baix[ae]r?|clic\p{L}*|cliqu\p{L}*|mand[ae]r?|envi[ae]r?|adicion\p{L}*|salv[ae]r?|compr[ae]r?|reserv[ae]r?|agend[ae]r?|preench\p{L}*|escrev[ae]r?|curt[ae]|inscrev\p{L}*|open|go\s+(?:to|back)|visit|take\s+me|show|play|put\s+on|create|make|build|download|close|click|send|add|save|buy|book|fill|write|subscribe|pon(?:er|me)?|reproduc\p{L}*|crea\p{L}*|hazme|descarg\p{L}*|cierra|ve\s+a|entra\s+en|mu[eé]stra\p{L}*|env[ií]a\p{L}*|c[oó]mpra\p{L}*`);
/** "Qual o site da Receita? Abre pra mim": pergunta que TERMINA em ordem de abrir. */
const THEN_OPEN = /(?:[,.;:!?"“]\s*|\s(?:e|and|y)\s+)(?:me\s+|já\s+)?(?:abr[ae]|[aá]breme|acess[ae]|entr[ae]|open|go\s+to|vai\s+(?:no|na|em|l[aá])|mostr[ae]|show)(?![\p{L}])/iu;
const FIND = has(String.raw`procur\p{L}*|busc\p{L}*|busqu\p{L}*|pesquis\p{L}*|ach[ae]r?|compar[ae]r?|find|search|look\s+up|compare`);
const ASKING = /^(?:(?:e|de|em|com|para|pra|a|in|at|on|en|y|and)\s+)?(?:o que|qua(?:l|is)|quem|quando|quant[oa]s?|onde|por ?qu[eê]|como|que|what(?:'s)?|which|who|when|where|why|how|is|are|does|did|qu[eé]|cu[aá]l(?:es)?|qui[eé]n(?:es)?|cu[aá]n(?:do|t[oa]s?)|d[oó]nde|c[oó]mo)(?![\p{L}])/iu;
/** Um lugar da web citado: aí a IA decide, com a página à vista se precisar. */
const PLACE = has(String.raw`https?|www|site|sites|website|sitio|aba|abas|guia|tabs?|p[aá]ginas?|pages?|v[ií]deos?|playlists?|carrinho|cart|e-?mails?|gmail|google|youtube|amazon|mercado\s+livre|shopee|magalu|whats\s?app|instagram|facebook|twitter|tiktok|netflix|spotify|linkedin|reddit|github|imagens|images?|fotos?|photos?`);
/** "Vai chover amanhã em São Paulo", "Tem jogo hoje": pergunta que chega sem o ponto de interrogação. */
const UNMARKED = /^(?:vai\s+\p{L}+[aei]r|tem|teve|h[áa]|existe[m]?|ser[áa]\s+que|is\s+there|are\s+there|will|hay|va\s+a)(?![\p{L}])/iu;
const HERE = has(String.raw`ess[ae]s?|est[ae]s?|isso|isto|d?aquel[ae]s?|dess[ae]s?|dest[ae]s?|ness[ae]s?|nest[ae]s?|disso|nisso|aqui|a[ií]|this|that|these|those|here|esto|eso|aqu[ií]`);
const MINE = has(String.raw`meus?|minhas?|nossos?|nossas?|my|our|mis?|nuestr[oa]s?`);
const TO_BAH = has(String.raw`voc[eê]s?|vc|tu|te|teu|tua|seu\s+nome|you|your|usted|contigo`);
const HE_SHE = has(String.raw`el[ae]s?|del[ae]s?|nel[ae]s?|he|she|they|him|her|his|their|it|its|[eé]l|ellas?|ellos`);

/** "Hã, me diz uma coisa, você sabe…": o que vem antes da pergunta. */
const LEAD = /^(?:(?:h[ãa]+|a+h+|h?u+[mh]+|eh+|é|ent[ãa]o|olha|oi|ô|ei|bah|ok|hey|hi|so|well|bueno|oye|por favor|please|uma coisa|deixa eu (?:te )?perguntar(?: uma coisa)?)[\s,.!…:]+)+/iu;
const TELL_ME = /^(?:me\s+(?:diz|diga|fala|fale|conta|conte|explica|explique|responde)|(?:(?:voc[êe]|vc|tu)\s+)?sabes?(?:\s+me\s+diz(?:er)?|\s+dizer)?|(?:eu\s+)?(?:s[óo]\s+)?(?:quero|queria|gostaria\s+de)\s+saber|tell\s+me|do\s+you\s+know|(?:can|could)\s+you\s+tell\s+me|i(?:\s+just)?\s+want(?:ed)?\s+to\s+know|dime|cu[ée]ntame|quiero\s+saber)(?![\p{L}])[\s,.:]*/iu;

function core(text: string): { ask: string; told: boolean } {
  let ask = String(text || '').trim().replace(LEAD, '');
  const without = ask.replace(TELL_ME, '');
  const told = without !== ask;
  ask = without.replace(LEAD, '').trim();
  return { ask, told };
}

/** Pediu algo que acontece NA TELA (abrir, comprar, tocar…) ou citou um lugar da web? */
export function asksForScreen(text: string): boolean {
  const { ask } = core(text);
  if (THEN_OPEN.test(ask) || PLACE.test(ask)) return true;
  return DO.test(ask) && !ASKING.test(ask);   // "que horas abre o shopping" é pergunta
}

/** Só quer a resposta: "qual a cotação do dólar?", "me conta quem foi Santos Dumont". */
export function onlyWantsAnswer(text: string, onSite = false): boolean {
  const { ask, told } = core(text);
  if (!ask || asksForScreen(text) || HERE.test(ask) || MINE.test(ask) || TO_BAH.test(ask)) return false;
  return told || ASKING.test(ask) || UNMARKED.test(ask) || /\?\s*$/.test(ask) || (FIND.test(ask) && !onSite);   // num site aberto, "procura um teclado" é procurar ali
}

/** "Toca o segundo vídeo", "open the first one": é da lista que está na tela, não um nome pra buscar. */
export const pointsAtListed = (text: string): boolean => LISTED.test(String(text || '').trim());
const LISTED = /(?<![\p{L}])(?:primeir[oa]|segund[oa]|terceir[oa]|quart[oa]|quint[oa]|[uú]ltim[oa]|first|second|third|fourth|fifth|last|primer[oa]?|tercer[oa]?)\s+(?:v[ií]deos?|clipes?|clips?|m[uú]sicas?|songs?|canci[oó]n|resultados?|results?|links?|op[cç][aã]o|option|item|one|filmes?|movies?)(?:\s+(?:da\s+lista|na\s+lista|a[ií]|on\s+the\s+(?:list|page)|de\s+la\s+lista))?\s*[.!?]*$/iu;

/** "Legal. Agora acha um teclado": o elogio e o "agora" iam parar dentro da busca. */
export function dropOpener(text: string): string {
  const s = String(text || '');
  const cut = s.replace(/^\s*(?:nice|cool|great|good|perfect|awesome|thanks|thank you|ok(?:ay)?|all right|alright|legal|beleza|boa|[oó]timo|massa|certo|valeu|perfeito|obrigad[oa]|genial|vale|gracias)(?:\s*[.!]+\s+|\s*,\s+(?=(?:(?:and|e|y)\s+)?(?:now|agora|ahora)(?![\p{L}])))/iu, '')
    .replace(/^\s*(?:(?:and|e|y)\s+)?(?:now|agora|ahora)[\s,]+(?=\S)/iu, '');
  return cut.trim().length > 3 ? cut : s;
}

const EMPTY = new Set(('o a os as um uma uns umas de do da dos das em no na nos nas e ou que qual quais quem quando onde como quanto quanta quantos ' +
  'quantas por porque pra para com sem foi é e são sao era está esta estão tá ta tem ter ser vai vão ser eu me se já hoje agora tudo bem bom boa ' +
  'the a an of in on at to for and or is are was were do does did what which who when where why how much many today now all good ' +
  'el la los las un una unos unas del y en con es son qué cuál quién cuándo dónde cómo cuánto hoy ahora todo bien').split(' '));

/** O que buscar ANTES mesmo de a IA pensar (ganha uma volta inteira). null = a pergunta depende da conversa. */
export function firstSearch(text: string, onSite = false): string | null {
  if (!onlyWantsAnswer(text, onSite)) return null;
  const { ask } = core(text);
  if (HE_SHE.test(ask)) return null;   // "e onde ele nasceu?"
  const words = ask.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  if (words.length > 30 || words.filter(w => !EMPTY.has(w)).length < 2) return null;
  return ask.replace(/[\s?!.…,]+$/, '').replace(/^(?:e|and|y)\s+/i, '');   // "hã, qual…" às vezes chega como "e qual…"
}

/** Endereço de busca de texto (Google, Bing, DuckDuckGo) → o que se buscava. Fotos, mapas e compras não. */
export function searchQueryOf(url: string): string | null {
  try {
    const u = new URL(url);
    const engine = /^www\.google\.[a-z.]+$|^google\.[a-z.]+$/.test(u.hostname) ? u.pathname === '/search'
      : /^(?:www\.)?bing\.com$/.test(u.hostname) ? u.pathname === '/search'
      : /^(?:html\.|www\.)?duckduckgo\.com$/.test(u.hostname) && /^\/(?:html\/)?$/.test(u.pathname) && !u.searchParams.has('ia');
    if (!engine || u.searchParams.has('tbm') || u.searchParams.has('udm')) return null;
    return u.searchParams.get('q')?.trim() || null;
  } catch { return null; }
}

/** "Clica no botão assistir filme": é um clique na página, não um vídeo chamado "Clica no botão". */
export const asksToClick = (msg: string): boolean =>
  /^(?:\w+ ){0,2}?(?:cli(?:ca|que|car)|apert[ae]r?|pression[ae]r?|click|press|tap|puls[ae]|pinch[ae]|ha(?:z|ga) clic)\s+(?:n?[oa]s?|em|n?um|n?uma|on|the|en|el|la|where|onde|aqui|ali)\b/
    .test(msg.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim());
