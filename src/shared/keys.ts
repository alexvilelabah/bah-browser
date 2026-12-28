// Nome de tecla como a IA escreve ("ArrowDown", "Ctrl+A") → como o Electron entende ("Down", "A" + control).
// Sem isto, "ArrowDown" não era seta nenhuma: as letras "Arr" iam parar dentro do campo.
const NAMES: Record<string, string> = {
  arrowdown: 'Down', down: 'Down', arrowup: 'Up', up: 'Up', arrowleft: 'Left', left: 'Left', arrowright: 'Right', right: 'Right',
  enter: 'Enter', return: 'Enter', tab: 'Tab', escape: 'Escape', esc: 'Escape', space: 'Space', spacebar: 'Space',
  backspace: 'Backspace', delete: 'Delete', del: 'Delete', insert: 'Insert', home: 'Home', end: 'End',
  pageup: 'PageUp', pgup: 'PageUp', pagedown: 'PageDown', pgdn: 'PageDown',
};
const MODIFIERS: Record<string, string> = { ctrl: 'control', control: 'control', shift: 'shift', alt: 'alt', option: 'alt', meta: 'meta', cmd: 'meta', command: 'meta', win: 'meta' };

/** `char` = o que a tecla escreve; ausente nas que só mandam (setas, Esc, atalhos com Ctrl). */
export type KeyPress = { keyCode: string; modifiers: string[]; char?: string };

export function parseKey(key: string): KeyPress | null {
  if (key === ' ') return { keyCode: 'Space', modifiers: [], char: ' ' };
  const parts = String(key ?? '').trim().split(/\s*\+\s*(?=.)/);
  const last = parts.pop() || '';
  const modifiers: string[] = [];
  for (const p of parts) {
    const m = MODIFIERS[p.toLowerCase()];
    if (!m) return null;
    if (!modifiers.includes(m)) modifiers.push(m);
  }
  const named = NAMES[last.toLowerCase().replace(/[\s_-]/g, '')] || (/^f([1-9]|1\d|2[0-4])$/i.test(last) ? last.toUpperCase() : '');
  if (!named && [...last].length !== 1) return null;
  const command = modifiers.some(m => m !== 'shift');
  const char = command ? undefined : named === 'Enter' ? 'Enter' : named === 'Space' ? ' ' : named ? undefined : last;
  return { keyCode: named || last, modifiers, ...(char ? { char } : {}) };
}
