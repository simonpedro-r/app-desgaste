// Encuentra la pieza en la foto y devuelve su borde. El reconocimiento lo hace MagicTouch (MediaPipe) dentro
// del teléfono: la foto no se envía a ninguna parte.
const Detector = (() => {
  const ruta = f => new URL('modelo/' + f, document.baseURI).href;
  let carga = null;
  const cargar = () => carga ||= (async () => {
    const { InteractiveSegmenter } = await import(ruta('vision_bundle.mjs'));
    return InteractiveSegmenter.createFromOptions({ wasmLoaderPath: ruta('vision_wasm_internal.js'), wasmBinaryPath: ruta('vision_wasm_internal.wasm') },
      { baseOptions: { modelAssetPath: ruta('magic_touch.tflite'), delegate: 'CPU' }, outputConfidenceMasks: true, outputCategoryMask: false });
  })().catch(e => { carga = null; throw e; });

  // Lo que hay en el punto (x, y): la mancha conectada más grande, con una nota de calidad de 0 a 1.
  function separar(modelo, c, [x, y]) {
    const W = c.width, H = c.height, r = modelo.segment(c, { keypoint: { x: x / W, y: y / H } }), conf = Float32Array.from(r.confidenceMasks[0].getAsFloat32Array()); r.close();
    const visto = new Uint8Array(W * H); let mayor = [];
    for (let i = 0; i < conf.length; i += 3) {
      if (visto[i] || conf[i] <= .5) continue;
      const l = [i]; visto[i] = 1;
      for (let h = 0; h < l.length; h++) { const q = l[h], u = q % W; for (const n of [u > 0 ? q - 1 : -1, u < W - 1 ? q + 1 : -1, q - W, q + W]) if (n >= 0 && n < conf.length && !visto[n] && conf[n] > .5) { visto[n] = 1; l.push(n); } }
      if (l.length > mayor.length) mayor = l;
    }
    const parte = mayor.length / (W * H); if (parte < .003 || parte > .75) return null;
    const mask = new Uint8Array(W * H); let firme = 0; for (const q of mayor) { mask[q] = 1; if (conf[q] > .85) firme++; }
    const borde = contorno(mask, W, H); if (borde.length < 40) return null;
    const corte = borde.filter(([a, b]) => a < 2 || b < 2 || a > W - 3 || b > H - 3).length / borde.length;
    return { mask, borde, parte, cortada: corte > .02, nota: firme / mayor.length * Math.max(0, 1 - corte * 4) };
  }
  // Borde exterior de la mancha (seguimiento de Moore).
  function contorno(mask, W, H) {
    const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x], s = mask.indexOf(1), x0 = s % W, y0 = (s - x0) / W;
    const D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], out = [[x0, y0]];
    for (let x = x0, y = y0, d = 0, primera = -1, tope = W * H; tope--;) {
      let k = 0; for (; k < 8; k++) { const e = (d + 6 + k) % 8; if (on(x + D[e][0], y + D[e][1])) { d = e; break; } }
      if (k === 8) break;
      if (x === x0 && y === y0) { if (primera < 0) primera = d; else if (d === primera) break; }
      x += D[d][0]; y += D[d][1]; out.push([x, y]);
    }
    return out;
  }
  const parecido = (a, b) => { let i = 0, u = 0; for (let k = 0; k < a.length; k += 5) { i += a[k] & b[k]; u += a[k] | b[k]; } return i / u; };

  // Lugares que más se distinguen del fondo. El fondo se aprende de las orillas de la foto.
  function lugares(c) {
    const w = 48, h = Math.max(8, Math.round(w * c.height / c.width)), m = document.createElement('canvas'); m.width = w; m.height = h;
    const g = m.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data;
    const col = Array.from({ length: w * h }, (_, i) => { const [r, v, a] = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]; return [(r + v + a) / 3, (r - v) * 1.5, (v - a) * 1.5]; });
    const orilla = col.filter((_, i) => Math.min(i % w, w - 1 - i % w, Math.floor(i / w), h - 1 - Math.floor(i / w)) < 2), d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
    let C = [0, .2, .4, .6, .8].map(t => orilla[Math.floor(t * orilla.length)]);
    for (let n = 0; n < 6; n++) { const s = C.map(() => [0, 0, 0, 0]); for (const p of orilla) { let b = 0; C.forEach((q, i) => { if (d2(p, q) < d2(p, C[b])) b = i; }); p.forEach((v, i) => { s[b][i] += v; }); s[b][3]++; } C = C.map((q, i) => s[i][3] ? s[i].slice(0, 3).map(v => v / s[i][3]) : q); }
    const dif = col.map((p, i) => Math.min(120, Math.sqrt(Math.min(...C.map(q => d2(p, q))))) * Math.exp(-(((i % w + .5) / w * 2 - 1) ** 2 + ((Math.floor(i / w) + .5) / h * 2 - 1) ** 2) * .9));
    let mapa = dif.map((_, i) => { let s = 0; const x = i % w, y = Math.floor(i / w); for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (x + a >= 0 && x + a < w && y + b >= 0 && y + b < h) s += dif[(y + b) * w + x + a]; return s / 25; });
    const out = [[c.width / 2, c.height / 2]]; // el centro va primero: ahí apunta quien saca la foto
    while (out.length < 5) { let b = 0; mapa.forEach((v, i) => { if (v > mapa[b]) b = i; }); if (mapa[b] < 6) break; const x = b % w, y = Math.floor(b / w); out.push([(x + .5) / w * c.width, (y + .5) / h * c.height]); mapa = mapa.map((v, i) => Math.hypot(i % w - x, Math.floor(i / w) - y) < 6 ? 0 : v); }
    return out;
  }

  // Busca la pieza sola, o la que está en `toque` ([x, y] en la foto). Devuelve { borde, cortada } o null.
  async function buscar(foto, toque) {
    const modelo = await cargar(), k = Math.min(1, 1024 / Math.max(foto.width, foto.height)), c = document.createElement('canvas');
    c.width = Math.round(foto.width * k); c.height = Math.round(foto.height * k); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(foto, 0, 0, c.width, c.height);
    let r = null;
    if (toque) r = separar(modelo, c, toque.map(v => v * k));
    else {
      const todas = [];
      for (const [n, p] of lugares(c).entries()) {
        await new Promise(s => setTimeout(s)); // deja que la pantalla siga viva
        const e = separar(modelo, c, p); if (!e) continue;
        const igual = todas.find(t => parecido(t.mask, e.mask) > .8);
        if (igual) { igual.votos++; if (e.nota > igual.nota) Object.assign(igual, e); } else todas.push({ ...e, votos: 1, orden: n });
        if (todas.some(t => t.votos > 1 && t.nota > .85)) break;
      }
      const total = t => t.nota * (1 + .35 * (t.votos - 1)) * (1 - .06 * t.orden) * Math.min(1, .55 + t.parte * 6);
      r = todas.sort((a, b) => total(b) - total(a))[0]; if (r && r.nota < .5) r = null;
    }
    return r && { borde: r.borde.map(([x, y]) => [(x + .5) / k, (y + .5) / k]), cortada: r.cortada };
  }
  return { cargar, buscar };
})();
