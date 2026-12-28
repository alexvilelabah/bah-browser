// Economia de memória: antes de descarregar uma aba parada, pergunta à página se há algo que se perderia:
// texto escrito e não enviado, ou uma chamada (vídeo ou áudio ao vivo). Na dúvida a aba fica: só custa memória.
export const TAB_IN_USE = `(() => {
  const search = e => e.type === 'search' || /search|combobox/.test(e.getAttribute('role') || '') || /^(q|query|search|search_query|s)$/i.test(e.name || '') || !!e.closest('[role=search],search');
  const seen = e => e.getClientRects().length > 0;
  const look = doc => {
    for (const m of doc.querySelectorAll('video,audio')) if (m.srcObject && m.srcObject.active) return true;
    for (const e of doc.querySelectorAll('textarea,input:not([type]),input[type=text],input[type=email],input[type=tel],input[type=number],input[type=url],input[type=password]'))
      if (e.value.trim() && !e.readOnly && !e.disabled && seen(e) && !search(e)) return true;
    for (const e of doc.querySelectorAll('[contenteditable]')) if (e.isContentEditable && e.textContent.trim() && seen(e) && !search(e)) return true;
    for (const f of doc.querySelectorAll('iframe')) { let d = null; try { d = f.contentDocument; } catch {} if (d && look(d)) return true; }
    return false;
  };
  return look(document);
})()`;
