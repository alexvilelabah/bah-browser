// "Faz um jogo estilo Mario": a IA conectada cria a página inteira e a pessoa vê nascer numa aba do Bah.
// Aqui fica o que é puro (reconhecer o pedido, a regra dada à IA, cortar o código em partes).

import { buildAsked, changeAsked, creationAsked, isRussian, pauseAsked, saveAsked, stopAsked } from './russian.ts';

/** O que a IA recebe no lugar das regras do navegador: aqui ela só cria. Só regras TÉCNICAS (montar em partes, não
 *  quebrar): nada que sugira gênero, cenário ou estilo. A versão antiga dizia "chão, herói, plataformas, coisas para
 *  coletar, inimigos", e todo jogo, de qualquer IA, saía parecido. */
export const MAKER_PROMPT = `You build complete, working web pages. The person watches the page being built live in a browser tab, so write it in stages.

Output ONLY one HTML document, from <!DOCTYPE html> to </html>. No explanation, no markdown fences.

What to make
- The request decides. Whatever it leaves open (kind, theme, setting, viewpoint, mechanics, look, mood) is your own choice, made for this request. It may be typed in a hurry or come from speech recognition: read a strange word as the well-known thing it sounds like.
- Original names and art, never look-alikes of existing ones. Make it polished and pleasant to use, with feedback when something happens. If it is something to play, it must be possible to play it through.

Rules
- Everything inside this single file: inline CSS and JavaScript, no external files, libraries, fonts, images or network. Draw with whatever suits it: canvas, SVG, CSS, or WebGL written by hand for real 3D.
- Give it a short <title>. Write the <style> and the visible HTML first.
- Then split the JavaScript into 4 to 7 separate <script data-part="..."> blocks at the end of the body. data-part is a one or two word name of what that block brings, in the language of the request. Each block must run on its own as soon as it is reached and leave something new on screen. After every block the page works without the blocks that come later.
- The first block prepares what the others share and already shows something. If the page is animated, it sets up one shared object G and the running loop (requestAnimationFrame), and creates, empty, every list and flag that later blocks share. The loop goes through two lists, G.update and G.draw, and calls each entry like this: try { f(dt) } catch (e) { reportError(e) }, so one part can never stop the others. Later blocks only add to those lists.
- Until the last block exists the page simply keeps running, with no dead end.
- If the view can move over something larger than the window, everything that belongs to that world moves with it.
- Never declare the same name twice in different blocks. Never use something that is only defined in a later block. Do not wait for load or DOMContentLoaded.
- Fill the window and adapt when it is resized. Use the keyboard, and mouse or touch when it makes sense. Show the controls on screen.
- No localStorage, cookies, alert, prompt or confirm.
- Write all texts in the language of the request. Keep the code compact: no long comments.
- The person is waiting and watching. Plan in a few short lines at most and start writing the document. Never draft code before the document itself. Always finish it, up to </html>.`;

/** Pedido aberto ("me surpreenda"): a IA sozinha vai sempre no mais comum. Medido: 4 de 4 jogos de aventura com cristais; pedindo
 *  "uma ideia inesperada", 3 de 4 viraram vaga-lume. Então ela lista dez ideias e o número vem sorteado daqui. */
export const IDEAS = 10;
export const drawIdea = (request: string, n: number): string => `${request}

(If this request leaves open what to make, first jot down ten ideas, a few words each, all of different kinds from one another, and build number ${n}. If it already says what to make, ignore this note.)`;

// O que vem antes do pedido, sobretudo falando: "oi, tá, então, eu queria que você…", "pode…", "vamos…".
const START = String.raw`^\s*(?:(?:bah|oi|ol[aá]|ei|hey|hi|hello|hola|t[aá]|certo|beleza|bom|bem|agora|hoje|now|so|well|ent[aã]o|entonces|a[ií]|ok|okay|por favor|please|e|me|(?:eu\s+)?(?:quero|queria|gostaria|preciso)\s+que\s+(?:voc[eê]|vc|tu)(?:\s+me)?|(?:eu\s+)?(?:quero|queria|preciso)(?=\s+(?:criar|fazer|montar))|(?:(?:voc[eê]|vc|tu)\s+)?(?:pode|podes|poderia|podia|consegue|consegues|conseguiria)(?:\s+me)?|d[aá]\s+(?:pra|para)(?:\s+(?:voc[eê]|tu))?|vamos|vamo|bora|let['’]?s|can you|could you|would you|i\s+(?:want|need)\s+you\s+to|i['’]?d\s+like\s+you\s+to|(?:quiero|quisiera|necesito)\s+que(?:\s+me)?|puedes|podr[ií]as)[\s,.!:]+)*`;
const VERB = String.raw`(?:cri(?:[ae]r?|es|asse|asses)|f[aá](?:z|zer|[cç]as?|is)|fiz(?:er|esse|esses)|mont(?:[ae]r?|asse)|desenvolv(?:[ae]r?|esse)|program(?:a|ar|e|asse)|constr(?:[oó]i|ua|uir|u[ií]sse)|ger(?:a|ar|e|asse)|make|build|create|code|write|develop|cre(?:a|ar|e|es)|cr[eé]ame|haz(?:me)?|hagas?|hacer(?:me)?|construye|desarrolla)`;
const FOR_ME = String.raw`(?:\s+(?:me|(?:pra|para)\s+(?:mim|gente|n[oó]s)|a[ií])){0,2}`;
const THING = String.raw`(?:joguinhos?|jogos?|juegos?|game|gamezinho|web\s?site|site|sitezinho|sitio(?: web)?|landing page|web ?page|p[aá]gina(?: web)?|app|aplicativo|aplicaci[oó]n|programinha|calculadora|calculator|cron[oô]metro|cron[oó]metro|stopwatch|timer|temporizador|rel[oó]gio|reloj|clock|quiz|anima[cç][aã]o|animation|animaci[oó]n|simulador|simulator|conversor|converter|to-?do list|lista de tarefas)`;
// "a game review", "a site list": o jogo é só o assunto.
const NOT_ABOUT = String.raw`(?![\p{L}])(?!\s+(?:review|list|summary|account|post|video|image|picture|report)\b)`;
// Português e espanhol: a coisa vem logo depois do artigo. Inglês: "a simple snake game".
const LATIN = new RegExp(START + VERB + FOR_ME + String.raw`\s+(?:um|uma|un|una|o|a|outr[oa]|otr[oa]|meu|minha)\s+(?:(?:novo|nova|belo|bela|bonit[oa]|simples|pequen[oa]|nuev[oa]|mini|super)\s+)?(?:(?:vers[aã]o|versi[oó]n|clone)\s+d(?:[oea]|el)\s+)?` + THING + NOT_ABOUT, 'iu');
const ENGLISH = new RegExp(START + VERB + String.raw`(?:\s+me)?\s+(?:an?|another|my|the)\s+(?:(?!of\b|about\b|for\b|in\b|on\b|to\b|with\b|from\b)[\p{L}\d'-]+\s+){0,5}` + THING + NOT_ABOUT, 'iu');
// "Cria uma página no Facebook", "um jogo neste editor": é para mexer num site, não para criar do zero.
const ELSEWHERE = /(?:\b(?:n[oa]|on|in|en)\s+(?:facebook|instagram|wix|wordpress|notion|google|canva|roblox|scratch|figma|github|linkedin|tiktok|youtube)\b|(?:^|[^\p{L}])(?:n?est[ea]|n?ess[ea]|this)\s+(?:editor|site|p[aá]gina|page|projeto|project)(?![\p{L}])|https?:\/\/|\b[\w-]+\.[a-z]{2,6}(?=[\s\/]|$))/iu;

/** Pedido de criar algo do zero que roda numa página (jogo, site, calculadora). */
export function asksToBuild(msg: string): boolean {
  if (isRussian(msg) && buildAsked(msg)) return buildAsked(msg) === true;
  return (LATIN.test(msg) || ENGLISH.test(msg)) && !ELSEWHERE.test(msg) && !/^\s*(?:como|how|por ?qu[eê]|why|what|o que|qual)\b/i.test(msg);
}

const KINDS = String.raw`(?:shooter|platformer|puzzle|quebra-cabe[cç]as?|rompecabezas|tetris|pong|pinball|pac-?man|minesweeper|campo minado|sudoku|tic-?tac-?toe|drum machine|bateria|piano|synth(?:esizer)?|sintetizador|metr[oô]nomo|metronome|dashboard|widget|visuali[sz]er|visualizador)`;
const MAKE_OR_WANT = String.raw`(?:${VERB}|criando|fazendo|inventa(?:r)?|bola(?:r)?|quero|queria|gostaria|preciso|want|need|like|design|quiero|quisiera|gustar[ií]a|necesito)`;
const MIGHT = new RegExp(String.raw`(?<![\p{L}])${MAKE_OR_WANT}(?![\p{L}])(?:[\s,.:]+[\p{L}\d'’-]+){0,9}?[\s,.:]+(?<!(?:^|\s)(?:o|os|as|do|da|dos|das|no|na|ao|[dn]?ess[ea]|[dn]?est[ea]|the|this|that|el|la|del|al)\s)(?:${THING}|${KINDS})${NOT_ABOUT}`, 'iu');
// "Cria um sistema solar", "make a space shooter": nenhuma lista de coisas dá conta. Verbo de criar com "um" na
// frente já basta para perguntar à IA, menos o que é claramente outra tarefa ou é para fazer na página aberta.
const NOT_CODE = String.raw`(?:resum\p{L}*|summar\p{L}+|list\p{L}*|playlists?|imag\p{L}+|pictures?|photos?|fotos?|figurinh\p{L}+|logos?|wallpaper\p{L}*|pesquisa|search|busca|research|compara\p{L}+|comparison|cota[cç]\p{L}+|contas?|accounts?|e-?mails?|mensage[mn]s?|messages?|posts?|coment\p{L}+|comments?|pedidos?|orders?|compras?|purchase|downloads?|tradu\p{L}+|translation|reservas?|reservation|booking|event[oa]?s?|lembretes?|reminders?|text\p{L}*|poem\p{L}*|poesia|hist[oó]rias?|stor(?:y|ies)|receitas?|recipes?|recetas?|roteiros?|scripts?|planos?|plans?|pergunt\p{L}+|questions?|preguntas?|piadas?|jokes?|chistes?|m[uú]sicas?|songs?|canci[oó]n|v[ií]deos?|not[ae]s?|notes?|document\p{L}*|planilhas?|spreadsheets?|apresenta\p{L}+|presentations?|slides?|tabs?|abas?|pastas?|folders?|backup|login|cadastro|relat[oó]rios?|reports?|favor|bit|lot|pouco|poco|call|liga[cç][aã]o|copy|c[oó]pia|screenshot|print)`;
const MAKES_SOMETHING = new RegExp(START + VERB + FOR_ME + String.raw`\s+(?:um|uma|un|una|an?|outr[oa]|otr[oa]|another)\s+(?!(?:[\p{L}\d'-]+\s+){0,2}?${NOT_CODE}(?![\p{L}]))[\p{L}\d]`, 'iu');
// "Desenha um gato", "me desenha uma paisagem", "draw a castle": também se cria em código. A IA confirma, porque
// numa página de desenho aberta o pedido é para ela.
const DRAWS = new RegExp(START + String.raw`(?:me\s+)?(?:desenh(?:[ae]r?|asse)|pint(?:[ae]r?|asse)|ilustr(?:[ae]r?|asse)|model(?:[ae]r?|asse)|draw|paint|sketch|illustrate|dibuj(?:[ae]r?|ame)|pinta(?:me)?)` + FOR_ME + String.raw`\s+(?:um|uma|uns|umas|un|una|an?|some|o|a|the|el|la)\s+[\p{L}\d]`, 'iu');
const ON_PAGE = /(?<![\p{L}])(?:aqui|aqu[ií]|ac[aá]|here|nel[ea]|in it|n?ess[ea]s?|n?est[ea]s?|n?isso|this|that|these)(?![\p{L}])/iu;
const BARE = new RegExp(String.raw`^\s*(?:um|uma|un|una|an?)\s+(?:[\p{L}\d'-]+\s+){0,3}?(?:${THING}|${KINDS})${NOT_ABOUT}`, 'iu');   // falando, a primeira palavra às vezes se perde
/** Pode ser pedido de criar ("quero um jogo de nave", "um jogo estilo pixel art"), mas também de achar pronto: a IA decide. */
export function mightAskToBuild(msg: string): boolean {
  if (isRussian(msg) && buildAsked(msg) === 'maybe') return true;
  return !asksToBuild(msg) && msg.length < 500 && (MIGHT.test(msg) || BARE.test(msg) || ((MAKES_SOMETHING.test(msg) || DRAWS.test(msg)) && !ON_PAGE.test(msg))) && !ELSEWHERE.test(msg) && !/^\s*(?:como|how|por ?qu[eê]|why|what|o que|qual|quem|who|qui[eé]n)\b/i.test(msg);
}
/** where: o título da aba aberta, para não criar do zero o que era para fazer num editor que já está na tela. */
export const buildOrFind = (msg: string, where = ''): string => `A person is talking to a web browser that can also BUILD small things by itself (a game, a web page, a calculator, a timer, an animation, a drawing, a piece of art, a 3D scene) by writing the code. The words may come from speech recognition, so small mistakes or a missing first word are normal.
Decide what they want:
BUILD = they want a new one made for them now. A wish for a kind of game or tool counts ("I want a space game", "a pixel art game"), and so does asking for something to be drawn or modeled ("draw a cat", "a house in 3D").
OTHER = anything else: to find, open, play, buy, download or read about one that already exists, a question, a list, text, a photo, a video, or work on a site. Also OTHER: a site or app whose job needs the internet or other people's content (watch movies, convert files, shop, chat).
Also OTHER: something to be made inside the page they have open, when that page is an editor, a document or a design tool.
Reply with one word, BUILD or OTHER.
${where ? `Page open now: ${JSON.stringify(where.slice(0, 100))}\n` : ''}They said: ${JSON.stringify(msg.slice(0, 400))} ->`;
export const saysBuild = (reply: unknown): boolean => /^\W*BUILD\b/i.test(String(reply ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').trim());

/** Tira o que alguns modelos põem em volta do documento (cerca de markdown, conversa). null = não veio página. */
export function pageFromAnswer(text: string): string | null {
  const start = text.search(/<!doctype html|<html[\s>]/i);
  if (start < 0) return null;
  const end = text.toLowerCase().lastIndexOf('</html>');
  const page = end > start ? text.slice(start, end + 7) : text.slice(start).replace(/\n```[\s\S]*$/, '');
  return /<(?:body|script|canvas|div|main|svg)[\s>]/i.test(page) ? page : null;
}

/** end: até onde o código já dá para rodar (o fim do último script completo). */
export type Cut = { head: string; parts: { name: string; code: string }[]; plain: boolean; end: number };

/**
 * Corta o código que já chegou no que dá para mostrar agora: o começo da página e os <script> completos.
 * plain=false: entre os scripts há outra coisa, e aí a prévia recarrega inteira em vez de só somar a parte nova.
 */
export function cutStages(code: string): Cut {
  const body = code.search(/<body[\s>]/i);
  const from = body < 0 ? 0 : body;
  const re = /<script([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  re.lastIndex = from;
  const parts: { name: string; code: string }[] = [];
  let first = -1, last = 0, plain = true, m: RegExpExecArray | null;
  while ((m = re.exec(code))) {
    if (first < 0) first = m.index;
    else if (code.slice(last, m.index).replace(/<!--[\s\S]*?-->/g, '').trim()) plain = false;
    const name = /data-part\s*=\s*["']([^"']{1,40})/i.exec(m[1]);
    parts.push({ name: name ? name[1].trim() : '', code: m[2] });
    last = m.index + m[0].length;
  }
  if (first >= 0) return { head: code.slice(0, first), parts, plain, end: last };
  // Ainda sem script pronto: o HTML até a última etiqueta fechada, sem estilo nem script pela metade.
  let head = code;
  const open = Math.max(head.toLowerCase().lastIndexOf('<style'), head.toLowerCase().lastIndexOf('<script'));
  if (open >= 0 && !/<\/(?:style|script)\s*>/i.test(head.slice(open))) head = head.slice(0, open);
  head = head.slice(0, head.lastIndexOf('>') + 1);
  return { head: body >= 0 && head.length > body ? head : '', parts, plain, end: 0 };
}

/** O texto ao vivo, separado: o que a IA está planejando e o código, sem a cerca nem a conversa antes dele. */
export function splitLive(raw: string): { thinking: string; code: string } {
  const close = raw.lastIndexOf('</think>');
  const open = raw.indexOf('<think>');
  if (open >= 0 && close < open) return { thinking: raw.slice(open + 7), code: '' };
  const rest = close >= 0 ? raw.slice(close + 8) : raw;
  const start = rest.search(/<!doctype html|<html[\s>]/i);
  return { thinking: close >= 0 ? raw.slice(open >= 0 ? open + 7 : 0, close).replace(/<\/?think>/g, '\n') : '', code: start < 0 ? '' : rest.slice(start) };
}

/** O mesmo, numa rodada que continua de onde parou: o que já estava pronto (prefix) mais o que vem chegando.
 *  whole: em vez de continuar, a IA preferiu escrever a página inteira de novo. */
export function liveText(prefix: string, raw: string): { thinking: string; code: string; whole: boolean } {
  const s = splitLive(raw);
  if (!prefix || s.code) return { ...s, whole: !!prefix };
  const rest = raw.includes('<think>') && !raw.includes('</think>') ? '' : raw.slice(raw.lastIndexOf('</think>') + 1);
  const start = rest.search(/<script[\s>]/i);
  return { thinking: s.thinking, code: prefix + (start < 0 ? '' : rest.slice(start)), whole: false };
}

/** Página sem <title>: a aba mostraria o endereço interno. */
export function withTitle(page: string, title: string): string {
  if (/<title[\s>]/i.test(page)) return page;
  const tag = `<title>${title.replace(/[<&]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50)}</title>`;
  return /<head[^>]*>/i.test(page) ? page.replace(/<head[^>]*>/i, m => m + tag) : page.replace(/<html[^>]*>/i, m => `${m}<head>${tag}</head>`);
}

/** A parte que está sendo escrita agora (o <script data-part="..."> ainda aberto). */
export function partInProgress(code: string): string {
  const last = code.toLowerCase().lastIndexOf('<script');
  if (last < 0 || /<\/script\s*>/i.test(code.slice(last))) return '';
  return /data-part\s*=\s*["']([^"']{1,40})["'][^>]*>/i.exec(code.slice(last))?.[1].trim() ?? '';
}

/** A resposta acabou antes do fim (limite do modelo, ou a pessoa parou): fica o que já roda. */
export function closePage(page: string): string {
  if (/<\/html>\s*$/i.test(page)) return page;
  const cut = cutStages(page);
  return cut.end ? `${page.slice(0, cut.end)}\n</body></html>` : page;
}

/**
 * Mudança numa página pronta em que a IA parou antes do fim: as partes que ela não chegou a reescrever voltam da
 * página anterior (o pedido manda manter o resto como está). Sem isso o jogo perdia os inimigos e o final.
 */
export function keepMissingParts(before: string, answer: string): string {
  if (/<\/html>\s*$/i.test(answer)) return answer;   // terminou: se tirou alguma parte, foi porque quis
  const now = cutStages(answer), old = cutStages(before);
  const has = new Set(now.parts.map(p => p.name));
  if (!now.end || has.has('') || old.parts.some(p => !p.name)) return answer;
  const back = old.parts.filter(p => !has.has(p.name)).map(p => `<script data-part="${p.name}">${p.code}</script>`);
  return back.length ? `${answer.slice(0, now.end)}\n\n${back.join('\n\n')}\n</body></html>` : answer;
}

/** Endereço das criações dentro do Bah (main/creations.ts): bah-app://<id>/ */
export const CREATION_SCHEME = 'bah-app';
export const CREATION_ID = /^[a-z0-9][a-z0-9-]{5,40}$/;
export const creationUrl = (id: string) => `${CREATION_SCHEME}://${id}/`;
export function creationIdOf(url?: string): string | null {
  const m = /^bah-app:\/\/([a-z0-9-]+)(?:[/?#]|$)/.exec(url || '');
  return m && CREATION_ID.test(m[1]) ? m[1] : null;
}

/** Nome de arquivo a partir do título, sem o que o Windows não aceita. */
export function creationFileName(title: string): string {
  const name = String(title || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+|\.+$/g, '').slice(0, 60).trim();
  return `${name || 'creation'}.html`;
}

/** Olhando uma criação: o que a pessoa escreve é uma mudança nela, a não ser pergunta ou outra tarefa do navegador. */
export function asksToChange(msg: string): boolean {
  if (isRussian(msg)) return changeAsked(msg);
  if (/\?\s*$/.test(msg) || /https?:\/\//i.test(msg)) return false;
  if (/\b(?:playlists?|e-?mails?|whats?app|gmail|telegram)\b/i.test(msg)) return false;   // outra tarefa do navegador
  // "Ficou muito bom" não é pedido; "gostei, mas deixa mais rápido" é.
  if (/^\s*(?:(?:ah|uau|nossa|wow|caramba)[\s,!]+)*(?:ficou|est[aá]|t[aá]|que|muito|adorei|gostei|amei|uau|nossa|wow|perfeito|perfect|excelente|great|good|love|boa|massa|genial|incr[ií]vel|amazing|me gusta|me encanta)(?![\p{L}])[\s\S]{0,40}$/iu.test(msg) && !/(?:^|[^\p{L}])(?:mas|but|pero|s[oó] que|agora|now|ahora|muito (?:r[aá]pid|lent|dif[ií]cil|f[aá]cil|alt|baix|grand|pequen|escur|clar)|falt)/iu.test(msg)) return false;
  // "Quando a raposa anda, o chão some. Conserta." começa como pergunta, mas pede uma mudança.
  if (/^\s*(?:quando|cuando|when|onde|donde|where|o que|what|como|how)(?![\p{L}])[\s\S]*[.,;:!]\s*(?:(?:ent[aã]o|por favor|please|e|and|y|d[aá] (?:pra|para))\s+)*(?:consert|arrum|corrig|corrij|ajust|mud[ae]|troc|deix|coloc|p[oõ]e|bot[ae]|tir[ae]|fa[zç]|fix|make|change|add|remove|repair|arregl|cambi|pon|quit|haz)/iu.test(msg)) return true;
  return !/^\s*(?:abr[aei]|abrir|open|pesquis|search|busc|procur|toc[aeo]|play\b|baix|download|v[aá] (?:para|pra)|go to|resum|summar|traduz|translat|obrigad|thank|valeu|gracias|ok\b|legal|top\b|show\b|nice|cool|oi\b|ol[aá]\b|hi\b|hello|hola|como|how|por ?qu|why|o que|what|qual|quem|who|quando|when|onde|where|salv|sav|feche?|close)/i.test(msg);
}

/** "Para", olhando uma criação em andamento. */
export const asksToStop = (msg: string): boolean => stopAsked(msg) || /^\s*(?:par[ae]r?|stop|cancel[ae]?r?|det[eé]n(?:te)?)(?:\s+(?:tudo|a[ií]|isso|it|now|agora))?\s*[.!]*\s*$/i.test(msg);

/** "Pausa" / "continua", com a criação já pronta na tela. null = não é isso. */
export function asksToPause(msg: string): boolean | null {
  if (isRussian(msg)) return pauseAsked(msg);
  const m = msg.trim().replace(/[.!\s]+$/, '');
  if (/^(?:paus[ae]r?|pause|pausa|para)(?:\s+(?:o|a|the|el|la)\s+\p{L}+)?$/iu.test(m)) return true;
  return /^(?:continu[ae]r?|continue|despaus[ae]r?|resume|retom[ae]r?|unpause|segu[ei]r?|sigue)(?:\s+(?:o|a|the|el|la)\s+\p{L}+)?$/iu.test(m) ? false : null;
}

/** "Salva o jogo (numa pasta)", olhando uma criação: abre a escolha de pasta. */
export const asksToSave = (msg: string): boolean => (isRussian(msg) && saveAsked(msg)) ||
  /^\s*(?:(?:bah|agora|now|por favor|please|pode|can you|quero|eu quero)[\s,]+)*(?:salv[aeo]r?|save|guard[aeo]r?|baix[aeo]r?|download)\s+(?:(?:o|a|the|el|la|esse|essa|meu|minha|my|this|isso|it|este|esta)\s*)?(?:joguinho|jogo|juego|game|site|sitio|p[aá]gina|page|app|cria[cç][aã]o)?(?:\s+(?:n[ao]|numa?|em|in|into|to|on|en|pra|para)\s+[\p{L}\s]{1,30})?\s*[.!]*\s*$/iu.test(msg);

/** "Abre o jogo": quer voltar para o que acabou de ser criado. */
export function asksToOpenCreation(msg: string): boolean {
  if (isRussian(msg)) return creationAsked(msg);
  return /^\s*(?:(?:bah|agora|now|ent[aã]o|por favor|please)[\s,]+)*(?:abr[aei]|abrir|open|rod[ae]r?|run|jog[au]r?|play|mostr[ae]r?|show|abre)\s+(?:me\s+)?(?:o|a|the|el|la|esse|essa|meu|minha|my)\s+(?:joguinho|jogo|juego|game|site|sitio|website|p[aá]gina|page|app|aplicativo|calculadora|calculator|cria[cç][aã]o)\s*(?:a[ií]|de novo|again|agora|now|que (?:voc[eê]|tu) (?:fez|criou))?\s*[.!]*\s*$/i.test(msg);
}

/** O pedido de mudança (ou de conserto) que vai para a IA, com a página como está hoje. */
export function changeRequest(code: string, wish: string): string {
  return `This is the current document:\n\n${code}\n\n${wish}\n\nKeep everything else as it is. Return the whole document again, following the same rules.`;
}
/** Conserto pequeno não refaz o jogo: a IA devolve só as partes que mudam, e o Bah troca essas na página. '' = a página não
 *  tem partes com nome próprio (criação de outra versão, ou colada), e aí vai pelo caminho da página inteira. */
export function partsRequest(code: string, wish: string): string {
  const names = cutStages(code).parts.map(p => p.name);
  if (!names.length || names.some(n => !n) || new Set(names).size < names.length) return '';
  return `This is the current document:\n\n${code}\n\n${wish}\n\nThis time do NOT return the whole document. Find what has to change and answer ONLY with the changes, in these two forms:

1. To change something that is already there (script, style or HTML), one block for each place:
<swap>
<old>
the lines as they are now, copied exactly, only as many as needed for that place to be the only one like it in the document
</old>
<new>
the lines that take their place
</new>
</swap>

2. For something new, or when most of a part changes, the complete part: <script data-part="Name">...</script>. The parts now are: ${names.join(', ')}. The same name replaces that part (complete, never shortened); a new name is added at the end.

Everything you do not mention stays exactly as it is.`;
}

const topNames = (js: string): string[] => [...js.matchAll(/^(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]);
const allParts = (page: string): string => cutStages(page).parts.map(p => p.code).join('\n');

/** Onde está o trecho, se for um só. Primeiro igualzinho; se não achar, sem ligar para o recuo das linhas. */
function findLines(page: string, old: string): [number, number] | null {
  if (!old.trim()) return null;
  const i = page.indexOf(old);
  if (i >= 0) return page.indexOf(old, i + 1) < 0 ? [i, i + old.length] : null;
  const want = old.trim().split(/\r?\n/).map(l => l.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const hits = [...page.matchAll(new RegExp(want.join('[ \\t]*\\r?\\n[ \\t]*'), 'g'))];
  return hits.length === 1 ? [hits[0].index, hits[0].index + hits[0][0].length] : null;
}

/** Põe na página as partes que vieram. null = não dá para confiar (nada veio, ou veio parte resumida): pede-se a página inteira. */
export function applyParts(before: string, answer: string): string | null {
  const said = answer.slice(answer.lastIndexOf('</think>') + 1);
  if (/<!doctype html|<html[\s>]/i.test(said)) return null;
  const whole = said.replace(/<swap>[\s\S]*?<\/swap>/gi, '');
  const css = /<style[^>]*>([\s\S]*?)<\/style\s*>/i.exec(whole.replace(/<script[\s\S]*?<\/script\s*>/gi, ''));
  const came = [...whole.matchAll(/<script([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
    .map(m => ({ name: /data-part\s*=\s*["']([^"']{1,40})/i.exec(m[1])?.[1].trim() ?? '', code: m[2] }));
  const swaps = [...said.matchAll(/<swap>\s*<old>\r?\n?([\s\S]*?)\r?\n?[ \t]*<\/old>\s*<new>\r?\n?([\s\S]*?)\r?\n?[ \t]*<\/new>/gi)];
  if ((!came.length && !css && !swaps.length) || came.some(p => !p.name)) return null;
  let page = before;
  for (const [, old, now] of swaps) {
    const at = findLines(page, old);
    if (!at) return null;   // o trecho não existe, ou há mais de um igual
    page = page.slice(0, at[0]) + now + page.slice(at[1]);
  }
  if (css) {
    if ((page.match(/<style[\s>]/gi) || []).length !== 1) return null;
    page = page.replace(/(<style[^>]*>)[\s\S]*?(<\/style\s*>)/i, (_m, a, b) => a + css[1] + b);
  }
  for (const part of came) {
    let done = false;
    page = page.replace(/(<script([^>]*)>)([\s\S]*?)(<\/script\s*>)/gi, (all, open, attrs, _old, close) => {
      const name = /data-part\s*=\s*["']([^"']{1,40})/i.exec(attrs)?.[1].trim();
      if (done || name?.toLowerCase() !== part.name.toLowerCase()) return all;
      done = true;
      return open + part.code + close;
    });
    if (!done) { const { end } = cutStages(page); page = `${page.slice(0, end)}\n\n<script data-part="${part.name}">${part.code}</script>${page.slice(end)}`; }
  }
  // Uma função que sumiu mas ainda é usada: a parte veio cortada.
  const js = allParts(page), has = new Set(topNames(js));
  for (const n of topNames(allParts(before))) if (!has.has(n) && new RegExp(`(?<![\\w$.])${n.replace(/\$/g, '\\$')}(?![\\w$])`).test(js)) return null;
  return page;
}

/** A pessoa pediu algo no meio da construção: a IA segue do ponto em que estava, já com o pedido. */
export function continueRequest(request: string, done: string, wish: string): string {
  return `Request: ${request}\n\nYou were writing this document and had finished up to here:\n\n${done}\n\nWhile watching it being built, the person asked: ${wish}\n\nTake that into account and finish the document. Go on from this exact point: answer ONLY with the remaining <script data-part="..."> blocks and then </body></html>. Do not repeat blocks that are already there. If the change touches something already written, make it in the first new block (set values again, replace a function, add to the lists). Only if that is impossible, answer with the whole document again from <!DOCTYPE html>.`;
}
/** A IA parou sozinha antes do </html> (acontece com qualquer uma em página grande): o que falta é pedido a ela, senão o
 *  jogo abre com um botão "começar" que ninguém escreveu. */
export const isFinished = (code: string): boolean => /<\/html>/i.test(code);
export const finishRequest = (request: string, done: string): string => `Request: ${request}

You were writing this document and stopped before the end. This is what is written so far:

${done}

Finish it. First write what the page already uses but nobody wrote yet (buttons with no action, functions that are called but do not exist), then whatever is still needed for it to work from beginning to end. Answer ONLY with the remaining <script data-part="..."> blocks and then </body></html>. Do not repeat blocks that are already there. If nothing is missing, answer only </body></html>.`;

export const fixWish = (errors: string[]) => `Running it in the browser gave these errors:\n${errors.map(e => `- ${e}`).join('\n')}\nFind the cause and fix it.`;
