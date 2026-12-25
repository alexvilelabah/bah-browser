// A IA escreve em markdown; o painel mostrava os asteriscos crus. Aqui sai só o básico: negrito, itens e títulos.
export type ChatPart = { text: string; bold?: boolean };

const BOLD = /(?<![\p{L}\p{N}*])\*\*(?=\S)((?:\\.|[^*\n\\]|\*(?=\*\*(?!\*)))+?)(?<=\S)\*\*(?![\p{N}*])/gu;

/** Texto da resposta → pedaços, com ou sem negrito. Dentro de ``` nada muda. */
export function chatParts(text: string): ChatPart[] {
  const out: ChatPart[] = [];
  String(text || '').split(/(```[\s\S]*?(?:```|$))/).forEach((block, i) => {
    if (i % 2) { out.push({ text: block }); return; }
    const s = block.replace(/^([ \t]*)[-*][ \t]+(?=\S)/gm, '$1• ').replace(/^#{1,6}[ \t]+(.+?)[ \t#]*$/gm, (_, h) => `**${h.replace(/\*\*/g, '')}**`);
    // "Sagittarius A\*": a barra só protege o asterisco, não é para aparecer
    const plain = (x: string) => x.replace(/\\([*_#`[\]])/g, '$1');
    let at = 0;
    for (const m of s.matchAll(BOLD)) {
      if (m.index! > at) out.push({ text: plain(s.slice(at, m.index)) });
      out.push({ text: plain(m[1]), bold: true });
      at = m.index! + m[0].length;
    }
    if (at < s.length) out.push({ text: plain(s.slice(at)) });
  });
  return out;
}
