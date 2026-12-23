// Pantallas: inicio (una foto y las revisiones), resultado (un color y un número) y los datos de la pieza nueva, que se escriben una vez.
(() => {
const $ = id => document.getElementById(id), PIEZAS = 'desgaste2-piezas', ELEGIDA = 'desgaste2-elegida';
const el = (t, p = {}, ...h) => { const e = Object.assign(document.createElement(t), p); e.append(...h); return e; };
const svg = (t, a = {}, ...h) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) e.setAttribute(k, a[k]); e.append(...h); return e; };
const num = t => { const v = parseFloat(String(t).replace(',', '.')); return Number.isFinite(v) ? v : 0; };
const mm = v => Math.round(v).toLocaleString('es-CL') + ' mm';
const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

let piezas = leer(PIEZAS, []), X = null; // X: la foto en revisión { foto, pieza, p, borde, ejemplo, estado }
const EJEMPLO = { nombre: 'Diente de ejemplo', largo: 320, ancho: 145, forma: 'pct', valor: 25 };
const actual = () => piezas.find(p => p.id === leer(ELEGIDA)) ?? piezas[0];
const cuando = p => p.forma === 'pct' ? `Se cambia al gastarse un ${String(p.valor).replace('.', ',')} %` : `Se cambia al medir menos de ${mm(p.valor)}`;

// ---------- dibujo de la pieza ----------
function dibujo({ largo, ancho, lim, cotas, fuerte }) {
  const L = 268, A = Math.max(80, Math.min(190, L * ancho / largo)), x = 46, y = 34 + A / 2, h = A / 2, corte = lim ? x + L * lim / largo : 0;
  const forma = `M${x} ${y - h}H${x + L * .3}Q${x + L * .7} ${y - h * .82} ${x + L * .95} ${y - h * .34}Q${x + L} ${y - h * .2} ${x + L} ${y}Q${x + L} ${y + h * .2} ${x + L * .95} ${y + h * .34}Q${x + L * .7} ${y + h * .82} ${x + L * .3} ${y + h}H${x}Z`;
  const s = svg('svg', { viewBox: `0 0 340 ${A + 78}`, role: 'img', 'aria-label': 'Pieza vista de lado, con la punta a la derecha' });
  s.append(svg('path', { d: forma, fill: lim ? 'rgb(255 255 255 / .45)' : '#fff', stroke: '#14181a', 'stroke-width': 2.5, 'stroke-dasharray': lim ? '7 5' : 'none' }));
  const id = 'c' + Math.random().toString(36).slice(2), acero = svg('linearGradient', { id: id + 'a', x2: 0, y2: 1 }, ...[[0, '#6d777c'], [.12, '#3b4347'], [.5, '#22282b'], [.88, '#14181a'], [1, '#050707']].map(([offset, c]) => svg('stop', { offset, 'stop-color': c }))), clip = svg('clipPath', { id }, svg('rect', { x: 0, y: 0, width: lim ? corte : 340, height: A + 78 }));
  s.append(acero, clip, svg('path', { d: forma, fill: cotas ? '#14181a' : `url(#${id}a)`, 'clip-path': `url(#${id})` }));
  if (!cotas) s.append(svg('path', { d: `M${x + 3} ${y - h * .86}H${x + L * .3}Q${x + L * .5} ${y - h * .8} ${x + L * .62} ${y - h * .64}`, fill: 'none', stroke: 'rgb(255 255 255 / .28)', 'stroke-width': 2.5, 'stroke-linecap': 'round' }), svg('path', { d: `M${x + L * .3} ${y - h}V${y + h}`, stroke: 'rgb(255 255 255 / .12)', 'stroke-width': 2 }), svg('circle', { cx: x + L * .15, cy: y, r: A * .13, fill: 'rgb(255 255 255 / .16)' }));
  s.append(svg('circle', { cx: x + L * .15, cy: y, r: A * .1, fill: cotas ? '#fff' : '#ffc400' }));
  const linea = (x1, y1, x2, y2, f) => s.append(svg('path', { d: `M${x1} ${y1}L${x2} ${y2}` + (x1 === x2 ? `M${x1 - 6} ${y1}h12M${x1 - 6} ${y2}h12` : `M${x1} ${y1 - 6}v12M${x2} ${y2 - 6}v12`), stroke: '#14181a', 'stroke-width': f ? 5 : 1.8, fill: 'none' }));
  const texto = (t, a) => { const e = svg('text', a); e.textContent = t; s.append(e); };
  if (cotas) {
    linea(x, y + h + 18, x + L, y + h + 18, fuerte === 'largo'); texto('Largo', { x: x + L / 2, y: y + h + 38, 'text-anchor': 'middle' });
    linea(28, y - h, 28, y + h, fuerte === 'ancho'); texto('Ancho atrás', { x: 14, y: 18 });
  } else if (lim) {
    s.append(svg('path', { d: `M${corte} ${y - h - 8}V${y + h + 14}`, stroke: '#c71c1c', 'stroke-width': 3 })); texto('Cambiar aquí', { x: corte, y: y + h + 34, 'text-anchor': 'middle' });
    texto('Nueva', { x: x + L, y: y - h * .5 - 4, 'text-anchor': 'middle' });
  }
  return s;
}
function inicio() {
  const p = actual(); $('cual').hidden = !p; if (p) $('cual').textContent = p.nombre;
  $('dibujo').replaceChildren(dibujo({ ...(p ?? EJEMPLO), lim: Medir.limite(p ?? EJEMPLO) }));
  $('regla').textContent = p ? `${cuando(p)}. Foto de lado y entera.` : 'Sácale una foto de lado y entera. La app mide el desgaste.';
  $('inicio').hidden = !!X; $('resultado').hidden = !X;
}

// ---------- foto ----------
async function abrir(archivo) {
  const u = URL.createObjectURL(archivo);
  try { const i = new Image(); i.src = u; await i.decode(); return lienzo(i); } finally { URL.revokeObjectURL(u); }
}
function lienzo(i) {
  const k = Math.min(1, 2000 / Math.max(i.naturalWidth, i.naturalHeight)), c = el('canvas', { width: Math.round(i.naturalWidth * k), height: Math.round(i.naturalHeight * k) });
  c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c;
}
async function revisar(foto, pieza, ejemplo = false) {
  X = { foto, pieza, ejemplo, nota: '' }; $('r-nota').value = $('r-guardada').textContent = ''; inicio(); $('foto').replaceChildren(foto); scrollTo(0, 0);
  if (!pieza) editar(); await buscar(X);
}
async function buscar(x, toque) {
  const turno = x.turno = (x.turno || 0) + 1; x.estado = 'buscando'; pintar(); await new Promise(r => setTimeout(r, 30));
  let r = null, falla = false; try { r = await Detector.buscar(x.foto, toque); } catch { falla = true; }
  if (X !== x || x.turno !== turno) return;
  const { width: W, height: H } = x.foto, p = r && Medir.puntos(r.borde, W, H);
  x.estado = !p ? (falla ? 'sin detector' : 'no encontrada') : p.cortada ? 'cortada' : !toque && p.suelta && p.forma > .92 ? 'dudosa' : 'lista';
  const ok = x.estado === 'lista'; x.marco = null; x.borde = ok ? p.borde : null;
  // Sin una medida segura, los puntos esperan en el centro para ponerlos a mano.
  x.p = ok ? { punta: p.punta, base: p.base, a: p.a, b: p.b } : W > H ? { base: [W * .25, H * .5], punta: [W * .75, H * .5], a: [W * .3, H * .35], b: [W * .3, H * .65] } : { base: [W * .5, H * .3], punta: [W * .5, H * .7], a: [W * .3, H * .34], b: [W * .7, H * .34] };
  pintar();
}

// ---------- resultado ----------
const DICE = { nueva: ['bien', 'Está nueva', 'No se ve desgaste.'], bien: ['bien', 'Está buena', 'Puede seguir trabajando.'], aviso: ['aviso-cambio', 'Prepara el cambio', 'Le queda poca vida útil.'], critica: ['critica', 'Alerta crítica', 'Está llegando a su límite de uso.'], cambiar: ['critica', 'Hay que cambiarla', 'Llegó a su límite de uso.'] };
function pintar() {
  if (!X) return; marcas(); const P = $('panel'), poner = (clase, ...h) => { P.className = 'panel ' + clase; P.replaceChildren(...h.filter(Boolean)); };
  const mensaje = (t, s) => poner('', el('h2', { textContent: t }), el('p', { textContent: s })); $('compartir').hidden = $('r-caja').hidden = true; clearTimeout(espera); X.r = null;
  if (X.estado === 'buscando') return mensaje('Midiendo…', 'Buscando la pieza en la foto.');
  if (!X.pieza) return poner('', el('h2', { textContent: 'Falta un dato' }), el('p', { textContent: 'Para saber cuánto se gastó, la app necesita las medidas de la pieza nueva.' }), el('button', { className: 'boton', textContent: 'Escribir las medidas', onclick: () => editar() }));
  if (X.estado !== 'lista' && !X.movido) return mensaje(...{ cortada: ['La pieza sale cortada', 'Toca la pieza, saca otra foto donde se vea entera o pon los puntos a mano.'], 'sin detector': ['No encontré la pieza', 'Pon los puntos a mano: arrástralos a la punta, a la parte de atrás y a sus dos lados.'], dudosa: ['¿Cuál es la pieza?', 'Tócala en la foto o pon los puntos a mano.'], 'no encontrada': ['No encontré la pieza', 'Tócala en la foto o pon los puntos a mano.'] }[X.estado]);
  const r = X.r = Medir.desgaste(X.p, X.pieza);
  if (!r || r.estado === 'rara') return mensaje('No calza con la pieza', `Las proporciones no son las de «${X.pieza.nombre}». Toca la pieza en la foto, mueve los puntos o saca otra bien de lado.`);
  const [clase, titulo, sub] = DICE[r.estado], cifra = (n, t) => el('div', {}, el('b', { textContent: n + ' %' }), t), lleno = el('i'); lleno.style.width = r.gastada + '%';
  poner(clase, el('div', {}, el('h2', { textContent: titulo }), el('p', { textContent: sub })), r.estado !== 'nueva' && el('div', { className: 'cifras' }, cifra(r.gastada, 'desgastada'), cifra(r.queda, 'de vida útil le queda')), r.estado !== 'nueva' && el('div', { className: 'barra', ariaHidden: 'true' }, lleno),
    el('p', { className: 'chico', textContent: `${X.ejemplo ? 'Ejemplo simulado. ' : ''}Mide unos ${mm(r.mm)} y se cambia a los ${mm(r.lim)}. Aproximado: ±${r.margen} puntos, o más si la foto está inclinada.` }));
  $('compartir').hidden = self !== top; $('r-caja').hidden = X.ejemplo;
  if (!X.ejemplo) espera = setTimeout(anotar, 700, X);
}
// La revisión se guarda sola, y se corrige si se mueven los puntos o se escribe dónde está.
let espera = 0;
const datosDe = x => ({ pieza: x.pieza.nombre, estado: x.r.estado, gastada: x.r.gastada, queda: x.r.queda, mm: x.r.mm, lim: x.r.lim, margen: x.r.margen, nota: x.nota, ejemplo: x.ejemplo, fecha: x.fecha ??= Date.now() });
async function anotar(x) {
  clearTimeout(espera); if (X !== x || !x.r || x.ejemplo) return;
  try {
    const d = datosDe(x), c = await fotoMarcada(), m = el('canvas', { width: 144, height: 144 }), k = Math.max(144 / c.width, 144 / c.height); m.getContext('2d').drawImage(c, (144 - c.width * k) / 2, (144 - c.height * k) / 2, c.width * k, c.height * k);
    delete d.ejemplo; await Historial.guardar({ ...d, id: x.id ??= 'r' + x.fecha, foto: await new Promise(ok => c.toBlob(ok, 'image/jpeg', .85)), mini: m.toDataURL('image/jpeg', .8) });
    if (X === x) $('r-guardada').textContent = 'Guardada en tus revisiones.';
  } catch { if (X === x) $('r-guardada').textContent = 'No se pudo guardar en este navegador.'; }
}
// Acerca la foto a la pieza. La vista { x, y, w, h } es la parte de la foto que se ve y k, los píxeles de foto por punto de pantalla.
function encuadrar() {
  const { foto, p, pieza, borde } = X, { width: cw, height: ch } = $('foto').getBoundingClientRect(); if (!cw || !ch) return;
  if (!X.marco) { // queda fijo mientras se mueven los puntos
    let q = [[0, 0], [foto.width, foto.height]];
    if (borde && p) { const d = pieza ? pieza.largo / pieza.ancho * Medir.dist(p.a, p.b) / Medir.dist(p.punta, p.base) : 1; q = [...borde, [0, 1].map(i => p.base[i] + (p.punta[i] - p.base[i]) * Math.min(d, 2))]; }
    const X0 = q.reduce((m, v) => Math.min(m, v[0]), Infinity), X1 = q.reduce((m, v) => Math.max(m, v[0]), -Infinity), Y0 = q.reduce((m, v) => Math.min(m, v[1]), Infinity), Y1 = q.reduce((m, v) => Math.max(m, v[1]), -Infinity), aire = borde && p ? 1.3 : 1;
    X.marco = { cx: (X0 + X1) / 2, cy: (Y0 + Y1) / 2, w: (X1 - X0) * aire, h: (Y1 - Y0) * aire, aire: aire > 1 ? 40 : 0 };
  }
  const m = X.marco, k = Math.max(m.w / (cw - m.aire), m.h / (ch - m.aire * 3.2)), w = cw * k, h = ch * k; X.vista = { x: m.cx - w / 2, y: m.cy - h / 2, w, h, k };
  Object.assign(foto.style, { width: foto.width / k + 'px', height: foto.height / k + 'px', left: -X.vista.x / k + 'px', top: -X.vista.y / k + 'px' });
}
// Lo que se dibuja sobre la foto: borde, línea de cambio, línea de pieza nueva y los cuatro puntos.
function marcas() {
  $('foto').querySelectorAll('svg, p').forEach(n => n.remove()); encuadrar(); const { foto, p, pieza, borde } = X; if (!p || X.estado === 'buscando') return;
  const { x: vx, y: vy, w: vw, h: vh, k } = X.vista;
  const s = svg('svg', { viewBox: `${vx} ${vy} ${vw} ${vh}` }), doble = (d, c, w, extra = {}) => s.append(svg('path', { d, fill: 'none', stroke: '#fff', 'stroke-width': (w + 3) * k, 'stroke-linejoin': 'round' }), svg('path', { d, fill: 'none', stroke: c, 'stroke-width': w * k, 'stroke-linejoin': 'round', ...extra }));
  if (borde && !X.movido) { const n = Math.ceil(borde.length / 500); s.append(svg('path', { d: 'M' + borde.filter((_, i) => i % n === 0).map(q => q.map(v => v.toFixed(1)).join(' ')).join('L') + 'Z', fill: 'none', stroke: '#fff', 'stroke-width': 3 * k, 'stroke-linejoin': 'round' })); }
  const largo = Medir.dist(p.punta, p.base), ancho = Medir.dist(p.a, p.b), lim = pieza && Medir.limite(pieza), u = [(p.punta[0] - p.base[0]) / largo, (p.punta[1] - p.base[1]) / largo], v = [-u[1], u[0]];
  const aMano = X.estado !== 'lista';
  if (aMano) s.append(svg('path', { d: `M${p.base}L${p.punta}M${p.a}L${p.b}`, stroke: '#1769ff', 'stroke-width': 3 * k, 'stroke-dasharray': `${6 * k} ${5 * k}` }));
  if (lim && ancho && largo && (!aMano || X.movido)) {
    const linea = (m, color, texto, lado) => { // atraviesa la pieza a la medida m, con su nombre en una punta
      const d = m / pieza.ancho * ancho, h = ancho * .62, c = [p.base[0] + u[0] * d, p.base[1] + u[1] * d], q = t => [c[0] + v[0] * t, c[1] + v[1] * t], [a, b] = [q(-h), q(h)];
      doble(`M${a}L${b}`, color, 3, color === '#14181a' ? { 'stroke-dasharray': `${7 * k} ${5 * k}` } : {});
      const acostada = Math.abs(a[0] - b[0]) > Math.abs(a[1] - b[1]), e = [a, b].sort((i, j) => acostada ? i[0] - j[0] : i[1] - j[1])[lado]; // el nombre va fuera de la línea, sin tapar la pieza
      const t = svg('text', { x: e[0] + (acostada ? (lado ? 8 : -8) * k : 0), y: e[1] + (acostada ? 5 : lado ? 20 : -9) * k, 'text-anchor': acostada ? (lado ? 'start' : 'end') : 'middle', 'font-size': 15 * k, 'font-weight': 700, 'font-family': 'Archivo, sans-serif', fill: color, stroke: '#fff', 'stroke-width': 5 * k, 'paint-order': 'stroke', 'stroke-linejoin': 'round' }); t.textContent = texto; s.append(t);
    };
    linea(pieza.largo, '#14181a', 'Nueva', 0); linea(lim, '#c71c1c', 'Cambiar aquí', 1);
  }
  for (const n of ['punta', 'base', 'a', 'b']) s.append(svg('g', { class: 'punto', 'data-punto': n }, svg('circle', { cx: p[n][0], cy: p[n][1], r: 24 * k, fill: 'transparent' }), svg('circle', { cx: p[n][0], cy: p[n][1], r: 7 * k, fill: '#1769ff', stroke: '#fff', 'stroke-width': 3 * k })));
  if (aMano) for (const [n, t] of [['punta', 'Punta'], ['base', 'Atrás'], ['a', 'Lado'], ['b', 'Lado']]) { const e = svg('text', { x: p[n][0], y: p[n][1] - 14 * k, 'text-anchor': 'middle', 'font-size': 14 * k, 'font-weight': 700, 'font-family': 'Archivo, sans-serif', fill: '#14181a', stroke: '#fff', 'stroke-width': 4 * k, 'paint-order': 'stroke', class: 'punto' }); e.textContent = t; s.append(e); }
  $('foto').append(s, el('p', { textContent: aMano ? 'Toca la pieza o arrastra los puntos' : '¿No calza? Toca la pieza o mueve los puntos' }));
}
{ // mover un punto, o tocar la pieza
  let punto = null; const F = $('foto');
  const lugar = e => { const b = F.getBoundingClientRect(), { x, y, k } = X.vista; return [(e.clientX - b.left) * k + x, (e.clientY - b.top) * k + y]; };
  F.addEventListener('pointerdown', e => {
    if (!X?.vista || X.estado === 'buscando') return; const q = lugar(e), n = e.target.closest('[data-punto]')?.dataset.punto;
    if (n) { const o = X.p[n]; punto = { n, dx: o[0] - q[0], dy: o[1] - q[1] }; try { F.setPointerCapture(e.pointerId); } catch {} } else if (q[0] >= 0 && q[1] >= 0 && q[0] <= X.foto.width && q[1] <= X.foto.height) { X.movido = false; buscar(X, q); }
  });
  F.addEventListener('pointermove', e => { if (!punto || !X) return; const q = lugar(e); X.p[punto.n] = [Math.max(0, Math.min(X.foto.width, q[0] + punto.dx)), Math.max(0, Math.min(X.foto.height, q[1] + punto.dy))]; X.movido = true; pintar(); });
  for (const t of ['pointerup', 'pointercancel']) F.addEventListener(t, () => { punto = null; });
  new ResizeObserver(() => { if (X) marcas(); }).observe(F);
}

// ---------- compartir el resultado como imagen ----------
async function fotoMarcada() {
  const { foto, vista: v } = X, W = 1200, H = Math.round(W * v.h / v.w), k = W / v.w, c = el('canvas', { width: W, height: H }), g = c.getContext('2d');
  g.fillStyle = '#14181a'; g.fillRect(0, 0, W, H); g.drawImage(foto, -v.x * k, -v.y * k, foto.width * k, foto.height * k);
  const s = $('foto').querySelector('svg').cloneNode(true); s.querySelectorAll('.punto').forEach(n => n.remove()); s.setAttribute('width', W); s.setAttribute('height', H);
  const i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(s)); await i.decode(); g.drawImage(i, 0, 0, W, H); return c;
}
const FONDO = { bien: ['#0a7a48', '#fff'], 'aviso-cambio': ['#f07c00', '#14181a'], critica: ['#c71c1c', '#fff'] };
async function cartel(foto, d) {
  const W = 1200, H = Math.round(W * foto.height / foto.width), c = el('canvas', { width: W, height: H + 380 }), g = c.getContext('2d'), [clase, titulo] = DICE[d.estado]; g.drawImage(foto, 0, 0, W, H);
  g.fillStyle = FONDO[clase][0]; g.fillRect(0, H, W, 380); g.fillStyle = FONDO[clase][1]; const t = (f, x, y, s) => { g.font = f + ' Archivo, sans-serif'; g.fillText(s, x, y, W - x - 40); };
  t('750 84px', 48, H + 110, titulo); t(d.estado === 'nueva' ? '500 46px' : '700 56px', 48, H + 205, d.estado === 'nueva' ? 'No se ve desgaste' : `${d.gastada} % desgastada, ${d.queda} % de vida útil`);
  t('500 36px', 48, H + 280, `${d.nota ? d.nota + '. ' : ''}${d.pieza}. Mide unos ${mm(d.mm)}, se cambia a los ${mm(d.lim)}.`); t('400 32px', 48, H + 335, `${d.ejemplo ? 'Ejemplo simulado. ' : ''}Medida aproximada por foto, ${new Date(d.fecha).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short', hour12: false })}`);
  return new File([await new Promise(ok => c.toBlob(ok, 'image/jpeg', .9))], 'desgaste.jpg', { type: 'image/jpeg' });
}
async function entregar(f) { // en el teléfono abre el menú de compartir; en el computador descarga
  if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer:coarse)').matches) return navigator.share({ files: [f] });
  const u = URL.createObjectURL(f); el('a', { href: u, download: f.name }).click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}
$('compartir').onclick = async () => {
  const b = $('compartir'); b.disabled = true;
  try { await entregar(await cartel(await fotoMarcada(), datosDe(X))); } catch (e) { if (e.name !== 'AbortError') { b.textContent = 'No se pudo compartir'; setTimeout(() => { b.textContent = 'Compartir'; }, 3000); } }
  b.disabled = false;
};
$('r-nota').oninput = () => { if (!X) return; X.nota = $('r-nota').value.trim(); clearTimeout(espera); espera = setTimeout(anotar, 700, X); };

// ---------- la pieza nueva ----------
let editando = null, revisado = false;
const datos = () => ({ nombre: $('p-nombre').value.trim() || 'Diente de balde', largo: num($('p-largo').value), ancho: num($('p-ancho').value), forma: document.querySelector('[name=forma]:checked').value, valor: num($('p-limite').value) });
function editar(p) {
  editando = p?.id ?? null; revisado = false; for (const k of ['nombre', 'largo', 'ancho']) $('p-' + k).value = p ? String(p[k]).replace('.', ',') : ''; $('p-limite').value = p ? String(p.valor).replace('.', ',') : '';
  document.querySelector(`[name=forma][value=${p?.forma ?? 'pct'}]`).checked = true; ver(); if (!$('pieza').open) $('pieza').showModal(); $('pieza').scrollTop = 0;
}
function ver() {
  const d = datos(), lim = Medir.limite(d), a = $('p-aviso'), f = document.activeElement?.id; $('p-unidad').textContent = d.forma === 'pct' ? '%' : 'mm';
  $('p-dibujo').replaceChildren(dibujo({ largo: d.largo || 320, ancho: d.ancho || 145, cotas: true, fuerte: f === 'p-largo' ? 'largo' : f === 'p-ancho' ? 'ancho' : '' }));
  const error = !d.largo ? 'Escribe el largo de la pieza nueva.' : !d.ancho ? 'Escribe el ancho de atrás.' : !lim ? (d.forma === 'pct' ? 'Escribe un porcentaje entre 1 y 99.' : 'Escribe una medida menor que el largo.') : '';
  a.className = 'aviso' + (error && revisado ? ' mal' : ''); a.textContent = error ? (revisado ? error : '') : `Se cambia cuando mida ${mm(lim)}.`; return !error && d;
}
$('p-form').addEventListener('input', ver); $('p-form').addEventListener('focusin', ver);
$('p-form').onsubmit = e => {
  e.preventDefault(); revisado = true; const d = ver(); if (!d) return $(!num($('p-largo').value) ? 'p-largo' : !num($('p-ancho').value) ? 'p-ancho' : 'p-limite').focus();
  d.id = editando ?? 'p' + Date.now().toString(36); const l = editando ? piezas.map(p => p.id === d.id ? d : p) : [...piezas, d];
  if (!guardar(PIEZAS, l)) { $('p-aviso').className = 'aviso mal'; return $('p-aviso').textContent = 'Este navegador no deja guardar. Revisa que no esté en modo privado.'; }
  piezas = l; guardar(ELEGIDA, d.id); $('pieza').close(); $('lista').close(); if (X && !X.ejemplo) { X.pieza = d; X.marco = null; pintar(); } inicio();
};

// ---------- lista de piezas ----------
function lista() {
  $('l-aviso').textContent = '';
  $('l-piezas').replaceChildren(...piezas.map(p => el('div', { className: 'fila' }, el('button', { onclick: () => { guardar(ELEGIDA, p.id); $('lista').close(); inicio(); } }, p.nombre, el('small', { textContent: cuando(p) })),
    el('button', { className: 'enlace', textContent: 'Enviar', ariaLabel: `Enviar ${p.nombre} a otro teléfono`, onclick: () => enviar(p) }), el('button', { className: 'enlace', textContent: 'Editar', ariaLabel: `Editar ${p.nombre}`, onclick: () => editar(p) }))));
}
// Las medidas viajan dentro del enlace: el otro teléfono queda listo sin escribir nada.
async function enviar(p) {
  const url = `${location.href.split('#')[0]}#pieza=${encodeURIComponent(JSON.stringify([p.nombre, p.largo, p.ancho, p.forma, p.valor]))}`, a = $('l-aviso');
  try { if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: p.nombre, text: `Medidas de ${p.nombre} para la app Desgaste`, url }); else { await navigator.clipboard.writeText(url); a.textContent = 'Enlace copiado. Ábrelo en el otro teléfono.'; } } catch (e) { if (e.name !== 'AbortError') a.textContent = 'No se pudo enviar desde este navegador.'; }
}
function recibir() {
  const t = location.hash.match(/^#pieza=(.+)$/)?.[1]; if (!t) return; history.replaceState(null, '', location.pathname);
  try {
    const [nombre, largo, ancho, forma, valor] = JSON.parse(decodeURIComponent(t)), p = { id: 'p' + Date.now().toString(36), nombre: String(nombre).slice(0, 40), largo: num(largo), ancho: num(ancho), forma: forma === 'min' ? 'min' : 'pct', valor: num(valor) };
    if (!p.ancho || !Medir.limite(p)) return; const ya = piezas.find(q => ['nombre', 'largo', 'ancho', 'forma', 'valor'].every(k => q[k] === p[k]));
    if (!ya) { piezas = [...piezas, p]; guardar(PIEZAS, piezas); } guardar(ELEGIDA, (ya ?? p).id); if (!X) inicio();
  } catch {}
}

// ---------- arranque ----------
if (!matchMedia('(pointer:coarse)').matches) { // en el computador no hay cámara que abrir: queda un solo botón
  document.querySelector('.boton [data-foto]').nextSibling.textContent = 'Elegir una foto'; document.querySelector('.enlace [data-foto]').parentElement.hidden = true;
}
document.querySelectorAll('[data-foto]').forEach(i => { i.onchange = async () => { const f = i.files[0]; i.value = ''; if (!f) return; try { revisar(await abrir(f), actual()); } catch { document.querySelector('h1').textContent = 'No pude abrir esa foto. Prueba con otra'; } }; });
$('ejemplo').onclick = async () => { const i = new Image(); i.src = 'ejemplo.jpg'; try { await i.decode(); revisar(lienzo(i), EJEMPLO, true); } catch {} };
$('otra').onclick = async () => { if (X?.r && !X.ejemplo) await anotar(X); clearTimeout(espera); X = null; inicio(); scrollTo(0, 0); };
$('cual').onclick = () => { lista(); $('lista').showModal(); };
$('l-nueva').onclick = () => editar();
document.querySelectorAll('[data-cerrar]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
$('pieza').addEventListener('close', () => { if ($('lista').open) lista(); });
addEventListener('hashchange', recibir); recibir(); inicio(); Historial.iniciar({ el, mm, DICE, cartel, entregar });
setTimeout(() => Detector.cargar().catch(() => {}), 600);
if ('serviceWorker' in navigator && self === top) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => r.active.postMessage('revisar')).catch(() => {});
})();
