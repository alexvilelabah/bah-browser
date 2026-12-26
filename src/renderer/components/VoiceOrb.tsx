// A esfera da conversa por voz: mostra que a voz está ligada e de quem é a vez. Um único triângulo e um
// shader curto num canvas pequeno, a 60 quadros/s (1,5 ms cada num vídeo integrado) — a IA local ocupa a placa de vídeo, então isto
// tem que ser quase de graça. Fora da conversa ela não existe (nem canvas, nem laço).
import React, { useEffect, useRef, useState } from 'react';
import { paintOrb, type OrbFrame } from './voice-orb-2d';

export type OrbMood = 'loading' | 'listening' | 'hearing' | 'thinking' | 'speaking' | 'tab-sound' | 'building' | 'invite';

const SIZE = 116;
const BIG = 400;            // na tela só da voz (VoiceStage)
const FRAME_MS = 1000 / 60;
const FLAT_MS = 1000 / 30;    // sem WebGL quem desenha é o processador: metade dos quadros
const CALM_MS = 1000 / 24;   // no convite ninguém está falando: anda devagar e descansa depois de um tempo
const REST_AFTER = 40;

// Um círculo verde com uma onda por dentro. Sempre verde; o que muda é a luz, o tamanho e quem mexe a onda:
// branca quando é a IA falando (white), verde-clara quando é a pessoa. Pensando, um brilho dá a volta na borda (orbit).
const LOOK: Record<OrbMood, { light: number; speed: number; orbit: number; size: number; white: number; idle: number }> = {
  loading:     { light: 0.85, speed: 1.5, orbit: 0.8, size: 0.70, white: 0.6, idle: 0.10 },
  listening:   { light: 0.92, speed: 0.8, orbit: 0,   size: 0.70, white: 0.6, idle: 0.05 },
  hearing:     { light: 1.00, speed: 1.0, orbit: 0,   size: 0.70, white: 0,   idle: 0.05 },
  thinking:    { light: 0.88, speed: 1.0, orbit: 1,   size: 0.68, white: 0.6, idle: 0.09 },
  speaking:    { light: 1.00, speed: 1.0, orbit: 0,   size: 0.71, white: 1,   idle: 0.05 },
  building:    { light: 0.45, speed: 0.3, orbit: 0,   size: 0.68, white: 0,   idle: 0.03 },
  invite:      { light: 0.95, speed: 0.8, orbit: 0,   size: 0.70, white: 0.6, idle: 0.13 },
  'tab-sound': { light: 0.45, speed: 0.3, orbit: 0,   size: 0.68, white: 0,   idle: 0.03 },
};
type Look = (typeof LOOK)[OrbMood];
const KEYS = ['light', 'speed', 'orbit', 'size', 'white', 'idle'] as const;
const BANDS = 4;   // grave, médio, médio-agudo, agudo

const VERT = 'attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,0.,1.);}';
const FRAG = `precision highp float;
varying vec2 v; uniform float t,amp,light,orbit,turn,size,white,thin,fill; uniform vec2 birth; uniform vec4 snd;
void main(){
  float r=length(v), ang=atan(v.y,v.x), e=size+.02*amp;
  float body=smoothstep(e+thin,e-thin,r), away=max(r-e,0.), k=min(r/e,1.);
  vec2 q=v/e;
  vec3 c=mix(vec3(.012,.130,.105),vec3(.030,.360,.270),.5+.5*q.y)+vec3(.05,.30,.22)*k*k*k*k+vec3(.050,.114,.086)*pow(k,5.);
  // A onda: quatro fios, o da frente mais forte, presos nas pontas do círculo.
  // Baixando (fill de 0 a 1), a onda é a superfície do que já encheu: acima dela, escuro.
  float lv=fill<0.?0.:fill*2.-1., wide=max(1.-lv*lv,.0001), top=lv, hold=pow(max(0.,1.-q.x*q.x/wide),2.2)*sqrt(wide);
  vec3 lead=mix(vec3(.55,1.,.80),vec3(1.),white);
  for(int i=0;i<4;i++){
    float j=float(i), a=hold*amp*(1.-j*.27), w=5.+j*.6, f=t*(2.6+j*.35)+j*.8;
    float y=a*(sin(q.x*w+f)*.70+sin(q.x*9.-t*3.1+j)*.34*snd.y+sin(q.x*15.+t*4.3+j*1.7)*.20*snd.z);
    float bend=a*(cos(q.x*w+f)*.70*w+cos(q.x*9.-t*3.1+j)*3.06*snd.y+cos(q.x*15.+t*4.3+j*1.7)*3.*snd.z);
    if(i==0) top+=y;
    float d=abs(q.y-lv-y)/sqrt(1.+bend*bend);
    c+=mix(lead,vec3(.35,.95,.72),j/3.)*(smoothstep(thin*3.,0.,d)*(1.-j*.24)+.16*exp(-d*16.)*(1.-j*.2));
  }
  if(fill>=0.) c*=mix(1.12,.30,smoothstep(-.012,.012,q.y-top)*step(fill,.999));
  float run=pow(.5+.5*cos(ang-turn),7.)*orbit;
  c+=vec3(.5,1.,.8)*run*pow(k,9.)*1.4;
  c*=light;
  vec3 g=vec3(.16,.74,.54)*(exp(-9.*away)*(.16+.40*amp)+exp(-13.*away)*run*.7)*light*smoothstep(1.,.74,r);
  float ring=(r-birth.x)/(.010+.05*birth.x);
  g+=vec3(.72,.99,.87)*exp(-ring*ring)*birth.y*smoothstep(1.,.85,r);
  g+=(fract(sin(dot(v,vec2(3761.,2891.)))*43758.5)-.5)*.010*smoothstep(1.,.8,r);
  vec3 col=max(mix(g,c,body),0.);
  gl_FragColor=vec4(col,max(body,min(1.,max(col.r,max(col.g,col.b)))));
}`;

function program(gl: WebGLRenderingContext): WebGLProgram | null {
  const prog = gl.createProgram();
  if (!prog) return null;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as Array<[number, string]>) {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('[VoiceOrb]', gl.getProgramInfoLog(prog)); return null; }
  return prog;
}

/** Prepara o shader e devolve a função que desenha um quadro. */
function glPainter(gl: WebGLRenderingContext, prog: WebGLProgram, px: number): (f: OrbFrame) => void {
  gl.viewport(0, 0, px, px);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const U = { t: u('t'), amp: u('amp'), light: u('light'), orbit: u('orbit'), turn: u('turn'), size: u('size'), white: u('white'), thin: u('thin'), birth: u('birth'), snd: u('snd'), fill: u('fill') };
  gl.uniform1f(U.thin, 2.2 / px);
  return (f) => {
    gl.uniform1f(U.t, f.clock); gl.uniform1f(U.amp, f.amp); gl.uniform4fv(U.snd, f.snd);
    gl.uniform1f(U.light, f.light); gl.uniform1f(U.orbit, f.orbit); gl.uniform1f(U.turn, f.turn);
    gl.uniform1f(U.size, f.size); gl.uniform1f(U.white, f.white); gl.uniform1f(U.fill, f.fill);
    gl.uniform2f(U.birth, f.birthAt, f.birthGlow);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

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
  const [flat, setFlat] = useState(false);     // sem WebGL: a mesma esfera, desenhada em 2D
  const [plain, setPlain] = useState(false);   // nem 2D: esfera parada em CSS

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const px = Math.min(big ? 480 : 999, Math.round(size * Math.min(window.devicePixelRatio || 1, 1.5)));
    let paint: (f: OrbFrame) => void;
    let gl: WebGLRenderingContext | null = null;
    if (flat) {
      const c = cv.getContext('2d');
      if (!c) { setPlain(true); return; }
      cv.width = cv.height = px;
      paint = (f) => paintOrb(c, px, f);
    } else {
      gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
      const prog = gl && program(gl);
      if (!gl || !prog) { setFlat(true); return; }
      cv.width = cv.height = px;
      paint = glPainter(gl, prog, px);
    }

    // Mexe mesmo com as animações do sistema desligadas: aqui o movimento é a informação (quem está falando),
    // cabe num círculo pequeno e só existe porque a pessoa ligou a voz.
    const first = LOOK[moodRef.current];
    const cur: Look & { lvl: number } = { ...first, lvl: 0 };
    let age = 0;   // segundos desde que apareceu
    let clock = Math.random() * 50, turn = 0, last = 0, raf = 0, busyAt = performance.now(), full = fillRef.current ?? -1;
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
      const to = LOOK[moodRef.current], k = 1 - Math.exp(-dt * 6);
      for (const key of KEYS) cur[key] += (to[key] - cur[key]) * k;
      const lv = Math.max(0, Math.min(1, levelRef.current()));
      cur.lvl += (lv - cur.lvl) * (1 - Math.exp(-dt * (lv > cur.lvl ? 16 : 7)));   // sobe rápido, desce macio
      listen(dt); age += dt;
      clock += dt * (cur.speed + 3 * Math.exp(-age * 3.2));   // corre mais ao surgir
      turn = (turn - dt * 2.4) % (Math.PI * 2);
      // Surge do nada, passa um pouco do tamanho e assenta; duas ondas claras se abrem a partir dele.
      const p = Math.min(1, age / 0.75) - 1, grow = 1 + 2.4 * p * p * p + 1.4 * p * p;
      const b = age < 0.75 ? age / 0.75 : (age - 0.42) / 0.95;
      const f = fillRef.current;
      full = f === undefined ? -1 : full < 0 ? f : full + (f - full) * (1 - Math.exp(-dt * 3));
      paint({
        clock, turn, snd, fill: full, light: cur.light, orbit: cur.orbit, white: cur.white,
        amp: cur.idle + 0.62 * Math.max(0, (cur.lvl - 0.22) / 0.78) ** 1.15, size: cur.size * Math.max(0.001, grow),
        birthAt: 0.25 + 0.72 * (1 - (1 - Math.min(1, b)) ** 2), birthGlow: Math.max(0, 1 - b) ** 1.4 * (age < 0.75 ? 0.75 : 0.45),
      });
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
