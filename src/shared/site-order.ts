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

// ── "Pesquisa filmes grátis no Google" ──────────────────────────────────────────────────────────────
// Quem diz o nome do Google quer VER o Google com aquilo pesquisado, não ouvir uma resposta pronta. As
// palavras vão como a pessoa disse ("o melhor celular" é só o que se digita lá), em qualquer ordem da frase.
const G_LEAD = String.raw`^(?:(?:h[ãa]+|a+h+|u+h+m*|bah|ok|okay|ei|oi|ol[aá]|hey|hi|hola|oye|olha|agora|ent[aã]o|a[ií]|da[ií]|t[aá]|n[aã]o|sim|e|and|y|now|ahora|so|please|por favor|(?:(?:voc[eê]|vc|tu)\s+)?(?:pode|poderia|consegue)|can you|could you|puedes|(?:eu\s+)?(?:quero|queria|preciso|gostaria)(?:\s+(?:que\s+(?:voc[eê]|vc|tu|o navegador)|de))?|i(?:\s+want|'d like)(?:\s+you)?\s+to|quiero(?:\s+que)?|vai\s+l[aá]\s+e|me|let's|vamos)[\s,.:!…]+)*`;
const G_VERB = String.raw`(?:(?:pesquis(?:a|e|es|ar)|procur(?:a|e|es|ar)|busc(?:a|ar|ame)|busque[s]?|b[uú]sca(?:me)?|digit(?:a|e|es|ar)|escrev(?:e|a|as|er)|jog(?:a|ue|ar)|bot(?:a|e|ar)|coloc(?:a|ar)|coloque|p[oõ]e|p[oô]r|lan[cç]a|search|look\s+up|find|type|put|enter|escrib(?:e|a|ir)|teclea|pon|(?:faz|fa[cç]a|fazer|d[aá]|d[eê]|do|run|haz|hacer)\s+(?:a|uma?|una)\s+(?:pesquis(?:a|ada)|busca(?:da)?|procurada|google\s+search|search|b[uú]squeda))(?:\s+(?:a[ií]|l[aá]|pra mim|para mim|for me|me))*)`;
const G_NAME = String.raw`google(?:\.com)?(?!\s*(?:maps?|mapas?|drive|docs|fotos|photos|agenda|calendar|tradutor|translate|traductor|earth|play|meet|chrome|flights|voos|classroom|sheets|planilhas|imagens|images|im[aá]genes|shopping|not[ií]cias|news))`;
const G_AT = String.raw`(?:(?:a[ií]|l[aá]|ali|there)[\s,]+)?(?:no|do|on|in|en|at|pelo|via|usando(?:\s+o)?|using|with)\s+(?:(?:site|p[aá]gina|sitio)\s+(?:do|del?)\s+)?(?:the\s+|el\s+)?${G_NAME}(?![\p{L}])`;
const GOOGLE_ORDER = [
  new RegExp(String.raw`${G_LEAD}${G_VERB}[\s,.:;]+(?:(?<a>\S.*?)[\s,.:;…]+)??${G_AT}(?:[\s,.:;…]+(?<b>[^\s,.:;…!?].*))?[\s,.:;…!?]*$`, 'iu'),
  new RegExp(String.raw`${G_LEAD}(?:${OPEN}|vai|entra)\s+(?:(?:no|na|o|on|to|el|al?|the)\s+)*${G_NAME}(?:\s+(?:pra mim|para mim|for me|a[ií]))?[\s,.;]+(?:(?:e|and|y|a[ií]|depois|then)[\s,]+)*${G_VERB}[\s,.:;]+(?<b>\S.*)$`, 'iu'),
  new RegExp(String.raw`${G_LEAD}(?:${G_NAME}|googl(?:a|ar|eia)|gugla|d(?:[aá]|[eê]|ar)\s+um\s+google\s+(?:em|no|na|de|por|sobre)|search\s+google\s+for|(?:(?:do|run)\s+(?:a|another)\s+)?google\s+search\s+(?:for|on|about))[\s,.:]+(?!(?:is|was|are|has|isn't|[eé]|est[aá]|t[aá]|era|foi|n[aã]o|es|no)(?![\p{L}]))(?<b>\S.*)$`, 'iu'),
];
const G_MORE = /(?:[.,;]\s*|\s)(?:(?:e|and|y|depois|then|luego|a[ií])\s+)+(?:me|j[aá]|clica|clique|abr[ae]|entr[ae]|compr[ae]|baix[ae]|compar[ae]|resum[ae]|mand[ae]|envi[ae]|faz|escolh[ae]|ach[ae]|v[eê]|diz|diga|fal[ae]|cont[ae]|toc[ae]|l[eê]|mostr[ae]|peg[ae]|click|open|enter|buy|download|compare|send|tell|show|pick|play|read|get|give|descarga|haz|dime|dame|elige|muestra)(?![\p{L}])/iu;
const G_THIS = /(?<![\p{L}])(?:[dn]?ess[ae]s?|[dn]?est[ae]s?|[dn]?isso|[dn]?isto|[dn]?el[ae]s?|this|that|these|those|it|him|her|them|eso|esto|est[eao]s?|él|ella)(?![\p{L}])/iu;

/** Tira o "por", o "pra mim" e as aspas: sobra o que se digita. */
const bare = (s: string): string => s
  .replace(/^(?:(?:a[ií]|l[aá]|pra mim|para mim|for me|por favor|please|a palavra|as palavras|o seguinte|(?:por|for)(?!\s+qu[eê])|pel[oa]s?|sobre|about|acerca de)[\s,:]+)+/iu, '')
  .replace(/(?:[\s,.]+(?:a[ií]|l[aá]|pra mim|para mim|for me|por favor|please|pra eu ver|para eu ver))+[\s.!?…]*$/iu, '')
  .replace(/^["“'‘]+|["”'’\s.,!?…:;]+$/gu, '').trim();

const PLAIN = new RegExp(String.raw`${G_LEAD}(?:(?:pesquis(?:a|e|es|ar)|procur(?:a|e|es|ar)|busc(?:a|ar|ame)|busque[s]?|b[uú]sca(?:me)?|search|look\s+up|find)(?:\s+(?:a[ií]|l[aá]|pra mim|para mim|for me|me))*)(?:[\s,.:;]+(?:na|en la|on the)\s+(?:internet|web|net|rede))?[\s,.:;]+(?<what>\S.*)$`, 'iu');
/** Fato que se diz numa frase (dólar, tempo, notícia, "quem foi…"): por voz a resposta vem falada. */
const FACT = /(?<![\p{L}])(?:cota[cç]\p{L}*|c[aâ]mbio|d[oó]lar(?:es)?|euros?|bitcoin|not[ií]cias?|manchetes?|novidades?|previs[aã]o|tempo|clima|temperatura|placar|resultados?|hor[aá]s?|hor[aá]rios?|idade|altura|popula[cç]\p{L}*|capital|signific\p{L}*|tradu[cç]\p{L}*|endere[cç]o|telefone|dist[aâ]ncia|pre[cç]os?|valor|hist[oó]ria|biografia|quem|quando|quant[oa]s?|qua(?:l|is)|onde|como|por\s*qu[eê]|o\s+que|se|sobre|a respeito|dollars?|exchange|rate|news|headlines?|weather|forecast|scores?|time|age|population|meaning|address|phone|distance|prices?|cost|history|who|when|how|which|where|why|what|whether|if|about|noticias|precios?|pron[oó]stico|significado|edad|qui[eé]n|cu[aá]\p{L}+|d[oó]nde|c[oó]mo|qu[eé]|acerca)(?![\p{L}])/iu;
/** O que não é assunto para o Google: coisa do próprio navegador, ou "procura outro", que depende da conversa. */
const NOT_WEB = /(?<![\p{L}])(?:abas?|p[aá]gina|v[ií]deos?|m[uú]sicas?|playlists?|e-?mails?|carrinho|arquivos?|downloads?|hist[oó]rico|favoritos|bot[aã]o|links?|aqui|outr[oa]s?|melhor|de novo|direito|mais|tabs?|page|songs?|music|cart|files?|bookmarks?|button|here|another|other|again|better|more|pesta[nñ]a|archivos?|otr[oa]s?|mejor|m[aá]s|canci[oó]n(?:es)?|youtube|wikip[eé]dia|amazon|netflix|spotify|reddit|github|mercado livre|shopee|instagram|facebook|whats\s?app)(?![\p{L}])/iu;

/** Por voz, "pesquisa filmes online grátis": é coisa para ver e escolher na tela, não para ouvir. null = responde falando. */
export function browseSearch(msg: string): string | null {
  const text = String(msg || '').trim().replace(/\s+/g, ' ').replace(/^[¿¡"“]+/, '');
  if (!text || text.length > 160 || G_MORE.test(text)) return null;
  const said = PLAIN.exec(text)?.groups?.what;
  if (!said || FACT.test(said) || NOT_WEB.test(said) || G_THIS.test(said)) return null;
  const what = bare(said);
  return what.length < 3 || /[.;!?]\s/.test(what) ? null : what;
}

const OOPS = /^(?:n[aã]o|quer dizer|digo|ali[aá]s|ou melhor|no|wait|sorry|i mean|perd[oó]n|mejor dicho)(?:[\s,.]+(?:ou|or|o|wait|i mean|quer dizer|digo))*[\s,.:]+(\S.{2,})$/iu;

/** "Pesquisa isso no Google": isso = o que a pessoa acabou de perguntar. */
const SAME = /^(?:isso|isto|essa\s+pergunta|a\s+mesma\s+coisa|this|that|it|the\s+same(?:\s+thing)?|eso|esto|lo\s+mismo)(?:\s+(?:mesmo|a[ií]|tudo))*$/iu;

/** Mandou pesquisar no Google? what = o que digitar lá; null = depende da conversa ou tem mais serviço, e a IA completa. */
export function googleOrder(msg: string, before = ''): { what: string | null } | null {
  const text = String(msg || '').trim().replace(/\s+/g, ' ').replace(/^[¿¡"“]+/, '');
  if (!text || text.length > 220) return null;
  for (const re of GOOGLE_ORDER) {
    const g = re.exec(text)?.groups;
    if (!g) continue;
    // "Filmes online no Google. Não, filmes online grátis": a pessoa se corrigiu, vale o que veio depois.
    const fixed = OOPS.exec(g.b ?? '')?.[1];
    const what = bare(fixed ?? [g.a, g.b].filter(Boolean).join(' '));
    if (G_MORE.test(text)) return { what: null };
    if (SAME.test(what)) {
      const asked = bare(before.trim());
      return { what: asked.length > 2 && asked.length < 160 && !G_THIS.test(asked) && !googleOrder(asked) ? asked : null };
    }
    return { what: what.length < 2 || G_THIS.test(what) ? null : what };
  }
  return null;
}

/** known = "este nome é um site que o navegador conhece?" */
export function siteOrder(msg: string, known: (name: string) => boolean, before = ''): SiteOrder | null {
  const google = known('google') ? googleOrder(msg, before) : null;
  if (google) return google.what ? { kind: 'search', site: 'google', what: google.what } : null;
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
