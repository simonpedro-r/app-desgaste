// Pantalla «Comparar»: una pieza nueva contra una usada, sin elegir máquina.
// Con dos fotos hace falta una hoja en cada una para que estén a la misma escala; con las dos piezas en una foto, no.
const Comparar = (() => {
let U; // utilidades que entrega app.js
const $ = id => document.getElementById(id);
const COLOR = { nueva: '#2f40c4', usada: '#cf3a0a' }, NOMBRE = { nueva: 'pieza nueva', usada: 'pieza usada' }, ROLES = ['nueva', 'usada'];
const HOJA = { a4: [297, 210], carta: [279.4, 215.9], tarjeta: [85.6, 54] };
const MEDIDA = { largo: 'Largo', min: 'Ancho menor', max: 'Diámetro' };
const BASE = .8, DISTINTAS = 'Las siluetas no calzan bien. Comprueba que sean piezas del mismo tipo, fotografiadas desde el mismo lado.';
const REFS = 'desgaste-nuevas', LIMITE = 'desgaste-limite';
const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const escribir = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

const vacio = () => ({ demo: false, modo: 'dos', medida: 'largo', forma: 'pct', limite: '', nuevaMm: '', horas: '', aviso: '75', crit: '90', pieza: '', resp: '', nota: '', fecha: U.today(), hoja: 'a4', ok: false, fijo: false, aviso2: '', guardada: null, fotos: { nueva: null, usada: null, ambas: null } });
let C, calce = null; // calce: resultado de superponer las siluetas
const clave = rol => C.modo === 'una' ? 'ambas' : rol;
const foto = rol => C.fotos[clave(rol)];
const pieza = rol => foto(rol)?.piezas[rol];
const plano = F => Geo.calibrate(F.hoja);
const enPlano = (F, pts) => { const H = plano(F); return H ? pts.map(p => Geo.apply(H, p)) : pts; };
const sigma = F => Math.max(1, Math.max(F.canvas.width, F.canvas.height) / 1600);

// ---------- detección ----------
function reducida(F, max) {
  const k = Math.min(1, max / Math.max(F.canvas.width, F.canvas.height)), c = U.el('canvas', { width: Math.round(F.canvas.width * k), height: Math.round(F.canvas.height * k) }), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(F.canvas, 0, 0, c.width, c.height);
  return { k, c, img: () => g.getImageData(0, 0, c.width, c.height) };
}
function buscarHoja(F) {
  if (F.hoja.pts.length || C.hoja === 'tarjeta') return;
  const { k, img } = reducida(F, 1200), q = Detector.findSheet(img(), F.hoja.w, F.hoja.h);
  if (q) { F.hoja.pts = q.pts.map(p => [p[0] / k, p[1] / k]); F.hoja.swap = q.swap; }
}
function nuevaPieza(F, r, k) {
  const n = Math.max(1, Math.ceil(r.edge.length / 400));
  const P = { region: r, k, contorno: r.edge.filter((_, i) => i % n === 0).map(p => [(p[0] + .5) / k, (p[1] + .5) / k]), ends: [], mano: false };
  P.ends = extremos(F, P) ?? []; return P;
}
// Al recuperar un borrador solo está el contorno: la región se vuelve a llenar desde él.
function region(F, P) {
  if (P.region || !P.contorno.length) return P.region;
  const { k, c } = reducida(F, 1024), W = c.width, H = c.height, g = c.getContext('2d'), mask = new Uint8Array(W * H);
  g.clearRect(0, 0, W, H); g.beginPath(); P.contorno.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0] * k, p[1] * k)); g.fill();
  const d = g.getImageData(0, 0, W, H).data; let count = 0; for (let i = 0; i < mask.length; i++) if (d[i * 4 + 3] > 127) { mask[i] = 1; count++; }
  P.k = k; return P.region = { mask, W, H, count, edge: Geo.outline({ mask, W, H }) };
}
function extremos(F, P, eje) { const r = region(F, P); return r?.count ? Detector.ends(r, C.medida, plano(F), P.k, eje) : null; }

async function detectar(F, p, rol) {
  const me = F.turno = (F.turno || 0) + 1, viejo = () => me !== F.turno || !Object.values(C.fotos).includes(F);
  F.ocupada = true; F.msg = ''; pintar(); await new Promise(r => setTimeout(r, 40));
  if (viejo()) return;
  try {
    if (!p) buscarHoja(F);
    const { k, c, img } = reducida(F, 1024), hoja = F.hoja.pts.length === 4 ? F.hoja.pts.map(a => [a[0] * k, a[1] * k]) : null, una = F === C.fotos.ambas;
    if (p) {
      const r = await Detector.pieceAt(c, [p[0] * k, p[1] * k], hoja, true); if (viejo()) return;
      if (r) F.piezas[rol] = nuevaPieza(F, r, k); else F.msg = 'No pude separar esa pieza del fondo. Toca otra parte de ella o márcala a mano.';
    } else if (una) {
      const [a, b] = await Detector.findPair(c, img(), hoja, viejo); if (viejo()) return;
      F.piezas = {}; if (a) F.piezas.nueva = nuevaPieza(F, a, k); if (b) F.piezas.usada = nuevaPieza(F, b, k);
      if (!b) { F.msg = a ? 'Solo encontré una pieza. Toca la que falta.' : 'No encontré las piezas. Tócalas en la foto.'; F.foco = a ? 'usada' : 'nueva'; }
    } else {
      const r = await Detector.findPiece(c, img(), hoja, viejo); if (viejo()) return;
      if (r) F.piezas = { [rolDe(F)]: nuevaPieza(F, r, k) }; else F.msg = 'No encontré la pieza. Tócala en la foto.';
    }
    if (p && F.piezas[rol] && una) F.foco = !F.piezas.nueva ? 'nueva' : !F.piezas.usada ? 'usada' : rol;
  } catch { if (viejo()) return; F.sinModelo = true; F.marca = rol || (F === C.fotos.ambas ? 'nueva' : rolDe(F)); F.msg = 'La detección automática no está disponible aquí. Marca los dos extremos de la pieza.'; }
  F.ocupada = false; C.ok = false; relacionar(); cambio();
}
const rolDe = F => F === C.fotos.usada ? 'usada' : 'nueva';

// Decide cuál es la nueva (la silueta más grande), hace calzar las dos y mide la usada en el mismo sentido que la nueva.
function relacionar(conservar = false) {
  calce = null;
  const u = pieza('usada'), Fu = foto('usada'), n = pieza('nueva'), Fn = foto('nueva'), g = C.guardada;
  if (!u?.contorno.length || (!g && !n?.contorno.length)) return;
  if ((C.modo === 'dos' || g) && !(plano(Fu) && (g || plano(Fn)))) return;
  if (!g && !C.fijo && Geo.area(enPlano(Fu, u.contorno)) > Geo.area(enPlano(Fn, n.contorno)) * 1.03) { cambiarRoles(); C.aviso2 = 'La app reconoció las piezas al revés de como las pusiste y las cambió: la más grande es la nueva.'; return relacionar(); }
  const a = g ? g.contorno : enPlano(Fn, n.contorno), b = enPlano(Fu, u.contorno);
  calce = Silueta.align(a, b); calce.nueva = a; calce.usada = b;
  if (!conservar && !u.mano && C.medida === 'largo' && calce.calza > .3) u.ends = extremos(Fu, u, calce.usedAxis) ?? u.ends;
}
function cambiarRoles() {
  if (C.modo === 'una') { const p = C.fotos.ambas.piezas; [p.nueva, p.usada] = [p.usada, p.nueva]; }
  else {
    const f = C.fotos; [f.nueva, f.usada] = [f.usada, f.nueva];
    for (const r of ROLES) if (f[r]) { const P = Object.values(f[r].piezas)[0]; f[r].piezas = P ? { [r]: P } : {}; if (ROLES.includes(f[r].marca)) f[r].marca = r; }
    if (!C.demo) for (const r of ROLES) U.idb('put', 'cmp-' + r, f[r]?.blob ?? null); // el borrador debe quedar con cada foto en su lugar
  }
}

// ---------- cálculo ----------
function medir() {
  const u = pieza('usada'), Fu = foto('usada'), n = pieza('nueva'), Fn = foto('nueva'), g = C.guardada, item = p => ({ kind: 'dist', pts: p.ends });
  if (!Fu || !(g || Fn)) return { falta: C.modo === 'una' ? 'Sube una foto donde se vean las dos piezas.' : !Fu && !(g || Fn) ? 'Sube las dos fotos para ver el resultado.' : `Falta la foto de la ${NOMBRE[Fu ? 'nueva' : 'usada']}.` };
  if (Fu.ocupada || Fn?.ocupada) return { falta: 'Buscando las piezas…' };
  if (C.modo === 'dos' || g) for (const [r, F] of [['nueva', g ? null : Fn], ['usada', Fu]]) if (F && !plano(F)) return { falta: `No encuentro la hoja en la foto de la ${NOMBRE[r]}. Sin ella no se puede saber el tamaño: márcala a mano en «Corregir marcas» o toma otra foto.` };
  for (const [r, P] of [['nueva', g ? { ends: [1, 1] } : n], ['usada', u]]) if (P?.ends.length !== 2) return { falta: `Falta marcar la ${NOMBRE[r]}. Tócala en su foto.` };
  let nueva, usada, error, tipo = 'dist';
  if (g) { const m = Geo.measure(item(u), Fu.hoja, sigma(Fu)); nueva = g.medida; usada = m.v; error = Math.hypot(m.u, g.error || 0); }
  else if (plano(Fu) && plano(Fn)) { const a = Geo.measure(item(n), Fn.hoja, sigma(Fn)), b = Geo.measure(item(u), Fu.hoja, sigma(Fu)); nueva = a.v; usada = b.v; error = Math.hypot(a.u, b.u); }
  else { // una sola foto sin hoja: la pieza nueva hace de regla
    const mm = U.num(C.nuevaMm), len = mm > 0 ? mm : 100, m = Geo.measure(item(u), { mode: 'line', len, pts: n.ends }, sigma(Fu));
    if (!m) return { falta: 'Los dos extremos de la pieza nueva están en el mismo punto. Sepáralos.' };
    nueva = len; usada = m.v; error = m.u; if (!(mm > 0)) tipo = 'rel';
  }
  const v = U.num(C.limite), pideMm = tipo === 'rel' && C.forma !== 'pct', lim = pideMm ? null : Silueta.limit(C.forma, v, nueva);
  const w = Geo.wear(usada, error, nueva, lim), igual = Math.abs(nueva - usada) <= Math.max(error, nueva * .015);
  return { nueva, usada, error, tipo, lim, w, igual, pideMm, malo: v != null && lim == null && !pideMm, st: Geo.status(w, U.num(C.aviso) ?? 75, U.num(C.crit) ?? 90) };
}
const uni = t => t === 'rel' ? '%' : 'mm';
// Porcentajes enteros que siempre suman 100.
const partes = life => { const d = Math.max(0, Math.min(100, Math.round(life * 100))); return [d, 100 - d]; };

function resultado() {
  const box = $('c-res'), m = medir(), { el, fmt } = U;
  $('c-guardar').hidden = !!m.falta; $('c-mmbox').hidden = !(C.modo === 'una' && !C.guardada && C.fotos.ambas && !plano(C.fotos.ambas));
  $('c-lim-u').textContent = C.forma === 'pct' ? '%' : 'mm';
  if (m.falta) return box.replaceChildren(el('p', { className: 'note', style: 'margin:0', textContent: m.falta }));
  const u = uni(m.tipo), n1 = v => fmt(v, 1), out = [], loss = m.nueva - m.usada, hrs = U.hours(C.horas), nom = MEDIDA[C.medida].toLowerCase();
  if (m.igual && !(m.w?.life >= 1)) out.push(el('div', { className: 'verdict s-ok' }, el('i', { textContent: '✓', ariaHidden: 'true' }), el('div', {}, 'Parece nueva', el('small', { textContent: `La diferencia con la pieza nueva (${n1(loss)} ${u}) es menor que lo que la foto permite distinguir.` }))));
  else if (loss < 0) out.push(el('div', { className: 'verdict s-odd' }, el('i', { textContent: '?', ariaHidden: 'true' }), el('div', {}, 'Revisa las marcas', el('small', { textContent: 'La pieza usada sale más grande que la nueva. Revisa los extremos, la hoja o si son del mismo tipo.' }))));
  else {
    const life = m.w?.life;
    if (life != null) {
      const [ico, txt] = U.VERDICT[m.st], [d, q] = partes(life);
      out.push(el('div', { className: 'verdict s-' + m.st }, el('i', { textContent: ico, ariaHidden: 'true' }), el('div', {}, txt, el('small', { textContent: U.ADVICE[m.st] }))),
        el('div', { className: 'cifras s-' + m.st }, el('p', {}, el('b', { textContent: d + ' %' }), 'desgastada'), el('p', {}, el('b', { textContent: q + ' %' }), 'de vida útil le queda')));
      const f = el('div'), bar = el('div', { className: 'bar s-' + m.st }, f); f.style.width = d + '%';
      out.push(el('div', { className: 's-' + m.st }, bar), el('div', { className: 'ends' }, el('span', { textContent: `Nueva: ${n1(m.nueva)} ${u}` }), el('span', { textContent: `Cambio: ${n1(m.lim)} ${u}` })));
    } else out.push(el('div', { className: 'verdict s-none' }, el('i', { textContent: '–', ariaHidden: 'true' }), el('div', {}, `Perdió el ${fmt(m.w.pct, 0)} % de su ${nom}`, el('small', { textContent: m.pideMm ? 'Con el límite en mm falta un dato: escribe cuánto mide la pieza nueva, o pon una hoja en la foto.' : m.malo ? 'El límite no sirve: debe dejar una medida mayor que cero y menor que la de la pieza nueva.' : 'Escribe el desgaste permitido para saber cuánta vida útil le queda.' }))));
  }
  if (noCalza()) out.unshift(el('p', { className: 'ask warn', textContent: DISTINTAS }));
  const filas = [[`${MEDIDA[C.medida]} de la nueva`, `${n1(m.nueva)} ${u}`], [`${MEDIDA[C.medida]} de la usada`, `${n1(m.usada)} ± ${n1(m.error)} ${u}`], ['Diferencia', `${n1(loss)} ${u} (${fmt(loss / m.nueva * 100, 0)} %)`]];
  if (m.lim != null) {
    const queda = m.usada - m.lim; filas.push(['Se permite hasta', `${n1(m.lim)} ${u}`], [queda > 0 ? 'Puede gastarse todavía' : 'Pasó el límite por', `${n1(Math.abs(queda))} ${u}`]);
    if (hrs > 0 && queda > 0 && loss > m.error) filas.push(['A este ritmo dura', `unas ${fmt(hrs / m.w.life - hrs, 0)} h más`]);
  }
  out.push(el('dl', { className: 'datos' }, ...filas.map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v })))));
  if (C.modo === 'una' && !plano(C.fotos.ambas) && !C.guardada) out.push(el('p', { className: 'note', textContent: 'Sin hoja no se corrige la inclinación: la foto debe estar tomada de frente, con las dos piezas a la misma altura.' }));
  if (!C.ok) out.push(el('div', { className: 'ask' }, el('p', { textContent: 'La app propuso los contornos y los extremos. Revísalos en las fotos y arrastra los círculos si hace falta.' }), el('button', { className: 'main', textContent: 'Están bien', onclick: () => { C.ok = true; cambio(); } })));
  box.replaceChildren(...out);
}

// ---------- dibujo ----------
const trazo = (g, pts, T, cerrar) => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...T(p))); if (cerrar) g.closePath(); };
function etiqueta(g, t, x, y, color, k, W, H) {
  g.font = `600 ${15 * k}px Barlow, sans-serif`; const w = g.measureText(t).width + 14 * k, h = 24 * k; x = Math.max(2, Math.min(W - w - 2, x - w / 2)); y = Math.max(2, Math.min(H - h - 2, y - h / 2));
  g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, 3 * k); g.fill(); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(t, x + 7 * k, y + h / 2 + k);
}
function dibujar(g, F, T, k, W, H, asas) {
  const doble = (c, d) => { g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 4.5 * k; g.stroke(); g.strokeStyle = c; g.lineWidth = 2.2 * k; if (d) g.setLineDash([8 * k, 6 * k]); g.stroke(); g.setLineDash([]); };
  const asa = (p, c) => { const [x, y] = T(p); g.beginPath(); g.arc(x, y, 7 * k, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2.6 * k; g.strokeStyle = c; g.stroke(); g.beginPath(); g.arc(x, y, 1.5 * k, 0, 7); g.fillStyle = c; g.fill(); };
  const h = F.hoja.pts;
  if (h.length) { if (h.length > 1) { trazo(g, h, T, h.length === 4); g.strokeStyle = '#14172b'; g.lineWidth = 3.5 * k; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 1.6 * k; g.setLineDash([5 * k, 4 * k]); g.stroke(); g.setLineDash([]); } if (asas && F.marca === 'hoja') h.forEach(p => asa(p, '#14172b')); }
  for (const r of ROLES) {
    const P = F.piezas[r]; if (!P) continue;
    if (P.contorno.length) { trazo(g, P.contorno, T, true); g.fillStyle = COLOR[r] + '2e'; g.fill(); doble(COLOR[r]); }
    if (P.ends.length === 2) { trazo(g, P.ends, T); doble(COLOR[r], !C.ok); const [a, b] = P.ends.map(T); etiqueta(g, r === 'nueva' ? 'Nueva' : 'Usada', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 22 * k, COLOR[r], k, W, H); }
    if (asas) P.ends.forEach(p => asa(p, COLOR[r]));
  }
}
// Las dos siluetas superpuestas: lo rojo es el material que falta. Lleva la parte gastada a la derecha.
function diferencia(g, W, H, k, tinta, cal = calce, m = medir(), medida = C.medida) {
  let a = Silueta.level(cal.nueva, cal.axis), b = Silueta.level(cal.pts, cal.axis); const X = p => p.map(q => q[0]), ext = p => [Math.min(...X(p)), Math.max(...X(p))];
  let A = ext(a), B = ext(b); if (Math.abs(A[0] - B[0]) > Math.abs(A[1] - B[1])) { const f = p => p.map(q => [-q[0], -q[1]]); a = f(a); b = f(b); A = ext(a); B = ext(b); }
  const ys = [...a, ...b].map(q => q[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), x0 = Math.min(A[0], B[0]), x1 = Math.max(A[1], B[1]), top = 34 * k, bot = 12 * k, s = Math.min((W - 24 * k) / (x1 - x0), (H - top - bot) / (y1 - y0)), ox = (W - (x1 - x0) * s) / 2, oy = top + (H - top - bot - (y1 - y0) * s) / 2, T = q => [ox + (q[0] - x0) * s, oy + (q[1] - y0) * s];
  trazo(g, a, T, true); g.fillStyle = COLOR.usada; g.fill(); trazo(g, b, T, true); g.fillStyle = '#8d93a8'; g.fill();
  trazo(g, a, T, true); g.strokeStyle = tinta; g.lineWidth = 2 * k; g.stroke();
  if (m.lim != null && medida === 'largo') { // hasta dónde se puede gastar, medido desde la base
    const x = T([A[0] + (A[1] - A[0]) * m.lim / m.nueva, 0])[0], t = 'Límite'; g.setLineDash([7 * k, 5 * k]); g.beginPath(); g.moveTo(x, 26 * k); g.lineTo(x, H - 4 * k); g.strokeStyle = tinta; g.lineWidth = 2 * k; g.stroke(); g.setLineDash([]);
    g.font = `600 ${15 * k}px Barlow, sans-serif`; g.fillStyle = tinta; g.textBaseline = 'alphabetic'; const w = g.measureText(t).width; g.textAlign = 'left'; g.fillText(t, Math.max(4, Math.min(W - w - 4, x - w / 2)), 18 * k);
  }
}
// Con medidas de largo, los bordes de la base deben coincidir; si no, probablemente son piezas distintas.
const noCalza = () => !!calce && (calce.sobra > .12 || (C.medida === 'largo' ? calce.base < BASE : calce.calza < .1));
const perdida = () => Math.max(0, 1 - Geo.area(calce.usada) / Geo.area(calce.nueva));
function lienzoDif() {
  const box = $('c-dif'), cv = $('c-difcv'); box.hidden = !calce || !!medir().falta; if (box.hidden) return;
  const d = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; if (!w) return; cv.width = w * d; cv.height = h * d; const g = cv.getContext('2d'); g.scale(d, d); diferencia(g, w, h, 1, getComputedStyle(cv).color);
  const t = `A la silueta le falta un ${U.fmt(perdida() * 100, 0)} % de su superficie.`; cv.ariaLabel = 'Silueta de la pieza usada sobre la nueva. ' + t;
  $('c-difnota').textContent = noCalza() ? DISTINTAS : t; $('c-difnota').classList.toggle('warn', noCalza());
}

// ---------- visor de cada foto ----------
const visores = {};
function visor(id) {
  const caja = $('c-foto-' + id), cv = caja.querySelector('canvas'), v = { s: 1, x: 0, y: 0 }; let arr = null, lupa = null;
  const F = () => C.fotos[id], aFoto = p => [(p[0] - v.x) / v.s, (p[1] - v.y) / v.s], T = p => [p[0] * v.s + v.x, p[1] * v.s + v.y], at = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const tocable = p => { const f = F(); let best = null, bd = 26; const ver = (pts, de) => pts.forEach((q, i) => { const d = Geo.dist(T(q), p); if (d < bd) { bd = d; best = { pts, i, de }; } }); if (!f) return null; if (f.marca === 'hoja') ver(f.hoja.pts, 'hoja'); else for (const r of ROLES) if (f.piezas[r]) ver(f.piezas[r].ends, r); return best; };
  function pinta() {
    const f = F(); if (!f) return; const full = caja.classList.contains('full'), d = devicePixelRatio || 1;
    cv.style.height = full ? '' : Math.min(460, Math.max(200, cv.clientWidth * f.canvas.height / f.canvas.width)) + 'px';
    const w = cv.clientWidth, h = cv.clientHeight; if (!w) return; cv.width = Math.round(w * d); cv.height = Math.round(h * d); const g = cv.getContext('2d'); g.scale(d, d);
    v.s = Math.min(w / f.canvas.width, h / f.canvas.height); v.x = (w - f.canvas.width * v.s) / 2; v.y = (h - f.canvas.height * v.s) / 2;
    g.imageSmoothingQuality = 'high'; g.drawImage(f.canvas, v.x, v.y, f.canvas.width * v.s, f.canvas.height * v.s); dibujar(g, f, T, 1, w, h, true);
    if (lupa) { const R = 60, [px] = T(lupa), x = px < w / 2 ? w - R - 8 : R + 8, y = R + 8, z = Math.max(v.s * 3.5, 1); g.save(); g.beginPath(); g.arc(x, y, R, 0, 7); g.clip(); g.fillStyle = '#191b2a'; g.fillRect(x - R, y - R, 2 * R, 2 * R); g.drawImage(f.canvas, x - lupa[0] * z, y - lupa[1] * z, f.canvas.width * z, f.canvas.height * z); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - R, y); g.lineTo(x + R, y); g.moveTo(x, y - R); g.lineTo(x, y + R); g.stroke(); g.strokeStyle = COLOR.usada; g.lineWidth = 1; g.stroke(); g.restore(); g.beginPath(); g.arc(x, y, R, 0, 7); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); }
  }
  // La página se desplaza con el dedo sobre la foto, salvo que se tome un círculo.
  cv.addEventListener('touchstart', e => { const t = e.touches[0]; if (tocable(at(t))) e.preventDefault(); }, { passive: false });
  cv.addEventListener('pointerdown', e => { if (!F() || F().ocupada || !e.isPrimary) return; const p = at(e), h = tocable(p); arr = { h, ini: p, mov: false, off: h ? (q => [q[0] - p[0], q[1] - p[1]])(T(h.pts[h.i])) : null }; if (h) { cv.setPointerCapture(e.pointerId); lupa = h.pts[h.i]; pinta(); } });
  cv.addEventListener('pointermove', e => { if (!arr) return; const p = at(e); if (!arr.mov && Geo.dist(p, arr.ini) < 5) return; arr.mov = true; if (!arr.h) return; const f = F(), q = aFoto([p[0] + arr.off[0], p[1] + arr.off[1]]); lupa = arr.h.pts[arr.h.i] = [Math.max(0, Math.min(f.canvas.width, q[0])), Math.max(0, Math.min(f.canvas.height, q[1]))]; if (arr.h.de !== 'hoja') f.piezas[arr.h.de].mano = true; pinta(); resultado(); });
  const fin = e => { if (!arr) return; const a = arr; arr = null; lupa = null; if (e.type === 'pointerup' && !a.mov && !a.h) tocar(id, aFoto(at(e))); else if (a.mov && a.h) { if (a.h.de === 'hoja') rehacer(F()); cambio(); } else pinta(); };
  cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin);
  new ResizeObserver(() => { if (cv.clientWidth !== v.w) { v.w = cv.clientWidth; pinta(); } }).observe(caja);
  return visores[id] = { pinta };
}
// Al cambiar la hoja cambia el plano: se proponen de nuevo los extremos que nadie movió.
function rehacer(F) { for (const P of Object.values(F.piezas)) if (!P.mano && P.contorno.length) P.ends = extremos(F, P) ?? P.ends; C.ok = false; relacionar(); }
function tocar(id, p) {
  const F = C.fotos[id]; if (p[0] < 0 || p[1] < 0 || p[0] > F.canvas.width || p[1] > F.canvas.height) return;
  if (F.marca === 'hoja') {
    if (F.hoja.pts.length >= 4) return; F.hoja.pts.push(p);
    if (F.hoja.pts.length === 4) { F.hoja.pts = Geo.orderQuad(F.hoja.pts); F.marca = null; F.msg = Geo.isConvex(F.hoja.pts) ? '' : 'Las esquinas quedaron cruzadas. Vuelve a marcar la hoja.'; rehacer(F); }
    return cambio();
  }
  if (F.marca) {
    const P = F.piezas[F.marca] ||= { contorno: [], ends: [], mano: true }; if (P.ends.length < 2) P.ends.push(p);
    if (P.ends.length === 2) { F.msg = ''; F.marca = F.sinModelo && id === 'ambas' && !F.piezas.usada ? 'usada' : null; C.ok = false; relacionar(); }
    return cambio();
  }
  if (F.sinModelo) return;
  detectar(F, p, id === 'ambas' ? F.foco || 'usada' : id);
}

// ---------- pantalla ----------
function estado(id) {
  const F = C.fotos[id]; if (F.ocupada) return ['Buscando la hoja y la pieza…'];
  if (F.marca === 'hoja') return [F.hoja.pts.length < 4 ? `Toca la esquina ${F.hoja.pts.length + 1} de 4 de la hoja.` : 'Arrastra las esquinas de la hoja para ajustarlas.'];
  if (F.msg && !F.marca) return [F.msg, true];
  if (F.marca) return [`Marca el extremo ${(F.piezas[F.marca]?.ends.length || 0) + 1} de 2 de la ${NOMBRE[F.marca]}.`];
  if (!plano(F)) return id === 'ambas' ? ['Piezas encontradas. Si agregas una hoja a la foto, también tendrás los milímetros.'] : ['No encontré la hoja. Márcala a mano en «Corregir marcas».', true];
  return ['Arrastra los círculos si no están en los extremos. ¿Tomó otra cosa? Toca la pieza.'];
}
function pintar() {
  document.querySelectorAll('[data-cmodo]').forEach(b => { b.ariaPressed = String(b.dataset.cmodo === C.modo); });
  $('c-pares').hidden = C.modo !== 'dos'; $('c-foto-ambas').hidden = C.modo !== 'una';
  $('c-como').textContent = C.modo === 'dos' ? 'Pon una hoja A4 o carta al lado de cada pieza, a la misma altura. Toma las dos fotos desde el mismo lado.' : 'Pon la nueva y la usada juntas, sin tocarse, y toma la foto de frente. La hoja es opcional: sirve para saber los milímetros.';
  for (const id of ['nueva', 'usada', 'ambas']) {
    const caja = $('c-foto-' + id), F = C.fotos[id], q = s => caja.querySelector(s), ref = id === 'nueva' && C.guardada;
    q('.vacia').hidden = !!F || !!ref; q('.llena').hidden = !F || !!ref; q('.quitar').hidden = !F && !ref;
    if (id === 'nueva') { const g = q('.guardada'); g.hidden = !ref; if (ref) g.replaceChildren(U.el('b', { textContent: ref.nombre }), U.el('span', { textContent: `${MEDIDA[ref.modo]}: ${U.fmt(ref.medida, 1)} mm` })); }
    if (!F || ref) { caja.classList.remove('full'); continue; }
    const [t, mal] = estado(id), p = q('.estado'); p.textContent = t; p.classList.toggle('warn', !!mal); q('.hoja').value = C.hoja;
    q('.ampliar').textContent = caja.classList.contains('full') ? 'Listo' : 'Ampliar';
    const f = q('.focos'); if (f) { f.hidden = !!F.marca || F.sinModelo; f.querySelectorAll('button').forEach(b => { b.ariaPressed = String((F.foco || 'usada') === b.dataset.foco); }); }
    visores[id].pinta();
  }
  const refs = leer(REFS, []).filter(r => !r.rel), s = $('c-refs'); $('c-refbox').hidden = C.modo !== 'dos' || !refs.length || !!C.guardada || !!C.fotos.nueva;
  s.replaceChildren(U.el('option', { value: '', textContent: 'Elegir…' }), ...refs.map(r => U.el('option', { value: r.id, textContent: `${r.nombre} (${U.fmt(r.medida, 0)} mm)` })));
  $('c-aviso2').hidden = !C.aviso2; $('c-aviso2').textContent = C.aviso2;
  $('c-cambiar').hidden = !!C.guardada || !(pieza('nueva') && pieza('usada')); $('c-ejemplo').hidden = Object.values(C.fotos).some(Boolean) || !!C.guardada; $('c-demo').hidden = !C.demo; $('c-otra').hidden = !Object.values(C.fotos).some(Boolean) && !C.guardada;
  $('c-saveref').hidden = !(C.modo === 'dos' ? C.fotos.nueva : C.fotos.ambas) || !plano(foto('nueva')) || !pieza('nueva')?.contorno.length || !!C.guardada || C.demo; $('c-refdel').hidden = !C.guardada;
  resultado(); lienzoDif();
}
const CAMPOS = { 'c-medida': 'medida', 'c-forma': 'forma', 'c-limite': 'limite', 'c-nuevamm': 'nuevaMm', 'c-horas': 'horas', 'c-avisa': 'aviso', 'c-critica': 'crit', 'c-pieza': 'pieza', 'c-resp': 'resp', 'c-nota': 'nota', 'c-fecha': 'fecha' };
const llenar = () => { for (const [i, k] of Object.entries(CAMPOS)) $(i).value = C[k]; };
const cambio = () => { pintar(); guardarBorrador(); };

const hojaNueva = () => ({ mode: 'quad', preset: C.hoja, w: HOJA[C.hoja][0], h: HOJA[C.hoja][1], pts: [], swap: false });
function poner(id, canvas) { C.fotos[id] = { canvas, hoja: hojaNueva(), piezas: {}, marca: null, msg: '', ocupada: false, sinModelo: false, foco: 'usada' }; C.ok = false; C.fijo = false; C.aviso2 = ''; calce = null; $('c-msg').textContent = ''; return C.fotos[id]; }
async function subir(id, file) {
  if (!file) return; let c; const era = C;
  try { c = await U.toCanvas(file); } catch { $('c-msg').textContent = 'No pude abrir esa imagen. Prueba con una foto JPG o PNG.'; return; }
  if (era !== C) return; if (C.demo) empezar(C.modo);
  const F = poner(id, c); F.blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .93)); if (C.fotos[id] !== F) return; U.idb('put', 'cmp-' + id, F.blob); await detectar(F);
}
function empezar(modo = 'dos') {
  const o = C; C = vacio(); C.modo = modo; const l = leer(LIMITE, null); if (l) Object.assign(C, l);
  if (o && !o.demo) Object.assign(C, { medida: o.medida, resp: o.resp, hoja: o.hoja }); calce = null; $('c-save-msg').textContent = ''; $('c-msg').textContent = ''; llenar();
}
async function ejemplo() {
  empezar(); C.demo = true; Object.assign(C, { medida: 'largo', forma: 'pct', limite: '35', horas: '640', pieza: 'Diente 3 (ejemplo)', hoja: 'a4' }); llenar();
  const n = poner('nueva', demoPhoto({ piezas: [{ x: 300, y: 205, nueva: true }], vista: [[-20, -60], [1650, -90], [1760, 1240], [-190, 1180]], semilla: 11 }).canvas), u = poner('usada', demoPhoto().canvas);
  pintar(); await detectar(n); await detectar(u);
}

let bt;
function guardarBorrador() {
  clearTimeout(bt); if (C.demo) return;
  bt = setTimeout(() => U.idb('put', 'cmp', JSON.stringify({ at: Date.now(), C: { ...C, fotos: Object.fromEntries(Object.entries(C.fotos).map(([id, F]) => [id, F && { hoja: F.hoja, marca: F.marca, foco: F.foco, msg: F.msg, sinModelo: F.sinModelo, ocupada: F.ocupada, piezas: Object.fromEntries(Object.entries(F.piezas).filter(e => e[1]).map(([r, P]) => [r, { contorno: P.contorno, ends: P.ends, mano: P.mano }])) }])) } })), 400);
}
async function recuperar() {
  const antes = C, t = await U.idb('get', 'cmp'); if (!t) return;
  try {
    const { at, C: d } = JSON.parse(t); if (Date.now() - at > 7 * 864e5) return;
    const fotos = {}; for (const [id, F] of Object.entries(d.fotos)) { const b = F && await U.idb('get', 'cmp-' + id); fotos[id] = b ? { ...F, blob: b, canvas: await U.toCanvas(b) } : null; }
    if (C !== antes || C.demo || Object.values(C.fotos).some(Boolean)) return;
    C = { ...vacio(), ...d, fotos }; relacionar(true); llenar(); pintar();
    for (const F of Object.values(fotos)) if (F?.ocupada) await detectar(F);
  } catch {}
}

// ---------- guardar ----------
function registro(m) {
  return { pieza: C.pieza.trim(), equipo: '', fam: null, modelo: '', tipo: null, senales: [], resp: C.resp.trim(), fecha: C.fecha || U.today(), horas: U.hours(C.horas), nota: C.nota.trim(), aviso: U.num(C.aviso) ?? 75, crit: U.num(C.crit) ?? 90, foto: null, creado: Date.now(),
    comparacion: { forma: C.forma, valor: U.num(C.limite) }, medidas: [{ nombre: MEDIDA[C.medida], tipo: m.tipo, valor: +m.usada.toFixed(2), error: +m.error.toFixed(2), nueva: +m.nueva.toFixed(2), limite: m.lim == null ? null : +m.lim.toFixed(2) }] };
}
// Las fotos con sus marcas y las siluetas superpuestas, en una sola imagen.
function lamina(ancho) {
  const W = ancho, k = W / 1100, fs = C.modo === 'una' ? [C.fotos.ambas] : [C.guardada ? null : C.fotos.nueva, C.fotos.usada].filter(Boolean), w = W / fs.length, h = Math.round(Math.max(...fs.map(F => w * F.canvas.height / F.canvas.width))), alto = Math.min(h, Math.round(W * .8)), hd = calce ? Math.round(W * .3) : 0, c = U.el('canvas', { width: W, height: alto + hd }), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, alto + hd); g.imageSmoothingQuality = 'high';
  fs.forEach((F, i) => { const s = Math.min((w - 4) / F.canvas.width, alto / F.canvas.height), x = i * w + (w - F.canvas.width * s) / 2, y = (alto - F.canvas.height * s) / 2, T = p => [p[0] * s + x, p[1] * s + y]; g.save(); g.beginPath(); g.rect(i * w, 0, w, alto); g.clip(); g.drawImage(F.canvas, x, y, F.canvas.width * s, F.canvas.height * s); dibujar(g, F, T, k, W, alto, false); g.restore(); });
  if (calce) { g.save(); g.translate(0, alto + 8 * k); diferencia(g, W, hd - 16 * k, k, '#14172b'); g.restore(); }
  return new Promise(r => c.toBlob(r, 'image/jpeg', .88));
}
function iniciar(util) {
  U = util; C = vacio(); empezar();
  for (const id of ['nueva', 'usada', 'ambas']) {
    const caja = $('c-foto-' + id); caja.append($('c-plantilla').content.cloneNode(true)); caja.querySelector('h3').textContent = id === 'ambas' ? 'Las dos piezas' : id === 'nueva' ? 'Pieza nueva' : 'Pieza usada';
    if (id !== 'ambas') caja.querySelector('.focos').remove(); if (id !== 'nueva') caja.querySelector('.guardada').remove();
    visor(id); const q = s => caja.querySelector(s), F = () => C.fotos[id];
    caja.querySelectorAll('input[type=file]').forEach(i => { i.onchange = () => { subir(id, i.files[0]); i.value = ''; }; });
    if (!matchMedia('(pointer:coarse)').matches) q('.camara').hidden = true;
    caja.addEventListener('dragover', e => e.preventDefault()); caja.addEventListener('drop', e => { e.preventDefault(); subir(id, e.dataTransfer.files[0]); });
    q('.quitar').onclick = () => { if (id === 'nueva') C.guardada = null; C.fotos[id] = null; C.ok = false; C.fijo = false; C.aviso2 = ''; calce = null; U.idb('put', 'cmp-' + id, null); cambio(); };
    q('.ampliar').onclick = () => { caja.classList.toggle('full'); document.body.classList.toggle('fijo', caja.classList.contains('full')); pintar(); };
    q('.hoja').onchange = e => { C.hoja = e.target.value; for (const f of Object.values(C.fotos)) if (f) { [f.hoja.w, f.hoja.h] = HOJA[C.hoja]; f.hoja.preset = C.hoja; rehacer(f); } cambio(); };
    q('.m-hoja').onclick = () => { const f = F(); f.marca = 'hoja'; f.hoja.pts = []; f.hoja.swap = false; f.msg = ''; C.ok = false; calce = null; cambio(); };
    q('.girar').onclick = () => { F().hoja.swap = !F().hoja.swap; rehacer(F()); cambio(); };
    q('.m-pieza').onclick = () => { const f = F(), r = id === 'ambas' ? f.foco || 'usada' : id; f.turno = (f.turno || 0) + 1; f.marca = r; f.msg = ''; const P = f.piezas[r]; f.piezas[r] = { contorno: P?.contorno ?? [], region: P?.region, k: P?.k, ends: [], mano: true }; C.ok = false; cambio(); };
    q('.auto').onclick = () => { const f = F(); f.marca = null; f.hoja = hojaNueva(); f.piezas = {}; f.sinModelo = false; C.fijo = false; detectar(f); };
    caja.querySelectorAll('[data-foco]').forEach(b => { b.onclick = () => { F().foco = b.dataset.foco; pintar(); }; });
  }
  document.querySelectorAll('[data-cmodo]').forEach(b => { b.onclick = () => { if (C.modo === b.dataset.cmodo) return; if (C.demo) empezar(b.dataset.cmodo); C.modo = b.dataset.cmodo; C.guardada = null; C.ok = false; C.fijo = false; C.aviso2 = ''; relacionar(); cambio(); }; });
  for (const [i, k] of Object.entries(CAMPOS)) $(i).addEventListener('input', () => {
    C[k] = $(i).value; if (k === 'medida') { for (const F of Object.values(C.fotos)) if (F) for (const P of Object.values(F.piezas)) { if (P.contorno.length) { P.mano = false; P.ends = extremos(F, P) ?? P.ends; } } if (C.guardada && C.guardada.modo !== C.medida) C.guardada = null; C.ok = false; relacionar(); }
    if (!C.demo && ['forma', 'limite'].includes(k)) escribir(LIMITE, { forma: C.forma, limite: C.limite });
    if (k === 'medida') pintar(); else { resultado(); lienzoDif(); } guardarBorrador();
  });
  $('c-ejemplo').onclick = ejemplo; $('c-cambiar').onclick = () => { C.fijo = true; C.aviso2 = ''; cambiarRoles(); C.ok = false; relacionar(); cambio(); };
  $('c-otra').onclick = () => { const g = C.demo ? null : C.guardada, m = C.modo; empezar(m); C.guardada = g; for (const id of ['nueva', 'usada', 'ambas']) U.idb('put', 'cmp-' + id, null); cambio(); $('v-comparar').scrollIntoView(); };
  $('c-refs').onchange = e => { const r = leer(REFS, []).find(x => x.id === e.target.value); if (!r) return; C.guardada = r; C.medida = r.modo; if (r.limite) Object.assign(C, { forma: r.forma, limite: r.limite }); llenar(); C.ok = false; const F = C.fotos.usada; if (F) rehacer(F); cambio(); };
  $('c-refdel').onclick = () => { const b = $('c-refdel'); if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = '¿Borrar la pieza guardada?'; setTimeout(() => { delete b.dataset.ok; b.textContent = 'Borrar esta pieza guardada'; }, 4000); return; } escribir(REFS, leer(REFS, []).filter(r => r.id !== C.guardada.id)); C.guardada = null; C.ok = false; calce = null; cambio(); };
  $('c-refgo').onclick = () => {
    const F = foto('nueva'), P = pieza('nueva'), nombre = $('c-refnom').value.trim(), out = $('c-refmsg'); if (!nombre) { out.textContent = 'Escribe un nombre para reconocerla.'; return $('c-refnom').focus(); }
    if (!C.ok) return out.textContent = 'Primero revisa las marcas y pulsa «Están bien».';
    const m = Geo.measure({ kind: 'dist', pts: P.ends }, F.hoja, sigma(F)), r = { id: 'n' + Date.now().toString(36), nombre, modo: C.medida, medida: +m.v.toFixed(2), error: +m.u.toFixed(2), forma: C.forma, limite: C.limite, contorno: Silueta.resample(enPlano(F, P.contorno), 200).map(p => p.map(v => +v.toFixed(1))) };
    if (!escribir(REFS, [...leer(REFS, []), r])) return out.textContent = 'No se pudo guardar en este navegador.';
    $('c-refnom').value = ''; out.textContent = `Guardada en este dispositivo. La próxima vez elígela en «Pieza nueva» y toma solo la foto de la usada.`;
  };
  const listo = out => { const m = medir(); if (m.falta) out.textContent = m.falta; else if (!C.ok) out.textContent = 'Primero revisa las marcas y pulsa «Están bien».'; else return m; return null; };
  $('c-save').onclick = async () => {
    const out = $('c-save-msg'), b = $('c-save'); if (C.demo) return out.textContent = 'Este es el ejemplo. Pulsa «Comparar otra» para usar tus fotos.';
    if (!C.pieza.trim()) { out.textContent = 'Escribe un nombre para la pieza.'; return $('c-pieza').focus(); }
    const m = listo(out); if (!m) return; b.disabled = true; out.textContent = 'Guardando…';
    try { const extra = await U.guardar(registro(m), () => lamina(1500)); out.replaceChildren(`Guardada.${extra} `, U.el('a', { href: '#historial', textContent: 'Ver historial' })); } catch { out.textContent = 'No se pudo guardar. Tus marcas siguen aquí; inténtalo de nuevo.'; }
    b.disabled = false;
  };
  $('c-pdf').onclick = () => { const m = listo($('c-save-msg')); if (m) U.report(registro(m), () => lamina(1800), $('c-pdf'), $('c-save-msg'), C.demo); };
  new ResizeObserver(lienzoDif).observe($('c-difcv')); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', lienzoDif);
  addEventListener('keydown', e => { if (e.key === 'Escape') { document.querySelectorAll('.foto.full').forEach(c => c.classList.remove('full')); document.body.classList.remove('fijo'); pintar(); } });
  pintar(); recuperar();
}
return { iniciar, ver: () => C && pintar(), calce: () => calce, diferencia, etiqueta, BASE, REFS, MEDIDA, leer, escribir, descargas: si => { $('c-pdf').hidden = !si; } };
})();
