// Cálculo del desgaste. Funciones puras, sin pantalla.
//
// La idea: la parte de atrás de la pieza no se gasta, así que sirve de regla. Si la pieza nueva mide 320 de largo
// y 144 de ancho atrás, en la foto se mide el largo comparado con ese ancho y de ahí salen los milímetros.
// Todo depende de cuatro puntos sobre la foto: { punta, base, a, b }, donde a y b son los lados de la parte de atrás.
const Medir = (() => {
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

  // Medida a la que hay que cambiar la pieza, o null si los datos no sirven.
  function limite({ largo, forma, valor }) {
    const m = forma === 'pct' ? largo * (1 - valor / 100) : valor;
    return largo > 0 && valor > 0 && m > 0 && m < largo ? m : null;
  }

  // ERROR: diferencia esperable del largo por marcar los bordes y por una foto algo inclinada.
  const NUEVA = .03, ERROR = .03, AVISO = 75, CRITICA = 90;
  function desgaste(p, pieza) {
    const ancho = dist(p.a, p.b), lim = limite(pieza);
    if (!(ancho > 0) || !lim) return null;
    const mm = dist(p.punta, p.base) / ancho * pieza.ancho, rango = pieza.largo - lim;
    const gastada = Math.max(0, Math.min(100, Math.round((pieza.largo - mm) / rango * 100)));
    const nueva = mm >= pieza.largo * (1 - NUEVA) && gastada < AVISO;
    const estado = mm > pieza.largo * 1.12 || mm < pieza.largo * .2 ? 'rara' : nueva ? 'nueva' : gastada >= 100 ? 'cambiar' : gastada >= CRITICA ? 'critica' : gastada >= AVISO ? 'aviso' : 'bien';
    return { mm, lim, gastada, queda: 100 - gastada, margen: Math.round(pieza.largo * ERROR / rango * 100), estado };
  }

  // Los cuatro puntos a partir de la silueta: borde (lista de [x, y]). `forma` es el ancho de la punta contra el de atrás:
  // cerca de 1 es un rectángulo, como una hoja o una caja, y no una pieza con punta.
  function puntos(borde) {
    const eje = mejorEje(borde), [ux, uy] = eje, st = borde.map(([x, y]) => [x * ux + y * uy, y * ux - x * uy]);
    let s0 = Infinity, s1 = -Infinity; for (const [s] of st) { s0 = Math.min(s0, s); s1 = Math.max(s1, s); }
    // La punta es el lado más angosto.
    const L = s1 - s0, atras = franja(st, s0 + L * .05, s0 + L * .3), delante = franja(st, s1 - L * .3, s1 - L * .05), alReves = atras.ancho < delante.ancho;
    const base = alReves ? s1 : s0, punta = alReves ? s0 : s1, d = alReves ? -1 : 1;
    // El ancho se toma siempre a la misma distancia de atrás, contada en anchos: así no cambia cuando la pieza se acorta.
    let w = Math.max(atras.ancho, delante.ancho), f;
    for (let i = 0; i < 4; i++) { const x = base + d * w * .12, y = base + d * w * .45; f = franja(st, Math.min(x, y), Math.max(x, y)); if (!(f.ancho > 0)) return null; w = f.ancho; }
    const foto = (s, t) => [s * ux - t * uy, s * uy + t * ux], m = (f.t0 + f.t1) / 2, s = base + d * w * .28;
    return { punta: foto(punta, m), base: foto(base, m), a: foto(s, f.t0), b: foto(s, f.t1), forma: Math.min(atras.ancho, delante.ancho) / Math.max(atras.ancho, delante.ancho) };
  }
  // Ancho típico (mediana) de la silueta entre dos alturas del eje.
  function franja(st, x0, x1) {
    const N = 12, c = Array.from({ length: N }, () => [Infinity, -Infinity]);
    for (const [s, t] of st) if (s >= x0 && s < x1) { const q = c[Math.floor((s - x0) / (x1 - x0) * N)]; q[0] = Math.min(q[0], t); q[1] = Math.max(q[1], t); }
    const ok = c.filter(q => q[1] > q[0]), med = i => ok.map(q => q[i]).sort((a, b) => a - b)[ok.length >> 1];
    return ok.length ? { t0: med(0), t1: med(1), ancho: med(1) - med(0) } : { t0: 0, t1: 0, ancho: 0 };
  }
  // El eje es la dirección en que las dos mitades de la pieza se parecen más. En piezas muy gastadas, casi tan
  // anchas como largas, la dirección «más larga» engaña; la simetría no.
  function mejorEje(borde) {
    const paso = Math.max(1, Math.floor(borde.length / 500)), p = borde.filter((_, i) => i % paso === 0);
    const rel = envolvente(p), mx = rel.reduce((s, q) => s + q[0], 0) / rel.length, my = rel.reduce((s, q) => s + q[1], 0) / rel.length;
    const N = 180, radio = new Float64Array(N * 2);
    for (let i = 0; i < p.length; i++) { // distancia al centro en cada dirección
      const g = Math.atan2(p[i][1] - my, p[i][0] - mx), k = ((Math.round(g / Math.PI * N) % (2 * N)) + 2 * N) % (2 * N); radio[k] = Math.max(radio[k], Math.hypot(p[i][0] - mx, p[i][1] - my));
    }
    for (let k = 0, u = radio.findLast(v => v > 0); k < 2 * N; k++) radio[k] ? u = radio[k] : radio[k] = u;
    let mejor = null;
    for (let e = 0; e < 2 * N; e++) { // media vuelta basta, en pasos de medio grado
      let dif = 0, tot = 0; for (let j = 1; j < N; j++) { const x = radio[(((e + 1) >> 1) + j) % (2 * N)], y = radio[((e >> 1) - j + 2 * N) % (2 * N)]; dif += Math.abs(x - y); tot += x + y; }
      const g = e / 2 / N * Math.PI, c = Math.cos(g), s = Math.sin(g); let a = Infinity, b = -Infinity, l = Infinity, h = -Infinity;
      for (const [x, y] of p) { const u = x * c + y * s, v = y * c - x * s; a = Math.min(a, u); b = Math.max(b, u); l = Math.min(l, v); h = Math.max(h, v); }
      const nota = dif / tot + (b - a < (h - l) * .95 ? .12 : 0); // a igual simetría, manda el lado largo
      if (!mejor || nota < mejor.nota) mejor = { nota, v: [c, s] };
    }
    return mejor.v;
  }
  // Puntos repartidos parejo: un borde irregular no corre el centro.
  function envolvente(p) {
    const largo = p.map((q, i) => dist(q, p[(i + 1) % p.length])), total = largo.reduce((a, b) => a + b, 0), out = [];
    for (let i = 0, k = 0, ac = 0; k < 300; k++) { const m = k * total / 300; while (i < p.length - 1 && ac + largo[i] < m) ac += largo[i++]; const t = largo[i] ? (m - ac) / largo[i] : 0, q = p[(i + 1) % p.length]; out.push([p[i][0] + (q[0] - p[i][0]) * t, p[i][1] + (q[1] - p[i][1]) * t]); }
    return out;
  }
  return { limite, desgaste, puntos, dist };
})();
if (typeof module !== 'undefined') module.exports = Medir;
