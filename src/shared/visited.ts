// "Abre aquele filme que a gente viu, De Volta para o Futuro" · "onde foi que eu vi aquele tênis?"
// Procura no que a pessoa JÁ abriu (o histórico, que só existe neste computador), sem gastar IA.
// Aqui fica o que é puro: entender o pedido, dar nota às páginas e dizer se dá para confiar.

import { isKind, isLinking, isRussian, numberAsked, otherAsked, sameRussian, seenAsked } from './russian.ts';

/** ask = o que a pessoa tinha pedido à IA quando chegou nesta página ("localiza o filme X"): o título nem sempre diz. */
export interface Visit { url: string; title: string; ts: number; ask?: string }
/** what = o assunto como a pessoa falou, para procurar na internet se não estiver no histórico.
 *  soft = pode ser isso ou não ("abre aquele filme, o Interestelar"): só vale se a página estiver mesmo no histórico.
 *  guess = nem dá para saber pelas palavras: quem decide é a IA LOCAL, olhando a lista. Sem ela, segue o caminho de sempre. */
export interface VisitedRequest { words: string[]; kinds: string[]; page?: boolean; what: string; from?: number; to?: number; soft?: boolean; guess?: boolean }

export const plain = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const WHO = String.raw`(?:eu|a gente|nos|yo|nosotros|i|we)`;
const YOU = String.raw`(?:tu|voce|vc|ce|you)`;
const HAD = String.raw`(?:(?:ja|tinha|tinhamos|tava|tavamos|estava|estavamos|had|just|were|was|habia|habiamos|estaba|estabamos)\s+)*`;
const SAW = String.raw`(?:via|viamos|fazendo|pesquisando|procurando|comprando|looking at|doing|using|buying|haciendo|playing on|searched|liked|pesquisei|pesquisou|pesquisamos|procurei|procurou|procuramos|gostei|gostou|gostamos|curti|busque|vi|viu|vimos|vendo|visto|assisti|assistiu|assistimos|assistindo|assistido|abri|abriu|abrimos|aberto|li|leu|lemos|lendo|lido|entrei|entrou|entramos|entrado|visitei|visitou|visitamos|visitado|achei|achou|achamos|achado|encontrei|encontrou|encontramos|encontrado|acessei|acessou|acessamos|olhei|olhou|olhamos|olhando|joguei|jogou|jogamos|jogando|usei|usou|usamos|usando|saw|seen|watched|watching|opened|read|reading|visited|found|looked at|went to|used|played|viste|viendo|mire|miramos|mirando|abriste|abierto|lei|leimos|leyendo|entre|entraste|visite|encontre|encontraste)`;
const LINK = String.raw`(?:que|onde|aonde|donde|where|that|which|when|quando)`;
// "Que eu tava comparando", "que estuve leyendo", "I was checking out": qualquer verbo serve, não só os da lista.
const DOING = String.raw`(?:${LINK}\s+)?(?:(?:eu|a gente|nos|yo|nosotros)\s+)?(?:tava|tavamos|estava|estavamos|andava|estaba|estabamos|estuve|estuvimos|andaba)\s+(?!faz|cri|haci|cre)[a-z]+[aeiy]ndo|(?:${LINK}\s+)?(?:(?:i|we)\s+(?:was|were)|(?:was|were)\s+(?:i|we))\s+(?!mak|build|creat|go|wonder|think|try)[a-z]+ing(?:\s+(?:out|at|for|on|up|about))?`;
const LIKED = String.raw`(?:pagina|sitio|web|site|website|donde|video|peli(?:cula)?)\s+(?:vi|vimos|lei|leimos|encontre|busque|jugue|jugamos|compre)|que\s+(?:tu\s+|voce\s+)?me\s+(?:gust|sali|aparec|mostr|ensen|ofrec|recomend)[a-z]+|que\s+(?:me\s+)?apareceu|(?:that\s+)?(?:i|we)\s+had\s+(?:open|on|up)`;
const MINE = new RegExp(String.raw`(?<![a-z])(?:${DOING}|${LIKED})(?![a-z])|(?<![a-z])did (?:i|we) (?:see|watch|read|find|open|visit)(?![a-z])|(?<![a-z])(?:${LINK}\s+(?:e\s+que\s+)?${WHO}|${WHO}|${LINK})\s+${HAD}${SAW}(?![a-z])(?:\s+(?:la|ai|ali|there))?`);
const YOURS = new RegExp(String.raw`(?<![a-z])(?:${LINK}\s+(?:e\s+que\s+)?)?${YOU}\s+${HAD}${SAW}(?![a-z])(?:\s+(?:pra|para|for)\s+(?:mim|me|nos|a gente))?`);

const THING = String.raw`(?:sites?|paginas?|filmes?|videos?|series?|episodios?|desenhos?|receitas?|noticias?|materias?|artigos?|textos?|jogos?|lojas?|produtos?|anuncios?|cursos?|aulas?|links?|movies?|films?|shows?|recipes?|articles?|news|pages?|websites?|games?|stores?|shops?|products?|ads?|courses?|sitios?|peliculas?|recetas?|juegos?|tiendas?|productos?)`;
const THAT = String.raw`(?:d|n)?(?:aquel[ea]s?|aquell?[ao]?s?)|that|those|(?<=(?<![a-z])(?:el|la|los|las)\s+[a-z]{3,}\s)es[ea]s?|(?<=(?<![a-z])los\s+[a-z]{3,}\s)esos`;   // "la receta esa"
// O microfone troca o começo ("Bah, abre" vira "Pá, abre"): aceita uma palavrinha qualquer na frente.
const POLITE = String.raw`^\s*(?:[a-z]{1,3}[\s,]+)?(?:(?:bah|eu|ok|ei|oi|ola|agora|entao|tipo|e|ah|por favor|please|now|hey|pode|poderia|consegue|da (?:pra|para)|can you|could you|puedes|(?:[a-z]{1,6}\s+)?(?:consegue|tem como|sera que da (?:pra|para))|quero|queria|gostaria de|preciso|i want to|i need to|i'd like to|quiero|me|oye|che|a ver|yo|quisiera|vamos a|vamos|bora|let's|let me|i wanna)[\s,]+)*`;
const OPEN = new RegExp(String.raw`${POLITE}(?:abr[aei]|abriu|abrir|continu[ae]|continuar|termin[ae]r?(?: de)?|keep|continue|reabr[aei]|reabrir|volt[ae]|voltar|bot[ae]|botar|coloc[ae]|colocar|mostr[ae]|mostrar|leva|vai|ir|entr[ae]|entrar|acess[ae]|acessar|ach[ae]|achar|encontr[ae]|encontrar|procur[ae]|procurar|busc[ae]|buscar|localiz[ae]|ver|assistir|rever|open|reopen|go(?: back)?|take|show|find|pull up|watch|see|bring|get|give me|gimme|put|check|vuelve|volver|muestra(?:me)?|encuentra(?:me)?|abre(?:me)?|abrime|regresa(?:me)?|lleva(?:me)?|devuelve(?:me)?|pasa(?:me)?|trae(?:me)?|retom(?:a|ar|e)|pon(?:me|er)?|busca(?:me)?|ensena(?:me)?)(?![a-z])`);
const WHERE = new RegExp(String.raw`(?<![a-z])(?:a?onde|donde|where|cade|did (?:i|we))(?![a-z])|(?<![a-z])como\s+(?:e\s+que\s+)?(?:era|e|foi|se\s+cham\w+|cham\w+)\s+(?:mesmo\s+)?(?:o\s+)?(?:nome\s+)?(?=(?:d)?aquel)|(?<![a-z])(?:qual|quais|que|cual|what's|what|which)\s+(?:(?:e|era|foi|is|was|es|fue|sao|eram)\s+)?(?:mesmo\s+)?(?:que\s+(?:era|foi|e)\s+)?(?:(?:o|a|os|as|the|el|la|nome (?:do|da)|name of the)\s+)?(?:(?:${THAT})\s+)?(?:(?:o\s+)?nome\s+)?(?:ultim[oa]\s+|last\s+)?${THING}(?![a-z])`);
const REMEMBER = new RegExp(String.raw`${POLITE}(?:voce\s+|tu\s+|do you\s+)?(?:se\s+)?(?:lembra[rs]?|lembrar qual|remember|te acuerdas|recuerdas)(?![a-z])`);
const HAS_THAT = new RegExp(String.raw`(?<![a-z])(?:${THAT})(?![a-z])`);
const HAS_THING = new RegExp(String.raw`(?<![a-z])${THING}(?![a-z])`);
/** "Aquele filme que a gente viu, o Interestelar, abre ele": a ordem vem depois. */
const OPEN_LATER = /[.,;!?]\s*(?:e\s+)?(?:abr[aei]|abrir|bota|coloca|mostra|open|show|abre(?:la|lo)?)(?![a-z])|(?<![a-z])(?:abre|abrir|bota|coloca|open)\s+(?:el[ea]|ess[ea]|it|that|la|lo|(?:pra|para) mim)(?:\s+(?:de novo|again|(?:pra|para) mim|ai))?\s*[.!?]*$/;
const AGAIN = /(?<![a-z])(?:de antes|de sempre|de siempre|da outra vez|da ultima vez|de vuelta|de volta(?! (?:para|pro|pra|ao))|la otra vez|la ultima vez|from (?:before|earlier|last time|the other day)|last time|earlier|de novo|outra vez|novamente|again|otra vez|de nuevo)(?![a-z])/;
const HISTORY = /(?<![a-z])(?:(?:ai\s+)?(?:n[oa]|do|in|from|en|del?)\s+)?(?:(?:o|meu|my|the|el|mi)\s+)?(?:historico|history|historial)(?![a-z])|(?<![a-z])nos (?:(?:teus|seus|meus) )?arquivos(?![a-z])/;
/** Fala de algo que ela já fez ("que eu tava de olho", "cadê", "fechei sem querer"): sozinho não prova nada, mas vale perguntar à IA local. */
const LOST = /(?<![a-z])(?:fechei|fechou|perdi|(?:i|accidentally|just)\s+closed?|lost|cerre|se me (?:cerro|fue|perdio)|no encuentro|can't (?:find|remember))(?![a-z])/;
const DID = /(?<![a-z])(?:(?:eu|a gente|nos|yo)\s+(?:ja\s+|quase\s+)?(?!(?:vou|sou|estou|dou|queria|gostaria|podia|poderia|ali|ai|aqui|si)(?![a-z]))[a-z]*(?:ei|i|ou|amos|emos|imos|ava|ia|inha|ado|ido|ndo)|cade|parei|me quede|donde (?:quedo|quede|estaba)|left off|onde (?:e que )?(?:tava|estava|foi)|(?:i|we)\s+(?:was|were|had|[a-z]+ed|left|began|saw|did)|deje)(?![a-z])/;
/** Voltar e continuar quase sempre falam do que já estava aberto. */
const RESUME = /(?<![a-z])(?:reabr\w+|continu\w+|retom\w+|termin\w+|volt[ae]r?|reopen|(?:finish|keep|resume|continue)\s+(?:watching|reading|playing)|never finished|(?:back|pull|bring|open)\s+(?:it\s+|that\s+)?(?:to|up|back)|vuelv\w+|volver|regres\w+|seguir\s+\w+ndo)(?![a-z])/;
/** Começo que nunca é "volta para aquela página": preço, opinião, criar, tocar, mexer na página de agora. */
const NOT_THAT = /^\s*(?:(?:bah|ok|ei|oi|e|agora)[\s,]+)*(?:quant[oa]s?|quem|por ?que|quando|faz|faca|cria|toca|clica|fecha|escreve|preenche|compra|baixa|manda|para|pausa|resume|traduz|explica|tenta|repete|responde|fala|diz|conta|mas|aumenta|diminui|try|repeat|tell|say|do (?:that|it|this)|hazlo|intenta\w*|escribelo|escribe|cuenta\w*|repite\w*|where can|onde (?:eu )?(?:posso|consigo|compro|vende)|o que (?:tu|voce) ach|how|who|why|when|make|create|play|click|close|write|buy|download|send|stop|cuanto|quien|haz|cierra)(?![a-z])/;
const MUSIC = /(?<![a-z])(?:musicas?|songs?|cancion(?:es)?|playlists?|album|albuns)(?![a-z])/;
const WHEN = /(?<![a-z])(?:(anteontem|anteayer|the day before yesterday)|(ontem(?: a noite| de noite| a tarde| de tarde| de manha)?|yesterday|last night|ayer)|(hoje(?: de manha| cedo| mais cedo| a tarde)?|mais cedo|agora ha pouco|agora a pouco|ainda agora|earlier(?: today)?|today|this morning|hoy)|(na semana passada|semana passada|last week|la semana pasada)|(no mes passado|mes passado|last month|el mes pasado)|(?:(?:acho que |i think )?(?:ja )?(?:faz|ha|tem|hace)\s+(?:uns?|umas?|unos)?\s*(?:\d+|dois|duas|tres|two|three|dos|poucos|alguns)?\s*(?:dias?|semanas?)|(?:a few|two|three|\d+) (?:days|weeks) ago|(?:n?o |n?esses |the |el )?(?:outro dia|outros dias|dias|other day|otro dia)))(?![a-z])/;
// Outros lugares ou outro serviço: arquivo baixado, e-mail, aba aberta, a página de agora, endereço escrito, "e compra".
const ELSEWHERE = /https?:\/\/|(?:pagina|site) anterior|(?:previous|last) page|(?<![a-z])(?:baix\w+|download\w*|descarg\w+|e-?mails?|gmail|mensage\w+|messages?|whats\w*|telegram|abas?|guias?|tabs?|pestanas?|arquivos?|files?|pastas?|folders?|fotos? que (?:eu )?(?:tirei|salvei)|nest[ea]|ness[ea] (?:pagina|site|tela)|aqui|here|this page)(?![a-z])/;
const TASK = /(?:,|(?<![a-z])(?:e|and|y))\s+(?:depois\s+|ai\s+|me\s+|then\s+)?(?:clica|compra|baixa|compara|resum\w+|manda|envia|faz|escreve|preenche|click|buy|compare|summar\w+|send|tell|write|fill|haz|manda)(?![a-z])/;

const STOP = new Set(('a o os as um uma uns umas de do da dos das em no na nos nas por pelo pela para pra pro com sem que e ou se eu tu voce vc ele ela a gente nos me mim meu minha seu sua la ai ali aqui isso isto esse essa este esta aquele aquela aqueles aquelas daquele daquela naquele naquela '
  + 'foi era e eh ser estar tava tem tinha ter ja so ate mais muito mesmo mesma outro outra novo novamente vez tipo assim chamado chamada chama chamava nome sobre tal coisa negocio ultimo ultima site qual quais onde como quando lembra favor '
  + 'abre abri abriu abrir abra ver vendo assistir continuar continua terminar quero queria procura mostra coloca bota cade historico history eles elas todo toda '
  + 'open go back show find watch see did want need '
  + 'the an of in on at to for from with and or i we you it is was were that this those which what where when about called named name again last one some my me your please '
  + 'el los las un una unos unas del al con y cual donde cuando como sobre otra vez yo se lo').split(' '));

/** As palavras que dizem DO QUE se trata, sem acento e sem as de ligação. */
export function keywords(text: string): string[] {
  return [...new Set(plain(text).split(/[^a-z0-9а-я]+/).filter(w => w && !STOP.has(w) && !isLinking(w) && (w.length > 1 || /\d/.test(w))))];
}

const DAY = 86_400_000;

function seenInRussian(said: string, now: number): VisitedRequest | null {
  const r = seenAsked(said);
  if (!r) return null;
  const all = keywords(r.subject), words = all.filter(w => !isKind(w)), kinds = all.filter(w => isKind(w) && !/^(?:сайт|страни|магазин|ссылк)/.test(w));
  if (r.soft && !words.length) return null;
  const today = new Date(now).setHours(0, 0, 0, 0);
  const span = !r.day ? {} : r.day === 1 ? { from: today - 2 * DAY, to: today - DAY + DAY / 6 } : r.day === 2 ? { from: today - DAY * (now - today < DAY / 5 ? 1.5 : 1), to: Math.max(today, Math.min(today + DAY / 6, now - DAY / 12)) }
    : r.day === 3 ? { from: today, to: now } : r.day === 4 ? { from: now - 14 * DAY, to: now - DAY / 24 } : { from: now - 62 * DAY, to: now - 7 * DAY };
  const what = r.subject.replace(/^(?:(?:про|о|об|обо|с|со|на|в|из)\s+)+/iu, '');
  return { what, words, kinds, ...(r.page ? { page: true } : {}), ...(r.soft ? { soft: true } : {}), ...span };
}

/** O pedido é de achar algo que a pessoa já abriu? null = é outra coisa. */
export function visitedRequest(msg: string, now = Date.now()): VisitedRequest | null {
  const said = String(msg || '').normalize('NFC').replace(/[¿¡]/g, ' ').replace(/\s+/g, ' ').trim();
  if (isRussian(said)) return seenInRussian(said, now);
  const text = plain(said);
  if (text.length < 8 || text.length > 240 || (ELSEWHERE.test(text.replace(HISTORY, ' ')) && !LOST.test(text)) || TASK.test(text)) return null;
  // "Qual placa de vídeo eu tava vendo?", "which card was I looking at?"
  const which = new RegExp(`${POLITE}(?:em |en |in |on |no |na )?(?:qual|quais|que|cual|cuales|which|what)(?![a-z])`).test(text) && new RegExp(`(?<![a-z])(?:${DOING})(?![a-z])`).test(text);
  const open = OPEN.test(text), where = which || WHERE.test(text), remember = REMEMBER.test(text);
  const that = HAS_THAT.test(text), thing = HAS_THING.test(text), when = WHEN.exec(text);
  const mine = MINE.test(text), past = mine || YOURS.test(text);
  const later = OPEN_LATER.test(text), again = AGAIN.test(text), history = HISTORY.test(text);
  if (MUSIC.test(text) && !/(?<![a-z])(?:videos?|sites?|paginas?|pages?)(?![a-z])/.test(text)) return null;   // "bota aquela música do Djavan": é para tocar
  if (/(?<![a-z])(?:fazendo|haciendo|doing)(?![a-z])/.test(text) && /(?<![a-z])(?:jogos?|games?|sites?|apps?|juegos?)(?![a-z])/.test(text)) return null;   // o que ela está criando
  const yes = (open || later) && past ? true : open ? (that && thing && !!when) || (history && (that || thing))
    // "Onde você achou esse preço?" é sobre a resposta da IA, não sobre o que a pessoa visitou.
    : where ? (past && (mine || that)) || (that && thing)
    : remember && that && (past || thing);
  const soft = !yes && open && (that || again);
  // Cada um fala de um jeito: "eu tinha visto uma lasanha, bota ela aí". Se tem cara, a IA local decide.
  // "De novo, mas mais curto" é refazer o que a IA fez, não voltar a uma página.
  const redo = /(?<![a-z])(?:de novo|outra vez|again|otra vez|de nuevo)[\s,]+(?:mas|so que|but|pero|sem|sin|without|com|con|with|em|en|in)(?![a-z])/.test(text) && !past;
  const guess = !yes && !soft && !redo && (mine || that || remember || (again && (thing || keywords(text).length > 1)) || DID.test(text) || LOST.test(text) || RESUME.test(text)) && text.length <= 160 && !NOT_THAT.test(text);
  if (!yes && !soft && !guess) return null;
  // Tira a parte do "abre… que a gente viu… ontem" e fica com o assunto, com e sem acento.
  let rest = text, what = said.length === text.length ? said : text;
  for (const part of [OPEN, REMEMBER, MINE, YOURS, OPEN_LATER, AGAIN, HISTORY, WHEN, WHERE, HAS_THAT]) {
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
  // De madrugada, "ontem" ainda é a noite de hoje, mas não o que acabou de abrir.
  const span = !when ? {} : when[1] ? { from: today - 2 * DAY, to: today - DAY + DAY / 6 } : when[2] ? { from: today - DAY * (now - today < DAY / 5 ? 1.5 : 1), to: Math.max(today, Math.min(today + DAY / 6, now - DAY / 12)) }
    : when[3] ? { from: today, to: now } : when[4] ? { from: now - 14 * DAY, to: now - DAY } : when[5] ? { from: now - 62 * DAY, to: now - 7 * DAY } : {};
  // O "de" minúsculo que sobra na frente é ligação ("de tênis"); o maiúsculo é do nome ("De Volta para o Futuro").
  what = what.replace(/,/g, ' ').replace(/\s+/g, ' ').replace(/^(?:[\s.;:?!-]+|(?:o|a|os|as|do|da|dos|das|de|que|the|el|la|del|of)\s)+|[\s.;:?!-]+$/g, '');
  const words = all.filter(w => !kind.test(w));
  const kinds = all.filter(w => kind.test(w) && !/^(?:sites?|sitios?|paginas?|pages?|websites?|links?)$/.test(w));
  if ((soft || guess || history) && !words.length && !(kinds.length && (that || past || LOST.test(text)))) return null;
  const page = /(?<![a-z])(?:sites?|sitios?|paginas?|pages?|websites?|lojas?|stores?|shops?|tiendas?|produtos?|products?)(?![a-z])/.test(text);
  return { what, ...(soft ? { soft } : guess ? { guess } : {}), ...(page ? { page } : {}), words, kinds, ...span };
}

/** "Não é esse aí", "o outro", "errado": a próxima da lista. Só vale logo depois de abrir uma página do histórico. */
export function wantsOther(msg: string): boolean {
  if (isRussian(msg)) return otherAsked(msg);
  const text = plain(msg).replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim();
  if (text.split(' ').length > 8 || /(?<![a-z])(?:mesmo|certo|isso ai|compra|baixa|procura|pesquisa|right one|exactly)(?![a-z])/.test(text)) return false;
  return /^(?:(?:bah|opa|ah|oh|hmm?|ih)\s+)?(?:nao|no|not|nope)\s+(?:(?:nao|no)\s+)?(?:(?:e|era|foi|it'?s not|it'?s|is not|isn'?t|es|fue)\s+)?(?:(?:o|a|the)\s+)?(?:ess[ea]|est[ea]|isso|aquel[ea]|outr[oa]|this|that|other|es[ea]|otr[oa])(?![a-z])/.test(text)
    || /^(?:(?:nao|no)\s+)?(?:(?:e|era|abre|quero|open|its|it's)\s+)?(?:(?:o|a|the|el|la)\s+)?(?:outr[oa]|other(?: one)?|otr[oa]|proxim[oa]|next(?: one)?)(?:\s+ai)?$/.test(text)
    || /^(?:(?:site|pagina|ta|esta|e|era)\s+)*(?:errad[oa]|wrong(?: one| page)?|equivocad[oa])$/.test(text);
}

const ORDER = [/^(?:primeir[oa]|first|primer[oa]?|um|uma|one|uno|1)$/, /^(?:segund[oa]|second|dois|duas|two|dos|2)$/, /^(?:terceir[oa]|third|tercer[oa]?|tres|three|3)$/, /^(?:quart[oa]|fourth|cuart[oa]|quatro|four|cuatro|4)$/, /^(?:quint[oa]|fifth|cinco|five|5)$/];
/** Resposta à lista na tela: "a segunda", "é o 2", "o da Wikipédia". -1 = não está escolhendo. */
export function chosenFrom(msg: string, list: readonly Visit[]): number {
  if (isRussian(msg)) { const at = numberAsked(msg); return at < list.length ? at : -1; }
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
const same = (w: string, x: string): boolean => w === x || (w.length > 4 && x.length > 4 && (x.startsWith(w) || w.startsWith(x))) || (w.length > 5 && near(w, x)) || sameRussian(w, x);

export const siteOf = (url: string): string => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
/** Página de resultados de busca: fala do assunto, mas não é o lugar onde a pessoa viu. */
const isSearch = (url: string): boolean => /^https?:\/\/(?:[\w-]+\.)*(?:google|bing|duckduckgo|yahoo|ecosia|startpage|brave|yandex)\.[a-z.]+\/|[?&](?:q|query|search|search_query|s|busca|keyword|termo)=|\/(?:search|busca|buscar|results|pesquisa)(?:[/?]|$)/i.test(url)
  && !/^https?:\/\/(?:mail|docs|drive|maps|photos|news|calendar)\.google\./i.test(url);
const VIDEO = /youtube\.com\/(?:watch|shorts)|youtu\.be\/|vimeo\.com\/\d|dailymotion|netflix\.com\/(?:watch|title)|primevideo|disneyplus|globoplay|twitch\.tv\/videos|\/(?:filmes?|movies?|watch|assistir|video|series?|episod\w+)\b/i;

function parts(url: string): string { try { const u = new URL(url); return decodeURIComponent(`${u.hostname.replace(/\.(?:com|net|org|br|tv|co|io)\b/g, ' ')} ${u.pathname}`); } catch { return ''; } }

/** O que a IA olha: as que têm a ver e as mais recentes. "De ontem" = só as de ontem, se houver. */
export function candidates(visits: readonly Visit[], req: VisitedRequest, hits: readonly Visit[], max = 60): Visit[] {
  const inTime = req.from === undefined || req.words.length ? [] : visits.filter(v => v.ts >= req.from! && v.ts <= (req.to ?? Infinity));
  const pool = inTime.length ? inTime : visits;
  return [...hits, ...pool.filter(v => !hits.includes(v))].slice(0, max).sort((a, b) => b.ts - a.ts);
}

/** Da melhor para a pior, sem repetir página. sure = dá para abrir a primeira sem perguntar. */
export function findVisited(visits: readonly Visit[], req: VisitedRequest): { hits: Visit[]; sure: boolean } {
  const inTime = req.from === undefined ? visits : visits.filter(v => v.ts >= req.from! && v.ts <= (req.to ?? Infinity));
  // Quem diz o nome costuma errar o dia: o nome manda, o dia só desempata.
  const onDay = new Set(inTime), pool = (inTime.length && !req.words.length ? inTime : visits).filter(v => /^https?:/i.test(v.url));
  const seen = pool.map(v => ({ v, title: keywords(v.title), url: keywords(parts(v.url)), ask: keywords(v.ask || ''), search: isSearch(v.url) }));
  const has = (s: typeof seen[number], w: string) => (s.title.some(x => same(w, x)) ? 1 : s.url.some(x => same(w, x)) ? 0.95 : s.ask.some(x => same(w, x)) ? 0.85 : 0);
  // Palavra rara vale mais: "futuro" diz mais que "online".
  const worth = req.words.map(w => Math.log(1 + (pool.length + 1) / (1 + seen.filter(s => has(s, w)).length)));
  const total = worth.reduce((a, b) => a + b, 0);
  const kindOk = (s: typeof seen[number]) => req.kinds.some(k => s.title.some(x => same(k, x)) || s.ask.some(x => same(k, x)) || (/^(?:film|video|movie|serie|episod|desenho|show|pelicula|фильм|видео|ролик|сериал|мульт)/.test(k) && VIDEO.test(s.v.url)));
  const scored = seen.map(s => {
    const got = total ? req.words.reduce((sum, w, i) => sum + worth[i] * has(s, w), 0) / total : (req.kinds.length ? (kindOk(s) ? 1 : 0) : req.from !== undefined ? 1 : 0);
    return { v: s.v, got: got * (s.search ? 0.5 : 1), rank: got * (s.search ? 0.5 : 1) + (kindOk(s) ? 0.08 : 0) - (req.page && VIDEO.test(s.v.url) ? 0.08 : 0) + (req.from !== undefined && onDay.has(s.v) ? 0.13 : 0) };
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

/** "Abre aquele filme, o Interestelar" sem dizer que já viu: só abre do histórico com nome de sobra para ter certeza.
 *  "Abre o YouTube de novo" é o site, não o último vídeo. */
export function softMatch(req: VisitedRequest, found: { hits: Visit[]; sure: boolean }): boolean {
  if (!found.sure || req.guess || !req.words.length) return false;
  if (req.words.length + req.kinds.length >= 2) return true;
  return !plain(siteOf(found.hits[0].url)).includes(req.words[0]);
}

/** Em dúvida, a IA LOCAL escolhe na lista (nunca uma IA da internet: isto é o histórico da pessoa).
 *  Primeiro ela diz o que a pessoa quer, depois o número: pedindo só o número, ela dizia 0 para quase tudo. */
export function pickPrompt(msg: string, list: readonly Visit[], ago: (ts: number) => string, heard = false): string {
  return ['Pages this person already opened in their browser, newest first:',
    ...list.map((v, i) => `${i + 1}. ${v.title.slice(0, 90)} | ${siteOf(v.url)} | ${ago(v.ts)}${v.ask ? ` | asked for: ${v.ask.slice(0, 90)}` : ''}`), '',
    `Now they said this to the browser assistant${heard ? ' (from speech recognition, a word may be wrong and only sound like the right one)' : ''}:`, JSON.stringify(msg), '',
    'Answer in two short lines:',
    'WANT: again, if they ask to open, show, find, continue or reopen something they already saw, looked for or started; new, if they want something they have not seen, a similar thing, or the last task done again in another way; talk, if it is a remark, a question about the thing itself (is it good, who is in it, what is the name of someone in it, how much is it, where it is sold or shown), or about you; here, if they mean something on the page on screen now.',
    'PAGE: only when WANT is again, the number of the page that matches the subject, even if the title is in another language or names only the subject (a mafia movie, a flight, a drill). 0 if no page is about that. Search result pages are not the answer.'].join('\n');
}
/** unsure = o pedido pode ser outra coisa: sem "again", não abre nada. */
export function pickedNumber(answer: string, max: number, unsure = false): number {
  const said = answer.replace(/<think>[\s\S]*?<\/think>/g, '');
  if (unsure && !/WANT:\W*again/i.test(said)) return 0;
  const n = Number(/PAGE:\D{0,12}(\d{1,3})(?!\d)/i.exec(said)?.[1] ?? 0);
  return n >= 1 && n <= max ? n : 0;
}
