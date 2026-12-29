// O anel da conversa por voz: mostra que a voz está ligada e de quem é a vez. A forma e o movimento estão em
// voice-ring.ts; aqui, o canvas e o relógio. A IA local ocupa a placa de vídeo, então isto tem que ser quase de
// graça. Fora da conversa ele não existe (nem canvas, nem laço).
import React, { useEffect, useRef, useState } from 'react';
import { RingMotion, flatRing, glRing, type OrbMood, type RingPainter } from './voice-ring';

export type { OrbMood };

const SIZE = 116;
const BIG = 400;            // na tela só da voz (VoiceStage)
const FRAME_MS = 1000 / 60;
const FLAT_MS = 1000 / 30;    // sem WebGL quem desenha é o processador: metade dos quadros
const CALM_MS = 1000 / 24;   // no convite ninguém está falando: anda devagar e descansa depois de um tempo
const REST_AFTER = 40;
const BANDS = 4;   // grave, médio, médio-agudo, agudo

export default function VoiceOrb({ mood, level, spectrum, label, onClick, big = false, fill }: {
  mood: OrbMood; level: () => number; spectrum?: (bands: Float32Array) => void; label: string; onClick: () => void; big?: boolean; fill?: number;
}) {
  const size = big ? BIG : SIZE;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const moodRef = useRef(mood); moodRef.current = mood;
  const levelRef = useRef(level); levelRef.current = level;
  const fillRef = useRef(fill); fillRef.current = fill;
  const wakeRef = useRef<() => void>(() => {});
  useEffect(() => { wakeRef.current(); }, [mood, fill]);
  const spectrumRef = useRef(spectrum); spectrumRef.current = spectrum;
  const [flat, setFlat] = useState(false);     // sem WebGL: o mesmo anel, desenhado em 2D
  const [plain, setPlain] = useState(false);   // nem 2D: anel parado em CSS

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const px = Math.min(big ? 480 : 999, Math.round(size * Math.min(window.devicePixelRatio || 1, 1.5)));
    let paint: RingPainter;
    let gl: WebGL2RenderingContext | null = null;
    if (flat) {
      const c = cv.getContext('2d');
      if (!c) { setPlain(true); return; }
      cv.width = cv.height = px;
      paint = flatRing(c, px);
    } else {
      cv.width = cv.height = px;
      gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
      const drawn = gl && glRing(gl, px);
      if (!drawn) { setFlat(true); return; }
      paint = drawn;
    }

    // Mexe mesmo com as animações do sistema desligadas: aqui o movimento é a informação (quem está falando),
    // cabe num espaço pequeno e só existe porque a pessoa ligou a voz.
    const ring = new RingMotion(moodRef.current, fillRef.current);
    let last = 0, raf = 0, busyAt = performance.now();
    const heard = new Float32Array(BANDS), snd = new Float32Array(BANDS);
    /** O som deste quadro: tira o chão de ruído, sobe rápido e desce macio. */
    const listen = (dt: number) => {
      if (spectrumRef.current) spectrumRef.current(heard); else heard.fill(0);
      for (let i = 0; i < BANDS; i++) {
        const v = Math.min(1, Math.max(0, heard[i] - 0.18) / 0.55) ** 1.3;
        snd[i] += (v - snd[i]) * (1 - Math.exp(-dt * (v > snd[i] ? 18 : 6)));
      }
    };
    const draw = (now: number) => {
      const calm = moodRef.current === 'invite';
      if (calm && now - busyAt > REST_AFTER * 1000) { raf = 0; return; }   // descansa parada; o mouse acorda
      raf = requestAnimationFrame(draw);   // janela escondida: o Chromium para de chamar sozinho
      if (now - last < (calm ? CALM_MS : flat ? FLAT_MS : FRAME_MS) - 2) return;
      const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
      listen(dt);
      paint(ring.step(dt, moodRef.current, levelRef.current(), fillRef.current), snd);
    };
    raf = requestAnimationFrame(draw);
    const wake = () => { busyAt = performance.now(); if (!raf) { last = busyAt; raf = requestAnimationFrame(draw); } };
    wakeRef.current = wake;
    cv.addEventListener('pointerenter', wake);
    const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); wakeRef.current = () => {}; setFlat(true); };
    cv.addEventListener('webglcontextlost', lost);
    return () => {
      cancelAnimationFrame(raf);
      wakeRef.current = () => {};
      cv.removeEventListener('pointerenter', wake);
      cv.removeEventListener('webglcontextlost', lost);
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [flat]);

  return (
    <button type="button" data-testid="voice-orb" className={`voice-orb ${mood}`} onClick={onClick} disabled={mood === 'loading'} aria-label={label}>
      {plain ? <span className={`voice-orb-plain ${mood}`} /> : <canvas key={flat ? '2d' : 'gl'} ref={canvasRef} style={{ width: size, height: size }} />}
      <span className="voice-orb-label">{label}</span>
    </button>
  );
}
