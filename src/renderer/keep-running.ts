// Quem está com a IA trabalhando agora ('chat', 'maker'). Enquanto houver alguém, o main tira o freio que o
// Chromium põe em janela minimizada ou coberta (ver setWorking no main.ts); quando todos param, o freio volta.
const busy = new Set<string>();

export function keepRunning(who: string, on: boolean): void {
  const before = busy.size > 0;
  if (on) busy.add(who); else busy.delete(who);
  if (busy.size > 0 !== before) window.electronAPI?.setWorking?.(!before);
}

/** A IA está trabalhando agora, em qualquer coisa? */
export const isRunning = (): boolean => busy.size > 0;
