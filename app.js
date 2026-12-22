{
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
const loc = (navigator.language || '').startsWith('es') ? navigator.language : 'es';
const fmt = (v, d = 1) => Number(v).toLocaleString(loc, { minimumFractionDigits: d, maximumFractionDigits: d });
const num = v => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
// En horas, "1.250" y "1,250" son mil doscientos cincuenta.
const hours = v => { const s = String(v ?? '').replace(/\s/g, ''); return num(/^\d{1,3}([.,]\d{3})+$/.test(s) ? s.replace(/[.,]/g, '') : s); };
const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
const showDate = s => { const [y, m, d] = String(s).split('-').map(Number); return y ? new Date(y, m - 1, d).toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric' }) : ''; };
const unit = k => k === 'area' ? 'cm²' : k === 'rel' ? '%' : 'mm'; // rel: porcentaje de la pieza nueva, cuando la foto no tiene escala
const life2 = l => { const d = Math.max(0, Math.round(l * 100)); return `${fmt(d, 0)} % desgastada, le queda ${fmt(Math.max(0, 100 - d), 0)} % de vida útil`; };

const PRESET = { a4: [297, 210], carta: [279.4, 215.9], tarjeta: [85.6, 54] };
const VERDICT = {
  ok: ['✓', 'En servicio'], plan: ['!', 'Programar cambio'], critical: ['!', 'Alerta crítica'], change: ['×', 'Límite superado'],
  odd: ['?', 'Revisar la medida'], none: ['–', 'Falta el límite de cambio']
};
const ADVICE = {
  ok: 'La pieza puede seguir trabajando. Vuelve a medirla en la próxima inspección.', plan: 'Pide el repuesto y agenda el cambio en la próxima mantención.',
  critical: 'La pieza está llegando a su límite de uso. Confirma con calibre y programa el cambio ya.', change: 'La pieza pasó su límite de uso. Confirma con calibre y cámbiala.',
  odd: 'Sale mayor que la pieza nueva. Revisa la referencia, los puntos o la medida nueva.', none: 'Vuelve al paso 3 y escribe la medida nueva y el límite.'
};
const isCrit = s => s === 'critical' || s === 'change';

// ---------- estado ----------
let photo = null;           // canvas con la foto
let S = null;               // todo lo demás, en JSON
let target = { t: 'ref' };  // qué se está marcando: ref o un item
let hist = [], view = { s: 1, x: 0, y: 0 }, sel = null, drag = null, loupe = null;
const blank = () => ({ demo: false, ref: { mode: 'quad', preset: 'a4', w: 297, h: 210, len: null, pts: [], swap: false }, auto: true, items: [], corrH: '', corrD: '', step: 1, fam: null, modelo: '', tipo: null, senales: [], resp: '', pieza: '', equipo: '', fecha: '', horas: '', nota: '', aviso: '75', crit: '90' });
const newItem = (kind, label) => ({ id: 'i' + Date.now().toString(36) + Math.floor(Math.random() * 1e4), kind, label, pts: [], nom: '', lim: '', auto: kind === 'area', tol: 34, seed: null });
const sigma = () => Math.max(1, Math.max(photo.width, photo.height) / 1600);
const corr = () => { const h = num(S.corrH), d = num(S.corrD); return h && d > 0 && Math.abs(h) < d / 2 ? 1 - h / d : 1; };
const letter = i => String.fromCharCode(65 + i % 26);
function calc(it) {
  const m = photo && Geo.measure(it, S.ref, sigma() * (it.prop ? 3 : 1), corr());
  if (!m) return null;
  const w = Geo.wear(m.v, m.u, num(it.nom), num(it.lim));
  return { ...m, w, st: Geo.status(w, num(S.aviso) ?? 75, num(S.crit) ?? 90) };
}
const push = () => { hist.push(JSON.stringify([S.ref, S.items])); if (hist.length > 60) hist.shift(); };

// ---------- lienzo ----------
const cv = $('cv'), cx = cv.getContext('2d');
const toScreen = p => [p[0] * view.s + view.x, p[1] * view.s + view.y];
const toPhoto = p => [(p[0] - view.x) / view.s, (p[1] - view.y) / view.s];
function fit() {
  if (!photo) return;
  const w = cv.clientWidth, top = w < 600 ? 48 : 0, h = Math.max(120, cv.clientHeight - 68 - top), s = Math.min(w / photo.width, h / photo.height); // en el celular el aviso va sobre la foto, sin taparla
  view = { s, x: (w - photo.width * s) / 2, y: top + (h - photo.height * s) / 2 };
}
function strokeCased(c, path, color, k, dash) {
  c.lineJoin = c.lineCap = 'round';
  c.strokeStyle = '#fff'; c.lineWidth = 5 * k; c.stroke(path); c.strokeStyle = color; c.lineWidth = 2.4 * k; if (dash) c.setLineDash([9 * k, 7 * k]); c.stroke(path); c.setLineDash([]);
}
let tags = []; // etiquetas ya puestas, para que no se tapen
function tag(c, text, x, y, color, k, W, H) {
  c.font = `600 ${16 * k}px Barlow, sans-serif`;
  const w = c.measureText(text).width + 14 * k, h = 25 * k;
  x = Math.max(2, Math.min(W - w - 2, x - w / 2)); y = Math.max(2, Math.min(H - h - 2, y - h / 2));
  for (let n = 0; n < 12 && tags.some(t => x < t[0] + t[2] && t[0] < x + w && y < t[1] + h && t[1] < y + h); n++) y += y > H / 2 ? -h - 3 * k : h + 3 * k;
  tags.push([x, y, w]);
  c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, h, 3 * k); c.fill();
  c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.fillText(text, x + 7 * k, y + h / 2 + k);
}
function overlay(c, T, k, W, H, handles) {
  tags = [];
  const BLUE = '#2f40c4', HOT = '#cf3a0a';
  const poly = (pts, close) => { const p = new Path2D(); pts.forEach((q, i) => p[i ? 'lineTo' : 'moveTo'](...T(q))); if (close) p.closePath(); return p; };
  const dot = (p, color, on) => { const [x, y] = T(p); c.beginPath(); c.arc(x, y, (on ? 9 : 6.5) * k, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2.6 * k; c.strokeStyle = color; c.stroke(); c.beginPath(); c.arc(x, y, 1.4 * k, 0, 7); c.fillStyle = color; c.fill(); };
  const r = S.ref, full = r.mode === 'quad' ? 4 : 2, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (r.pts.length > 1) strokeCased(c, poly(r.pts, r.pts.length === 4), BLUE, k);
  if (handles) r.pts.forEach((p, i) => dot(p, BLUE, sel?.t === 'ref' && sel.i === i));
  if (r.pts.length === full) {
    const d = r.mode === 'quad' ? Geo.quadDims(r) : [r.len];
    d.forEach((v, i) => { if (v) { const a = T(r.pts[i]), b = T(r.pts[i + 1]); if (Geo.dist(a, b) > 70 * k) tag(c, fmt(v, v % 1 ? 1 : 0) + ' mm', ...mid(a, b), BLUE, k, W, H); } });
  }
  S.items.forEach((it, n) => {
    if (!it.pts.length) return;
    if (it.pts.length > 1) {
      const p = poly(it.pts, it.kind === 'area');
      if (it.kind === 'area') { c.fillStyle = 'rgba(207,58,10,.2)'; c.fill(p); }
      else { const [a, b] = it.pts.map(T), L = Geo.dist(a, b) || 1, nx = -(b[1] - a[1]) / L * 13 * k, ny = (b[0] - a[0]) / L * 13 * k; for (const q of [a, b]) { p.moveTo(q[0] - nx, q[1] - ny); p.lineTo(q[0] + nx, q[1] + ny); } }
      strokeCased(c, p, HOT, k, it.prop);
    }
    if (handles && (it.kind === 'dist' || (target.t === it.id && !(it.auto && it.pts.length > 60)))) it.pts.forEach((p, i) => dot(p, HOT, sel?.t === it.id && sel.i === i));
    const m = calc(it), at = it.kind === 'area' ? it.pts.reduce((s, p) => [s[0] + p[0] / it.pts.length, s[1] + p[1] / it.pts.length], [0, 0]) : it.pts[1] ? mid(...it.pts) : it.pts[0];
    const q = T(at); if (it.kind === 'dist') q[1] -= 26 * k;
    if (it.pts.length > 1) tag(c, letter(n) + (m ? `  ${fmt(m.v)} ${unit(it.kind)}` : ''), ...q, HOT, k, W, H);
  });
}
function draw() {
  const d = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  if (!w) return;
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  cx.setTransform(d, 0, 0, d, 0, 0); cx.clearRect(0, 0, w, h);
  if (!photo) return;
  cx.imageSmoothingEnabled = view.s < 3;
  cx.drawImage(photo, view.x, view.y, photo.width * view.s, photo.height * view.s);
  overlay(cx, toScreen, 1, w, h, true);
  if (loupe) { // lupa en la esquina opuesta al dedo
    const R = 66, [px, py] = toScreen(loupe), x = px < w / 2 ? w - R - 14 : R + 14, y = R + 14, z = Math.max(view.s * 3, 2);
    cx.save(); cx.beginPath(); cx.arc(x, y, R, 0, 7); cx.clip(); cx.fillStyle = '#191b2a'; cx.fillRect(x - R, y - R, 2 * R, 2 * R);
    cx.drawImage(photo, x - loupe[0] * z, y - loupe[1] * z, photo.width * z, photo.height * z);
    cx.strokeStyle = '#fff'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(x - R, y); cx.lineTo(x + R, y); cx.moveTo(x, y - R); cx.lineTo(x, y + R); cx.stroke();
    cx.strokeStyle = '#cf3a0a'; cx.lineWidth = 1; cx.stroke(); cx.restore();
    cx.beginPath(); cx.arc(x, y, R, 0, 7); cx.strokeStyle = '#fff'; cx.lineWidth = 3; cx.stroke();
  }
}
let raf = 0; const paint = () => { raf ||= requestAnimationFrame(() => { raf = 0; draw(); }); };

function ptsOf(t) { return t === 'ref' ? S.ref.pts : S.items.find(i => i.id === t)?.pts; }
function hit(p) {
  let best = null, bd = 24;
  const test = (pts, t) => pts.forEach((q, i) => { const d = Geo.dist(toScreen(q), p); if (d < bd) { bd = d; best = { t, i }; } });
  test(S.ref.pts, 'ref');
  S.items.forEach(it => { if (it.kind === 'dist' || (it.id === target.t && it.pts.length <= 60)) test(it.pts, it.id); });
  return best;
}
// Imagen reducida para detectar regiones.
let small = null;
function smallData() {
  if (small) return small;
  const k = Math.min(1, 1200 / Math.max(photo.width, photo.height)), c = el('canvas', { width: Math.round(photo.width * k), height: Math.round(photo.height * k) }), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(photo, 0, 0, c.width, c.height);
  return small = { k, img: g.getImageData(0, 0, c.width, c.height) };
}
function detect(fn, p, tol) {
  const { k, img } = smallData();
  return fn(img, p[0] * k, p[1] * k, tol)?.map(q => [q[0] / k, q[1] / k]) ?? null;
}
let flash = '';
function tap(p) {
  if (p[0] < 0 || p[1] < 0 || p[0] > photo.width || p[1] > photo.height) return;
  flash = '';
  if (target.t === 'ref') {
    const r = S.ref, full = r.mode === 'quad' ? 4 : 2;
    if (r.mode === 'quad' && S.auto) {
      const q = detect(Geo.findSheet, p, 42);
      if (!q) { flash = 'No distingo los bordes de la hoja. Toca otra parte de la hoja o elige «Marcar a mano».'; return refresh(); }
      push(); r.pts = q; r.swap = false; nextTarget(); refresh(); return autoEnds();
    }
    if (r.pts.length >= full) return;
    push(); r.pts.push(p); sel = { t: 'ref', i: r.pts.length - 1 };
    if (r.pts.length === full) { if (full === 4) { r.pts = Geo.orderQuad(r.pts); sel = null; } nextTarget(); refresh(); return autoEnds(); }
    return refresh();
  }
  const it = S.items.find(i => i.id === target.t) ?? S.items.find(i => i.prop);
  if (!it) return;
  if (it.modo && it.auto && (it.prop || !it.pts.length)) return autoEnds(p, it);
  if (it.kind === 'area' && it.auto) {
    const q = detect(Geo.findPiece, p, it.tol);
    if (!q) flash = 'No pude separar la pieza del fondo. Cambia la sensibilidad o marca el contorno a mano.';
    else { push(); it.pts = q; it.seed = p; }
    return refresh();
  }
  if (it.kind === 'dist' && it.pts.length >= 2) return;
  push(); it.pts.push(p); sel = { t: it.id, i: it.pts.length - 1 };
  if (it.kind === 'dist' && it.pts.length === 2) nextTarget();
  refresh();
}
function nextTarget() { const n = S.items.find(i => i.pts.length < (i.kind === 'area' ? 3 : 2)); target = { t: n ? n.id : 'none' }; buildItems(); }

// ---------- detección automática ----------
let job = 0, busy = '';
function autoSheet() {
  const r = S.ref; if (r.mode !== 'quad' || r.pts.length || !['a4', 'carta'].includes(r.preset)) return;
  const { k, img } = smallData(), q = Detector.findSheet(img, r.w, r.h); if (!q) return;
  push(); r.pts = q.pts.map(p => [p[0] / k, p[1] / k]); r.swap = q.swap; S.auto = true; nextTarget(); refresh();
}
// Propone los extremos de la medida. Con `p`, usa la pieza que está en ese punto de la foto.
async function autoEnds(p, it = S.items.find(i => i.modo && i.auto && !i.pts.length)) {
  if (!it || (!p && !Geo.calibrate(S.ref))) return;
  const me = ++job, src = photo, old = () => me !== job || src !== photo || !S.items.includes(it);
  flash = ''; busy = 'Buscando la pieza…'; refresh(); await new Promise(r => setTimeout(r, 30));
  let q = null, off = false;
  try {
    const k = Math.min(1, 1024 / Math.max(src.width, src.height)), c = el('canvas', { width: Math.round(src.width * k), height: Math.round(src.height * k) }), g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height);
    const sheet = S.ref.mode === 'quad' && S.ref.pts.length === 4 ? S.ref.pts.map(a => [a[0] * k, a[1] * k]) : null;
    const r = p ? await Detector.pieceAt(c, [p[0] * k, p[1] * k], sheet) : await Detector.findPiece(c, g.getImageData(0, 0, c.width, c.height), sheet, old);
    if (r && !old()) q = Detector.ends(r, it.modo, Geo.calibrate(S.ref), k);
  } catch { off = true; }
  if (old()) { if (me === job) { busy = ''; refresh(); } return; }
  busy = '';
  if (off) { it.auto = false; flash = 'La detección automática no está disponible aquí. Marca los dos extremos a mano.'; }
  else if (!q) flash = p ? 'No pude separar esa pieza del fondo. Toca otra parte o elige «Marcar a mano».' : 'No encontré la pieza. Tócala en la foto para detectarla.';
  else { push(); it.pts = q; it.prop = true; sel = null; nextTarget(); }
  buildItems(); refresh();
}
const confirmEnds = () => { push(); S.items.forEach(i => { i.prop = false; }); flash = ''; buildItems(); refresh(); };

const ptr = new Map(); let pinch = null;
const at = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
cv.addEventListener('pointerdown', e => {
  if (!photo) return;
  cv.setPointerCapture(e.pointerId); const p = at(e); ptr.set(e.pointerId, p);
  if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = { d: Geo.dist(a, b), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], v: { ...view } }; drag = null; loupe = null; return paint(); }
  const h = hit(p); sel = h;
  drag = h ? { h, off: (q => [q[0] - p[0], q[1] - p[1]])(toScreen(ptsOf(h.t)[h.i])), start: p, moved: false } : { pan: { ...view }, start: p, moved: false };
  if (h) loupe = ptsOf(h.t)[h.i];
  paint();
});
cv.addEventListener('pointermove', e => {
  if (!ptr.has(e.pointerId)) return;
  const p = at(e); ptr.set(e.pointerId, p);
  if (pinch && ptr.size === 2) {
    const [a, b] = [...ptr.values()], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], v = pinch.v, s = Math.max(.02, Math.min(20, v.s * Geo.dist(a, b) / pinch.d)), k = s / v.s;
    view = { s, x: m[0] - (pinch.m[0] - v.x) * k, y: m[1] - (pinch.m[1] - v.y) * k }; return paint();
  }
  if (!drag) return;
  if (!drag.moved && Geo.dist(p, drag.start) < 6) return;
  if (!drag.moved) { drag.moved = true; if (drag.h) push(); }
  if (drag.h) {
    const q = toPhoto([p[0] + drag.off[0], p[1] + drag.off[1]]); q[0] = Math.max(0, Math.min(photo.width, q[0])); q[1] = Math.max(0, Math.min(photo.height, q[1]));
    ptsOf(drag.h.t)[drag.h.i] = q; loupe = q; update();
  } else { view.x = drag.pan.x + p[0] - drag.start[0]; view.y = drag.pan.y + p[1] - drag.start[1]; }
  paint();
});
const up = e => {
  if (!ptr.delete(e.pointerId)) return;
  if (pinch) { if (!ptr.size) pinch = null; return; }
  const d = drag; drag = null; loupe = null;
  if (d && !d.moved && !d.h && e.type === 'pointerup') tap(toPhoto(at(e)));
  else if (d?.moved && d.h) refresh();
  paint();
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
function zoomAt(f, p = [cv.clientWidth / 2, cv.clientHeight / 2]) { const s = Math.max(.02, Math.min(20, view.s * f)), k = s / view.s; view = { s, x: p[0] - (p[0] - view.x) * k, y: p[1] - (p[1] - view.y) * k }; paint(); }
cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * .0015), at(e)); }, { passive: false });
cv.addEventListener('keydown', e => {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!d || !sel) return;
  const pts = ptsOf(sel.t); if (!pts?.[sel.i]) return;
  e.preventDefault(); if (!e.repeat) push(); const k = e.shiftKey ? 10 : 1; pts[sel.i] = [pts[sel.i][0] + d[0] * k, pts[sel.i][1] + d[1] * k]; refresh();
});
$('zin').onclick = () => zoomAt(1.4); $('zout').onclick = () => zoomAt(1 / 1.4); $('zfit').onclick = () => { fit(); paint(); };
function undo() { const h = hist.pop(); if (!h) return; [S.ref, S.items] = JSON.parse(h); sel = null; flash = ''; nextTarget(); syncFields(); refresh(); }
$('undo').onclick = undo;
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); undo(); } });
const roStage = new ResizeObserver(() => { fit(); draw(); }); roStage.observe($('stage'));

// ---------- panel ----------
function buildItems() {
  $('items').replaceChildren(...S.items.map((it, n) => {
    const field = (key, label, props = {}) => { const i = el('input', { id: `${key}-${it.id}`, value: it[key], inputMode: 'decimal', autocomplete: 'off', ...props }); i.oninput = () => { it[key] = i.value; update(); saveDraft(); }; return label ? el('label', {}, label, i) : i; };
    const name = field('label', '', { inputMode: 'text' }); name.ariaLabel = `Nombre de la medida ${letter(n)}`;
    const u = unit(it.kind), btn = (t, f, on) => { const b = el('button', { textContent: t, onclick: f }); if (on != null) b.ariaPressed = String(on); return b; };
    const redo = auto => () => { push(); job++; busy = ''; it.pts = []; it.seed = null; it.prop = false; it.auto = auto; target = { t: it.id }; sel = null; flash = ''; buildItems(); refresh(); if (auto && it.modo) autoEnds(null, it); };
    const row = el('div', { className: 'row' });
    if (it.kind === 'area') row.append(btn('Contorno automático', redo(true), it.auto), btn('Contorno a mano', redo(false), !it.auto));
    else if (it.modo) row.append(btn('Detectar extremos', redo(true), it.auto), btn('Marcar a mano', redo(false), !it.auto));
    else row.append(btn('Volver a marcar', redo(false)));
    row.append(btn('Quitar', () => { push(); S.items = S.items.filter(x => x !== it); sel = null; nextTarget(); refresh(); }));
    let tol = null;
    if (it.kind === 'area' && it.auto) {
      const r = el('input', { type: 'range', id: 'tol-' + it.id, min: 8, max: 90, value: it.tol });
      r.oninput = () => { it.tol = +r.value; if (it.seed) { const q = detect(Geo.findPiece, it.seed, it.tol); if (q) it.pts = q; flash = q ? '' : 'Con esa sensibilidad no encuentro un contorno útil.'; } refresh(); };
      tol = el('label', { style: 'margin-top:8px' }, 'Sensibilidad del contorno', r);
    }
    return el('div', { className: 'item' + (target.t === it.id ? ' on' : '') },
      el('div', { className: 'it-top' }, el('b', { textContent: letter(n) }), name, el('output', { id: 'out-' + it.id })),
      el('div', { className: 'pair' }, field('nom', `Nueva (${u})`), field('lim', `Límite de cambio (${u})`)), tol,
      it.kind === 'dist' && !it.modo && it.label === PIEZAS[S.tipo]?.dim ? el('p', { className: 'note', textContent: 'Esta medida no se puede sacar del contorno de la pieza: marca los dos extremos a mano.' }) : null,
      it.prop ? askConfirm() : null, row);
  }));
}
const askConfirm = () => el('div', { className: 'ask' }, el('p', { textContent: 'La app propuso estos extremos. Revísalos en la foto y arrástralos si hace falta.' }), el('button', { className: 'main', textContent: 'Confirmar extremos', onclick: confirmEnds }));
function syncFields() {
  const r = S.ref;
  $('r-preset').value = r.mode === 'line' ? 'line' : r.preset;
  $('r-w').value = r.w ?? ''; $('r-h').value = r.h ?? ''; $('r-len').value = r.len ?? '';
  for (const [i, k] of FIELDS) $(i).value = S[k];
  buildItems(); buildPick(); buildSigns();
}
const FIELDS = [['c-h', 'corrH'], ['c-d', 'corrD'], ['m-aviso', 'aviso'], ['m-crit', 'crit'], ['m-resp', 'resp'], ['m-pieza', 'pieza'], ['m-equipo', 'equipo'], ['m-fecha', 'fecha'], ['m-horas', 'horas'], ['m-nota', 'nota']];
for (const [i, k] of FIELDS) $(i).addEventListener('input', () => { S[k] = $(i).value; update(); saveDraft(); });

function refNote() {
  const r = S.ref, full = r.mode === 'quad' ? 4 : 2;
  if (r.pts.length < full) return ['', false];
  if (r.mode === 'line') return r.len > 0 ? ['Con una sola medida no se corrige la inclinación: toma la foto de frente.', false] : ['Escribe la distancia real entre los dos puntos.', true];
  if (!(r.w > 0 && r.h > 0)) return ['Escribe el largo y el ancho reales.', true];
  if (!Geo.isConvex(r.pts)) return ['Las esquinas están cruzadas. Vuelve a marcarlas.', true];
  const d = [0, 1, 2, 3].map(i => Geo.dist(r.pts[i], r.pts[(i + 1) % 4])), q = (a, b) => Math.max(a, b) / Math.min(a, b);
  if (Math.max(q(d[0], d[2]), q(d[1], d[3])) > 1.4) return ['La foto está muy inclinada. Tómala más de frente para reducir el error.', true];
  if (Math.max(...d) < Math.max(photo.width, photo.height) * .1) return ['La referencia se ve muy pequeña. Acércala a la pieza o usa una más grande.', true];
  return ['Comprueba en la foto que las medidas coincidan con cada lado. Si están al revés, usa «Girar medidas».', false];
}
function hintText() {
  if (busy || flash) return busy || flash;
  if (target.t === 'ref') { const n = S.ref.pts.length; return S.ref.mode === 'line' ? (n < 2 ? `Marca el punto ${n + 1} de 2 de la medida conocida` : '') : S.auto ? (n < 4 ? 'Toca la hoja para detectarla' : '') : n < 4 ? `Marca la esquina ${n + 1} de 4 de la referencia` : ''; }
  const it = S.items.find(i => i.id === target.t); if (!it) return S.items.some(i => i.prop) ? 'Revisa los extremos. ¿Es otra pieza? Tócala' : '';
  const L = letter(S.items.indexOf(it)), n = it.pts.length;
  if (it.modo && it.auto && !n) return `Medida ${L}: toca la pieza para detectarla`;
  if (it.kind === 'dist') return n < 2 ? `Medida ${L}: marca el extremo ${n + 1} de 2` : '';
  return it.auto ? (n ? '' : `Medida ${L}: toca la pieza para trazar su contorno`) : `Medida ${L}: recorre el borde punto a punto (${n})`;
}
function update() { // refresca salidas sin reconstruir los campos
  if (!S) return;
  showStep();
  if (!photo) { $('hint').textContent = ''; $('demo-tag').hidden = true; return; }
  const quad = S.ref.mode === 'quad';
  $('r-dims').hidden = !quad || S.ref.preset !== 'otro'; $('r-lenbox').hidden = quad;
  $('r-auto').hidden = !quad; $('r-swap').hidden = !quad || S.ref.pts.length < 4;
  $('r-auto').ariaPressed = String(S.auto && target.t === 'ref'); $('r-man').ariaPressed = String((!S.auto || !quad) && target.t === 'ref'); 
  const [note, warn] = refNote(); $('r-note').textContent = note; $('r-note').classList.toggle('warn', warn);
  $('hint').textContent = hintText(); $('undo').disabled = !hist.length; $('demo-tag').hidden = !S.demo;
  const all = S.items.map((it, n) => ({ it, n, m: calc(it) }));
  for (const { it, m } of all) { const o = $('out-' + it.id); if (o) o.textContent = m ? `${fmt(m.v)} ${unit(it.kind)}` : '–'; }
  // resultado
  const done = all.filter(a => a.m), box = $('result');
  if (!done.length) { box.replaceChildren(el('p', { className: 'note', style: 'margin:0', textContent: Geo.calibrate(S.ref) ? 'Vuelve al paso 3 y marca la medida de la pieza.' : 'Vuelve al paso 3: marca la referencia y después la pieza.' })); return; }
  const st = overall(done.map(a => a.m.st), S.senales), [ico, txt] = VERDICT[st], hrs = hours(S.horas), seen = S.senales.length > 0;
  box.replaceChildren(el('div', { className: 'verdict s-' + st }, el('i', { textContent: ico, ariaHidden: 'true' }), el('div', {}, txt, el('small', { textContent: seen && isCrit(st) ? `Señal de cambio marcada: ${S.senales[0].toLowerCase()}. Detén el uso hasta revisarla.` : ADVICE[st] }))), ...(S.items.some(i => i.prop) ? [askConfirm()] : []), ...done.map(({ it, n, m }) => {
    const u = unit(it.kind), w = m.w, r = el('div', { className: 'res' }), nom = num(it.nom), lim = num(it.lim);
    r.append(el('p', {}, el('span', { textContent: `${letter(n)}. ${it.label || 'Medida'}` }), el('b', { textContent: `${fmt(m.v)} ± ${fmt(m.u)} ${u}` })));
    if (!w) { r.append(el('small', { textContent: 'Escribe la medida de la pieza nueva para calcular el desgaste.' })); return r; }
    if (w.life != null) {
      const c = v => Math.max(0, Math.min(1, v)) * 100, bar = el('div', { className: 'bar' }), f = el('div'), s = el('span');
      f.style.width = c(w.life) + '%'; s.style.left = c(w.life - w.lu) + '%'; s.style.width = c(w.life + w.lu) - c(w.life - w.lu) + '%'; bar.append(f, s);
      r.append(bar, el('div', { className: 'ends' }, el('span', { textContent: `Nueva ${fmt(nom, nom % 1 ? 1 : 0)}` }), el('b', { textContent: `${fmt(w.life * 100, 0)} % de vida consumida` }), el('span', { textContent: `Límite ${fmt(lim, lim % 1 ? 1 : 0)}` })));
    }
    let t = `Desgaste: ${fmt(w.wear)} ${u} (${fmt(w.pct, 0)} % de la medida nueva).`;
    if (hrs > 0 && w.wear > m.u) {
      t += ` Ritmo: ${fmt(w.wear / hrs * 1000)} ${u} cada 1000 h.`;
      if (w.life != null && w.life < 1) t += ` A ese ritmo quedan unas ${fmt(hrs / w.life - hrs, 0)} h.`;
    }
    r.append(el('small', { textContent: t })); return r;
  }));
}
const RANK = ['none', 'ok', 'plan', 'odd', 'critical', 'change'];
const worst = st => st.reduce((a, b) => RANK.indexOf(b) > RANK.indexOf(a) ? b : a, 'none');
const overall = (st, signs) => worst([...st, ...(signs?.length ? ['critical'] : [])]);

// ---------- pasos ----------
const STEPS = ['Equipo', 'Foto', 'Medir', 'Resultado'];
const ready = () => !!photo && S.items.some(calc);
const go = n => { S.step = n; showStep(); refresh(); if (n > 2) { fit(); paint(); } $('v-medir').scrollIntoView(); };
$('steps').append(...STEPS.map((t, i) => el('li', {}, el('button', { onclick: () => go(i + 1) }, el('b', { textContent: i + 1 }), t))));
function showStep() {
  const n = S.step, can = [true, !!S.tipo, !!photo, ready()];
  $('work').classList.toggle('wide', n < 3); $('stage').hidden = n < 3;
  for (const d of document.querySelectorAll('[data-step]')) d.hidden = +d.dataset.step !== n;
  [...$('steps').children].forEach((li, i) => { const b = li.firstChild; b.disabled = !can[i]; i + 1 === n ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); });
  $('back').hidden = n === 1; $('next').hidden = n === 2 && !photo; $('next').disabled = n < 4 && !can[n];
  $('next').textContent = n === 4 ? (S.demo ? 'Medir mi pieza' : 'Medir otra pieza') : n === 3 ? 'Ver resultado' : 'Siguiente';
}
$('back').onclick = () => go(S.step - 1);
$('next').onclick = () => {
  if (S.step < 4) return go(S.step + 1);
  const o = S; S = blank(); if (!o.demo) Object.assign(S, { fam: o.fam, modelo: o.modelo, tipo: o.tipo, equipo: o.equipo, resp: o.resp, aviso: o.aviso, crit: o.crit }); S.ref = { ...o.ref, pts: [], swap: false }; S.fecha = today();
  photo = null; hist = []; target = { t: 'ref' }; $('save-msg').textContent = ''; $('ai-out').replaceChildren(); idb('put', 'photo', null); choosePart(S.tipo); go(1);
};
const chip = (t, on, f) => { const b = el('button', { textContent: t, onclick: f }); b.ariaPressed = String(on); return b; };
function choosePart(id) {
  S.tipo = id; S.senales = [];
  if (id) { const P = PIEZAS[id]; const modo = Detector.MODO[id]; S.items = [{ ...newItem('dist', P.dim), ...(modo && { modo, auto: true }), ...remembered(P.dim) }]; if (photo) { nextTarget(); autoEnds(); } }
}
// Última medida nueva y límite guardados para el mismo modelo, pieza y medida.
function remembered(label) {
  const r = [...recs].sort((a, b) => b.creado - a.creado).find(r => r.tipo === S.tipo && r.fam === S.fam && r.modelo === S.modelo && r.medidas.some(m => m.nombre === label)), m = r?.medidas.find(m => m.nombre === label);
  return m ? { nom: m.nueva ?? '', lim: m.limite ?? '' } : {};
}
function buildPick() {
  $('fams').replaceChildren(...Object.entries(EQUIPOS).map(([id, e]) => { const b = chip('', S.fam === id, () => { if (S.fam !== id) { S.fam = id; S.modelo = ''; choosePart(null); } after(); (S.modelo || !EQUIPOS[id].m.length ? $('parts') : $('models')).scrollIntoView({ block: 'nearest' }); }); b.innerHTML = `<svg viewBox="0 0 64 44" aria-hidden="true">${e.i}</svg>`; b.append(e.n); return b; }));
  const e = EQUIPOS[S.fam]; $('modelbox').hidden = !e?.m.length; $('parts').previousElementSibling.hidden = !e;
  $('models').replaceChildren(...(e?.m ?? []).map(m => chip(m, S.modelo === m, () => { S.modelo = S.modelo === m ? '' : m; if (S.tipo && !S.items.some(i => i.pts.length || i.nom || i.lim)) choosePart(S.tipo); after(); })));
  $('parts').replaceChildren(...(e?.p ?? []).map(p => chip(PIEZAS[p].n, S.tipo === p, () => { if (S.tipo !== p) choosePart(p); after(); })));
  const P = PIEZAS[S.tipo]; $('tipo-hint').textContent = P ? `Se mide: ${P.dim.toLowerCase()}. ${P.como}` : ''; $('foto-como').textContent = P ? P.como : '';
}
const after = () => { const f = document.activeElement?.textContent; syncFields(); refresh(); if (f) [...document.querySelectorAll('[data-step="1"] button')].find(b => b.textContent === f)?.focus({ preventScroll: true }); };
function buildSigns() {
  const list = PIEZAS[S.tipo]?.senales ?? []; $('signbox').hidden = !list.length;
  $('signs').replaceChildren(...list.map((t, i) => { const c = el('input', { type: 'checkbox', id: 'sg-' + i, checked: S.senales.includes(t) }); c.onchange = () => { S.senales = list.filter((x, k) => $('sg-' + k).checked); refresh(); }; return el('label', { className: 'check' }, c, t); }));
}
function refresh() { update(); paint(); saveDraft(); }

$('r-preset').onchange = () => {
  const v = $('r-preset').value, r = S.ref, mode = v === 'line' ? 'line' : 'quad'; push();
  if (mode !== r.mode) { r.pts = []; target = { t: 'ref' }; sel = null; }
  r.mode = mode; if (mode === 'quad') { r.preset = v; if (PRESET[v]) [r.w, r.h] = PRESET[v]; }
  syncFields(); refresh();
};
for (const [i, k] of [['r-w', 'w'], ['r-h', 'h'], ['r-len', 'len']]) $(i).oninput = () => { S.ref[k] = num($(i).value); update(); paint(); saveDraft(); };
const again = auto => () => { push(); S.auto = auto; S.ref.pts = []; S.ref.swap = false; target = { t: 'ref' }; sel = null; flash = ''; buildItems(); refresh(); };
$('r-auto').onclick = again(true); $('r-man').onclick = again(false);
$('r-swap').onclick = () => { push(); S.ref.swap = !S.ref.swap; const it = S.items.find(i => i.prop); if (it) { it.pts = []; it.prop = false; nextTarget(); } refresh(); if (it) autoEnds(null, it); };
const add = kind => () => { push(); const it = newItem(kind, kind === 'area' ? 'Área' : 'Medida'); S.items.push(it); if (Geo.calibrate(S.ref)) target = { t: it.id }; sel = null; flash = ''; buildItems(); refresh(); };
$('add-dist').onclick = add('dist'); $('add-area').onclick = add('area');

// ---------- foto y borrador ----------
const say = t => { $('msg').textContent = t; $('msg').hidden = !t; };
async function toCanvas(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const k = Math.min(1, 3000 / Math.max(im.naturalWidth, im.naturalHeight)), c = el('canvas', { width: Math.round(im.naturalWidth * k), height: Math.round(im.naturalHeight * k) }), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); return c;
  } finally { URL.revokeObjectURL(url); }
}
function setPhoto(c) { job++; busy = ''; photo = c; small = null; sel = null; flash = ''; hist = []; $('ai-out').replaceChildren(); fit(); }
async function load(file) {
  if (!file) return;
  say('');
  let c; try { c = await toCanvas(file); } catch { return say('No pude abrir esa imagen. Prueba con una foto JPG o PNG.'); }
  setPhoto(c); S.demo = false; S.ref.pts = []; S.ref.swap = false; S.items.forEach(i => { i.pts = []; i.seed = null; i.prop = false; if (i.modo) i.auto = true; }); S.senales = [];
  if (!S.items.length) S.items = [newItem('dist', 'Medida')];
  S.fecha = today(); target = { t: 'ref' }; S.step = 3;
  $('save-msg').textContent = ''; syncFields(); refresh(); fit(); paint();
  c.toBlob(b => b && idb('put', 'photo', b), 'image/jpeg', .93);
  setTimeout(() => { if (c === photo) { autoSheet(); autoEnds(); } }, 60);
}
for (const i of ['f-cam', 'f-file']) $(i).onchange = e => { load(e.target.files[0]); e.target.value = ''; };
if (!matchMedia('(pointer:coarse)').matches) $('take').hidden = true;
$('stage').addEventListener('dragover', e => e.preventDefault());
$('stage').addEventListener('drop', e => { e.preventDefault(); load(e.dataTransfer.files[0]); });

let dbp; // IndexedDB: el borrador sobrevive a recargas (en el móvil, abrir la cámara puede recargar la página)
function idb(op, key, val) {
  dbp ||= new Promise((ok, no) => { const r = indexedDB.open('desgaste', 1); r.onupgradeneeded = () => r.result.createObjectStore('draft'); r.onsuccess = () => ok(r.result); r.onerror = no; });
  return dbp.then(d => new Promise((ok, no) => { const s = d.transaction('draft', op === 'get' ? 'readonly' : 'readwrite').objectStore('draft'), r = op === 'get' ? s.get(key) : s.put(val, key); r.onsuccess = () => ok(r.result); r.onerror = no; })).catch(() => null);
}
let dt; const saveDraft = () => { clearTimeout(dt); if (S && !S.demo) dt = setTimeout(() => idb('put', 'state', JSON.stringify({ S, at: Date.now() })), 400); };

function startDemo() {
  const d = demoPhoto(); S = blank(); setPhoto(d.canvas); S.demo = true; S.ref.pts = d.ref;
  S.items = [{ ...newItem('dist', 'Largo de punta'), id: 'a', modo: 'largo', auto: false, pts: d.largo, nom: '320', lim: '242' }, { ...newItem('dist', 'Altura de punta'), id: 'b', pts: d.punta, nom: '100', lim: '40' }];
  Object.assign(S, { step: 4, fam: 'cargador', modelo: '994', tipo: 'punta', pieza: 'Punta 3 (ejemplo)', equipo: 'Cargador 02', fecha: today(), horas: '640' });
  target = { t: 'none' }; syncFields(); refresh();
}

// ---------- capacidades: datos, fotos, descargas, Claude ----------
const use = n => window.claude?.use ? window.claude.use(n).catch(() => null) : window.Equipo?.use(n) ?? Promise.resolve(null);
const dbReady = use('db'), assetsReady = use('assets');
let downloads = null, sample = null, recs = [], store = 'wait';
use('downloads').then(d => { downloads = d ?? Local?.downloads ?? null; $('jpg').hidden = $('pdf').hidden = !downloads; Comparar.descargas(!!downloads); Revisar.descargas(!!downloads); renderHist(); });
use('sample').then(async s => { if (!s) return; try { if (!(await s.limits()).images) return; } catch { return; } sample = s; $('ai').hidden = false; });
const LOCAL = 'desgaste-mediciones', readLocal = () => { try { return JSON.parse(localStorage.getItem(LOCAL)) || []; } catch { return []; } };
dbReady.then(db => {
  if (!db) { store = 'local'; recs = readLocal(); return renderHist(); }
  const t = setTimeout(() => { if (store === 'wait') { store = 'slow'; renderHist(); } }, 10000);
  db.collection('mediciones').onSnapshot(s => { clearTimeout(t); store = 'db'; recs = s.docs.map(d => ({ ...d.data(), id: d.id })); renderHist(); }, () => { clearTimeout(t); store = 'error'; renderHist(); });
});

function annotated(max) {
  const k = Math.min(1, max / Math.max(photo.width, photo.height)), w = Math.round(photo.width * k), h = Math.round(photo.height * k), u = Math.max(.8, w / 1100), foot = Math.round(40 * u), c = el('canvas', { width: w, height: h + foot }), g = c.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.drawImage(photo, 0, 0, w, h); overlay(g, p => [p[0] * k, p[1] * k], u, w, h, false);
  g.fillStyle = '#27349c'; g.fillRect(0, h, w, foot); g.fillStyle = '#fff'; g.font = `600 ${17 * u}px Barlow, sans-serif`; g.textBaseline = 'middle';
  const st = S.items.map(calc).filter(Boolean); g.fillText([S.demo && 'EJEMPLO', S.modelo && 'Cat ' + S.modelo, S.pieza, S.equipo, showDate(S.fecha), st.length && VERDICT[overall(st.map(m => m.st), S.senales)][1]].filter(Boolean).join('  ·  '), 12 * u, h + foot / 2, w - 24 * u);
  return new Promise(r => c.toBlob(r, 'image/jpeg', .88));
}
const slug = s => (s || 'pieza').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
async function download(name, data, note) { try { await downloads.save({ filename: name, data }); } catch { note.textContent = 'La descarga no se completó.'; } }
$('jpg').onclick = async () => pending(measured()) ? $('save-msg').textContent = PENDING : download(`${slug(S.pieza)}-${S.fecha}.jpg`, await annotated(2400), $('save-msg'));

const PENDING = 'Primero revisa los extremos propuestos y pulsa «Confirmar extremos».', pending = ms => ms.some(a => a.it.prop);
// Lo que se guarda de una inspección; también es la base del informe.
const measured = () => S.items.map(it => ({ it, m: calc(it) })).filter(a => a.m);
const record = ms => ({ pieza: S.pieza.trim(), equipo: S.equipo.trim(), fam: S.fam, modelo: S.modelo, tipo: S.tipo, senales: S.senales, resp: S.resp.trim(), fecha: S.fecha || today(), horas: hours(S.horas), nota: S.nota.trim(), aviso: num(S.aviso) ?? 75, crit: num(S.crit) ?? 90, foto: null, creado: Date.now(),
  medidas: ms.map(({ it, m }) => ({ nombre: it.label.trim() || 'Medida', tipo: it.kind, valor: +m.v.toFixed(2), error: +m.u.toFixed(2), nueva: num(it.nom), limite: num(it.lim) })) });

// ---------- informe en PDF ----------
async function report(rec, getPhoto, b, out, ejemplo = false) {
  const st = recStatus(rec), n = (v, u) => v == null ? '–' : `${fmt(v, v % 1 ? 1 : 0)} ${u}`, label = b.textContent;
  b.disabled = true; b.textContent = 'Preparando…'; out.textContent = '';
  try {
    const foto = await Promise.resolve().then(getPhoto).catch(() => null);
    const data = await Informe.pdf({ ejemplo, estado: st, veredicto: VERDICT[st][1], consejo: rec.senales?.length && isCrit(st) ? 'Hay señales de cambio marcadas. Detén el uso hasta revisarla.' : ADVICE_PDF[st] ?? ADVICE[st], foto, senales: rec.senales || [], nota: rec.nota, resp: rec.resp,
      datos: rec.comparacion ? datosComparacion(rec) : [['Pieza', rec.pieza], ['Fecha de inspección', showDate(rec.fecha)], ['Equipo n.º', rec.equipo], ['Equipo y modelo', [EQUIPOS[rec.fam]?.n, rec.modelo && 'Cat ' + rec.modelo].filter(Boolean).join(', ')], ['Tipo de pieza', PIEZAS[rec.tipo]?.n], ['Horas de uso', rec.horas != null ? fmt(rec.horas, 0) + ' h' : ''], ['Responsable', rec.resp], ['Avisos configurados', `Aviso ${fmt(rec.aviso, 0)} %, crítica ${fmt(rec.crit, 0)} %`]],
      medidas: rec.medidas.map(m => { const w = Geo.wear(m.valor, m.error, m.nueva, m.limite), u = unit(m.tipo); return [m.nombre, `${fmt(m.valor)} ± ${fmt(m.error)} ${u}`, n(m.nueva, u), n(m.limite, u), w?.life != null ? fmt(w.life * 100, 0) + ' %' : '–', VERDICT[Geo.status(w, rec.aviso, rec.crit)][1]]; }) });
    await download(`informe-${slug(rec.pieza)}-${rec.fecha}.pdf`, data, out);
  } catch { out.textContent = 'No se pudo crear el informe. Inténtalo de nuevo.'; }
  b.disabled = false; b.textContent = label;
}
const datosComparacion = rec => {
  const m = rec.medidas[0], c = rec.comparacion, l = Geo.wear(m.valor, m.error, m.nueva, m.limite)?.life, p = l == null ? null : Math.max(0, Math.min(100, Math.round(l * 100)));
  return [['Pieza', rec.pieza], ['Fecha de inspección', showDate(rec.fecha)], ['Desgastada', p == null ? '' : p + ' %'], ['Vida útil que le queda', p == null ? '' : 100 - p + ' %'],
    ['Límite indicado', c.valor == null ? '' : { pct: `Desgaste máximo de ${fmt(c.valor, c.valor % 1 ? 1 : 0)} %`, mm: `Desgaste máximo de ${fmt(c.valor, c.valor % 1 ? 1 : 0)} mm`, min: `Medida mínima de ${fmt(c.valor, c.valor % 1 ? 1 : 0)} mm` }[c.forma]], ['Horas de uso', rec.horas != null ? fmt(rec.horas, 0) + ' h' : ''], ['Responsable', rec.resp], ['Avisos configurados', `Aviso ${fmt(rec.aviso, 0)} %, crítica ${fmt(rec.crit, 0)} %`]];
};
const ADVICE_PDF = { none: 'Falta la medida nueva o el límite de cambio, así que no se puede calcular la vida consumida.' };
$('pdf').onclick = () => { const ms = measured(); if (pending(ms)) $('save-msg').textContent = PENDING; else if (ms.length) report(record(ms), () => annotated(1800), $('pdf'), $('save-msg'), S.demo); };
// Dirección de la foto guardada. Las inspecciones de este navegador tienen un id que empieza con «l».
const photoUrl = async r => !/^[\w-]+$/.test(r.foto || '') ? null : window.Equipo?.activo ? Equipo.foto(r.foto) : Local && r.id.startsWith('l') ? Local.fotos.url(r.foto) : '/_blob/' + r.foto;
const savedPhoto = async r => { const u = await photoUrl(r), x = u && await fetch(u); return x?.ok ? x.blob() : null; };

$('save').onclick = async () => {
  const out = $('save-msg'), b = $('save'), ms = measured();
  if (S.demo) return out.textContent = 'Este es el ejemplo. Pulsa «Medir mi pieza» para hacer una inspección real.';
  if (!S.pieza.trim()) { out.textContent = 'Escribe el identificador de la pieza.'; return $('m-pieza').focus(); }
  if (!ms.length) return out.textContent = 'Marca la referencia y al menos una medida antes de guardar.';
  if (pending(ms)) return out.textContent = PENDING;
  b.disabled = true; out.textContent = 'Guardando…';
  try {
    const extra = await guardar(record(ms), () => annotated(1400));
    out.replaceChildren(`Guardada.${extra} `, el('a', { href: '#historial', textContent: 'Ver historial' }));
  } catch { out.textContent = 'No se pudo guardar. Tus marcas siguen aquí; inténtalo de nuevo.'; }
  b.disabled = false;
};
// Guarda una inspección con su foto y devuelve lo que haya que advertir.
async function guardar(rec, makePhoto) {
  let extra = '';
  const db = await dbReady;
  if (db) {
    const as = await assetsReady;
    if (as) try { rec.foto = (await as.upload(await makePhoto())).id; } catch { extra = ' La foto no se pudo guardar.'; }
    await db.doc('mediciones/m' + rec.creado.toString(36) + Math.floor(Math.random() * 1e4)).set(rec);
  } else {
    try { rec.foto = await Local.fotos.save(await makePhoto()); } catch { extra = ' La foto no se pudo guardar.'; }
    recs = [...recs, { ...rec, id: 'l' + rec.creado }]; localStorage.setItem(LOCAL, JSON.stringify(recs)); extra += ' Quedó solo en este navegador.';
  }
  pickP = rec.pieza; pickM = null; renderHist(); return extra;
}

$('ai-go').onclick = async () => {
  const b = $('ai-go'), out = $('ai-out'), c = photo; b.disabled = true; out.replaceChildren(el('p', { textContent: 'Claude está mirando la foto…' }));
  try {
    const k = Math.min(1, 1500 / Math.max(photo.width, photo.height)), t = el('canvas', { width: Math.round(photo.width * k), height: Math.round(photo.height * k) }); t.getContext('2d').drawImage(photo, 0, 0, t.width, t.height);
    const blob = await new Promise(r => t.toBlob(r, 'image/jpeg', .88));
    const a = await sample.json(`Eres inspector de piezas de desgaste en minería. Mira la foto. La persona dice que la pieza es: ${JSON.stringify([PIEZAS[S.tipo]?.n, EQUIPOS[S.fam]?.n, S.modelo].filter(Boolean).join(', '))}. Describe solo lo que se ve; no estimes milímetros ni porcentajes y no inventes. Si algo no se distingue, dilo. Responde en español, solo JSON: {"pieza":"qué pieza parece ser y si coincide con lo indicado","patron":"patrón de desgaste en una o dos frases","hallazgos":["grietas, roturas, desgaste desigual u otros signos visibles"],"donde_medir":"qué dimensión conviene medir en esta foto y entre qué puntos","foto":"si la foto sirve para medir: referencia en el mismo plano, inclinación, nitidez"}`, { images: [blob], modelTier: 'complex' });
    if (c !== photo) return;
    const line = (t, v) => v ? el('p', {}, el('b', { textContent: t + ': ' }), String(v)) : null, f = Array.isArray(a?.hallazgos) ? a.hallazgos : [];
    out.replaceChildren(...[line('Pieza', a?.pieza), line('Patrón', a?.patron), f.length ? el('p', {}, el('b', { textContent: 'Hallazgos:' }), el('ul', {}, ...f.map(x => el('li', { textContent: String(x) })))) : null, line('Dónde medir', a?.donde_medir), line('Calidad de la foto', a?.foto)].filter(Boolean));
  } catch (e) { if (e?.code === 'not_granted') $('ai').hidden = true; out.replaceChildren(el('p', { textContent: e?.code === 'rate_limited' ? 'Se alcanzó el límite de uso. Inténtalo más tarde.' : 'No se pudo completar la revisión. Inténtalo de nuevo.' })); }
  finally { b.disabled = false; }
};

// ---------- historial ----------
let pickP = null, pickM = null, series = null;
const recStatus = r => overall(r.medidas.map(m => Geo.status(Geo.wear(m.valor, m.error, m.nueva, m.limite), r.aviso, r.crit)), r.senales);
const order = (a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.creado - b.creado;
function board(names) {
  const rows = names.map(n => { const r = recs.filter(x => x.pieza === n).sort(order).at(-1), life = Math.max(...r.medidas.map(m => Geo.wear(m.valor, m.error, m.nueva, m.limite)?.life ?? -1)); return { n, r, life, st: recStatus(r) }; }).sort((a, b) => RANK.indexOf(b.st) - RANK.indexOf(a.st) || b.life - a.life);
  const crit = rows.filter(x => isCrit(x.st)).length; $('badge').hidden = !crit; $('badge').textContent = crit; $('badge').ariaLabel = `${crit} en alerta crítica`;
  $('board').replaceChildren(el('p', { className: crit ? 'sum crit' : 'sum', textContent: crit ? `${crit} ${crit === 1 ? 'pieza en alerta crítica' : 'piezas en alerta crítica'}` : 'Ninguna pieza en alerta crítica' }), ...rows.map(({ n, r, life, st }) => {
    const f = el('div'); f.style.width = Math.max(0, Math.min(1, life)) * 100 + '%';
    const b = el('button', { className: 'unit s-' + st, onclick: () => { pickP = n; pickM = null; renderHist(); $('h-pieza').scrollIntoView({ block: 'center' }); } }, el('i', { textContent: VERDICT[st][0], ariaHidden: 'true' }), el('span', {}, el('b', { textContent: n }), el('small', { textContent: [r.modelo ? 'Cat ' + r.modelo : EQUIPOS[r.fam]?.n, r.equipo, PIEZAS[r.tipo]?.n].filter(Boolean).join(', ') })), el('div', { className: 'bar' }, f), el('span', {}, el('b', { textContent: VERDICT[st][1] }), el('small', { textContent: life >= 0 ? life2(life) : showDate(r.fecha) })));
    b.ariaPressed = String(n === pickP); return b;
  }));
}
const options = (s, list, v) => { s.replaceChildren(...list.map(t => el('option', { textContent: t, value: t }))); s.value = v; };
function renderHist() {
  const names = [...new Set(recs.map(r => r.pieza))].sort(); $('piezas').replaceChildren(...names.map(value => el('option', { value })));
  $('h-body').hidden = !recs.length; $('csv').hidden = !downloads || !recs.length;
  $('h-state').textContent = store === 'wait' ? 'Cargando…' : store === 'slow' ? 'El historial está tardando en cargar. Comprueba la conexión.' : store === 'error' ? 'No se pudo leer el historial. Recarga la página.' : recs.length ? (store === 'local' ? 'Estos datos están solo en este navegador.' : '') : 'Aún no hay inspecciones. Mide una pieza y guárdala: con dos o más fechas verás la tendencia y cuándo llegará al límite.';
  if (!recs.length) { $('badge').hidden = true; return; }
  if (!names.includes(pickP)) pickP = [...recs].sort((a, b) => b.creado - a.creado)[0].pieza;
  board(names);
  options($('h-pieza'), names, pickP);
  const mine = recs.filter(r => r.pieza === pickP).sort(order), ms = [...new Set(mine.flatMap(r => r.medidas.map(m => m.nombre)))];
  if (!ms.includes(pickM)) pickM = ms[0];
  options($('h-punto'), ms, pickM);
  const rows = mine.map(r => ({ r, m: r.medidas.find(m => m.nombre === pickM) })).filter(a => a.m), last = rows.at(-1), { nueva, limite } = last.m, u = unit(last.m.tipo);
  const byH = rows.every(a => a.r.horas != null), day = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const pts = rows.map(a => ({ x: byH ? a.r.horas : day(a.r.fecha), y: a.m.valor, a })).sort((a, b) => a.x - b.x), fitP = pts.map(p => [p.x, p.y]);
  if (byH && nueva && !pts.some(p => p.x === 0)) fitP.unshift([0, nueva]);
  const tr = Geo.trend(fitP, limite), lx = pts.at(-1).x, left = tr?.at != null ? tr.at - lx : null, U = byH ? 'h' : 'días';
  const w = Geo.wear(last.m.valor, last.m.error, nueva, limite), st = Geo.status(w, last.r.aviso, last.r.crit);
  $('h-sum').replaceChildren(w?.life >= 1 ? 'Llegó al límite de cambio' : left > 0 ? `Quedan unas ${fmt(left, 0)} ${U} hasta el límite`.replace('unas', byH ? 'unas' : 'unos') : VERDICT[st][1],
    el('small', { textContent: `Última medida: ${fmt(last.m.valor)} ± ${fmt(last.m.error)} ${u}${w?.life != null ? `, ${life2(w.life)}` : ''}.${tr && byH ? ` Ritmo medio: ${fmt(Math.abs(tr.b) * 1000)} ${u} cada 1000 h.` : ''}${left > 0 ? ' Proyección lineal: supone que la carga y el mineral no cambian.' : ''}` }));
  series = { pts, tr, byH, nueva, limite, u, fitP }; drawChart();
  $('h-table').tBodies[0].replaceChildren(...[...rows].reverse().map(({ r, m }) => {
    const w = Geo.wear(m.valor, m.error, m.nueva, m.limite), s = overall([Geo.status(w, r.aviso, r.crit)], r.senales), del = el('button', { textContent: 'Eliminar' });
    del.onclick = async () => { if (!del.dataset.ok) { del.dataset.ok = 1; del.textContent = '¿Eliminar?'; setTimeout(() => { delete del.dataset.ok; del.textContent = 'Eliminar'; }, 4000); return; } del.disabled = true; try { await remove(r); } catch { del.disabled = false; del.textContent = 'No se pudo'; } };
    let pic = '–';
    if (r.foto) {
      const img = el('img', { alt: 'Foto con cotas del ' + showDate(r.fecha), loading: 'lazy' }), a = pic = el('a', { target: '_blank', rel: 'noopener' }, img), show = u => { if (u) a.href = img.src = u; else a.replaceWith('–'); };
      photoUrl(r).then(show, () => show(null));
    }
    const inf = downloads && el('button', { textContent: 'Informe PDF' }); if (inf) inf.onclick = () => report(r, () => savedPhoto(r), inf, $('h-msg'));
    return el('tr', {}, ...[['Fecha', showDate(r.fecha)], ['Horas', r.horas != null ? fmt(r.horas, 0) : '–'], ['Medida', `${fmt(m.valor)} ± ${fmt(m.error)} ${unit(m.tipo)}`], ['Vida consumida', w?.life != null ? fmt(w.life * 100, 0) + ' %' : '–'], ['Estado', VERDICT[s][1]], ['Foto', pic], ['', el('div', { className: 'acts' }, inf, del)]].map(([l, v]) => { const td = el('td', {}, v); td.dataset.l = l; return td; }));
  }));
}
async function remove(r) {
  const db = await dbReady;
  if (!db) { recs = recs.filter(x => x.id !== r.id); localStorage.setItem(LOCAL, JSON.stringify(recs)); if (r.foto) Local?.fotos.remove(r.foto).catch(() => {}); return renderHist(); }
  await db.doc('mediciones/' + r.id).delete();
  if (r.foto) (await assetsReady)?.delete(r.foto).catch(() => {});
}
$('h-pieza').onchange = () => { pickP = $('h-pieza').value; pickM = null; renderHist(); }; $('h-punto').onchange = () => { pickM = $('h-punto').value; renderHist(); };
$('csv').onclick = () => {
  const q = v => { let s = v == null ? '' : typeof v === 'number' ? String(v) : String(v); if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const rows = recs.flatMap(r => r.medidas.map(m => [r.fecha, r.pieza, r.equipo, r.modelo, PIEZAS[r.tipo]?.n, r.resp, VERDICT[recStatus(r)][1], (r.senales || []).join('; '), r.horas, m.nombre, unit(m.tipo), m.valor, m.error, m.nueva, m.limite, r.nota]));
  download('desgaste.csv', new Blob(['\ufeff' + [['fecha', 'pieza', 'equipo', 'modelo', 'tipo', 'responsable', 'estado', 'señales', 'horas', 'medida', 'unidad', 'valor', 'error', 'nueva', 'limite', 'observaciones'], ...rows].map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }), $('h-state'));
};

const NS = 'http://www.w3.org/2000/svg', sv = (t, a, txt) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; return e; };
let X, Y;
function drawChart() {
  const g = $('svg'), W = g.clientWidth, H = 300; if (!W || !series) return;
  const { pts, tr, byH, nueva, limite, u, fitP } = series, L = 48, R = 18, T = 26, B = 34;
  const last = pts.at(-1).x, first = fitP[0][0], span = last - first || 1, end = tr?.at > last ? Math.min(tr.at, last + span * 1.2) : last;
  const ys = [...pts.map(p => p.y), nueva, limite].filter(v => v > 0), lo = Math.min(...ys), hi = Math.max(...ys), pad = (hi - lo) * .12 || hi * .05 || 1;
  const x1 = end > first ? end : first + 1, y0 = lo - pad, y1 = hi + pad; X = v => L + (v - first) / (x1 - first) * (W - L - R); Y = v => T + (y1 - v) / (y1 - y0) * (H - T - B);
  g.setAttribute('viewBox', `0 0 ${W} ${H}`); g.setAttribute('aria-label', `Evolución de la medida ${pickM} de ${pickP}. Los valores están en la tabla.`); g.replaceChildren();
  const step = r => { const p = 10 ** Math.floor(Math.log10(r)), f = r / p; return (f > 5 ? 10 : f > 2 ? 5 : f > 1 ? 2 : 1) * p; }, sy = step((y1 - y0) / 4), sx = Math.max(1, step((x1 - first) / (W < 500 ? 3 : 6)));
  for (let v = Math.ceil(y0 / sy) * sy; v <= y1; v += sy) g.append(sv('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: 'var(--line)' }), sv('text', { x: L - 8, y: Y(v) + 5, 'text-anchor': 'end' }, fmt(v, sy < 1 ? 1 : 0)));
  for (let v = byH ? Math.ceil(first / sx) * sx : first; v <= x1 + 1e-6; v += sx) g.append(sv('text', { x: X(v), y: H - 10, 'text-anchor': X(v) > W - 50 ? 'end' : X(v) < L + 30 ? 'start' : 'middle' }, byH ? fmt(v, 0) + ' h' : new Date(v * 864e5).toLocaleDateString(loc, { day: 'numeric', month: 'short', timeZone: 'UTC' })));
  g.append(sv('text', { x: L, y: 14 }, u));
  if (limite) g.append(sv('line', { x1: L, x2: W - R, y1: Y(limite), y2: Y(limite), stroke: 'var(--hot)', 'stroke-width': 2 }), sv('text', { x: L + 6, y: Y(limite) + (limite > (nueva || 0) ? -7 : 18), style: 'fill:var(--ink)' }, 'Límite de cambio'));
  if (tr && end > last) g.append(sv('line', { x1: X(last), y1: Y(tr.a + tr.b * last), x2: X(end), y2: Y(tr.a + tr.b * end), stroke: 'var(--mute)', 'stroke-width': 2, 'stroke-dasharray': '6 6' }));
  g.append(sv('polyline', { points: fitP.map(p => X(p[0]) + ',' + Y(p[1])).join(' '), fill: 'none', stroke: 'var(--link)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  if (fitP.length > pts.length) g.append(sv('circle', { cx: X(0), cy: Y(nueva), r: 5, fill: 'var(--bg)', stroke: 'var(--link)', 'stroke-width': 2 }), sv('text', { x: X(0) + 10, y: Y(nueva) - 8 }, 'Nueva'));
  for (const p of pts) g.append(sv('line', { x1: X(p.x), x2: X(p.x), y1: Y(p.y - p.a.m.error), y2: Y(p.y + p.a.m.error), stroke: 'var(--link)', 'stroke-width': 1.5 }), sv('circle', { cx: X(p.x), cy: Y(p.y), r: 5, fill: 'var(--link)', stroke: 'var(--bg)', 'stroke-width': 2 }));
}
$('chart').addEventListener('pointermove', e => {
  if (!series) return; const b = $('svg').getBoundingClientRect(), mx = e.clientX - b.left, p = series.pts.reduce((a, q) => Math.abs(X(q.x) - mx) < Math.abs(X(a.x) - mx) ? q : a), t = $('tip');
  t.textContent = `${showDate(p.a.r.fecha)}${series.byH ? `, ${fmt(p.x, 0)} h` : ''}: ${fmt(p.y)} ± ${fmt(p.a.m.error)} ${series.u}`; t.hidden = false; t.style.left = Math.max(0, Math.min(b.width - t.offsetWidth, X(p.x) - t.offsetWidth / 2)) + 'px'; t.style.top = Math.max(0, Y(p.y) - 46) + 'px';
});
$('chart').addEventListener('pointerleave', () => { $('tip').hidden = true; });
const roChart = new ResizeObserver(drawChart); roChart.observe($('svg'));
addEventListener('claude:export', e => { if (recs.length) e.detail.setRows('#h-table', recs.flatMap(r => r.medidas.map(m => ({ Fecha: r.fecha, Pieza: r.pieza, Equipo: r.equipo, Modelo: r.modelo, Estado: VERDICT[recStatus(r)][1], Responsable: r.resp, Horas: r.horas ?? '', Medida: m.nombre, Valor: `${m.valor} ± ${m.error} ${unit(m.tipo)}`, Nueva: m.nueva ?? '', Límite: m.limite ?? '', Observaciones: r.nota })))); });

// ---------- arranque ----------
window.Equipo?.conectar({ estado: recStatus });
const UTIL = { el, fmt, num, hours, today, toCanvas, idb, guardar, report, VERDICT, ADVICE };
Comparar.iniciar(UTIL); Revisar.iniciar(UTIL);
function route() {
  const v = ['comparar', 'piezas', 'medir', 'historial', 'guia', 'equipo'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'revisar';
  for (const n of ['revisar', 'piezas', 'comparar', 'medir', 'historial', 'guia', 'equipo']) $('v-' + n).hidden = n !== v;
  for (const a of document.querySelectorAll('nav a')) a.hash === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  if (v === 'medir') { fit(); paint(); } else scrollTo(0, 0);
  if (v === 'comparar') Comparar.ver();
  if (v === 'revisar' || v === 'piezas') Revisar.ver();
  if (v === 'historial') drawChart();
}
addEventListener('hashchange', route);
(async () => {
  $('cat-table').tBodies[0].append(...Object.values(EQUIPOS).filter(e => e.m.length).map(e => el('tr', {}, el('td', { textContent: e.n }), el('td', { textContent: e.m.join(', ') }), el('td', { textContent: e.p.map(p => PIEZAS[p].n).join(', ') }))));
  startDemo(); route(); renderHist();
  const shown = photo; document.fonts?.ready.then(paint);
  const [st, b] = await Promise.all([idb('get', 'state'), idb('get', 'photo')]);
  if (!st || photo !== shown || !S.demo) return;
  try { const d = JSON.parse(st), c = b && await toCanvas(b); if (Date.now() - d.at > 7 * 864e5 || photo !== shown) return; S = { ...blank(), ...d.S }; if (c) setPhoto(c); else { photo = null; hist = []; S.step = Math.min(S.step, 2); } if (Geo.calibrate(S.ref)) nextTarget(); else target = { t: 'ref' }; syncFields(); refresh(); } catch {}
})();
}
