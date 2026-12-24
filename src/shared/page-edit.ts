// "Cria uma casa aqui", "desenha um gato nesse editor", "add a table here": ordem de MONTAR algo na página
// aberta. Sem isto virava conversa e o Bah explicava o passo a passo em vez de fazer.
// Pedido de texto ("faz um resumo aqui") continua sendo conversa.

const START = String.raw`^\s*(?:(?:bah|por favor|please|agora|now|ent[aã]o|a[ií]|ok|voc[eê]\s+(?:pode|consegue)|can you|could you)[\s,]+)*`;
const MAKE = new RegExp(START + String.raw`(?:cri[ae]r?|fa(?:z|zer|[cç]a)|mont[ae]r?|desenh[ae]r?|constr(?:[oó]i|ua|uir)|coloc(?:a|ar)|coloque|bot[ae]r?|p[oõ]e|adicion(?:a|ar|e)|inser(?:e|ir)|mov[ae]r?|mexe|mud[ae]r?|troc[ae]r?|aument[ae]r?|diminu[aíi]\p{L}*|gir[ae]r?|apag(?:a|ar|ue)|pint(?:a|ar|e)|create|make|build|draw|put|add|insert|move|change|resize|rotate|delete|paint|crea|haz|dibuja|construye|a[nñ]ade)(?![\p{L}])`, 'iu');
const HERE = /(?:^|[^\p{L}])(?:aqui|aqu[ií]|here|(?:n?est[ae]|n?ess[ae]|no|na|in this|in the|on this|en este|en esta)\s+(?:mesm[oa]\s+)?(?:editor|cena|tela|p[aá]gina|site|quadro|desenho|projeto|planilha|slide|documento|canvas|scene|page|board|sheet|document|drawing|project|escena|proyecto))(?![\p{L}])/iu;
const WRITTEN = /(?:^|[^\p{L}])(?:resum\p{L}*|explica\p{L}*|tradu\p{L}*|lista|tabela|roteiro|an[aá]lise|compara\p{L}*|pergunta\p{L}*|ideias?|sugest\p{L}*|summary|explanation|translation|list|table of|analysis|comparison|ideas?)(?![\p{L}])/iu;

export function asksToMakeHere(msg: string): boolean {
  return MAKE.test(msg) && HERE.test(msg) && !WRITTEN.test(msg);
}
