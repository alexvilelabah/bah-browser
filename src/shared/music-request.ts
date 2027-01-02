// "Toca uma música do Tupac": só o som, sem abrir página nenhuma. Aqui se decide se o pedido é esse e
// o que procurar. "Toca no botão", "toca o vídeo", "coloca no carrinho" e "abre a música" (o arquivo
// que acabou de baixar) são outra coisa.

import { isRussian, musicSaid, songAsked } from './russian.ts';

const POLITE = String.raw`(?:(?:bah|ok|ei|oi|agora|ent[aã]o|tipo|[eé]|por favor|please|now|pode|poderia|voc[eê]|can you|could you|puedes|me|eu)[\s,]+)*`;
const SONG = String.raw`(?:m[uú]sicas?|sons?|som|can[cç](?:[aã]o|[oõ]es)|canci[oó]n(?:es)?|songs?|music|tracks?|faixas?|temas?)`;
const SOME = String.raw`(?:uma?s?|alguma|an?|some|una?|algun[ao])`;
const OTHER = String.raw`(?:outr[ao]s?|another|otr[ao]s?)`;   // "outra do Tupac": quem escolhe uma ainda não tocada é o player
const PLAY = String.raw`(?:toc(?:a|o|ar)|toque|play|quero\s+(?:ouvir|escutar)|(?:i\s+)?want\s+to\s+(?:hear|listen\s+to)|quiero\s+(?:o[ií]r|escuchar)|reproduce)`;
const PUT = String.raw`(?:bot(?:a|ar|e)|coloc(?:a|ar)|coloque|p[oõ]e|p[oô]r|put\s+on|pon(?:me)?|solta)`;
const OPEN = String.raw`(?:abr(?:e|a|ir)\s+(?:a[ií]\s+)?(?:uma?s?|alguma|una?|algun[ao])|open\s+(?:an?|some))`;   // "abre a música" é o arquivo que baixou

// Tocar aceita só o nome ("toca Bohemian Rhapsody"); pôr e abrir precisam dizer que é música.
const BY_NAME = new RegExp(String.raw`^\s*${POLITE}${PLAY}\s+(\S.*)$`, 'iu');
const SAYS_SONG = new RegExp(String.raw`^\s*${POLITE}(?:${PUT}\s+(?:(?:a[ií]|pra\s+(?:mim|tocar|gente))\s+)?(?:${SOME}\s+|${OTHER}\s+|[ao]\s+|the\s+|la\s+)?|${OPEN}\s+)(${SONG}(?![\p{L}]).*)$`, 'iu');
/** Precisa da tela, já tem outro caminho no Bah, ou aponta para algo que está à vista. */
const NOT_THIS = /(?<![\p{L}])(?:v[ií]deos?|clipes?|clips?|filmes?|movies?|s[eé]ries?|abas?|guias?|tabs?|janela|window|pesta[nñ]a|p[aá]gina|page|site|sitio|telas?|screen|playlists?|lista|spotify|deezer|soundcloud|apple\s+music|jogo|game|juego|bot[aã]o|button|menu|baix\w+|download\w*|descarg\w+|isso|iss[ao]|ess[ae]s?|est[ae]s?|nel[ae]|this|that|it|aqui|here|primeir[ao]|segund[ao]|terceir[ao]|[uú]ltim[ao]|first|second|third|last|pr[oó]xim[ao]|next|minhas?|meus?|my|repete|volume)(?![\p{L}])/iu;
const NOT_START = /^(?:n[ao]s?|em|nel[ae]|on|in|at|with|com|el[ae]|de\s+novo|again)(?![\p{L}])/iu;
const MORE_WORK = /(?:,|(?<![\p{L}])(?:e|and|y))\s+(?:depois|me|clica|compra|compara|resume|manda|envia|faz|escreve|abre|pesquisa|then|click|buy|compare|send|tell|write|open|search|luego|haz|abre|busca|env[ií]a|dime)(?![\p{L}])/iu;

const CHANGE = String.raw`(?:mud(?:a|e|ar)|troc(?:a|ar)|troque|change|switch|cambia(?:r)?)`;
const CHANGE_FIRST = new RegExp(String.raw`^\s*${POLITE}${CHANGE}\s+(?:(?:de|a|ess[ae]|the|la|esta)\s+)*${SONG}\s*(?:[.,;!]\s*|\s(?:e|and|y)\s+)(?=\S)`, 'iu');
const CHANGE_TO = new RegExp(String.raw`^\s*${POLITE}${CHANGE}\s+(?:(?:de|a|ess[ae]|the|la|esta)\s+)*(?:${SONG}\s+)?(?:pr[ao]|para|to)\s+(?=(?:outra|uma|another|a|otra|una)\s+${SONG}\s)`, 'iu');

/** "Do cantor Fulano": essa palavra leva a busca para outro lado, e o nome basta. */
const WHO = /(?<![\p{L}])(d[aeo]s?|del?|by|from)(?:\s+the)?\s+(?:cantora?|banda|grupo|dupla|rapper|artista|cantante|singer|band|group|artist)\s+(?=\S)/iu;

/** O que procurar para tocar, ou null se o pedido é outro. */
export function musicRequest(msg: string): string | null {
  if (isRussian(msg)) { const song = songAsked(msg); if (song) return song; }   // "toca Кино": o pedido é nosso, só o nome é russo
  // "Muda a música, bota outra do Tupac", "pode mudar para outra música do Tupac": é pedir a outra.
  const text = String(msg || '').trim().replace(CHANGE_FIRST, '').replace(CHANGE_TO, 'toca ').replace(/[\s.!?]+$/, '').replace(/[\s,]+(?:por favor|please|a[ií]|pra mim|for me)$/i, '');
  const m = SAYS_SONG.exec(text) ?? BY_NAME.exec(text);
  if (!m || text.length > 140 || MORE_WORK.test(m[1])) return null;
  const what = m[1].replace(/\s*(?<![\p{L}])(?:do|no|pelo|from|on|del?|en)\s+(?:the\s+)?you\s?tube(?![\p{L}])/iu, '')
    .replace(new RegExp(String.raw`^(?:${SOME}|${OTHER}|[ao]s?|the|la|el)\s+(?=${SONG}(?![\p{L}]))`, 'iu'), '')
    .replace(WHO, '$1 ').trim();
  if (!what || NOT_START.test(what) || NOT_THIS.test(what)) return null;
  if (/^(?:another|outr[ao]|otr[ao])(?:\s+(?:one|a[ií]))?$/iu.test(what)) return null;   // "play another one" é a próxima, não a música "Another One"
  // "Toca a música", sem dizer qual: é o "dá play" de algo que já existe.
  const named = what.replace(new RegExp(String.raw`^${SONG}(?![\p{L}])\s*`, 'iu'), '').replace(/^(?:d[aeo]s?|del?|by|of|from|chamada|called)\s+/iu, '').trim();
  const anySong = /(?:^|\s)(?:(?:uma?s?|alguma|una?|algun[ao])\s+\S+|(?:an?|some)\s+(?:songs?|music|tracks?))$/iu.test(text);
  return named.length > 1 ? what : anySong ? what : null;
}

export type MusicOrder = 'pause' | 'resume' | 'next' | 'close';
const THE = String.raw`(?:\s+(?:a|o|the|la|el|ess[ae]|de|that|uma|pr[ao]|to))*(?:\s+(?:m[uú]sica|som|song|music|sound|canci[oó]n|one))?(?:\s+a[ií])?\s*[.!]*\s*$`;
const ORDERS: Array<[MusicOrder, RegExp]> = [
  ['pause', new RegExp(String.raw`^\s*${POLITE}(?:paus(?:a|e|ar)|p[aá]r[ae]|parar|stop|det[eé]n)${THE}`, 'iu')],
  ['resume', new RegExp(String.raw`^\s*${POLITE}(?:continu(?:a|e|ar)|despausa|volta(?:\s+a\s+tocar)?|resume|sigue|d[aá]\s+play|play|toca)${THE}`, 'iu')],
  ['next', new RegExp(String.raw`^\s*${POLITE}(?:(?:toca|troca|p[oõ]e|bota|play|pula|pular|skip|muda|cambia|salta)\s+)?(?:(?:a|de|the|la|uma|pr[ao]|to)\s+)*(?:pr[oó]xim[ao]|outra|next|another|otra|siguiente|pula|skip)${THE}`, 'iu')],
  ['close', new RegExp(String.raw`^\s*${POLITE}(?:deslig(?:a|ue|ar)|fech(?:a|e|ar)|tir(?:a|e|ar)|encerr(?:a|ar)|turn\s+off|close|quita|apaga)\s+(?:(?:a|o|the|la|el|ess[ae])\s+)?(?:m[uú]sica|som|song|music|sound|canci[oó]n)\s*[.!]*\s*$`, 'iu')],
];
/** Com uma música tocando: "pausa", "continua", "próxima", "desliga a música". */
export function musicOrder(msg: string): MusicOrder | null {
  if (isRussian(msg)) return musicSaid(msg);
  if (/^\s*(?:troca|muda|pula|cambia)\s+(?:de\s+|a\s+|la\s+)?m[uú]sica\s*[.!]*$/iu.test(msg)) return 'next';
  return ORDERS.find(([, re]) => re.test(msg))?.[0] ?? null;
}

/** "(3) 2Pac - Changes (Official Video) - YouTube" → "2Pac - Changes". */
export function songTitle(pageTitle: string): string {
  return String(pageTitle || '').replace(/^\(\d+\)\s*/, '').replace(/\s*-\s*YouTube\s*$/i, '')
    .replace(/\s*[([][^()[\]]*(?:official|oficial|lyrics?|letra|legendad[oa]|audio|[aá]udio|v[ií]deo|hd|4k|remaster\w*)[^()[\]]*[)\]]/gi, '').replace(/\s+/g, ' ').trim();
}
