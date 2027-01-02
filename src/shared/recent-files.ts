// O que foi baixado nesta sessão, pra "abre a foto" abrir A FOTO — e não o site de onde ela veio.
// Só na memória: some ao fechar o Bah.

export interface RecentFile {
  path: string;
  /** Veio de uma tarefa da IA (ela já conhece o nome). O que a pessoa baixou sozinha NÃO vai no pedido à IA. */
  byAi: boolean;
  /** Baixado numa aba anônima: só uma tarefa anônima enxerga. */
  isPrivate: boolean;
}

const KINDS: Record<string, RegExp> = {
  image: /\.(?:jpe?g|png|gif|webp|bmp|avif|heic|tiff?)$/i,
  audio: /\.(?:mp3|m4a|aac|wav|flac|ogg|opus|wma)$/i,
  video: /\.(?:mp4|mkv|webm|mov|avi|m4v|wmv)$/i,
  document: /\.(?:pdf|txt|md|csv|docx|xlsx|pptx|odt|ods|odp|epub)$/i,
  archive: /\.zip$/i,
};
const KIND_WORDS: Array<[RegExp, string]> = [
  [/^(?:fotos?|imagens?|images?|photos?|pictures?|pics?|im[aá]gen(?:es)?)$/, 'image'],
  [/^(?:m[uú]sicas?|can[cç][aãoõ]\p{L}*|canci[oó]n(?:es)?|[aá]udios?|songs?|musics?|mp3)$/u, 'audio'],
  [/^(?:v[ií]deos?|filmes?|movies?|pel[ií]culas?)$/, 'video'],
  [/^(?:documentos?|documents?|pdfs?|planilhas?|spreadsheets?|livros?|books?)$/, 'document'],
  [/^(?:фото|фотк\p{L}+|фотографи\p{L}+|картин\p{L}+|изображени\p{L}+)$/u, 'image'],
  [/^(?:песн\p{L}+|музык\p{L}+|трек\p{L}*|аудио)$/u, 'audio'],
  [/^(?:видео|ролик\p{L}*|фильм\p{L}*|клип\p{L}*)$/u, 'video'],
  [/^(?:документ\p{L}*|пдф|таблиц\p{L}+|книг\p{L}+)$/u, 'document'],
];

// Palavras do pedido que não dizem QUAL arquivo.
const FILLER = /^(?:the|that|this|you|just|last|latest|file|downloaded?|que|esse|essa|este|esta|aquel[ea]|uma?|dos?|das?|voc[eê]|arquivo|[uú]ltim[oa]|baix(?:ou|ei|ada|ado|amos)|los|las|una|archivo|descarg\p{L}*|это[тй]?|эт[иу]|тот|что|котор\p{L}+|файл\p{L}*|последн\p{L}+|скача\p{L}+|загруж\p{L}+|только)$/u;

export const fileName = (p: string): string => String(p || '').split(/[\\/]/).pop() || '';
const kindOf = (p: string) => Object.keys(KINDS).find(k => KINDS[k].test(p));

/** Foto, música, vídeo, documento: abre direto. O resto (programa, script, página, macro) só com um clique
 *  da pessoa. Vale a ÚLTIMA extensão: "foto.jpg.exe" é programa. */
export const opensDirectly = (p: string): boolean => !!kindOf(p);

/** Mais novo primeiro, sem repetir. */
export function addRecentFiles(list: RecentFile[], paths: string[], from: { byAi: boolean; isPrivate: boolean }): RecentFile[] {
  const fresh = paths.filter(Boolean).map(path => ({ path, ...from })).reverse();
  const seen = new Set(fresh.map(f => f.path));
  return [...fresh, ...list.filter(f => !seen.has(f.path))].slice(0, 60);
}

const visible = (list: RecentFile[], inPrivate: boolean) => list.filter(f => inPrivate || !f.isPrivate);

/** Qual arquivo a pessoa quis dizer: nada = o último; "foto"/"música" = o último desse tipo; ou parte do
 *  nome. null = não achou (melhor dizer isso do que abrir outra coisa). */
export function pickRecentFile(list: RecentFile[], which: string | undefined, inPrivate: boolean): RecentFile | null {
  const files = visible(list, inPrivate);
  const q = String(which || '').trim().toLowerCase();
  if (!q) return files[0] ?? null;
  const exact = files.find(f => fileName(f.path).toLowerCase() === fileName(q));
  if (exact) return exact;
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const words = q.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  let pool = files;
  const rest: string[] = [];
  for (const w of words) {
    const kind = KIND_WORDS.find(([re]) => re.test(w))?.[1];
    if (kind) pool = pool.filter(f => kindOf(f.path) === kind); else if (w.length > 2 && !FILLER.test(w)) rest.push(norm(w));
  }
  if (!rest.length) return pool[0] ?? null;
  const hits = pool.map(f => ({ f, n: rest.filter(w => norm(fileName(f.path)).includes(w)).length })).filter(x => x.n);
  if (!hits.length) return null;
  const top = Math.max(...hits.map(x => x.n));
  return hits.find(x => x.n === top)!.f;
}

const GET = /(?:^|[^\p{L}])(?:baix(?:a|e|ar)|download|descarg\p{L}*|salv(?:a|e|ar)|save|get\s+me|ger(?:a|e|ar)|generate|genera)(?![\p{L}])/iu;
const THEN_OPEN = /[\s,]+(?:e|and|y|depois|then|luego)\s+(?:(?:depois|then|luego|já|me)\s+)*(?:[aá]br[ae]|abrir|mostr[ae]|toc[ae]r?|toque|open|show|play|mu[eé]stra|p[oó]n)(?:me)?(?:la|lo)?(?:\s+(?:el[ae]s?|it|them|me|la|lo|[ao]s?|the|el|esse|essa|foto|imagem|imagen|photo|picture|m[uú]sica|song|canci[oó]n|v[ií]deo|arquivo|file|archivo|pra|para|mim|mi|m[ií]|for|a[ií]|aqui|depois|agora|now))*\s*[.!?]*$/iu;
const GET_RU = /(?<!\p{L})(?:скача(?:й|йте|ть)|загрузи|сохрани|нарисуй|созда(?:й|ть)|сделай)(?!\p{L})/iu;
const THEN_OPEN_RU = /[\s,]+(?:и|а\s+потом|потом|затем)\s+(?:сразу\s+|потом\s+)?(?:открой|покажи|включи|запусти)(?:\s+(?:мне|его|е[её]|их|фото|картинку|видео|песню|файл))*[\s.!]*$/iu;
/** "baixa uma foto de gato E ABRE ELA": separa o pedido do "e abre", que senão virava parte da busca. */
export function splitOpenAfter(command: string): { command: string; open: boolean } {
  const m = command.match(THEN_OPEN) || command.match(THEN_OPEN_RU);
  const rest = m ? command.slice(0, m.index).trim() : command;
  return m && (GET.test(rest) || GET_RU.test(rest)) ? { command: rest, open: true } : { command, open: false };
}

const OPENS = /(?:^|[^\p{L}])(?:abr(?:e|a|ir)|mostr(?:a|e|ar)|toc(?:a|ar)|toque|open|show|play|reproduc\p{L}*|p[oó]n)(?![\p{L}])/iu;
const GOTTEN = /(?:^|[^\p{L}])(?:baix(?:ou|ei|ado|ada|ados|adas|amos)|downloaded|descarg(?:ado|ada|aste|u[eé]))(?![\p{L}])/iu;
/** "abre o vídeo que você baixou": é um arquivo do computador, não uma busca nova. */
export const wantsDownloadedFile = (command: string): boolean => (OPENS.test(command) && GOTTEN.test(command)) || /(?<!\p{L})(?:открой|покажи|включи)(?!\p{L}).*(?<!\p{L})(?:скача(?:л|ла|ли|нн\p{L}+)|загру(?:зил|зила|женн\p{L}+))(?!\p{L})/iu.test(command);

// O nome quem escolhe é o site: sem aspas nem quebra de linha, e curto, pra não virar ordem pra IA.
const promptName = (p: string) => fileName(p).replace(/["`\u0000-\u001f\u2028\u2029]+/g, ' ').slice(0, 80);

/** Vai no começo do pedido, pra IA saber que os arquivos existem. */
export function recentFilesNote(list: RecentFile[], inPrivate: boolean): string {
  const mine = visible(list, inPrivate).filter(f => f.byAi).slice(0, 8);
  if (!mine.length) return '';
  return `FILES YOU ALREADY DOWNLOADED (newest first — if the user asks to open/see/play one, use open_download, do not go back to the website): ${mine.map(f => `"${promptName(f.path)}"`).join(', ')}\n\n`;
}
