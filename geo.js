// Geometría de medición: funciones puras, sin DOM. Todas las distancias en mm.
const Geo = (() => {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  // Homografía que lleva 4 puntos src a 4 puntos dst (eliminación gaussiana 8x8).
  function homography(src, dst) {
    const A = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = src[i], [u, v] = dst[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for (let c = 0; c < 8; c++) {
      let p = c;
      for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if (Math.abs(A[p][c]) < 1e-10) return null;
      [A[c], A[p]] = [A[p], A[c]];
      for (let r = 0; r < 8; r++) if (r !== c) {
        const f = A[r][c] / A[c][c];
        for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k];
      }
    }
    return [...A.map((row, i) => row[8] / row[i]), 1];
  }
  const apply = (H, [x, y]) => {
    const w = H[6] * x + H[7] * y + H[8];
    return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
  };

  // Ordena 4 esquinas en sentido horario empezando por la superior izquierda.
  function orderQuad(p) {
    const cx = p.reduce((s, q) => s + q[0], 0) / 4, cy = p.reduce((s, q) => s + q[1], 0) / 4;
    const o = [...p].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
    let k = 0;
    o.forEach((q, i) => { if (q[0] + q[1] < o[k][0] + o[k][1]) k = i; });
    return [...o.slice(k), ...o.slice(0, k)];
  }
  function isConvex(p) {
    let s = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], c = p[(i + 2) % p.length];
      const z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (!z || (s && Math.sign(z) !== s)) return false;
      s = Math.sign(z);
    }
    return true;
  }
  // [ancho, alto] real de los lados 0-1 y 1-2 según cuál se ve más largo en la foto.
  function quadDims(ref) {
    const p = ref.pts, long = Math.max(ref.w, ref.h), short = Math.min(ref.w, ref.h);
    const a = dist(p[0], p[1]) + dist(p[2], p[3]), b = dist(p[1], p[2]) + dist(p[3], p[0]);
    return (a >= b) !== !!ref.swap ? [long, short] : [short, long];
  }
  // Matriz foto -> mm a partir de la referencia (hoja de 4 esquinas o segmento conocido).
  function calibrate(ref, pts = ref.pts) {
    if (ref.mode === 'line') {
      if (pts.length < 2 || !(ref.len > 0)) return null;
      const d = dist(pts[0], pts[1]);
      if (d < 2) return null;
      const k = ref.len / d;
      return [k, 0, 0, 0, k, 0, 0, 0, 1];
    }
    if (pts.length < 4 || !(ref.w > 0 && ref.h > 0) || !isConvex(ref.pts)) return null;
    const [w, h] = quadDims(ref);
    return homography(pts, [[0, 0], [w, 0], [w, h], [0, h]]);
  }

  const area = p => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
  const perimeter = p => p.reduce((s, a, i) => s + dist(a, p[(i + 1) % p.length]), 0);

  // Valor: mm si es distancia, cm² si es área. k corrige la altura sobre el plano de referencia.
  function value(kind, pts, H, k = 1) {
    const m = pts.map(p => apply(H, p));
    return kind === 'area' ? area(m) * k * k / 100 : dist(m[0], m[1]) * k;
  }
  function rng(a) {
    return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  // Medida e incertidumbre (95 %) por error al marcar puntos: simulación con ruido de `sigma` px.
  function measure(item, ref, sigma, k = 1) {
    const need = item.kind === 'area' ? 3 : 2;
    if (item.pts.length < need) return null;
    const H = calibrate(ref);
    if (!H) return null;
    const v = value(item.kind, item.pts, H, k), r = rng(7), g = () => sigma * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.283185 * r());
    const jit = p => [p[0] + g(), p[1] + g()];
    let s = 0, n = 0;
    for (let i = 0; i < 160; i++) {
      const J = calibrate(ref, ref.pts.map(jit));
      if (!J) continue;
      s += (value(item.kind, item.kind === 'area' ? item.pts : item.pts.map(jit), J, k) - v) ** 2; n++;
    }
    let varr = s / Math.max(n, 1);
    if (item.kind === 'area') { // sesgo de borde: todo el contorno corrido `sigma` px
      const px = perimeter(item.pts), mm = perimeter(item.pts.map(p => apply(H, p))) * k;
      varr += (mm * sigma * mm / px / 100 / 2) ** 2;
    }
    return { v, u: 2 * Math.sqrt(varr) };
  }

  // Relación desgaste/vida. Sirve también para piezas que crecen (paso de cadena): límite > nuevo.
  function wear(v, u, nom, lim) {
    if (!(nom > 0)) return null;
    const grows = lim > nom, w = grows ? v - nom : nom - v;
    const o = { wear: w, pct: w / nom * 100, life: null, lu: null };
    if (lim > 0 && lim !== nom) { o.life = w / Math.abs(nom - lim); o.lu = u / Math.abs(nom - lim); }
    return o;
  }
  // ok < plan (aviso) < critical (cerca del límite, o el margen ya lo toca) < change (límite superado)
  function status(o, warn = 75, crit = 90) {
    if (!o || o.life == null) return 'none';
    if (o.life < -o.lu && o.life < -0.02) return 'odd';
    if (o.life >= 1) return 'change';
    const pct = Math.round(o.life * 100); // el mismo entero que se muestra
    if (pct >= crit || o.life + o.lu >= 1) return 'critical';
    return pct >= warn ? 'plan' : 'ok';
  }

  // Tendencia lineal medida = a + b·horas; devuelve las horas a las que se llega al límite.
  function trend(pts, lim) {
    const n = pts.length;
    if (n < 2) return null;
    const mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
    const sxx = pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
    if (!sxx) return null;
    const b = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / sxx, a = my - b * mx;
    const at = b && lim > 0 ? (lim - a) / b : NaN;
    return { a, b, at: Number.isFinite(at) && at > 0 && Math.sign(lim - pts[0][1]) === Math.sign(b) ? at : null };
  }

  // ---- Detección en la imagen ----
  // Región conectada de color parecido al del punto tocado.
  function region({ data, width: W, height: H }, sx, sy, tol) {
    sx = Math.round(sx); sy = Math.round(sy);
    let c = [0, 0, 0], n = 0;
    for (let y = Math.max(0, sy - 2); y <= Math.min(H - 1, sy + 2); y++) for (let x = Math.max(0, sx - 2); x <= Math.min(W - 1, sx + 2); x++) {
      const i = (y * W + x) * 4; c[0] += data[i]; c[1] += data[i + 1]; c[2] += data[i + 2]; n++;
    }
    c = c.map(v => v / n);
    const mask = new Uint8Array(W * H), st = new Int32Array(W * H), t2 = tol * tol * 3;
    let top = 0, count = 0;
    const push = q => {
      if (mask[q]) return;
      const i = q * 4, a = data[i] - c[0], b = data[i + 1] - c[1], d = data[i + 2] - c[2];
      if (a * a + b * b + d * d <= t2) { mask[q] = 1; st[top++] = q; count++; }
    };
    mask[sy * W + sx] = 1; st[top++] = sy * W + sx; count = 1;
    while (top) {
      const q = st[--top], x = q % W;
      if (x > 0) push(q - 1);
      if (x < W - 1) push(q + 1);
      if (q >= W) push(q - W);
      if (q < W * (H - 1)) push(q + W);
    }
    return { mask, count, W, H };
  }
  // Borde exterior de la región (seguimiento de Moore).
  function outline({ mask, W, H }) {
    const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x];
    const s = mask.indexOf(1);
    if (s < 0) return [];
    const x0 = s % W, y0 = (s - x0) / W, D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    const out = [[x0, y0]];
    let x = x0, y = y0, d = 0, first = -1;
    for (let guard = W * H; guard--;) {
      let k = 0;
      for (; k < 8; k++) { const e = (d + 6 + k) % 8; if (on(x + D[e][0], y + D[e][1])) { d = e; break; } }
      if (k === 8) break;
      if (x === x0 && y === y0) { if (first < 0) first = d; else if (d === first) break; }
      x += D[d][0]; y += D[d][1];
      out.push([x, y]);
    }
    return out;
  }
  function hull(p) {
    p = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = q => { const h = []; for (const c of q) { while (h.length > 1) { const a = h[h.length - 2], b = h[h.length - 1]; if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) <= 0) h.pop(); else break; } h.push(c); } h.pop(); return h; };
    return [...half(p), ...half(p.reverse())];
  }
  const segDist = (p, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  };
  function fitLine(p) { // recta por mínimos cuadrados totales: punto + dirección
    const n = p.length, mx = p.reduce((s, q) => s + q[0], 0) / n, my = p.reduce((s, q) => s + q[1], 0) / n;
    let a = 0, b = 0, c = 0;
    for (const q of p) { const x = q[0] - mx, y = q[1] - my; a += x * x; b += x * y; c += y * y; }
    const t = Math.atan2(2 * b, a - c) / 2;
    return [mx, my, Math.cos(t), Math.sin(t)];
  }
  const cross = (l, m) => {
    const d = l[2] * m[3] - l[3] * m[2];
    if (Math.abs(d) < 1e-6) return null;
    const t = ((m[0] - l[0]) * m[3] - (m[1] - l[1]) * m[2]) / d;
    return [l[0] + t * l[2], l[1] + t * l[3]];
  };
  // Hoja: región clara -> envolvente convexa -> 4 lados -> ajuste de rectas -> esquinas.
  function findSheet(img, x, y, tol = 42) {
    const r = region(img, x, y, tol), total = r.W * r.H;
    if (r.count < total * 0.002 || r.count > total * 0.7) return null;
    const edge = outline(r);
    let q = hull(edge);
    while (q.length > 4) {
      let k = 0, best = Infinity;
      q.forEach((b, i) => { const s = area([q[(i + q.length - 1) % q.length], b, q[(i + 1) % q.length]]); if (s < best) { best = s; k = i; } });
      q.splice(k, 1);
    }
    if (q.length < 4 || r.count < area(q) * 0.75) return null;
    const lines = q.map((a, i) => {
      const b = q[(i + 1) % 4], L = dist(a, b);
      const near = edge.filter(p => segDist(p, a, b) < Math.max(2, L * 0.015) && dist(p, a) > L * 0.08 && dist(p, b) > L * 0.08);
      return near.length > 8 ? fitLine(near) : null;
    });
    const c = q.map((p, i) => { const l = lines[(i + 3) % 4], m = lines[i], z = l && m && cross(l, m); return z && dist(z, p) < 25 ? z : p; });
    const o = orderQuad(c), cx = o.reduce((s, p) => s + p[0], 0) / 4, cy = o.reduce((s, p) => s + p[1], 0) / 4;
    // el borde trazado pasa por el centro del último píxel interior: abrir medio píxel
    const out = o.map(p => { const d = dist(p, [cx, cy]); return [cx + (p[0] - cx) * (1 + 0.7 / d) + 0.5, cy + (p[1] - cy) * (1 + 0.7 / d) + 0.5]; });
    return isConvex(out) ? out : null;
  }
  function simplify(p, eps) {
    const go = (a, b) => {
      let m = 0, k = -1;
      for (let i = a + 1; i < b; i++) { const d = segDist(p[i], p[a], p[b]); if (d > m) { m = d; k = i; } }
      return m > eps ? [...go(a, k), ...go(k, b)] : [p[a]];
    };
    if (p.length < 4) return p;
    let far = 0; p.forEach((q, i) => { if (dist(q, p[0]) > dist(p[far], p[0])) far = i; });
    return [...go(0, far), ...go(far, p.length - 1)];
  }
  function findPiece(img, x, y, tol) {
    const r = region(img, x, y, tol), total = r.W * r.H;
    if (r.count < total * 0.0005 || r.count > total * 0.85) return null;
    const p = simplify(outline(r), Math.max(1.2, r.W / 700)).map(q => [q[0] + 0.5, q[1] + 0.5]);
    return p.length > 2 ? p : null;
  }
  return { dist, homography, apply, orderQuad, isConvex, quadDims, calibrate, area, measure, wear, status, trend, outline, findSheet, findPiece };
})();
if (typeof module !== 'undefined') module.exports = Geo;
