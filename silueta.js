// Compara la silueta de una pieza nueva con la de una usada: las hace calzar por la parte que no se gastó
// y así queda a la vista lo que falta. Funciones puras, sin DOM. Los puntos llegan en un plano común (mm o proporción).
const Silueta = (() => {
  const { dist, area } = Geo;

  // Puntos repartidos a distancia pareja por el contorno.
  function resample(p, n) {
    const L = p.map((a, i) => dist(a, p[(i + 1) % p.length])), total = L.reduce((s, v) => s + v, 0), out = [];
    let i = 0, acc = 0;
    for (let k = 0; k < n; k++) {
      const at = k * total / n;
      while (acc + L[i] < at && i < p.length - 1) acc += L[i++];
      const t = L[i] ? (at - acc) / L[i] : 0, a = p[i], b = p[(i + 1) % p.length];
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    return out;
  }
  // Centro y dirección del eje largo de un polígono, por sus momentos de área.
  function axis(p) {
    const o = p[0]; let A = 0, x = 0, y = 0, xx = 0, yy = 0, xy = 0;
    p.forEach((a0, i) => {
      const a = [a0[0] - o[0], a0[1] - o[1]], b0 = p[(i + 1) % p.length], b = [b0[0] - o[0], b0[1] - o[1]], c = a[0] * b[1] - b[0] * a[1];
      A += c / 2; x += (a[0] + b[0]) * c / 6; y += (a[1] + b[1]) * c / 6;
      xx += (a[0] ** 2 + a[0] * b[0] + b[0] ** 2) * c / 12; yy += (a[1] ** 2 + a[1] * b[1] + b[1] ** 2) * c / 12;
      xy += (a[0] * b[1] + 2 * a[0] * a[1] + 2 * b[0] * b[1] + b[0] * a[1]) * c / 24;
    });
    x /= A; y /= A;
    return { c: [x + o[0], y + o[1]], t: Math.atan2(2 * (xy / A - x * y), xx / A - x * x - (yy / A - y * y)) / 2 };
  }
  const extent = (p, c, t) => p.reduce((m, q) => { const s = (q[0] - c[0]) * Math.cos(t) + (q[1] - c[1]) * Math.sin(t); return [Math.min(m[0], s), Math.max(m[1], s)]; }, [Infinity, -Infinity]);

  // Distancia con signo al contorno (positiva por fuera), en una grilla.
  function field(p, L) {
    const m = L * .3, xs = p.map(q => q[0]), ys = p.map(q => q[1]), x0 = Math.min(...xs) - m, y0 = Math.min(...ys) - m, h = L * 1.6 / 160;
    const w = Math.ceil((Math.max(...xs) + m - x0) / h) + 1, n = Math.ceil((Math.max(...ys) + m - y0) / h) + 1, d = new Float32Array(w * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < w; i++) {
      const x = x0 + i * h, y = y0 + j * h; let best = Infinity, odd = false;
      for (let k = 0, l = p.length - 1; k < p.length; l = k++) {
        const a = p[k], b = p[l], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
        const e = (x - a[0] - t * dx) ** 2 + (y - a[1] - t * dy) ** 2; if (e < best) best = e;
        if ((a[1] > y) !== (b[1] > y) && x < dx * (y - a[1]) / dy + a[0]) odd = !odd;
      }
      d[j * w + i] = Math.sqrt(best) * (odd ? -1 : 1);
    }
    return (x, y) => {
      const u = (x - x0) / h, v = (y - y0) / h, i = Math.floor(u), j = Math.floor(v);
      if (i < 0 || j < 0 || i >= w - 1 || j >= n - 1) return L;
      const a = u - i, b = v - j, q = j * w + i;
      return (d[q] * (1 - a) + d[q + 1] * a) * (1 - b) + (d[q + w] * (1 - a) + d[q + w + 1] * a) * b;
    };
  }

  // Busca el giro, el volteo y la posición con que la usada calza mejor sobre la nueva.
  // Suma el borde que coincide y castiga el que sobresale: a una pieza gastada le falta material, no le sobra.
  // Con `libre` también busca el tamaño: sirve para una foto sin hoja, donde la parte sin gastar hace de regla.
  function align(nueva, usada, libre = false) {
    const N = resample(nueva, 160), A = axis(nueva), B = axis(usada), eN = extent(nueva, A.c, A.t), L = eN[1] - eN[0], f = field(N, L), P = resample(usada, 180);
    const place = ([g, x, y, m, z]) => { const c = Math.cos(g) * z, s = Math.sin(g) * z; return q => { const u = q[0] - B.c[0], v = (q[1] - B.c[1]) * m; return [u * c - v * s + x, u * s + v * c + y]; }; };
    const score = (T, tau) => { const go = place(T); let s = 0; for (const q of P) { const d = f(...go(q)) / L; s += Math.exp(-((d / tau) ** 2)) - (d > 0 ? Math.min(1.5, d / .04) : 0); } return s / P.length; };
    const climb = (T, tau, step) => {
      let best = score(T, tau);
      for (let k = step; k > step / 40; k /= 2) for (let moved = true, n = 0; moved && n < 40; n++) {
        moved = false;
        for (const [i, u] of [[0, k], [1, k * L], [2, k * L], ...(libre ? [[4, k]] : [])]) for (const g of [u, -u]) { const Q = [...T]; Q[i] = i === 4 ? Q[i] * Math.exp(g) : Q[i] + g; const v = score(Q, tau); if (v > best + 1e-6) { best = v; T = Q; moved = true; } }
      }
      return { T, best };
    };
    const starts = [], ancho = (p, a) => { const e = extent(p, a.c, a.t + Math.PI / 2); return e[1] - e[0]; }, z0 = libre ? ancho(nueva, A) / ancho(usada, B) : 1;
    for (const m of [1, -1]) for (const turn of [0, Math.PI]) for (const end of [0, 1]) for (const j of [-.12, 0, .12]) for (const z of libre ? [z0 * .93, z0, z0 * 1.07] : [1]) {
      const g = A.t - m * B.t + turn + j, e = extent(usada.map(place([g, 0, 0, m, z])), [0, 0], A.t), s = eN[end] - e[end];
      starts.push([g, A.c[0] + s * Math.cos(A.t), A.c[1] + s * Math.sin(A.t), m, z]);
    }
    const top = starts.map(T => climb(T, .06, .04)).sort((a, b) => b.best - a.best).slice(0, 4).map(r => climb(r.T, .015, .01)).sort((a, b) => b.best - a.best)[0];
    // La base es el extremo donde las dos terminan juntas. Si son del mismo tipo, ahí los bordes coinciden.
    const go = place(top.T), pts = usada.map(go), eU = extent(pts, A.c, A.t), lado = Math.abs(eU[0] - eN[0]) <= Math.abs(eU[1] - eN[1]) ? 0 : 1, fU = field(resample(pts, 160), L);
    const zona = N.filter(q => Math.abs((q[0] - A.c[0]) * Math.cos(A.t) + (q[1] - A.c[1]) * Math.sin(A.t) - eN[lado]) < L * .3), base = zona.filter(q => Math.abs(fU(...q)) < L * .03).length / zona.length;
    const D = P.map(q => f(...go(q)) / L);
    // dirección del eje de la nueva vista desde la usada, para medir las dos en el mismo sentido
    const [g, x, y, m, z] = top.T, c = Math.cos(A.t - g), s = Math.sin(A.t - g) * m;
    const vuelta = q => { const a = (q[0] - x) / z, b = (q[1] - y) / z, C = Math.cos(g), S = Math.sin(g); return [a * C + b * S + B.c[0], (b * C - a * S) * m + B.c[1]]; }; // de la nueva a la usada
    return { base, escala: z, vuelta, pts, L, axis: A.t, usedAxis: [c, s], calza: D.filter(d => Math.abs(d) < .025).length / D.length, sobra: D.filter(d => d > .04).length / D.length };
  }

  // Contorno girado para que el eje largo quede horizontal.
  const level = (p, t) => p.map(([x, y]) => [x * Math.cos(t) + y * Math.sin(t), y * Math.cos(t) - x * Math.sin(t)]);

  // Límite de cambio escrito de cualquiera de las tres formas, llevado a la medida mínima. null si falta un dato o no tiene sentido.
  function limit(forma, v, nueva) {
    if (!(v > 0) || !(nueva > 0)) return null;
    const l = forma === 'pct' ? nueva * (1 - v / 100) : forma === 'mm' ? nueva - v : v;
    return l > 0 && l < nueva ? l : null;
  }
  return { align, axis, resample, level, limit, area };
})();
if (typeof module !== 'undefined') module.exports = Silueta;
