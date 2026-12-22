// Detección automática: encuentra la hoja, separa la pieza del fondo y propone los dos extremos de la medida.
// La hoja se busca por color y forma. La pieza la separa MagicTouch (MediaPipe), que corre en el equipo: la foto no se envía.
// Sin los archivos de modelo/ todo lo demás sigue funcionando y los extremos se marcan a mano.
const Detector = (() => {
  const { dist, apply } = Geo;

  // Qué medida se puede sacar de la silueta. Las piezas que no están aquí se miden desde un punto interior
  // (perno, pasador, fondo de ranura) o a una altura fija, y eso no se ve en el contorno.
  const MODO = { punta: 'largo', adaptador: 'largo', otra: 'largo', labio: 'min', buje: 'min', barra: 'min', broca: 'max', polin: 'max' };

  // ---------- hoja ----------
  // Error de proporción de un rectángulo w x h visto en perspectiva, para focales de cámara habituales.
  function rectError(q, w, h, W, H) {
    const M = Geo.homography([[0, 0], [w, 0], [w, h], [0, h]], q);
    if (!M) return Infinity;
    let best = Infinity;
    for (const f of [.7, .85, 1.1, 1.6, 2.6]) {
      const F = f * Math.max(W, H), col = i => [(M[i] - W / 2 * M[6 + i]) / F, (M[3 + i] - H / 2 * M[6 + i]) / F, M[6 + i]];
      const a = col(0), b = col(1), na = Math.hypot(...a), nb = Math.hypot(...b);
      const e = Math.abs(Math.log(na / nb)) + Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (na * nb);
      if (e < best) best = e;
    }
    return best;
  }
  // Busca una hoja clara sin que la persona la toque. Devuelve { pts, swap } o null.
  function findSheet(img, w, h) {
    const { data, width: W, height: H } = img, long = Math.max(w, h), short = Math.min(w, h), N = 14, seeds = [], found = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const x = Math.round((c + .5) * W / N), y = Math.round((r + .5) * H / N), i = (y * W + x) * 4, hi = Math.max(data[i], data[i + 1], data[i + 2]), lo = Math.min(data[i], data[i + 1], data[i + 2]);
      if (lo > 105 && hi - lo < 60) seeds.push([x, y, lo]);
    }
    seeds.sort((a, b) => b[2] - a[2]);
    for (const [x, y] of seeds.slice(0, 40)) {
      if (found.some(f => inside(f.pts, [x, y]))) continue;
      const q = Geo.findSheet(img, x, y, 42);
      if (!q) continue;
      const m = Math.max(W, H) * .004;
      if (q.some(p => p[0] < m || p[1] < m || p[0] > W - m || p[1] > H - m)) continue;
      const share = Geo.area(q) / (W * H);
      if (share < .008 || share > .6) continue;
      const A = rectError(q, long, short, W, H), B = rectError(q, short, long, W, H), e = Math.min(A, B);
      if (e > .16) continue;
      const seemsLong = dist(q[0], q[1]) + dist(q[2], q[3]) >= dist(q[1], q[2]) + dist(q[3], q[0]);
      found.push({ pts: q, swap: e < .08 && Math.max(A, B) > 3 * e && seemsLong !== (A < B), score: Math.sqrt(share) * (1 - e * 3) * lightness(img, q) });
    }
    return found.sort((a, b) => b.score - a.score)[0] ?? null;
  }
  function lightness({ data, width: W }, q) {
    const x = Math.round(q.reduce((s, p) => s + p[0], 0) / 4), y = Math.round(q.reduce((s, p) => s + p[1], 0) / 4), i = (y * W + x) * 4;
    return (data[i] + data[i + 1] + data[i + 2]) / 765;
  }
  function inside(q, p) {
    let c = false;
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > p[1]) !== (q[j][1] > p[1]) && p[0] < (q[j][0] - q[i][0]) * (p[1] - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c;
    return c;
  }

  // ---------- dónde puede estar la pieza ----------
  // Puntos que más se diferencian del fondo; el fondo se aprende del borde de la foto.
  function seeds({ data, width: W, height: H }, sheet, max = 5) {
    const k = Math.max(W, H) / 96, w = Math.floor(W / k), h = Math.floor(H / k), col = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let n = 0; const o = (y * w + x) * 3, x1 = Math.floor((x + 1) * k), y1 = Math.floor((y + 1) * k), st = Math.max(1, Math.floor(k / 4));
      for (let v = Math.floor(y * k); v < y1; v += st) for (let u = Math.floor(x * k); u < x1; u += st) { const i = (v * W + u) * 4; col[o] += data[i]; col[o + 1] += data[i + 1]; col[o + 2] += data[i + 2]; n++; }
      const r = col[o] / n, g = col[o + 1] / n, b = col[o + 2] / n; col[o] = (r + g + b) / 3; col[o + 1] = (r - g) * 1.5; col[o + 2] = (g - b) * 1.5; // luz y dos ejes de color
    }
    const cell = p => [Math.min(w - 1, Math.max(0, Math.floor(p[0] / k))), Math.min(h - 1, Math.max(0, Math.floor(p[1] / k)))];
    const big = sheet && (c => sheet.map(p => [c[0] + (p[0] - c[0]) * 1.12, c[1] + (p[1] - c[1]) * 1.12]))([0, 1].map(i => sheet.reduce((s, p) => s + p[i], 0) / 4));
    const onSheet = (x, y) => big && inside(big, [(x + .5) * k, (y + .5) * k]), edge = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.min(x, y, w - 1 - x, h - 1 - y) < 3 && !onSheet(x, y)) edge.push((y * w + x) * 3);
    if (!edge.length) return [];
    let C = [0, .2, .4, .6, .8].map(t => [...col.slice(edge[Math.floor(t * edge.length)], edge[Math.floor(t * edge.length)] + 3)]);
    const d2 = (o, c) => (col[o] - c[0]) ** 2 + (col[o + 1] - c[1]) ** 2 + (col[o + 2] - c[2]) ** 2;
    for (let it = 0; it < 6; it++) {
      const s = C.map(() => [0, 0, 0, 0]);
      for (const o of edge) { let b = 0; C.forEach((c, i) => { if (d2(o, c) < d2(o, C[b])) b = i; }); for (let i = 0; i < 3; i++) s[b][i] += col[o + i]; s[b][3]++; }
      C = C.map((c, i) => s[i][3] ? s[i].slice(0, 3).map(v => v / s[i][3]) : c);
    }
    let map = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (onSheet(x, y)) continue;
      const u = (x + .5) / w * 2 - 1, v = (y + .5) / h * 2 - 1;
      map[y * w + x] = Math.min(120, Math.sqrt(Math.min(...C.map(c => d2((y * w + x) * 3, c))))) * Math.exp(-(u * u + v * v) * .7);
    }
    for (let pass = 0; pass < 2; pass++) { // suavizado: prefiere manchas grandes a puntos sueltos
      const out = new Float32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { n++; if (x + a >= 0 && x + a < w && y + b >= 0 && y + b < h) s += map[(y + b) * w + x + a]; } out[y * w + x] = onSheet(x, y) ? 0 : s / n; }
      map = out;
    }
    const list = [], R = 11, c = cell([W / 2, H / 2]);
    const take = (x, y) => { list.push([(x + .5) * k, (y + .5) * k]); for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) if (a * a + b * b <= R * R && x + a >= 0 && x + a < w && y + b >= 0 && y + b < h) map[(y + b) * w + x + a] = 0; };
    while (list.length < max - 1) { let b = 0; for (let i = 1; i < map.length; i++) if (map[i] > map[b]) b = i; if (map[b] < 6) break; take(b % w, Math.floor(b / w)); }
    if (!onSheet(...c)) list.push([W / 2, H / 2]);
    return list;
  }

  // ---------- modelo ----------
  let loading = null;
  const base = () => new URL('modelo/', document.baseURI).href;
  function load() {
    return loading ||= (async () => {
      const { InteractiveSegmenter } = await import(base() + 'vision_bundle.mjs');
      return InteractiveSegmenter.createFromOptions({ wasmLoaderPath: base() + 'vision_wasm_internal.js', wasmBinaryPath: base() + 'vision_wasm_internal.wasm' },
        { baseOptions: { modelAssetPath: base() + 'magic_touch.tflite', delegate: 'CPU' }, outputConfidenceMasks: true, outputCategoryMask: false });
    })().catch(e => { loading = null; throw e; });
  }
  // Separa lo que hay en el punto p. Devuelve la región conectada, su borde y una nota de calidad de 0 a 1.
  // Con `own` se queda con la región que contiene el punto, no con la más grande: hace falta cuando hay dos piezas iguales.
  function segment(model, canvas, p, sheet, own = false) {
    const W = canvas.width, H = canvas.height;
    const res = model.segment(canvas, { keypoint: { x: p[0] / W, y: p[1] / H } }), conf = Float32Array.from(res.confidenceMasks[0].getAsFloat32Array());
    res.close();
    const on = new Uint8Array(W * H), lab = new Uint8Array(W * H), st = []; let best = null;
    for (let i = 0; i < conf.length; i++) on[i] = conf[i] > .5 ? 1 : 0;
    for (let s = 0; s < on.length; s += 3) { // la región más grande
      if (!on[s] || lab[s]) continue;
      const list = [s]; lab[s] = 1; st.push(s);
      while (st.length) { const q = st.pop(), x = q % W; for (const n of [x > 0 ? q - 1 : -1, x < W - 1 ? q + 1 : -1, q - W, q + W]) if (n >= 0 && n < on.length && on[n] && !lab[n]) { lab[n] = 1; st.push(n); list.push(n); } }
      if (!best || list.length > best.length) best = list;
    }
    if (own) {
      const i = Math.min(H - 1, Math.max(0, Math.round(p[1]))) * W + Math.min(W - 1, Math.max(0, Math.round(p[0])));
      if (best && !best.includes(i)) {
        if (!on[i]) return null;
        const seen = new Uint8Array(W * H); best = [i]; seen[i] = 1;
        for (let h = 0; h < best.length; h++) { const q = best[h], x = q % W; for (const n of [x > 0 ? q - 1 : -1, x < W - 1 ? q + 1 : -1, q - W, q + W]) if (n >= 0 && n < on.length && on[n] && !seen[n]) { seen[n] = 1; best.push(n); } }
      }
    }
    if (!best) return null;
    const mask = new Uint8Array(W * H); let sure = 0, over = 0;
    for (const q of best) { mask[q] = 1; if (conf[q] > .85) sure++; if (sheet && q % 5 === 0 && inside(sheet, [q % W, Math.floor(q / W)])) over += 5; }
    const share = best.length / (W * H), edge = Geo.outline({ mask, W, H }), cut = edge.filter(([x, y]) => x < 2 || y < 2 || x > W - 3 || y > H - 3).length / edge.length;
    if (share < .003 || share > .6 || over / best.length > .1 || edge.length < 40) return null;
    return { mask, W, H, count: best.length, edge, cut, share, q: sure / best.length * Math.max(0, 1 - cut * 4) };
  }
  const iou = (a, b) => { let i = 0, u = 0; for (let k = 0; k < a.mask.length; k += 3) { i += a.mask[k] & b.mask[k]; u += a.mask[k] | b.mask[k]; } return u ? i / u : 0; };
  const rest = () => new Promise(r => setTimeout(r)); // deja respirar a la pantalla entre pasadas
  // Prueba varios puntos y se queda con la región que mejor se sostiene.
  async function findPiece(canvas, img, sheet, stop = () => false) {
    const model = await load(), all = [];
    for (const [n, p] of seeds(img, sheet).entries()) {
      await rest(); if (stop()) return null;
      const r = segment(model, canvas, p, sheet);
      if (!r) continue;
      const same = all.find(a => iou(a, r) > .8);
      if (same) { same.votes++; if (r.q > same.q) Object.assign(same, r); } else all.push({ ...r, votes: 1, rank: n });
      if (all.some(a => a.votes > 1 && a.q > .85)) break;
    }
    for (const a of all) a.score = a.q * (1 + .35 * (a.votes - 1)) * (1 - .08 * a.rank) * Math.min(1, .55 + a.share * 6);
    const b = all.sort((x, y) => y.score - x.score)[0];
    return b && b.q > .55 ? b : null;
  }
  // Dos piezas separadas en la misma foto. Devuelve las que encuentre, primero la de silueta más grande.
  async function findPair(canvas, img, sheet, stop = () => false) {
    const model = await load(), all = [];
    for (const p of seeds(img, sheet, 9)) {
      await rest(); if (stop()) return [];
      const r = segment(model, canvas, p, sheet, true);
      if (!r || r.q < .5) continue;
      const same = all.find(a => iou(a, r) > .8);
      if (same) { same.votes++; if (r.q > same.q) Object.assign(same, r); } else all.push({ ...r, votes: 1 });
    }
    const hits = (a, b) => { let n = 0; for (let i = 0; i < a.mask.length; i += 3) n += a.mask[i] & b.mask[i]; return n * 3 / Math.min(a.count, b.count); };
    for (const a of all) a.score = a.q * (1 + .2 * (a.votes - 1)) * Math.min(1, .5 + a.share * 8);
    let best = null;
    for (const a of all) for (const b of all) if (a.count > b.count && hits(a, b) < .1) { // dos piezas del mismo tipo tienen tamaños parecidos
      const s = (a.score + b.score) * Math.min(1, .4 + b.count / a.count); if (!best || s > best.s) best = { s, r: [a, b] };
    }
    return best ? best.r : all.sort((a, b) => b.score - a.score).slice(0, 1);
  }
  async function pieceAt(canvas, p, sheet, own) { const r = segment(await load(), canvas, p, sheet, own); return r && r.q > .3 ? r : null; }

  // ---------- extremos ----------
  // Trabaja en el plano de la hoja (mm), así la inclinación de la foto no tuerce el eje. `k` es la escala
  // de la imagen reducida respecto de la foto; devuelve 2 puntos en coordenadas de la foto.
  // Con `eje` (dirección en ese plano) no calcula el eje de la silueta: sirve para medir la usada en el mismo sentido que la nueva.
  function ends(region, modo, H, k = 1, eje = null) {
    const { mask, W, edge } = region, T = p => H ? apply(H, p) : p, pts = [];
    for (let i = 0, step = Math.max(1, Math.floor(region.count / 6000)), n = 0; i < mask.length; i++) if (mask[i] && n++ % step === 0) pts.push(T([(i % W + .5) / k, (Math.floor(i / W) + .5) / k]));
    // cada píxel pesa lo que ocupa en el plano; con poca inclinación la diferencia es menor
    const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    let a = 0, b = 0, c = 0; for (const p of pts) { const x = p[0] - mx, y = p[1] - my; a += x * x; b += x * y; c += y * y; }
    const t = eje ? Math.atan2(eje[1], eje[0]) : Math.atan2(2 * b, a - c) / 2, ux = Math.cos(t), uy = Math.sin(t);
    const E = edge.map(p => { const q = [(p[0] + .5) / k, (p[1] + .5) / k], m = T(q), x = m[0] - mx, y = m[1] - my; return { p: q, s: x * ux + y * uy, t: y * ux - x * uy }; });
    const lo = (k, l) => l.reduce((m, e) => Math.min(m, e[k]), Infinity), hi = (k, l) => l.reduce((m, e) => Math.max(m, e[k]), -Infinity);
    const s0 = lo('s', E), s1 = hi('s', E), L = s1 - s0, near = (l, s, v) => l.reduce((m, e) => Math.abs(e.s - s) + Math.abs(e.t - v) < Math.abs(m.s - s) + Math.abs(m.t - v) ? e : m).p;
    if (!(L > 0)) return null;
    if (modo === 'min') {
      const N = 60, bins = Array.from({ length: N }, () => [Infinity, -Infinity]);
      for (const e of E) { const g = bins[Math.min(N - 1, Math.floor((e.s - s0) / L * N))]; g[0] = Math.min(g[0], e.t); g[1] = Math.max(g[1], e.t); }
      let best = null;
      for (let i = Math.round(N * .15); i < N * .85; i++) {
        const w = [bins[i - 1], bins[i], bins[i + 1]].map(g => g[1] - g[0]).sort((x, y) => x - y)[1];
        if (w > 0 && (!best || w < best.w)) best = { w, i };
      }
      if (!best) return null;
      const s = s0 + (best.i + .5) / N * L, band = E.filter(e => Math.abs(e.s - s) < L / N), v0 = lo('t', band), v1 = hi('t', band);
      return [near(band, s, v0), near(band, s, v1)];
    }
    if (modo === 'max') { // diámetro de una cara redonda: el promedio de los anchos evita que un saliente mande
      const at = f => E.reduce((m, e) => f(e) > f(m) ? e : m), D = Array.from({ length: 24 }, (_, i) => { const g = i * Math.PI / 24, f = e => e.s * Math.cos(g) + e.t * Math.sin(g), p = at(f), q = at(e => -f(e)); return { d: f(p) - f(q), p, q }; });
      const mid = [...D].sort((x, y) => x.d - y.d)[12]; return [mid.q.p, mid.p.p];
    }
    // largo: el punto más lejano de cada punta, buscado en la franja central para no tomar la esquina de una cara plana
    const v0 = lo('t', E), v1 = hi('t', E), vm = (v0 + v1) / 2, half = (v1 - v0) * .3, end = dir => {
      const side = E.filter(e => dir * (e.s - (s0 + s1) / 2) > 0), l = side.filter(e => Math.abs(e.t - vm) < half), band = l.length > 3 ? l : side, top = band.reduce((m, e) => Math.max(m, dir * e.s), -Infinity), flat = band.filter(e => dir * e.s > top - L * .012), v = flat.reduce((s, e) => s + e.t, 0) / flat.length;
      return near(flat, dir * top, v);
    };
    return [end(-1), end(1)];
  }
  return { load, MODO, findSheet, findPiece, findPair, pieceAt, ends };
})();
if (typeof module !== 'undefined') module.exports = Detector;
