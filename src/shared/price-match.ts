// O Google Shopping mistura outros produtos no meio da lista. Como a tabela sai do mais barato para o mais
// caro, um celular qualquer virava "o iPhone 17 mais barato". Fica só o que é mesmo o produto pedido.

const plain = (s: string) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const words = (s: string): string[] => plain(s).match(/[\p{L}\p{N}]+/gu) ?? [];
const FILLER = new Set('de do da dos das o a os as um uma para pra com sem em no na e ou the of for with and an el la los las del con novo nova new nuevo preco precos barato barata'.split(' '));
const EXTRAS = /\b(?:capa|capinha|capinhas|case|cover|pelicula|carregador|charger|cabo|cable|suporte|pulseira|strap|adesivo|skin|protetor|protector|funda|usad[oa]|recondicionad[oa]|refurbished|vitrine)\b/;

export function sameProduct(title: string, query: string): boolean {
  const have = words(title), glued = have.join('');
  const wanted = words(query).filter(w => !FILLER.has(w));
  // Número é o modelo ("17", "s24"): tem que ser igual. Palavra aceita singular e plural.
  const all = wanted.every(w => /\d/.test(w) ? have.includes(w) || (w.length > 2 && glued.includes(w))
    : have.some(h => h.startsWith(w.length > 4 ? w.replace(/(?:e?s)$/, '') : w)) || (w.length > 3 && glued.includes(w)));
  return all && !(EXTRAS.test(plain(title)) && !EXTRAS.test(plain(query)));
}

/** Só as ofertas do produto pedido. Se quase nenhuma bate, a lista volta inteira: melhor que nada. */
export function onlyThisProduct<T extends { title: string }>(offers: T[], query: string): T[] {
  const same = offers.filter(o => sameProduct(o.title, query));
  return same.length >= 2 ? same : offers;
}
