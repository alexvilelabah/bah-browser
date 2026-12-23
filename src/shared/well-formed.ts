// Texto de página cortado (.slice) no meio de um emoji deixa meio caractere, e servidor estrito
// recusa o pedido inteiro (Basalt: HTTP 400 "surrogates not allowed").

/** Replacer do JSON.stringify: troca meio emoji por U+FFFD. Nativo, não pesa nem com print em base64. */
export const wellFormed = (_key: string, v: unknown): unknown =>
  typeof v === 'string' ? (v as string & { toWellFormed(): string }).toWellFormed() : v;
