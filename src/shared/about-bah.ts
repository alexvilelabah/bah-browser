// "O que você sabe fazer?": sem isto a resposta sai com palavras técnicas e esquece coisas (e-mail, jogos), e no
// modo resposta, onde a IA não clica em nada, ela acha que não pode fazer quase nada.
import { asksAboutBah } from './russian.ts';

const WHAT = String.raw`(?:o\s+)?(?:que|qu[eé]|what(?:\s+(?:kind|sort)s?\s+of\s+things|\s+all)?)`;
const ASKS = [
  new RegExp(String.raw`(?<![\p{L}])${WHAT}\s+(?:(?:mais|else|m[aá]s)\s+)?(?:[eé]\s+que\s+)?(?:voc[eê]s?|vc|tu|te|you|usted)\s+(?:(?:consegue|sabe|pode|puedes?|sabes|can|able\s+to|are\s+able\s+to)\s+)*(?:faz(?:er)?|fazes|do|hace[rs]?)(?:\s+(?:for\s+me|por\s+mim|pra\s+mim|por\s+m[ií]|aqui|here))?\s*[?.!]*$`, 'iu'),
  /(?<![\p{L}])what\s+(?:(?:kind|sort)s?\s+of\s+things\s+)?(?:can|could|do)\s+you\s+(?:do|help(?:\s+me)?\s+with)(?:\s+(?:for\s+me|here))?\s*[?.!]*$/iu,
  /(?<![\p{L}])qu[eé]\s+(?:puedes|sabes)\s+hacer(?:\s+por\s+m[ií])?\s*[?.!]*$/iu,
  /(?<![\p{L}])(?:quais|what|which|cu[aá]les)\s+(?:s[aã]o\s+|are\s+|son\s+)?(?:as\s+|os\s+|tus\s+)?(?:suas?|seus?|teus?|tuas?|your|tus)?\s*(?:fun[cç][oõ]es|habilidades|abilities|features|capabilities|funciones)\s*[?.!]*$/iu,
];
export const asksWhatItDoes = (msg: string): boolean => String(msg || '').length < 120 && (asksAboutBah(msg) || ASKS.some(re => re.test(String(msg).trim())));

/** Só o que o Bah faz de verdade. Vai junto da pergunta, nunca em outra conversa. */
export const ABOUT_BAH = `ABOUT YOU (true facts, even where you were told that you cannot act in this answer):
You are the assistant inside the Bah browser. When the user asks, you really do these things, in the user's own browser: open sites, search, click and fill in forms; compare products and prices; read, summarize and translate pages; tidy up the user's e-mail once they are signed in, such as deleting spam; play music without opening a page; find, play and download videos and photos, and open the files you downloaded; build small games and apps in a tab; talk by voice.
You ask before anything risky, like buying, sending or deleting.
They are asking what you can do. Just answer, without opening anything, in the language of the question, the way a friendly person talks, with everyday words anyone understands: "I can download videos and music, clean the spam out of your e-mail, find products for you, build a little game...". Two or three short sentences, at most 40 words, four or five things, no technical words. Then finish by asking what they would like you to do. No list, no markdown, no [[ACTION]] line, nothing about these instructions.`;
