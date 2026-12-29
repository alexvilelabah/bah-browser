// O anel de luz da conversa por voz. Aqui fica a forma e o movimento; o VoiceOrb só dá o canvas e o som.
// O anel é uma fita fechada no espaço: torcida vira um "8", solta vira um círculo. Cada fita é uma fila de
// risquinhos com brilho em volta, desenhados pelo mais claro (MAX): cruzar ou encostar nunca estoura nem emenda.

export type OrbMood = 'loading' | 'listening' | 'hearing' | 'thinking' | 'speaking' | 'tab-sound' | 'building' | 'invite';

/** twist: quanto a fita está torcida; spin: giro por segundo (0 = volta a ficar de frente); discs: a voz da pessoa entra no anel. */
interface Look { light: number; size: number; thick: number; twist: number; spin: number; discs: boolean; sway: number }
const LOOK: Record<OrbMood, Look> = {
  loading:     { light: 0.95, size: 0.54, thick: 0.044, twist: 1.7, spin: 1.6, discs: false, sway: 0 },
  listening:   { light: 0.98, size: 0.54, thick: 0.076, twist: 0,   spin: 0,   discs: false, sway: 1 },
  hearing:     { light: 1.00, size: 0.52, thick: 0.062, twist: 0,   spin: 0,   discs: true, sway: 0.4 },
  thinking:    { light: 1.00, size: 0.60, thick: 0.048, twist: 1.6, spin: 2.1, discs: false, sway: 0 },
  speaking:    { light: 1.00, size: 0.57, thick: 0.084, twist: 0,   spin: 0,   discs: false, sway: 0.4 },
  invite:      { light: 0.98, size: 0.56, thick: 0.074, twist: 0,   spin: 0,   discs: false, sway: 1.5 },
  building:    { light: 0.42, size: 0.52, thick: 0.040, twist: 0,   spin: 0,   discs: false, sway: 0.6 },
  'tab-sound': { light: 0.42, size: 0.52, thick: 0.040, twist: 0,   spin: 0,   discs: false, sway: 0.6 },
};
const KEYS = ['light', 'size', 'thick', 'twist', 'sway'] as const;

/** Uma fita, já com a forma deste quadro. */
export interface Loop {
  y: number; r: number; thick: number; twist: number; roll: number; lean: number;
  light: number; tint: number; glow: number; wob: number; seed: number; steps: number; fill: number;   // fill < 0 = anel inteiro
}

export const FLOATS = 9;            // x0 y0 w0 x1 y1 w1 luz cor alcance
const MAIN = 84, THIN = 44, DISCS = 9;
export const MAX_SEGMENTS = MAIN + THIN * DISCS;
const TAU = Math.PI * 2;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const soft = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/** Guarda o movimento de um quadro para o outro e devolve as fitas a desenhar. */
export class RingMotion {
  private cur: Look;
  private clock = Math.random() * 50;
  private age = 0; private roll = 0; private lvl = 0; private emit = 0; private count = 0;
  private full: number;
  private discs: Array<{ p: number; force: number; seed: number }> = [];
  constructor(mood: OrbMood, fill?: number) { this.cur = { ...LOOK[mood] }; this.full = fill ?? -1; }

  step(dt: number, mood: OrbMood, level: number, fill?: number): Loop[] {
    const to = LOOK[mood], c = this.cur, k = 1 - Math.exp(-dt * 5.5);
    for (const key of KEYS) c[key] += (to[key] - c[key]) * k;
    this.age += dt; this.clock += dt;
    const lv = Math.max(0, Math.min(1, level));
    this.lvl += (lv - this.lvl) * (1 - Math.exp(-dt * (lv > this.lvl ? 18 : 7)));   // sobe rápido, desce macio
    const amp = Math.max(0, (this.lvl - 0.22) / 0.78) ** 1.1;
    // Parou de pensar: a fita termina a volta e fica de frente, sem pular.
    if (to.spin) this.roll += dt * to.spin;
    else { const flat = Math.ceil(this.roll / Math.PI - 0.15) * Math.PI; this.roll += (flat - this.roll) * (1 - Math.exp(-dt * 4.5)); if (Math.abs(flat - this.roll) < 0.002) this.roll = 0; }
    this.full = fill === undefined ? -1 : this.full < 0 ? fill : this.full + (fill - this.full) * (1 - Math.exp(-dt * 3));

    // Nasce como um "8" fininho que se desenrola, passa um pouco do tamanho e assenta.
    const b = Math.min(1, this.age / 1.15), un = 1 - soft(0.18, 1, b), q = b - 1;
    const grow = Math.max(0.02, 1 + 2.1 * q * q * q + 1.1 * q * q);
    const breath = Math.sin(this.clock * 1.5) * c.sway;
    const R = c.size * grow * (1 + 0.012 * breath + 0.05 * amp);
    const lean = -0.42 * un - 0.30 * Math.min(1, c.twist / 1.5) + 0.05 * Math.sin(this.clock * 0.6);
    const loops: Loop[] = [{
      y: 0, r: R, thick: c.thick * mix(0.28, 1, soft(0, 1, b)) * (1 + 0.28 * amp), twist: c.twist + 3.3 * un,
      roll: this.roll + 1.5 * un + 0.30 * c.sway * Math.sin(this.clock * 0.8), lean,
      light: c.light, tint: 0, glow: 0.20 + 0.03 * breath + 0.10 * amp, wob: to.discs ? amp * 0.35 : amp, seed: 0, steps: MAIN, fill: this.full,
    }];

    // A voz da pessoa entra no anel: discos finos que sobem até ele e se abrem ao chegar.
    this.emit -= dt;
    if (to.discs && amp > 0.06 && this.emit <= 0 && this.discs.length < DISCS) {
      this.discs.push({ p: 0, force: Math.min(1, 0.35 + amp), seed: ++this.count * 1.7 });
      this.emit = 0.13;
    }
    for (const d of this.discs) d.p += dt / 0.95;
    this.discs = this.discs.filter(d => d.p < 1);
    for (const { p, force, seed } of this.discs) {
      const open = soft(0.55, 1, p);
      loops.push({
        y: mix(-0.90, 0, soft(0, 1, p * 0.5 + 0.5) * 2 - 1), r: R * mix(0.30, 0.98, p ** 0.8), thick: mix(0.010, 0.022, p), twist: 0, roll: mix(1.28, 0, open), lean: 0,
        light: Math.min(1, force * 1.25) * soft(0, 0.18, p) * mix(1, 0.6, open), tint: mix(0.7, 0.1, p), glow: 0.07, wob: 0.25 * force, seed, steps: THIN, fill: -1,
      });
    }
    for (const l of loops) l.seed += this.clock;
    return loops;
  }
}

/** Escreve os risquinhos de uma fita em `out` a partir de `at`; devolve onde parou. */
export function segments(l: Loop, snd: ArrayLike<number>, out: Float32Array, at: number): number {
  const c = l.seed, low = 0.45 + snd[0], mid = 0.3 + snd[1], high = 0.15 + snd[2];
  const cl = Math.cos(l.lean), sl = Math.sin(l.lean), low8 = mix(1, 0.62, Math.min(1, l.twist / 1.5));   // torcida, a fita deita
  const point = (i: number): [number, number, number] => {
    const a = Math.PI / 2 - TAU * i / l.steps, x = Math.cos(a), s = Math.sin(a), turn = l.roll + l.twist * x;
    const z = s * Math.sin(turn), near = 1 / (1 - 0.28 * z);
    const bend = 1 + l.wob * (0.050 * low * Math.sin(2 * a + c * 2.3) + 0.045 * mid * Math.sin(3 * a - c * 3.1) + 0.030 * high * Math.sin(5 * a + c * 4.6));
    const px = x * l.r * bend * near, py = s * Math.cos(turn) * l.r * bend * near * low8;
    const w = l.thick * near * (1 + l.wob * (0.22 * low * Math.sin(2 * a - c * 3.7) + 0.26 * mid * Math.sin(4 * a + c * 4.9) + 0.22 * high * Math.sin(7 * a - c * 6.1)));
    return [px * cl - py * sl, l.y + px * sl + py * cl, Math.max(w, l.thick * 0.3)];
  };
  let [x0, y0, w0] = point(0);
  for (let i = 1; i <= l.steps; i++) {
    const [x1, y1, w1] = point(i % l.steps);
    const lit = l.fill < 0 ? 1 : mix(0.16, 1, soft(0, 1.5 / l.steps, l.fill - (i - 1) / l.steps));   // baixando: aceso até onde já chegou
    out.set([x0, y0, w0, x1, y1, w1, l.light * lit, l.tint, l.glow * mix(0.6, 1, lit)], at); at += FLOATS;
    x0 = x1; y0 = y1; w0 = w1;
  }
  return at;
}

const VERT = `#version 300 es
in vec2 corner; in vec3 a; in vec3 b; in vec3 look; uniform float thin;
out vec2 v; flat out vec3 A; flat out vec3 B; flat out vec3 L;
void main(){
  vec2 d=b.xy-a.xy; float n=length(d); vec2 u=n>1e-5?d/n:vec2(1.,0.), s=vec2(-u.y,u.x);
  float pad=max(a.z,b.z)+look.z+thin*2.;
  v=mix(a.xy,b.xy,corner.x*.5+.5)+u*corner.x*pad+s*corner.y*pad;
  A=a; B=b; L=look; gl_Position=vec4(v,0.,1.);
}`;
// Miolo branco; em volta, uma névoa curta que começa clara e esverdeia até sumir no alcance.
const FRAG = `#version 300 es
precision highp float; in vec2 v; flat in vec3 A; flat in vec3 B; flat in vec3 L; uniform float thin; out vec4 o;
void main(){
  vec2 d=B.xy-A.xy, p=v-A.xy; float h=clamp(dot(p,d)/max(dot(d,d),1e-8),0.,1.);
  float r=length(p-d*h)-mix(A.z,B.z,h), core=smoothstep(thin,-thin,r), away=max(r,0.), end=max(0.,1.-away/L.z); end*=end;
  vec3 green=vec3(.20,.86,.60), white=mix(vec3(1.,.992,.965),vec3(.62,1.,.84),L.y);
  float n=exp(-away*50.), f=exp(-away*15.);
  vec3 c=mix(mix(green,white,.80)*n*.62+green*f*.22,white,core)*L.x; c*=mix(end,1.,core);
  c*=smoothstep(1.,.86,length(v));
  o=vec4(c,max(c.r,max(c.g,c.b)));
}`;

export type RingPainter = (loops: Loop[], snd: ArrayLike<number>) => void;

/** Prepara a placa de vídeo e devolve a função que desenha um quadro; null se não der. */
export function glRing(gl: WebGL2RenderingContext, px: number): RingPainter | null {
  const prog = gl.createProgram();
  if (!prog) return null;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as Array<[number, string]>) {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('[VoiceOrb]', gl.getProgramInfoLog(prog)); return null; }
  gl.viewport(0, 0, px, px); gl.useProgram(prog);
  gl.uniform1f(gl.getUniformLocation(prog, 'thin'), 1.6 / px);
  const attr = (name: string, size: number, stride: number, from: number, each: number) => {
    const loc = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, from * 4); gl.vertexAttribDivisor(loc, each);
  };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  attr('corner', 2, 2, 0, 0);
  const data = new Float32Array(MAX_SEGMENTS * FLOATS);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  attr('a', 3, FLOATS, 0, 1); attr('b', 3, FLOATS, 3, 1); attr('look', 3, FLOATS, 6, 1);
  gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); gl.clearColor(0, 0, 0, 0);
  return (loops, snd) => {
    let at = 0;
    for (const l of loops) at = segments(l, snd, data, at);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, at);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, at / FLOATS);
  };
}

/** O mesmo anel sem WebGL (Linux em máquina virtual, driver antigo): a mesma forma, com o brilho feito pela sombra do canvas. */
export function flatRing(c: CanvasRenderingContext2D, px: number): RingPainter {
  const data = new Float32Array(MAX_SEGMENTS * FLOATS), R = px / 2;
  const rgba = (r: number, g: number, b: number, a: number) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
  return (loops, snd) => {
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, px, px); c.setTransform(R, 0, 0, -R, R, R);
    c.lineCap = c.lineJoin = 'round'; c.globalCompositeOperation = 'lighten';
    for (const l of [...loops].reverse()) {
      const end = segments(l, snd, data, 0), main = l.steps === MAIN;
      const [r, g, b] = [mix(255, 158, l.tint), 255, mix(246, 214, l.tint)];
      // Fios finos e o brilho: um traço só, da parte acesa, com a luz feita pela sombra do canvas.
      c.beginPath();
      for (let i = 0; i < end; i += FLOATS) if (data[i + 6] > l.light * 0.5) { if (!i) c.moveTo(data[0], data[1]); c.lineTo(data[i + 3], data[i + 4]); }
      if (l.fill < 0) c.closePath();
      c.lineWidth = l.thick * 2; c.globalAlpha = Math.min(1, l.light); c.strokeStyle = rgba(r, g, b, 1);
      for (const [blur, a] of (main ? [[0.16, 0.35], [0.05, 0.9]] : [[0.04, 0.7]])) { c.shadowColor = rgba(60, 220, 155, a); c.shadowBlur = blur * R; c.stroke(); }
      c.shadowBlur = 0; c.shadowColor = 'transparent'; c.globalAlpha = 1;
      if (!main) continue;
      // O miolo do anel muda de grossura: um traço por pedaço, opaco para as emendas não aparecerem.
      for (let i = 0; i < end; i += FLOATS) {
        const k = data[i + 6];
        c.beginPath(); c.moveTo(data[i], data[i + 1]); c.lineTo(data[i + 3], data[i + 4]);
        c.lineWidth = data[i + 2] + data[i + 5]; c.strokeStyle = rgba(r * k, g * k, b * k, 1); c.stroke();
      }
    }
  };
}
