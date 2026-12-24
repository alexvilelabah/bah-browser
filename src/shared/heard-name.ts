// "Outra música do Cupac": quem ouviu errou o nome, e o pedido de música vai direto pra busca. Antes de
// procurar, a IA diz qual nome famoso SOA assim. Só para o que foi falado: texto digitado não muda. Na dúvida
// fica o que foi ouvido: o YouTube conserta muito nome torto, mas não um nome errado escrito certo.

/** playing: o que está tocando. Só entra quando a pessoa pede OUTRA, que quase sempre é do mesmo artista. */
export function heardNamePrompt(request: string, playing = ''): string {
  const on = playing && /(?<![\p{L}])(?:outr[ao]s?|another|other|otr[ao]s?|mais\s+uma|one\s+more)(?![\p{L}])/iu.test(request)
    ? `\nOn right now: ${JSON.stringify(playing.slice(0, 120))}. The user wants ANOTHER one: if the name in the request sounds like this artist, it is this artist.` : '';
  return `The user spoke a request for music or a video and speech recognition wrote it down, often getting names wrong. Work out what was really said: which FAMOUS artist, band, song or title sounds like the words, read aloud with the accent of the language of the request. (Brazilians say "ti" and "tu" like "chi" and "chu", and add an "i" after a final consonant.)
Reply with ONE line only, the words to search for, with names in their correct spelling. Keep words that say what kind of music or video. If the names are already right, repeat them unchanged. If no famous name sounds like it, or you would have to guess an obscure one, also repeat them unchanged.
Request: "toca uma música do cold plei" -> Coldplay
Request: "play something by the bit house" -> The Beatles
Request: "toca uma música do Zé Ninguém" -> música do Zé Ninguém
Request: "toca um samba animado" -> samba animado${on}
Request: ${JSON.stringify(String(request).slice(0, 200))} ->`;
}

/** Só as letras do nome: sem acento, sem "música do cantor", com o 2Pac por extenso. */
function sound(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/2\s?pac/g, 'tupac').replace(/\bph/g, 'f')
    .replace(/\b(?:outr[ao]s?|another|otra|uma?|a|the|some|musicas?|cancion|songs?|videos?|clipes?|cantora?|banda|singer|band|by|from|d[aeo]s?|del?)\b/g, ' ').replace(/[^a-z0-9]/g, '');
}
/** Quanto de um aparece, na ordem, no outro (0 a 1). */
function covered(heard: string, guess: string): number {
  let prev = new Array(guess.length + 1).fill(0);
  for (const x of heard) { const cur = [0]; for (let k = 1; k <= guess.length; k++) cur[k] = x === guess[k - 1] ? prev[k - 1] + 1 : Math.max(prev[k], cur[k - 1]); prev = cur; }
  return prev[guess.length] / (heard.length || 1);
}

/** A resposta serve de busca? Se a IA enrolou, falhou ou chutou um nome que nem soa parecido, fica o que foi ouvido. */
export function heardNameFrom(reply: unknown, heard: string): string {
  const line = String(reply ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').trim().split('\n')[0]
    .replace(/^.*->\s*/, '').replace(/^[\s"'“”*`]+|[\s"'“”*`.]+$/g, '').trim();
  if (line.length < 2 || line.length > heard.length + 40 || /[<>{}]|https?:/i.test(line)) return heard;
  if (/^(?:i |the user|sorry|desculp|n[aã]o |no se |lo siento)/i.test(line) || line.split(/\s+/).length > heard.split(/\s+/).length + 5) return heard;
  const h = sound(heard), g = sound(line);
  return h && Math.min(covered(h, g), covered(g, h)) < 0.5 ? heard : line;   // nos dois sentidos: "Chupeck" cabe em "Cheek to Cheek"
}

const CYRILLIC: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'io', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'c', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'r', ц: 'ts', ч: 'ch', ш: 'x', щ: 'x', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'iu', я: 'ia', і: 'i', ї: 'i', є: 'e' };
/** Frase curta em português às vezes sai no alfabeto russo ("Муда музика"): volta para as nossas letras. */
export function inOurLetters(text: string): string {
  return text.replace(/\p{Script=Cyrillic}/gu, c => { const l = CYRILLIC[c.toLowerCase()] ?? ''; return c === c.toLowerCase() ? l : l.charAt(0).toUpperCase() + l.slice(1); })
    .replace(/(?<![\p{L}])muzi[ck]a(?![\p{L}])/giu, 'música');
}
