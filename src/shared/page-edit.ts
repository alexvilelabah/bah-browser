// "Cria uma casa aqui", "nesta página, escolhe o plano Família", "add a table here": ordem de MEXER na página
// aberta. Sem isto virava conversa e o Bah explicava o passo a passo em vez de fazer.
// Pedido de texto ("faz um resumo aqui") continua sendo conversa.

const START = String.raw`^\s*(?:(?:bah|por favor|please|agora|now|ent[aã]o|a[ií]|ok|voc[eê]\s+(?:pode|consegue)|can you|could you|aqui|here|n?est[ae] (?:p[aá]gina|tela|site|formul[aá]rio)|(?:in|on) this (?:page|form))[\s,:]+)*`;
const MAKE = new RegExp(START + String.raw`(?:cri[ae]r?|fa(?:z|zer|[cç]a)|mont[ae]r?|desenh[ae]r?|constr(?:[oó]i|ua|uir)|coloc(?:a|ar)|coloque|bot[ae]r?|p[oõ]e|adicion(?:a|ar|e)|inser(?:e|ir)|mov[ae]r?|mexe|mud[ae]r?|troc[ae]r?|aument[ae]r?|diminu[aíi]\p{L}*|gir[ae]r?|apag(?:a|ar|ue)|remov[ae]r?|tir[ae]r?|exclu(?:i|a|ir)|delet[ae]r?|pint(?:a|ar|e)|preench[ea]r?|escolh[ea]r?|selecion(?:a|ar|e)|(?:des)?mar(?:ca|car|que)\s+(?:[ao]s?|tod[ao]s?|tudo)|cli(?:ca|car|que)|d[aáê]r?\s+(?:um|dois|duplo)\s+cliques?|arrast[ae]r?|digit[ae]r?|ajust[ae]r?|fill|choose|select|(?:un)?check|click|drag|type|set|rellena|elige|arrastra|create|make|build|draw|put|add|insert|move|change|resize|rotate|delete|remove|paint|crea|haz|dibuja|construye|a[nñ]ade)(?![\p{L}])`, 'iu');
const HERE = /(?:^|[^\p{L}])(?:aqui|aqu[ií]|here|(?:n?est[ae]|n?ess[ae]|no|na|in this|in the|on this|en este|en esta)\s+(?:mesm[oa]\s+)?(?:editor|cena|tela|formul[aá]rio|form|p[aá]gina|site|quadro|desenho|projeto|planilha|slide|documento|canvas|scene|page|board|sheet|document|drawing|project|escena|proyecto))(?![\p{L}])/iu;
const WRITTEN = /(?:^|[^\p{L}])(?:resum\p{L}*|explica\p{L}*|tradu\p{L}*|lista|tabela|roteiro|an[aá]lise|compara\p{L}*|pergunta\p{L}*|ideias?|sugest\p{L}*|summary|explanation|translation|list|table of|analysis|comparison|ideas?)(?![\p{L}])/iu;

/** workedHere: a IA acabou de mexer nesta página, então "remove o cubo e coloca uma bola" já é sobre ela, sem "aqui". */
export function asksToMakeHere(msg: string, workedHere = false): boolean {
  return MAKE.test(msg) && (workedHere || HERE.test(msg)) && !WRITTEN.test(msg);
}
