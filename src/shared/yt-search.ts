// Linha da busca do yt-dlp em modo leve (--flat-playlist): id, duração, canal e título vêm da própria
// pesquisa, sem abrir a página de cada vídeo (mais rápido, e o YouTube não recusa no meio).

export const YT_SEARCH_PRINT = '%(id)s\t%(duration)s\t%(channel)s\t%(title)s';

export interface SearchHit { id: string; title: string; channel: string }

/** Só vídeo de verdade: pula Shorts (<1min), mixes longos (>40min) e lives (sem duração). */
export function parseSearchLine(line: string): SearchHit | null {
  const m = /^([A-Za-z0-9_-]{11})\t([\d.]+)\t([^\t]*)\t(.*)$/.exec(String(line || '').trim());
  if (!m) return null;
  const sec = Number(m[2]);
  return sec >= 60 && sec <= 2400 ? { id: m[1], title: m[4].trim(), channel: m[3].trim() } : null;
}

const NOISE = new Set(['feat', 'the', 'and', 'dos', 'das', 'los', 'las', 'official', 'oficial', 'video', 'audio', 'clipe', 'lyrics']);
const words = (s: string): string[] => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 3 && !NOISE.has(w));

/** O vídeo é mesmo a música pedida? A maior parte das palavras do pedido (artista + título) tem que
 *  estar no título ou no nome do canal. A IA às vezes inventa música ("Titãs Metrópole"), e o
 *  YouTube devolve qualquer coisa (um desenho dos Teen Titans). */
export function matchesSong(query: string, hit: Pick<SearchHit, 'title' | 'channel'>): boolean {
  const wanted = [...new Set(words(query))];
  if (!wanted.length) return true;
  const have = new Set(words(`${hit.title} ${hit.channel}`));
  return wanted.filter(w => have.has(w)).length / wanted.length >= 0.6;
}
