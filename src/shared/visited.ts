// "Abre aquele filme que a gente viu, De Volta para o Futuro" · "onde foi que eu vi aquele tênis?"
// Procura no que a pessoa JÁ abriu (o histórico, que só existe neste computador), sem gastar IA.
// Aqui fica o que é puro: entender o pedido, dar nota às páginas e dizer se dá para confiar.

/** ask = o que a pessoa tinha pedido à IA quando chegou nesta página ("localiza o filme X"): o título nem sempre diz. */
export interface Visit { url: string; title: string; ts: number; ask?: string }
/** what = o assunto como a pessoa falou, para procurar na internet se não estiver no histórico. */
export interface VisitedRequest { words: string[]; kinds: string[]; what: string; from?: number; to?: number }

export const plain = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const WHO = String.raw`(?:eu|a gente|nos|yo|nosotros|i|we)`;
const YOU = String.raw`(?:tu|voce|vc|ce|you)`;
const HAD = String.raw`(?:(?:ja|tinha|tinhamos|tava|tavamos|estava|estavamos|had|just|were|was|habia|habiamos|estaba|estabamos)\s+)*`;
const SAW = String.raw`(?:vi|viu|vimos|vendo|visto|assisti|assistiu|assistimos|assistindo|assistido|abri|abriu|abrimos|aberto|li|leu|lemos|lendo|lido|entrei|entrou|entramos|entrado|visitei|visitou|visitamos|visitado|achei|achou|achamos|achado|encontrei|encontrou|encontramos|encontrado|acessei|acessou|acessamos|olhei|olhou|olhamos|olhando|joguei|jogou|jogamos|jogando|usei|usou|usamos|usando|saw|seen|watched|watching|opened|read|reading|visited|found|looked at|went to|used|played|viste|viendo|mire|miramos|mirando|abriste|abierto|lei|leimos|leyendo|entre|entraste|visite|encontre|encontraste)`;
const LINK = String.raw`(?:que|onde|aonde|donde|where|that|which|when|quando)`;
const MINE = new RegExp(String.raw`(?<![a-z])(?:${LINK}\s+(?:e\s+que\s+)?${WHO}|${WHO}|${LINK})\s+${HAD}${SAW}(?![a-z])(?:\s+(?:la|ai|ali|there))?`);
const YOURS = new RegExp(String.raw`(?<![a-z])(?:${LINK}\s+(?:e\s+que\s+)?)?${YOU}\s+${HAD}${SAW}(?![a-z])(?:\s+(?:pra|para|for)\s+(?:mim|me|nos|a gente))?`);

const THING = String.raw`(?:sites?|paginas?|filmes?|videos?|series?|episodios?|desenhos?|receitas?|noticias?|materias?|artigos?|textos?|jogos?|lojas?|produtos?|anuncios?|cursos?|aulas?|links?|movies?|films?|shows?|recipes?|articles?|news|pages?|websites?|games?|stores?|shops?|products?|ads?|courses?|sitios?|peliculas?|recetas?|juegos?|tiendas?|productos?)`;
const THAT = String.raw`(?:d|n)?(?:aquel[ea]s?|aquell?[ao]?s?)|that|those`;
const POLITE = String.raw`^\s*(?:(?:bah|ok|ei|oi|ola|agora|entao|tipo|e|ah|por favor|please|now|hey|pode|poderia|consegue|da (?:pra|para)|can you|could you|puedes|quero|queria|i want to|i'd like to|quiero|me|vamos|bora|let's)[\s,]+)*`;
const OPEN = new RegExp(String.raw`${POLITE}(?:abr[aei]|abrir|reabr[aei]|reabrir|volt[ae]|voltar|bot[ae]|botar|coloc[ae]|colocar|mostr[ae]|mostrar|leva|vai|ir|entr[ae]|entrar|acess[ae]|acessar|ach[ae]|achar|encontr[ae]|encontrar|procur[ae]|procurar|busc[ae]|buscar|localiz[ae]|ver|assistir|rever|open|reopen|go(?: back)?|take|show|find|pull up|watch|see|vuelve|volver|muestra|encuentra|abreme)(?![a-z])`);
const WHERE = new RegExp(String.raw`(?<![a-z])(?:a?onde|donde|where)(?![a-z])|(?<![a-z])(?:qual|quais|que|cual|what|which)\s+(?:(?:e|era|foi|is|was|es|fue|sao|eram)\s+)?(?:que\s+(?:era|foi|e)\s+)?(?:(?:o|a|os|as|the|el|la|nome (?:do|da)|name of the)\s+)?(?:(?:${THAT})\s+)?(?:(?:o\s+)?nome\s+)?(?:ultim[oa]\s+|last\s+)?${THING}(?![a-z])`);
const REMEMBER = new RegExp(String.raw`${POLITE}(?:voce\s+|tu\s+|do you\s+)?(?:se\s+)?(?:lembra[s]?|remember|te acuerdas|recuerdas)(?![a-z])`);
const HAS_THAT = new RegExp(String.raw`(?<![a-z])(?:${THAT})(?![a-z])`);
const HAS_THING = new RegExp(String.raw`(?<![a-z])${THING}(?![a-z])`);
const WHEN = /(?<![a-z])(?:(anteontem|anteayer|the day before yesterday)|(ontem(?: a noite| de noite| a tarde| de tarde| de manha)?|yesterday|last night|ayer)|(hoje(?: de manha| cedo| mais cedo| a tarde)?|mais cedo|agora ha pouco|agora a pouco|ainda agora|earlier(?: today)?|today|this morning|hoy)|(na semana passada|semana passada|last week|la semana pasada)|(no mes passado|mes passado|last month|el mes pasado)|(?:n?o |n?esses |the |el )?(?:outro dia|outros dias|dias|other day|otro dia))(?![a-z])/;
// Outros lugares ou outro serviço: arquivo baixado, e-mail, aba aberta, a página de agora, endereço escrito, "e compra".
const ELSEWHERE = /https?:\/\/|(?<![a-z])(?:baix\w+|download\w*|descarg\w+|e-?mails?|gmail|mensage\w+|messages?|whats\w*|telegram|abas?|guias?|tabs?|pestanas?|arquivos?|files?|pastas?|folders?|fotos? que (?:eu )?(?:tirei|salvei)|nest[ea]|ness[ea] (?:pagina|site|tela)|aqui|here|this page)(?![a-z])/;
const TASK = /(?:,|(?<![a-z])(?:e|and|y))\s+(?:depois\s+|ai\s+|me\s+|then\s+)?(?:clica|compra|baixa|compara|resum\w+|manda|envia|faz|escreve|preenche|click|buy|compare|summar\w+|send|tell|write|fill|haz|manda)(?![a-z])/;

const STOP = new Set(('a o os as um uma uns umas de do da dos das em no na nos nas por pelo pela para pra pro com sem que e ou se eu tu voce vc ele ela a gente nos me mim meu minha seu sua la ai ali aqui isso isto esse essa este esta aquele aquela aqueles aquelas daquele daquela naquele naquela '
  + 'foi era e eh ser estar tava tem tinha ter ja so ate mais muito mesmo mesma outro outra novo novamente vez tipo assim chamado chamada chama chamava nome sobre tal coisa negocio ultimo ultima site qual quais onde como quando lembra favor '
  + 'the an of in on at to for from with and or i we you it is was were that this those which what where when about called named name again last one some my me your please '
  + 'el los las un una unos unas del al con y cual donde cuando como sobre otra vez yo se lo').split(' '));

/** As palavras que dizem DO QUE se trata, sem acento e sem as de ligação. */
export function keywords(text: string): string[] {
  return [...new Set(plain(text).split(/[^a-z0-9]+/).filter(w => w && !STOP.has(w) && (w.length > 1 || /\d/.test(w))))];
}

const DAY = 86_400_000;

/** O pedido é de achar algo que a pessoa já abriu? null = é outra coisa. */
export function visitedRequest(msg: string, now = Date.now()): VisitedRequest | null {
  const said = String(msg || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const text = plain(said);
  if (text.length < 8 || text.length > 240 || ELSEWHERE.test(text) || TASK.test(text)) return null;
  const open = OPEN.test(text), where = WHERE.test(text), remember = REMEMBER.test(text);
  const that = HAS_THAT.test(text), thing = HAS_THING.test(text), when = WHEN.exec(text);
  const mine = MINE.test(text), past = mine || YOURS.test(text);
  const yes = open ? (past && (that || thing || !!when)) || (that && thing && !!when)
    // "Onde você achou esse preço?" é sobre a resposta da IA, não sobre o que a pessoa visitou.
    : where ? (past && (mine || that)) || (that && thing)
    : remember && that && (past || thing);
  if (!yes) return null;
  // Tira a parte do "abre… que a gente viu… ontem" e fica com o assunto, com e sem acento.
  let rest = text, what = said.length === text.length ? said : text;
  for (const part of [OPEN, REMEMBER, MINE, YOURS, WHEN, WHERE, HAS_THAT]) {
    const m = part.exec(rest);
    if (!m) continue;
    const gap = ' '.repeat(m[0].length), cut = (s: string) => s.slice(0, m.index) + gap + s.slice(m.index + m[0].length);
    // "Qual era aquele site de tênis": a pergunta some, mas o tipo da coisa ("filme") fica nas palavras.
    if (part !== WHERE) rest = cut(rest);
    what = cut(what);
  }
  const kind = new RegExp(`^${THING}$`);
  const all = keywords(rest);
  const day = new Date(now); day.setHours(0, 0, 0, 0);
  const today = day.getTime();
  const span = !when ? {} : when[1] ? { from: today - 2 * DAY, to: today - DAY + DAY / 6 } : when[2] ? { from: today - DAY, to: Math.max(today, Math.min(today + DAY / 6, now - DAY / 12)) }   // de madrugada, "ontem" ainda é a noite de hoje, mas não o que acabou de abrir
   
    : when[3] ? { from: today, to: now } : when[4] ? { from: now - 14 * DAY, to: now - DAY } : when[5] ? { from: now - 62 * DAY, to: now - 7 * DAY } : {};
  // O "de" minúsculo que sobra na frente é ligação ("de tênis"); o maiúsculo é do nome ("De Volta para o Futuro").
  what = what.replace(/,/g, ' ').replace(/\s+/g, ' ').replace(/^(?:[\s.;:?!-]+|(?:o|a|os|as|do|da|dos|das|de|que|the|el|la|del|of)\s)+|[\s.;:?!-]+$/g, '');
  return { what, words: all.filter(w => !kind.test(w)), kinds: all.filter(w => kind.test(w) && !/^(?:sites?|sitios?|paginas?|pages?|websites?|links?)$/.test(w)), ...span };
}

/** "Não é esse", "o outro": a próxima da lista. */
export const wantsOther = (msg: string): boolean =>
  /^\s*(?:(?:nao|no|not)[\s,]+)*(?:(?:e|era|foi|es)\s+)?(?:(?:esse|essa|este|esta|isso|this|that|ese|esa)(?:\s+(?:nao|one))?(?:[\s,.]+(?:e|era)?\s*(?:o|a|the)?\s*(?:outr[oa]|other(?: one)?|otr[oa]))?|(?:abre\s+)?(?:o|a|the|el|la)?\s*(?:outr[oa]|other(?: one)?|otr[oa]|proxim[oa]|next(?: one)?))\s*[.!]*\s*$/.test(plain(msg))
  && !/^\s*(?:e|era|foi|es)?\s*(?:esse|essa|este|esta|isso|this|that|ese|esa)\s*[.!]*\s*$/.test(plain(msg));

const ORDER = [/^(?:primeir[oa]|first|primer[oa]?|um|uma|one|uno|1)$/, /^(?:segund[oa]|second|dois|duas|two|dos|2)$/, /^(?:terceir[oa]|third|tercer[oa]?|tres|three|3)$/, /^(?:quart[oa]|fourth|cuart[oa]|quatro|four|cuatro|4)$/, /^(?:quint[oa]|fifth|cinco|five|5)$/];
/** Resposta à lista na tela: "a segunda", "é o 2", "o da Wikipédia". -1 = não está escolhendo. */
export function chosenFrom(msg: string, list: readonly Visit[]): number {
  const text = plain(msg).replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(?:(?:acho que|i think|creo que|e|foi|era|eh|abre|open|quero|sim|yes|si|it was|it's|fue|esse|essa|numero|number)\s+)+/, '');
  const m = /^(?:(?:o|a|the|el|la)\s+)?(?:(?:numero|number|opcao|option)\s+)?(\S+)(?:\s+(?:one|opcao|pagina|site|link|da lista))?$/.exec(text);
  const n = m ? ORDER.findIndex(re => re.test(m[1])) : -1;
  if (n >= 0) return n < list.length ? n : -1;
  const from = /^(?:o|a|the one|el|la)\s+(?:d[aoe]|n[ao]|from|on|del?|en)\s+(.{2,60})$/.exec(text);
  const words = from ? keywords(from[1]) : [];
  return words.length ? list.findIndex(v => { const page = keywords(`${v.title} ${parts(v.url)}`); return words.every(w => page.some(x => same(w, x))); }) : -1;
}

/** Uma letra de diferença (o ditado erra nomes). */
function near(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  let j = 0; while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}
const same = (w: string, x: string): boolean => w === x || (w.length > 4 && x.length > 4 && (x.startsWith(w) || w.startsWith(x))) || (w.length > 5 && near(w, x));

export const siteOf = (url: string): string => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
/** Página de resultados de busca: fala do assunto, mas não é o lugar onde a pessoa viu. */
const isSearch = (url: string): boolean => /^https?:\/\/(?:[\w-]+\.)*(?:google|bing|duckduckgo|yahoo|ecosia|startpage|brave|yandex)\.[a-z.]+\/|[?&](?:q|query|search|search_query|s|busca|keyword|termo)=|\/(?:search|busca|buscar|results|pesquisa)(?:[/?]|$)/i.test(url)
  && !/^https?:\/\/(?:mail|docs|drive|maps|photos|news|calendar)\.google\./i.test(url);
const VIDEO = /youtube\.com\/(?:watch|shorts)|youtu\.be\/|vimeo\.com\/\d|dailymotion|netflix\.com\/(?:watch|title)|primevideo|disneyplus|globoplay|twitch\.tv\/videos|\/(?:filmes?|movies?|watch|assistir|video|series?|episod\w+)\b/i;

function parts(url: string): string { try { const u = new URL(url); return decodeURIComponent(`${u.hostname.replace(/\.(?:com|net|org|br|tv|co|io)\b/g, ' ')} ${u.pathname}`); } catch { return ''; } }

/** Da melhor para a pior, sem repetir página. sure = dá para abrir a primeira sem perguntar. */
export function findVisited(visits: readonly Visit[], req: VisitedRequest): { hits: Visit[]; sure: boolean } {
  const inTime = req.from === undefined ? visits : visits.filter(v => v.ts >= req.from! && v.ts <= (req.to ?? Infinity));
  const pool = (inTime.length ? inTime : visits).filter(v => /^https?:/i.test(v.url));
  const seen = pool.map(v => ({ v, title: keywords(v.title), url: keywords(parts(v.url)), ask: keywords(v.ask || ''), search: isSearch(v.url) }));
  const has = (s: typeof seen[number], w: string) => (s.title.some(x => same(w, x)) ? 1 : s.url.some(x => same(w, x)) ? 0.95 : s.ask.some(x => same(w, x)) ? 0.85 : 0);
  // Palavra rara vale mais: "futuro" diz mais que "online".
  const worth = req.words.map(w => Math.log(1 + (pool.length + 1) / (1 + seen.filter(s => has(s, w)).length)));
  const total = worth.reduce((a, b) => a + b, 0);
  const kindOk = (s: typeof seen[number]) => req.kinds.some(k => s.title.some(x => same(k, x)) || s.ask.some(x => same(k, x)) || (/^(?:film|video|movie|serie|episod|desenho|show|pelicula)/.test(k) && VIDEO.test(s.v.url)));
  const scored = seen.map(s => {
    const got = total ? req.words.reduce((sum, w, i) => sum + worth[i] * has(s, w), 0) / total : (req.kinds.length ? (kindOk(s) ? 1 : 0) : req.from !== undefined ? 1 : 0);
    return { v: s.v, got: got * (s.search ? 0.5 : 1), rank: got * (s.search ? 0.5 : 1) + (kindOk(s) ? 0.08 : 0) };
  }).filter(s => s.got > 0.25);
  // Quase a mesma nota: vale a mais recente (a última tentativa costuma ser a que funcionou).
  scored.sort((a, b) => Math.round((b.rank - a.rank) * 8) || b.v.ts - a.v.ts);
  const hits: Visit[] = [], keys = new Set<string>();
  for (const { v } of scored) {
    const key = `${siteOf(v.url)}|${plain(v.title)}`;
    if (!keys.has(key)) { keys.add(key); hits.push(v); }
    if (hits.length >= 8) break;
  }
  const best = scored[0];
  // A busca que levou até lá fica por último: é o caminho, não o lugar.
  hits.sort((a, b) => Number(isSearch(a.url)) - Number(isSearch(b.url)));
  // Só o tipo ("aquele vídeo") ou só o dia ("o site de ontem") não basta quando há várias: melhor perguntar.
  return { hits, sure: !!best && best.v === hits[0] && best.got >= 0.6 && (req.words.length > 0 || hits.length === 1 || (req.kinds.length > 0 && req.from === undefined)) };
}

/** Em dúvida, a IA LOCAL escolhe na lista (nunca uma IA da internet: isto é o histórico da pessoa). */
export function pickPrompt(msg: string, list: readonly Visit[], ago: (ts: number) => string): string {
  return ['The person wants to go back to a page they already opened in this browser. They said:', JSON.stringify(msg), '',
    'Pages they opened, newest first:', ...list.map((v, i) => `${i + 1}. ${v.title.slice(0, 90)} | ${siteOf(v.url)} | ${ago(v.ts)}${v.ask ? ` | asked for: ${v.ask.slice(0, 90)}` : ''}`), '',
    'Which one is it? A title may be in another language. Search result pages are not the answer. Reply with ONLY its number, or 0 if none of them clearly is.'].join('\n');
}
export const pickedNumber = (answer: string, max: number): number => { const n = Number(/^\D{0,12}(\d{1,3})(?!\d)/.exec(answer.replace(/<think>[\s\S]*?<\/think>/g, '').trim())?.[1] ?? 0); return n >= 1 && n <= max ? n : 0; };
