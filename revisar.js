// Pantalla «Revisar»: una sola foto de una sola pieza. Compara su silueta con la pieza nueva registrada.
// Las piezas nuevas se registran una vez en «Piezas nuevas» y quedan en este dispositivo.
const Revisar = (() => {
let U, bajar = false;
const $ = id => document.getElementById(id);
const { leer, escribir, REFS, MEDIDA, BASE } = Comparar, ULTIMA = 'desgaste-ultima';
const HOJAS = { a4: [297, 210], carta: [279.4, 215.9] }, AZUL = '#2f40c4', ROJO = '#cf3a0a';
let V = null;            // revisión en curso: { canvas, ref, demo, hoja, reg, k, contorno, cal, ... }
let N = null;            // registro en curso
const refs = () => leer(REFS, []).filter(r => r.limite);
const elegida = () => { const l = refs(), id = leer(ULTIMA, null); return l.find(r => r.id === id) ?? l.at(-1); };

// ---------- foto ----------
function reducida(c0, max) {
  const k = Math.min(1, max / Math.max(c0.width, c0.height)), c = U.el('canvas', { width: Math.round(c0.width * k), height: Math.round(c0.height * k) }), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(c0, 0, 0, c.width, c.height); return { k, c, img: () => g.getImageData(0, 0, c.width, c.height) };
}
function buscarHoja(canvas, preset) {
  const { k, img } = reducida(canvas, 1200), [w, h] = HOJAS[preset], q = Detector.findSheet(img(), w, h);
  return q && { mode: 'quad', w, h, swap: q.swap, pts: q.pts.map(p => [p[0] / k, p[1] / k]) };
}
// Separa la pieza y deja su contorno en puntos de la foto. Devuelve un texto si algo falla.
async function separar(X, p) {
  const vigente = X.turno = (X.turno || 0) + 1, { k, c, img } = reducida(X.canvas, 1024), hoja = X.hoja ? X.hoja.pts.map(a => [a[0] * k, a[1] * k]) : null;
  let r; try { r = p ? await Detector.pieceAt(c, [p[0] * k, p[1] * k], hoja, true) : await Detector.findPiece(c, img(), hoja, () => X.turno !== vigente); } catch { return 'sin modelo'; }
  if (X.turno !== vigente) return 'viejo'; if (!r) return 'nada';
  const n = Math.max(1, Math.ceil(r.edge.length / 400)); X.reg = r; X.k = k; X.contorno = r.edge.filter((_, i) => i % n === 0).map(q => [(q[0] + .5) / k, (q[1] + .5) / k]);
  X.cortada = r.cut > .02; return '';
}
const plano = X => X.hoja ? Geo.calibrate(X.hoja) : null;
const enPlano = (X, pts) => { const H = plano(X); return H ? pts.map(p => Geo.apply(H, p)) : pts; };
const sigma = X => Math.max(1, Math.max(X.canvas.width, X.canvas.height) / 1600);
const FALLA = { nada: 'No encontré la pieza. Tócala en la foto.', 'sin modelo': 'La detección no está disponible aquí. Abre la app desde su dirección web, o usa «comparar dos fotos» y marca los extremos a mano.' };

// ---------- cálculo ----------
function calcular() {
  const { ref } = V, H = plano(V), libre = !H || !!ref.rel; V.cal = V.m = null; V.error = '';
  if (!V.contorno) return;
  if (libre && ref.modo !== 'largo') { V.error = ref.rel ? 'Esta pieza se registró sin medidas. Regístrala de nuevo con una hoja al lado.' : 'No encuentro la hoja. Esta pieza se gasta en el ancho, y sin una hoja al lado no se puede medir.'; return; }
  const cal = V.cal = Silueta.align(ref.contorno, enPlano(V, V.contorno), libre); cal.nueva = ref.contorno; cal.usada = cal.pts;
  V.distinta = cal.sobra > .12 || (ref.modo === 'largo' ? cal.base < BASE : cal.calza < .1);
  const e = Detector.ends(V.reg, ref.modo, H, V.k, ref.modo === 'largo' ? cal.usedAxis : null); if (!e) { V.error = 'No pude medir esta pieza. Toma otra foto.'; return; }
  const [a, b] = enPlano(V, e), usada = Geo.dist(a, b) * cal.escala, nueva = ref.medida;
  // Sin hoja, el tamaño sale de la parte sin gastar y una foto inclinada acorta el largo: el margen cubre unos 20° de inclinación.
  const error = libre ? nueva * (H ? .025 : .06) : Math.hypot(Geo.measure({ kind: 'dist', pts: e }, V.hoja, sigma(V)).u, ref.error || 0);
  const lim = Silueta.limit(ref.forma, U.num(ref.limite), nueva), w = Geo.wear(usada, error, nueva, lim);
  V.m = { usada, nueva, error, lim, w, tipo: ref.rel ? 'rel' : 'dist', libre, st: Geo.status(w, 75, 90), igual: nueva - usada <= Math.max(nueva * .02, libre ? nueva * .03 : Math.min(error, nueva * .03)) };
  if (usada > nueva + error * 1.5) V.distinta = true;
}
const partes = l => { const d = Math.max(0, Math.min(100, Math.round(l * 100))); return [d, 100 - d]; };

// ---------- dibujo ----------
// La pieza de la foto en naranja y, en línea punteada azul, hasta dónde llegaba cuando era nueva.
function pintarFoto(g, X, s, x0, y0, k, W, H) {
  const T = p => [p[0] * s + x0, p[1] * s + y0], camino = pts => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...T(p))); g.closePath(); }, doble = (c, d) => { g.lineJoin = 'round'; g.setLineDash([]); g.strokeStyle = '#fff'; g.lineWidth = 5 * k; g.stroke(); if (d) g.setLineDash([9 * k, 6 * k]); g.strokeStyle = c; g.lineWidth = 2.6 * k; g.stroke(); g.setLineDash([]); };
  g.imageSmoothingQuality = 'high'; g.drawImage(X.canvas, x0, y0, X.canvas.width * s, X.canvas.height * s);
  if (X.hoja) { camino(X.hoja.pts); g.strokeStyle = '#14172b'; g.lineWidth = 3 * k; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 1.4 * k; g.stroke(); }
  if (X.cal && !X.distinta && !X.m?.igual) {
    const back = X.hoja && (d => Geo.homography([[0, 0], [d[0], 0], d, [0, d[1]]], X.hoja.pts))(Geo.quadDims(X.hoja)), pts = X.cal.nueva.map(X.cal.vuelta).map(p => back ? Geo.apply(back, p) : p);
    camino(pts); g.fillStyle = ROJO + '59'; g.save(); const r = new Path2D(); r.rect(0, 0, W, H); X.contorno.forEach((p, i) => r[i ? 'lineTo' : 'moveTo'](...T(p))); r.closePath(); g.clip(r, 'evenodd'); g.fill(); g.restore(); camino(pts); doble(AZUL, true);
  }
  if (X.contorno) { camino(X.contorno); doble(X === N || X.m?.igual ? AZUL : ROJO); }
}
function lienzo(cv, X) {
  const w = cv.clientWidth; if (!w || !X) return; const h = Math.min(w * X.canvas.height / X.canvas.width, Math.max(320, innerHeight * .6)), d = devicePixelRatio || 1; cv.style.height = h + 'px'; cv.width = Math.round(w * d); cv.height = Math.round(h * d);
  const g = cv.getContext('2d'), s = Math.min(w / X.canvas.width, h / X.canvas.height); g.scale(d, d); X.vista = { s, x: (w - X.canvas.width * s) / 2, y: (h - X.canvas.height * s) / 2 }; pintarFoto(g, X, s, X.vista.x, X.vista.y, 1, w, h);
}

// ---------- revisar ----------
function resultado() {
  const { el, fmt } = U, box = $('r-res'), nota = $('r-nota'), m = V.m, u = V.ref.rel ? '%' : 'mm'; $('r-acc').hidden = true; $('r-sim').hidden = !V.demo; nota.textContent = '';
  const cartel = (st, t, sub, ico) => el('div', { className: 'verdict s-' + st }, el('i', { textContent: ico ?? U.VERDICT[st][0], ariaHidden: 'true' }), el('div', {}, t, el('small', { textContent: sub })));
  if (V.ocupada) return box.replaceChildren(cartel('none', 'Revisando la foto…', 'Buscando la pieza y comparándola con la nueva.', '…'));
  if (V.error || !m) return box.replaceChildren(cartel('odd', 'No se pudo revisar', V.error || FALLA.nada));
  if (V.distinta) { nota.textContent = 'Si la app tomó otra cosa, toca la pieza en la foto.'; return box.replaceChildren(cartel('odd', 'No coincide con la registrada', `La silueta no se parece a «${V.ref.nombre}». Comprueba que sea esa pieza, que se vea entera y de lado, y toma otra foto.`)); }
  const out = [], [d, q] = partes(m.w.life ?? 0), n1 = v => fmt(v, 1);
  if (m.igual) out.push(cartel('ok', 'Está nueva', 'No se ve desgaste en la foto.'));
  else out.push(cartel(m.st, U.VERDICT[m.st][1], U.ADVICE[m.st]), el('div', { className: 'cifras s-' + m.st }, el('p', {}, el('b', { textContent: d + ' %' }), 'desgastada'), el('p', {}, el('b', { textContent: q + ' %' }), 'de vida útil le queda')));
  if (!m.igual) { const f = el('div'); f.style.width = d + '%'; out.push(el('div', { className: 's-' + m.st }, el('div', { className: 'bar' }, f))); }
  const filas = [['Comparada con', V.ref.nombre], [MEDIDA[V.ref.modo] + ' de la nueva', `${n1(m.nueva)} ${u}`], [MEDIDA[V.ref.modo] + ' de esta', `${n1(m.usada)} ± ${n1(m.error)} ${u}`], ['Se permite hasta', `${n1(m.lim)} ${u}`]];
  out.push(el('details', {}, el('summary', { textContent: 'Ver medidas' }), el('dl', { className: 'datos' }, ...filas.map(([a, b]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: b }))))));
  if (!plano(V)) out.splice(m.igual ? 1 : 3, 0, el('p', { className: 'note', textContent: m.igual ? 'Resultado aproximado: la foto no tiene una hoja al lado.' : `Aproximado: sin una hoja al lado, puede variar en ±${fmt(m.w.lu * 100, 0)} puntos o más si la foto está inclinada.` }));
  box.replaceChildren(...out); $('r-acc').hidden = false; $('r-pdf').hidden = !bajar; nota.textContent = (m.igual ? 'La línea azul es la pieza.' : 'Naranja: la pieza hoy. Azul punteado: cómo era nueva.') + ' ¿Tomó otra cosa? Toca la pieza.';
  if (V.cortada) nota.textContent = 'La pieza sale cortada en la foto. Tómala de nuevo, entera, para que el resultado sirva.';
}
const ver = () => {
  const l = refs(), e = elegida(); $('r-inicio').hidden = !!V; $('r-fin').hidden = !V;
  $('r-falta').hidden = !!l.length; $('r-tipos').hidden = !l.length; $('r-demo').hidden = l.length > 0; $('r-inicio').querySelector('.big').hidden = $('r-como').hidden = !l.length;
  $('r-chips').replaceChildren(...l.map(r => { const b = U.el('button', { textContent: r.nombre, onclick: () => { escribir(ULTIMA, r.id); ver(); } }); b.ariaPressed = String(r.id === e.id); return b; }));
  if (e) $('r-como').textContent = e.modo === 'largo' ? 'Toma la foto de lado y bien de frente a la pieza, entera. Una hoja A4 o carta al lado la hace más exacta.' : 'Toma la foto con una hoja A4 o carta al lado: esta pieza la necesita para medirse.';
  if (V) { resultado(); lienzo($('r-cv'), V); } lista(); if (N) lienzo($('p-cv'), N);
};
async function revisar(canvas, ref, demo = false) {
  const X = V = { canvas, ref, demo, ocupada: true }; $('r-msg').textContent = ''; $('r-id').value = ''; ver(); scrollTo(0, 0); await new Promise(r => setTimeout(r, 40)); if (V !== X) return;
  X.hoja = buscarHoja(canvas, ref.hoja || 'a4'); await terminar(X);
}
async function terminar(X, p) {
  X.ocupada = true; ver(); const f = await separar(X, p); if (V !== X || f === 'viejo') return; X.ocupada = false;
  if (f) { X.contorno = null; X.cal = X.m = null; X.error = FALLA[f]; } else { calcular(); }
  $('r-msg').textContent = ''; $('r-save').disabled = false; ver();
}
async function abrir(file, out) { try { return await U.toCanvas(file); } catch { out.textContent = 'No pude abrir esa imagen. Prueba con una foto JPG o PNG.'; return null; } }
function registro() {
  const { m, ref } = V, ahora = new Date();
  return { pieza: $('r-id').value.trim() || `${ref.nombre} ${ahora.toLocaleDateString('es-CL')} ${ahora.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}`, equipo: '', fam: null, modelo: '', tipo: null, senales: [], resp: '', fecha: U.today(), horas: null, nota: `Revisada con una foto contra «${ref.nombre}»${m.libre && !plano(V) ? ', sin hoja (aproximado)' : ''}.`, aviso: 75, crit: 90, foto: null, creado: Date.now(),
    comparacion: { forma: ref.forma, valor: U.num(ref.limite) }, medidas: [{ nombre: MEDIDA[ref.modo], tipo: m.tipo, valor: +m.usada.toFixed(2), error: +m.error.toFixed(2), nueva: m.nueva, limite: +m.lim.toFixed(2) }] };
}
function lamina(W) {
  const k = W / 1100, h = Math.min(Math.round(W * V.canvas.height / V.canvas.width), Math.round(W * .8)), hd = Math.round(W * .28), c = U.el('canvas', { width: W, height: h + hd }), g = c.getContext('2d'), s = Math.min(W / V.canvas.width, h / V.canvas.height);
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, h + hd); pintarFoto(g, V, s, (W - V.canvas.width * s) / 2, (h - V.canvas.height * s) / 2, k, W, h); g.save(); g.translate(0, h + 8 * k); Comparar.diferencia(g, W, hd - 16 * k, k, '#14172b', V.cal, V.m, V.ref.modo); g.restore();
  return new Promise(r => c.toBlob(r, 'image/jpeg', .88));
}

// ---------- piezas nuevas ----------
const limiteTexto = r => ({ pct: `se permite gastar ${r.limite} %`, mm: `se permite gastar ${r.limite} mm`, min: `mínimo ${r.limite} mm` })[r.forma];
function lista() {
  const { el, fmt } = U, l = refs();
  $('p-lista').replaceChildren(...(l.length ? l.map(r => {
    const cv = el('canvas', { width: 192, height: 112, ariaHidden: 'true' }), g = cv.getContext('2d'), p = Silueta.level(r.contorno, Silueta.axis(r.contorno).t), X = p.map(q => q[0]), Y = p.map(q => q[1]), x0 = Math.min(...X), y0 = Math.min(...Y), w = Math.max(...X) - x0, h = Math.max(...Y) - y0, s = Math.min(184 / w, 104 / h);
    g.beginPath(); p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo']((q[0] - x0) * s + (192 - w * s) / 2, (q[1] - y0) * s + (112 - h * s) / 2)); g.closePath(); g.fillStyle = '#8d93a8'; g.fill();
    const del = el('button', { textContent: 'Borrar' }); del.onclick = () => { if (!del.dataset.ok) { del.dataset.ok = 1; del.textContent = '¿Borrar?'; setTimeout(() => { delete del.dataset.ok; del.textContent = 'Borrar'; }, 4000); return; } escribir(REFS, leer(REFS, []).filter(x => x.id !== r.id)); ver(); };
    return el('div', { className: 'reg' }, cv, el('div', {}, el('b', { textContent: r.nombre }), el('small', { textContent: [!r.rel && `${MEDIDA[r.modo]}: ${fmt(r.medida, 0)} mm`, limiteTexto(r)].filter(Boolean).join(', ') })), el('div', { className: 'acts' }, el('button', { textContent: 'Enviar a otro teléfono', onclick: () => enviar(r) }), del));
  }) : [el('p', { className: 'note', textContent: 'Todavía no hay ninguna.' })]));
}
// La pieza viaja dentro del enlace: así llega a otro teléfono sin servidor.
async function enviar(r) {
  const c = Silueta.resample(r.contorno, 110), z = 1000 / Math.max(...c.flat().map(Math.abs)), d = { v: 1, n: r.nombre, m: r.modo, l: r.medida, e: r.error, f: r.forma, t: r.limite, h: r.hoja, r: r.rel ? 1 : 0, z, c: c.flat().map(v => Math.round(v * z)) };
  const b = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(d)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), url = `${location.href.split('#')[0]}#recibir=${b}`, out = $('p-aviso');
  try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: r.nombre, text: `Pieza nueva para la app de desgaste: ${r.nombre}`, url }); else { await navigator.clipboard.writeText(url); out.textContent = 'Enlace copiado. Pégalo en un mensaje y ábrelo en el otro teléfono.'; } } catch (e) { if (e.name !== 'AbortError') out.textContent = 'No se pudo compartir el enlace desde este navegador.'; }
}
function recibir() {
  const t = location.hash.match(/^#recibir=([\w-]+)$/)?.[1]; if (!t) return;
  let msg = 'El enlace de la pieza está incompleto. Pide que te lo envíen de nuevo.';
  try {
    const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))), ok = v => typeof v === 'number' && Number.isFinite(v);
    if (typeof d.n === 'string' && Object.hasOwn(MEDIDA, d.m) && ['pct', 'mm', 'min'].includes(d.f) && ok(d.l) && d.l > 0 && ok(d.z) && d.z > 0 && Array.isArray(d.c) && d.c.length === 220 && d.c.every(ok) && Silueta.limit(d.f, U.num(d.t), d.l)) {
      const r = { nombre: d.n.slice(0, 60), modo: d.m, medida: d.l, error: ok(d.e) ? Math.abs(d.e) : 0, forma: d.f, limite: String(U.num(d.t)).replace('.', ','), hoja: d.h === 'carta' ? 'carta' : 'a4', rel: !!d.r, contorno: Array.from({ length: 110 }, (_, i) => [d.c[2 * i] / d.z, d.c[2 * i + 1] / d.z]) };
      const l = leer(REFS, []), ya = l.find(x => x.nombre === r.nombre && x.medida === r.medida && x.forma === r.forma && x.limite === r.limite); r.id = ya?.id ?? 'n' + Date.now().toString(36);
      if (ya || escribir(REFS, [...l, r])) { escribir(ULTIMA, r.id); msg = `«${r.nombre}» quedó registrada en este teléfono: ${limiteTexto(r)}. Ya puedes revisar piezas en «Revisar».`; } else msg = 'No se pudo guardar la pieza en este navegador.';
    }
  } catch {}
  history.replaceState(null, '', '#piezas'); $('p-aviso').textContent = msg; dispatchEvent(new Event('hashchange'));
}
async function registrar(file) {
  if (!file) return; $('p-aviso').textContent = ''; const c = await abrir(file, $('p-nota')); if (!c) return;
  const X = N = { canvas: c }; $('p-cv').hidden = false; $('p-fotos').hidden = true; $('p-datos').hidden = true; $('p-nota').textContent = 'Buscando la pieza…'; lienzo($('p-cv'), X); await new Promise(r => setTimeout(r, 40));
  X.hoja = buscarHoja(c, $('p-hoja').value); await separarNueva(X);
}
async function separarNueva(X, p) {
  $('p-nota').textContent = 'Buscando la pieza…'; const f = await separar(X, p); if (N !== X || f === 'viejo') return;
  if (f) X.contorno = null; $('p-nota').textContent = f ? FALLA[f] : X.cortada ? 'La pieza sale cortada. Toma otra foto donde se vea entera.' : 'Comprueba que la línea azul siga el borde de la pieza. Si tomó otra cosa, toca la pieza.'; $('p-datos').hidden = f === 'sin modelo'; if (f === 'sin modelo') $('p-fotos').hidden = false; lienzo($('p-cv'), X); datosNueva();
}
function datosNueva() {
  if (!N) return null; const modo = $('p-modo').value, forma = $('p-forma').value, H = plano(N), out = $('p-res'); $('p-mmbox').hidden = !!H; $('p-uni').textContent = forma === 'pct' ? '%' : 'mm'; out.textContent = ''; if (!N.contorno) return null;
  const e = Detector.ends(N.reg, modo, H, N.k); if (!e) return null; const mm = U.num($('p-mm').value), [a, b] = enPlano(N, e), d = Geo.dist(a, b), rel = !H && !(mm > 0), medida = H ? d : rel ? 100 : mm, z = medida / d;
  if (rel && forma !== 'pct') { out.textContent = 'Para un límite en mm, escribe cuánto mide la pieza o toma la foto con una hoja al lado.'; return { falta: out.textContent }; }
  const limite = $('p-limite').value.trim(), v = U.num(limite), lim = Silueta.limit(forma, v, medida); if (v != null && !lim) out.textContent = 'Ese límite no sirve: debe dejar una medida mayor que cero y menor que la de la pieza nueva.';
  else out.textContent = [H && `${MEDIDA[modo]} medido con la hoja: ${U.fmt(medida, 0)} mm.`, !H && 'No veo una hoja en la foto: el resultado será en porcentaje' + (rel ? '.' : ' y milímetros.'), lim && !rel && `Se cambia al llegar a ${U.fmt(lim, 0)} mm.`].filter(Boolean).join(' ');
  if (rel && modo !== 'largo') return { falta: 'Las piezas que se gastan en el ancho o el diámetro necesitan una hoja al lado.' };
  return { lim, ref: { id: 'n' + Date.now().toString(36), modo, medida: +medida.toFixed(2), error: H ? +Geo.measure({ kind: 'dist', pts: e }, N.hoja, sigma(N)).u.toFixed(2) : +(medida * .01).toFixed(2), forma, limite, hoja: $('p-hoja').value, rel, contorno: Silueta.resample(enPlano(N, N.contorno), 200).map(p => p.map(q => +(q * z).toFixed(2))) } };
}
function cerrarRegistro() { N = null; $('p-cv').hidden = $('p-datos').hidden = true; $('p-fotos').hidden = false; $('p-nota').textContent = $('p-msg').textContent = ''; for (const i of ['p-nombre', 'p-mm', 'p-limite']) $(i).value = ''; }

function iniciar(util) {
  U = util;
  const toque = (cv, X, f) => cv.addEventListener('click', e => { const x = X(); if (!x?.vista || x.ocupada) return; const b = cv.getBoundingClientRect(), p = [(e.clientX - b.left - x.vista.x) / x.vista.s, (e.clientY - b.top - x.vista.y) / x.vista.s]; if (p[0] >= 0 && p[1] >= 0 && p[0] <= x.canvas.width && p[1] <= x.canvas.height) f(x, p); });
  toque($('r-cv'), () => V, terminar); toque($('p-cv'), () => N, separarNueva);
  if (!matchMedia('(pointer:coarse)').matches) $('r-cam').hidden = $('p-cam').hidden = true;
  document.querySelectorAll('#v-revisar input[type=file]').forEach(i => { i.onchange = async () => { const f = i.files[0], ref = elegida(); i.value = ''; if (!f || !ref) return; const c = await abrir(f, $('r-como')); if (c) revisar(c, ref); }; });
  document.querySelectorAll('#v-piezas input[type=file]').forEach(i => { i.onchange = () => { const f = i.files[0]; i.value = ''; registrar(f); }; });
  $('r-demo').onclick = () => revisar(demoPhoto().canvas, { nombre: 'Diente nuevo (ejemplo)', modo: 'largo', medida: 320, error: 1, forma: 'pct', limite: '25', contorno: demoNueva() }, true);
  $('r-otra').onclick = () => { V = null; ver(); scrollTo(0, 0); };
  $('r-save').onclick = async () => {
    const out = $('r-msg'), b = $('r-save'); if (V.demo) return out.textContent = 'Este es el ejemplo. Pulsa «Revisar otra pieza» para usar tus fotos.';
    b.disabled = true; out.textContent = 'Guardando…'; try { const extra = await U.guardar(registro(), () => lamina(1400)); out.replaceChildren(`Guardada.${extra} `, U.el('a', { href: '#historial', textContent: 'Ver historial' })); } catch { out.textContent = 'No se pudo guardar. Inténtalo de nuevo.'; b.disabled = false; }
  };
  $('r-pdf').onclick = () => U.report(registro(), () => lamina(1700), $('r-pdf'), $('r-msg'), V.demo);
  for (const i of ['p-modo', 'p-mm', 'p-forma', 'p-limite']) $(i).addEventListener('input', datosNueva);
  $('p-datos').addEventListener('input', () => { $('p-msg').textContent = ''; });
  $('p-hoja').onchange = () => { if (N) { N.hoja = buscarHoja(N.canvas, $('p-hoja').value); lienzo($('p-cv'), N); datosNueva(); } };
  $('p-cancel').onclick = cerrarRegistro;
  $('p-save').onclick = () => {
    const d = datosNueva(), out = $('p-msg'), nombre = $('p-nombre').value.trim(); if (!d) return out.textContent = 'Falta la pieza: tócala en la foto.'; if (d.falta) return out.textContent = d.falta;
    if (!nombre) { out.textContent = 'Escribe un nombre para la pieza.'; return $('p-nombre').focus(); } if (!d.lim) { out.textContent = 'Escribe hasta cuándo se permite el desgaste.'; return $('p-limite').focus(); }
    if (!escribir(REFS, [...leer(REFS, []), { ...d.ref, nombre }])) return out.textContent = 'No se pudo guardar en este navegador.';
    escribir(ULTIMA, d.ref.id); cerrarRegistro(); V = null; location.hash = '#revisar';
  };
  addEventListener('hashchange', recibir); new ResizeObserver(() => { if (V) lienzo($('r-cv'), V); }).observe($('r-fin')); new ResizeObserver(() => { if (N) lienzo($('p-cv'), N); }).observe($('p-form'));
  recibir(); ver();
}
return { iniciar, ver: () => U && ver(), descargas: si => { bajar = si; if (V) $('r-pdf').hidden = !si; }, estado: () => V };
})();
