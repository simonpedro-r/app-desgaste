// Foto de ejemplo simulada: un diente de balde gastado y una hoja A4, vistos en perspectiva.
// Medidas reales de la escena: largo 248 mm, altura de punta 62 mm.
// Con `o` dibuja otras escenas: piezas ({ x, y, nueva }), hoja (esquina en mm, o null) y `vista`, las esquinas de la perspectiva.
function demoPhoto(o = {}) {
  const { piezas = [{ x: 330, y: 205 }], hoja = [150, 330], vista = [[-40, -110], [1690, -30], [1840, 1190], [-300, 1240]], semilla = 5 } = o;
  const W = 1600, H = 1100, S = 2, FW = 1800, FH = 1240;
  const flat = document.createElement('canvas'); flat.width = FW; flat.height = FH;
  const c = flat.getContext('2d', { willReadFrequently: true });
  let seed = semilla; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  c.fillStyle = '#8b8478'; c.fillRect(0, 0, FW, FH);
  for (let i = 0; i < 16000; i++) { const g = 95 + r() * 80; c.fillStyle = `rgba(${g + 8},${g},${g - 12},.35)`; const s = 1 + r() * 7; c.fillRect(r() * FW, r() * FH, s, s * (.5 + r())); }
  for (let i = 0; i < 50; i++) { c.fillStyle = `rgba(50,42,34,${.04 + r() * .06})`; c.beginPath(); c.ellipse(r() * FW, r() * FH, 40 + r() * 160, 20 + r() * 80, r() * 3, 0, 7); c.fill(); }
  // hoja A4 horizontal, esquina en (150,330) mm
  if (hoja) { c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 12; c.shadowOffsetX = 6; c.shadowOffsetY = 7;
  c.fillStyle = '#f1f0ea'; c.fillRect(hoja[0] * S, hoja[1] * S, 297 * S, 210 * S); c.restore(); }
  // diente: cara trasera x=330, punta x=578 mm, eje y=205
  for (const { x: X, y: Y, nueva } of piezas) {
  const tooth = () => {
    c.beginPath(); c.moveTo(X * S, (Y - 72) * S); c.lineTo((X + 95) * S, (Y - 74) * S);
    if (nueva) { // 320 mm de largo, con la misma base
      c.quadraticCurveTo((X + 215) * S, (Y - 62) * S, (X + 308) * S, (Y - 24) * S); c.quadraticCurveTo((X + 320) * S, (Y - 18) * S, (X + 320) * S, Y * S);
      c.quadraticCurveTo((X + 320) * S, (Y + 18) * S, (X + 308) * S, (Y + 24) * S); c.quadraticCurveTo((X + 215) * S, (Y + 60) * S, (X + 95) * S, (Y + 72) * S);
      c.lineTo(X * S, (Y + 70) * S); return c.closePath();
    }
    c.quadraticCurveTo((X + 170) * S, (Y - 60) * S, (X + 236) * S, (Y - 31) * S);
    c.quadraticCurveTo((X + 248) * S, (Y - 24) * S, (X + 248) * S, Y * S);
    c.quadraticCurveTo((X + 248) * S, (Y + 26) * S, (X + 236) * S, (Y + 31) * S);
    c.quadraticCurveTo((X + 170) * S, (Y + 56) * S, (X + 95) * S, (Y + 72) * S); c.lineTo(X * S, (Y + 70) * S); c.closePath();
  };
  c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 26; c.shadowOffsetX = 12; c.shadowOffsetY = 18; tooth(); c.fillStyle = '#4b3a30'; c.fill(); c.restore();
  c.save(); tooth(); c.clip();
  let g = c.createLinearGradient(0, (Y - 75) * S, 0, (Y + 75) * S); (nueva ? ['#5a6068', '#3d434b', '#22262c'] : ['#7b5f4c', '#5d463a', '#33271f']).forEach((q, i) => g.addColorStop([0, .45, 1][i], q)); c.fillStyle = g; c.fillRect(0, 0, FW, FH);
  if (!nueva) {
  g = c.createLinearGradient((X + 110) * S, 0, (X + 248) * S, 0); g.addColorStop(0, 'rgba(176,178,180,0)'); g.addColorStop(1, 'rgba(176,178,180,.85)'); c.fillStyle = g; c.fillRect(0, 0, FW, FH);
  for (let i = 0; i < 320; i++) { const x = (X + 90 + r() * 165) * S, y = (Y - 75 + r() * 150) * S; c.strokeStyle = r() > .5 ? 'rgba(235,235,235,.22)' : 'rgba(20,16,14,.25)'; c.lineWidth = 1 + r() * 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 20 - r() * 70, y + (r() - .5) * 12); c.stroke(); }
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${130 + r() * 50},${70 + r() * 30},40,.25)`; const s = 2 + r() * 6; c.fillRect((X + r() * 130) * S, (Y - 75 + r() * 150) * S, s, s); }
  }
  c.restore();
  c.fillStyle = '#1c1613'; c.beginPath(); c.ellipse((X + 52) * S, Y * S, 38, 38, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(200,180,160,.5)'; c.lineWidth = 4; c.beginPath(); c.arc((X + 52) * S, Y * S, 38, .4, 2.6); c.stroke();
  }
  // perspectiva
  const to = Geo.homography([[0, 0], [FW, 0], [FW, FH], [0, FH]], vista);
  const inv = Geo.homography([[0, 0], [W, 0], [W, H], [0, H]], [[0, 0], [W, 0], [W, H], [0, H]].map(p => invPoint(to, p)));
  const src = c.getImageData(0, 0, FW, FH).data, out = document.createElement('canvas'); out.width = W; out.height = H;
  const g2 = out.getContext('2d'), im = g2.createImageData(W, H), d = im.data;
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
    const w = inv[6] * (x + .5) + inv[7] * (y + .5) + 1, u = (inv[0] * (x + .5) + inv[1] * (y + .5) + inv[2]) / w - .5, v = (inv[3] * (x + .5) + inv[4] * (y + .5) + inv[5]) / w - .5;
    const a = Math.max(0, Math.min(FW - 2, u | 0)), b = Math.max(0, Math.min(FH - 2, v | 0)), fx = Math.max(0, Math.min(1, u - a)), fy = Math.max(0, Math.min(1, v - b)), k = (b * FW + a) * 4, m = k + FW * 4;
    const vig = 1.04 - .22 * (((x / W - .45) ** 2) + ((y / H - .45) ** 2)) * 2;
    for (let q = 0; q < 3; q++) d[i + q] = ((src[k + q] * (1 - fx) + src[k + 4 + q] * fx) * (1 - fy) + (src[m + q] * (1 - fx) + src[m + 4 + q] * fx) * fy) * vig;
    d[i + 3] = 255;
  }
  g2.putImageData(im, 0, 0);
  const P = (x, y) => Geo.apply(to, [x * S, y * S]).map(v => Math.round(v * 2) / 2);
  return {
    canvas: out, P,
    ref: [P(150, 330), P(447, 330), P(447, 540), P(150, 540)],
    largo: [P(330, 205), P(578, 205)], punta: [P(566, 174), P(566, 236)],
    seedSheet: P(300, 430), seedPiece: P(400, 240)
  };
}
// Contorno exacto del diente nuevo del ejemplo, en mm.
function demoNueva() {
  const q = (a, c, b) => Array.from({ length: 16 }, (_, i) => { const t = i / 16, u = 1 - t; return [0, 1].map(k => u * u * a[k] + 2 * u * t * c[k] + t * t * b[k]); });
  return [[0, -72], ...q([95, -74], [215, -62], [308, -24]), ...q([308, -24], [320, -18], [320, 0]), ...q([320, 0], [320, 18], [308, 24]), ...q([308, 24], [215, 60], [95, 72]), [95, 72], [0, 70]];
}
function invPoint(H, [u, v]) {
  const a = H[0] - u * H[6], b = H[1] - u * H[7], c = H[3] - v * H[6], d = H[4] - v * H[7], e = u - H[2], f = v - H[5], D = a * d - b * c;
  return [(e * d - b * f) / D, (a * f - e * c) / D];
}
