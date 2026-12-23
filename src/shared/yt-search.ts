// Linha da busca do yt-dlp em modo leve (--flat-playlist): id, duração e título vêm da própria
// pesquisa, sem abrir a página de cada vídeo (mais rápido, e o YouTube não recusa no meio).

export const YT_SEARCH_PRINT = '%(id)s\t%(duration)s\t%(title)s';

/** Só vídeo de verdade: pula Shorts (<1min), mixes longos (>40min) e lives (sem duração). */
export function parseSearchLine(line: string): { id: string; title: string } | null {
  const m = /^([A-Za-z0-9_-]{11})\t([\d.]+)\t(.*)$/.exec(String(line || '').trim());
  if (!m) return null;
  const sec = Number(m[2]);
  return sec >= 60 && sec <= 2400 ? { id: m[1], title: m[3].trim() } : null;
}

const words = (s: string): string[] => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 3);

/** O título tem alguma palavra do pedido? Barra o 1º resultado sem relação ("Titãs - …" → desenho
 *  dos Titans). Para "Artista - Título" vale a parte do TÍTULO, que é o que o vídeo costuma trazer. */
export function titleMatches(query: string, title: string): boolean {
  const song = query.split(/\s[-–—]\s/).slice(1).join(' ');
  const wanted = words(song).length ? words(song) : words(query);
  if (!wanted.length) return true;
  const have = new Set(words(title));
  return wanted.some(w => have.has(w));
}
