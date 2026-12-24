// Roda DENTRO da página (vai como texto): não pode usar nada de fora da função.

export type ControlResult = { handled: boolean; ok?: boolean; now?: string; options?: string[]; hint?: string };

/**
 * Controles que não aceitam digitação: lista suspensa, data/hora, cor, barra e caixa de marcar. Clicar e digitar neles
 * não mudava nada, e a IA recebia "deu certo". handled=false: campo comum, quem chama digita.
 */
export function setPageControl(el: any, value: string): ControlResult {
  const flat = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const fire = (names: string[]) => names.forEach(n => el.dispatchEvent(new Event(n, { bubbles: true, composed: true })));
  const want = String(value ?? '').trim();
  if (el.tagName === 'SELECT') {
    const all: any[] = Array.from(el.options).filter((o: any) => !o.disabled);
    const text = (o: any) => String(o.label || o.text || '').replace(/\s+/g, ' ').trim();
    const w = flat(want);
    const hit = all.find(o => flat(text(o)) === w) || all.find(o => flat(o.value) === w) || (w ? all.find(o => flat(text(o)).startsWith(w)) || all.find(o => flat(text(o)).includes(w)) : undefined);
    if (!hit) return { handled: true, ok: false, options: all.map(text).slice(0, 40) };
    el.focus();
    if (el.multiple) hit.selected = true; else el.selectedIndex = hit.index;
    fire(['input', 'change']);
    return { handled: true, ok: true, now: text(hit) };
  }
  // Barra desenhada pelo site: não é campo, só anda com mouse ou teclas.
  if (el.tagName !== 'INPUT' && el.getAttribute?.('role') === 'slider')
    return { handled: true, ok: false, hint: `This slider is not a text field (now ${el.getAttribute('aria-valuenow')}). Click it and press ArrowRight, ArrowLeft, Home or End, or use drag with "dx".` };
  if (el.tagName !== 'INPUT') return { handled: false };
  const type = String(el.type);
  if (type === 'checkbox' || type === 'radio') {
    const on = !/^(false|off|no|nao|0|unchecked|desmarc\w*|deslig\w*)$/.test(flat(want));
    if (el.checked !== on) el.click();
    return { handled: true, ok: el.checked === on, now: el.checked ? 'checked' : 'unchecked' };
  }
  if (!/^(date|time|datetime-local|month|week|color|range)$/.test(type)) return { handled: false };
  let v = want;
  const day = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(.*)$/.exec(v);
  if (day && /^date/.test(type)) {
    // 31/12/2026; em inglês dos EUA, 12/31/2026.
    const us = +day[2] > 12 || (+day[1] <= 12 && /^en(-US)?$/i.test(navigator.language));
    const [d, m] = us ? [day[2], day[1]] : [day[1], day[2]];
    v = `${day[3]}-${m.padStart(2, '0')}-${d.padStart(2, '0')}${day[4]}`;
  }
  const hour = type === 'time' && /^(\d{1,2})(?:[:h](\d{2})?)?\s*(?:([ap])\.?m\.?)?$/i.exec(v);
  if (hour) {
    const h = hour[3] ? (+hour[1] % 12) + (/p/i.test(hour[3]) ? 12 : 0) : +hour[1];
    v = `${String(h).padStart(2, '0')}:${hour[2] || '00'}`;
  }
  if (type === 'datetime-local') v = v.trim().replace(/\s+/, 'T');
  el.focus();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v);
  fire(['input', 'change']);
  return { handled: true, ok: !want || !!el.value, now: el.value };
}
