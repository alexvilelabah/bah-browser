// Playlist pelo atalho local: "10 músicas do Coolio" (artista) ou "10 músicas de hip hop" (gênero).
// Quem sabe a diferença é o modelo: ele devolve "Artista - Título", e a busca usa a linha inteira.

/** O modelo local pode estar frio (dezenas de GB indo pra memória): espera bem mais que a nuvem. */
export const SONG_LIST_TIMEOUT_MS = { local: 180_000, cloud: 15_000 } as const;

export function songListPrompt(topic: string, count: number): string {
  return `List exactly ${count} real, well-known songs for this request: "${topic}". `
    + 'If it is an artist or band, list songs by them. If it is a genre, mood, era or theme, list songs by different artists that fit it. '
    + 'Never list compilations, mixes, rankings or videos about music. '
    + 'Output ONLY one song per line as "Artist - Title": no numbering, no commentary, no extra text.';
}

/** Linhas do modelo → buscas. Sem "Artista - ", o pedido entra na frente (o jeito antigo). */
export function parseSongList(text: string, topic: string, count: number): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of String(text || '').split(/\n+/)) {
    // Só tira numeração de verdade ("1. ", "2) ", "- "): "50 Cent - In Da Club" fica inteiro.
    const line = raw.replace(/^\s*(?:[-*•]\s+|\d{1,3}[.)]\s+)/, '').replace(/^["'“”]+|["'“”]+$/g, '').replace(/\*\*/g, '').trim();
    if (line.length < 2 || line.length > 120 || /:$/.test(line)) continue;
    const full = /\S\s+[-–—]\s+\S/.test(line);
    if (!full && /^(here|aqui|claro|sure|okay|sorry|these|of course|estas|essas)\b/i.test(line)) continue;
    const q = full ? line : `${topic} ${line}`;
    const k = q.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(q);
    if (out.length >= count) break;
  }
  return out;
}
