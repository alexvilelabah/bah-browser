// A mesma esfera do VoiceOrb, desenhada sem WebGL: para computador onde a placa de vídeo não está liberada
// (Linux em máquina virtual, driver antigo). Antes a esfera ficava parada, e o movimento é o que mostra quem fala.
export interface OrbFrame {
  clock: number; amp: number; light: number; orbit: number; turn: number; size: number; white: number;
  birthAt: number; birthGlow: number; snd: Float32Array; fill: number;   // fill < 0 = não está baixando
}

const POINTS = 56;
const rgba = (r: number, g: number, b: number, a: number) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${Math.max(0, Math.min(1, a)).toFixed(3)})`;

export function paintOrb(c: CanvasRenderingContext2D, px: number, f: OrbFrame): void {
  const R = px / 2, e = Math.max(1, (f.size + 0.02 * f.amp) * R), full = Math.PI * 2;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, px, px);
  c.translate(R, R);

  // Luz em volta.
  if (e < R) {
    const glow = c.createRadialGradient(0, 0, e, 0, 0, R), a = (0.16 + 0.4 * f.amp) * f.light;
    for (const [at, k] of [[0, 1], [0.25, 0.5], [0.5, 0.22], [0.75, 0.07], [1, 0]]) glow.addColorStop(at, rgba(60, 215, 160, a * k));
    c.fillStyle = glow; c.fillRect(-R, -R, px, px);
  }

  // Ondas claras de quando ela surge: ficam atrás da esfera, com a borda macia.
  if (f.birthGlow > 0.01 && f.birthAt < 1) {
    const w = (0.01 + 0.05 * f.birthAt) * R;
    for (const [k, a] of [[3.2, 0.12], [2, 0.2], [1, 0.4]]) {
      c.lineWidth = Math.max(1, w * k);
      c.strokeStyle = rgba(184, 252, 222, f.birthGlow * a * Math.min(1, (1 - f.birthAt) / 0.15));
      c.beginPath(); c.arc(0, 0, f.birthAt * R, 0, full); c.stroke();
    }
  }

  c.save();
  c.beginPath(); c.arc(0, 0, e, 0, full); c.clip();
  const body = c.createLinearGradient(0, -e, 0, e);
  body.addColorStop(0, 'rgb(8,92,69)'); body.addColorStop(1, 'rgb(3,33,27)');
  c.fillStyle = body; c.fillRect(-e, -e, e * 2, e * 2);
  c.globalCompositeOperation = 'lighter';
  const edge = c.createRadialGradient(0, 0, 0, 0, 0, e);
  for (const k of [0, 0.4, 0.6, 0.75, 0.88, 1]) edge.addColorStop(k, rgba(26, 106, 78, k ** 4.3));
  c.fillStyle = edge; c.fillRect(-e, -e, e * 2, e * 2);

  // A onda: quatro fios presos nas pontas, o da frente mais forte.
  const lv = f.fill < 0 ? 0 : f.fill * 2 - 1, wide = Math.max(1 - lv * lv, 0.0001), root = Math.sqrt(wide);
  const wave = (j: number, x: number) => {
    const a = Math.max(0, 1 - x * x / wide) ** 2.2 * root * f.amp * (1 - j * 0.27);
    return lv + a * (Math.sin(x * (5 + j * 0.6) + f.clock * (2.6 + j * 0.35) + j * 0.8) * 0.7
      + Math.sin(x * 9 - f.clock * 3.1 + j) * 0.34 * f.snd[1] + Math.sin(x * 15 + f.clock * 4.3 + j * 1.7) * 0.2 * f.snd[2]);
  };
  const trace = (j: number) => {
    for (let i = 0; i <= POINTS; i++) { const x = i / POINTS * 2 - 1; c[i ? 'lineTo' : 'moveTo'](x * e, -wave(j, x) * e); }
  };
  const lead = [140 + 115 * f.white, 255, 204 + 51 * f.white], back = [89, 242, 184];
  c.lineJoin = 'round';
  for (let j = 3; j >= 0; j--) {
    const [r, g, b] = lead.map((v, i) => v + (back[i] - v) * j / 3);
    c.beginPath(); trace(j);
    for (const [w, a] of [[e * 0.22, 0.018 * (1 - j * 0.2)], [e * 0.15, 0.022 * (1 - j * 0.2)], [e * 0.09, 0.035 * (1 - j * 0.2)], [e * 0.045, 0.06 * (1 - j * 0.2)], [Math.max(1.2, px * 0.007), 0.95 * (1 - j * 0.24)]]) {
      c.lineWidth = w; c.strokeStyle = rgba(r, g, b, a); c.stroke();
    }
  }

  // Um brilho dá a volta na borda enquanto pensa.
  if (f.orbit > 0.01) {
    const run = c.createConicGradient(-f.turn, 0, 0);
    for (let i = 0; i <= 24; i++) run.addColorStop(i / 24, rgba(128, 255, 204, (0.5 + 0.5 * Math.cos(i / 24 * full)) ** 7 * f.orbit));
    c.strokeStyle = run;
    for (const [w, a] of [[0.03, 0.3], [0.06, 0.25], [0.1, 0.2], [0.15, 0.14], [0.21, 0.09], [0.28, 0.05]]) { c.globalAlpha = a; c.lineWidth = e * w; c.beginPath(); c.arc(0, 0, e * (1 - w / 2), 0, full); c.stroke(); }
    c.globalAlpha = 1;
  }

  c.globalCompositeOperation = 'source-over';
  // Baixando: escuro acima da superfície do que já encheu.
  if (f.fill >= 0 && f.fill < 0.999) { c.beginPath(); trace(0); c.lineTo(e, -e); c.lineTo(-e, -e); c.closePath(); c.fillStyle = 'rgba(0,0,0,.68)'; c.fill(); }
  if (f.light < 0.995) { c.fillStyle = rgba(0, 0, 0, 1 - f.light); c.fillRect(-e, -e, e * 2, e * 2); }
  c.restore();
}
