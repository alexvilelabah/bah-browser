// Enquanto a pessoa dita, isto fica no lugar dos botões da caixa: cancelar, o gráfico da voz passando e o ✓.
import React, { useEffect, useRef } from 'react';
import { t } from '../i18n';
import { BARS_PER_SECOND, type Dictation } from '../dictation';

const BAR = 1.5, STEP = 4;   // largura da barra e distância entre elas, em pixels

export default function DictationBar({ dictation, busy, onDone, onCancel }: { dictation: Dictation; busy: boolean; onDone: () => void; onCancel: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const clockRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current, pen = canvas?.getContext('2d');
    if (!canvas || !pen) return;
    const color = getComputedStyle(canvas).color;
    let frame = 0, last = performance.now(), shown = dictation.bars.length;
    const draw = (now: number) => {
      const { bars } = dictation;
      // As barras chegam aos pares; o desenho anda por igual entre uma chegada e outra.
      shown = Math.max(bars.length - 4, Math.min(bars.length, shown + (now - last) / 1000 * BARS_PER_SECOND));
      last = now;
      const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      pen.setTransform(dpr, 0, 0, dpr, 0, 0);
      pen.clearRect(0, 0, w, h);
      pen.fillStyle = color;
      for (let i = Math.floor(shown); (shown - i) * STEP < w + STEP; i--) {
        const loud = bars[i] ?? 0, tall = Math.max(BAR, loud * h);   // sem voz: uma linha de pontinhos
        pen.globalAlpha = loud > 0.12 ? 1 : 0.35;
        pen.beginPath();
        pen.roundRect(w - (shown - i) * STEP, (h - tall) / 2, BAR, tall, BAR / 2);
        pen.fill();
      }
      const secs = Math.floor(bars.length / BARS_PER_SECOND), clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
      if (clockRef.current && clockRef.current.textContent !== clock) clockRef.current.textContent = clock;
      if (!busy) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [dictation, busy]);
  return (
    <div className={`composer-bar dictation${busy ? ' busy' : ''}`} data-testid="dictation">
      <button type="button" className="composer-mic" onClick={onCancel} title={`${t('composer.voiceCancel')} (Esc)`} aria-label={t('composer.voiceCancel')}>✕</button>
      <canvas ref={canvasRef} className="dictation-wave" aria-hidden="true" />
      {busy ? <span className="dictation-clock">{t('composer.voicePrep')}</span> : <span key="clock" ref={clockRef} className="dictation-clock" />}
      <button type="button" className="composer-send" onClick={onDone} disabled={busy} title={`${t('composer.voiceDone')} (Enter)`} aria-label={t('composer.voiceDone')}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><polyline points="5 12.5 10 17.5 19 7.5" /></svg>
      </button>
    </div>
  );
}
