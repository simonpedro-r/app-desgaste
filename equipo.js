// Equipo compartido. Le da a app.js el mismo tipo de almacén que usa dentro de Claude (`use('db')`, `use('assets')`).
// Todo se guarda primero en este navegador y se envía cuando hay señal.
{
const C = window.EQUIPO_CONFIG || {}, URL_ = (C.url || '').replace(/\/+$/, ''), on = !!(URL_ && C.clave) && !window.claude?.use;
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v));
const SES = 'equipo-sesion', EST = 'equipo-estado', LOCAL = 'desgaste-mediciones';

// ---------- IndexedDB: copia del historial y cola de envíos ----------
let dbp;
const idb = (mode, fn) => (dbp ||= new Promise((ok, no) => { const r = indexedDB.open('desgaste-equipo', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }))
  .then(d => new Promise((ok, no) => { const t = d.transaction('kv', mode), r = fn(t.objectStore('kv')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }));
const get = k => idb('readonly', s => s.get(k)), put = (k, v) => idb('readwrite', s => s.put(v, k)), drop = k => idb('readwrite', s => s.delete(k));
const ops = async () => { const r = IDBKeyRange.bound('op:', 'op:\uffff'), [k, v] = await Promise.all([idb('readonly', s => s.getAllKeys(r)), idb('readonly', s => s.getAll(r))]), u = read(EST)?.uid; return v.map((o, i) => ({ ...o, key: k[i] })).filter(o => o.uid === u); };
let seq = 0;
const enqueue = o => put(`op:${Date.now()}-${String(seq++).padStart(4, '0')}-${Math.random().toString(36).slice(2, 6)}`, { ...o, uid: read(EST).uid });

// ---------- servidor ----------
class Net extends Error {}
const say = b => { const t = b?.msg || b?.message || b?.error_description || '', T = { invalid_credentials: 'El correo o la contraseña no coinciden.', user_already_exists: 'Ya hay una cuenta con ese correo. Usa «Entrar».', weak_password: 'La contraseña es muy corta o muy común.', email_not_confirmed: 'Falta confirmar la cuenta: abre el enlace que llegó a tu correo.', email_address_invalid: 'Ese correo no es válido.', over_request_rate_limit: 'Demasiados intentos. Espera unos minutos.', over_email_send_rate_limit: 'Demasiados correos enviados. Espera un rato.', same_password: 'La contraseña nueva debe ser distinta.' }; return T[b?.error_code || b?.code] || (b?.code === 'P0001' ? t : t ? `El servidor respondió: ${t}` : 'El servidor no respondió bien. Inténtalo de nuevo.'); };
async function call(path, { method = 'POST', body, token, headers = {}, raw } = {}) {
  let r; const blob = body instanceof Blob;
  try { r = await fetch(URL_ + path, { method, signal: AbortSignal.timeout(blob ? 90000 : 25000), headers: { apikey: C.clave, ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body && !blob ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body && !blob ? JSON.stringify(body) : body }); }
  catch { throw new Net('No hay conexión con el servidor.'); }
  if (r.ok && raw) return r.blob();
  const t = await r.text(); let b = null; try { b = t ? JSON.parse(t) : null; } catch {}
  if (!r.ok) throw r.status >= 500 || r.status === 429 && !path.startsWith('/auth') ? new Net('El servidor no está disponible.') : Object.assign(new Error(say(b)), { status: r.status, body: b });
  return b;
}
const keep = s => { write(SES, { token: s.access_token, refresh: s.refresh_token, exp: Date.now() + s.expires_in * 1000, uid: s.user.id, correo: s.user.email }); return s; };
const lock = f => navigator.locks ? navigator.locks.request('equipo-sesion', f) : f();
async function token() { // renueva una sola vez aunque haya varias pestañas
  const fresh = () => { const s = read(SES); if (!s) throw Object.assign(new Error('Vuelve a entrar con tu cuenta.'), { sesion: true }); return s.exp - Date.now() > 60000 ? s.token : null; };
  return fresh() || lock(async () => {
    const t = fresh(); if (t) return t;
    try { return keep(await call('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: read(SES).refresh } })).access_token; }
    catch (e) { if (e instanceof Net) throw e; write(SES, null); throw Object.assign(new Error('Tu sesión venció. Vuelve a entrar: lo pendiente sigue guardado aquí.'), { sesion: true }); }
  });
}
const api = async (path, o = {}) => call(path, { ...o, token: await token() });
const rpc = (f, body = {}) => api('/rest/v1/rpc/' + f, { body });
const photoPath = (id, eq = read(EST).equipo) => `/storage/v1/object/fotos/${eq}/${id}.jpg`;

// ---------- sincronizar ----------
let status = { t: '', bad: false }, listeners = [], estadoDe = () => 'none', running = null, again = false;
const rowsNow = async () => { // copia del servidor más lo que falta enviar
  const m = new Map((await get('rows') || []).map(r => [r.id, r]));
  for (const o of await ops()) if (o.t === 'put') m.set(o.id, { ...o.datos, id: o.id }); else if (o.t === 'del') m.delete(o.id);
  return [...m.values()];
};
const emit = async () => { const rows = await rowsNow(), s = { docs: rows.map(r => ({ id: r.id, data: () => r })) }; for (const f of listeners) f(s); };
async function setState() { const s = read(SES), e = await rpc('mi_estado'); if (e?.equipo) write(EST, { ...e, uid: s.uid, correoPropio: s.correo }); else write(EST, null); return e; }
async function pull(version) {
  if (await get('version') === version) return;
  const rows = [];
  for (let last = ''; ;) { // por páginas: el servidor entrega hasta 1000 filas por vez
    const p = await api(`/rest/v1/inspecciones?select=id,datos&order=id&limit=500${last && '&id=gt.' + encodeURIComponent(last)}`, { method: 'GET' });
    rows.push(...p.map(r => ({ ...r.datos, id: r.id }))); if (p.length < 500) break; last = p.at(-1).id;
  }
  await put('rows', rows); await put('version', version);
}
async function send(o) {
  const eq = read(EST).equipo;
  if (o.t === 'put') await api('/rest/v1/inspecciones?on_conflict=equipo_id,id', { headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: { equipo_id: eq, id: o.id, datos: o.datos, estado: o.estado, sin_aviso: !!o.viejo } });
  else if (o.t === 'foto') try { await api(photoPath(o.id), { body: o.blob, headers: { 'Content-Type': 'image/jpeg' } }); } catch (e) { if (!/exists|duplicate/i.test(JSON.stringify(e.body ?? ''))) throw e; }
  else { await api(`/rest/v1/inspecciones?equipo_id=eq.${eq}&id=eq.${o.id}`, { method: 'DELETE' }); await api(photoPath(o.id), { method: 'DELETE' }).catch(e => { if (e instanceof Net) throw e; }); }
}
async function round() {
  const e = await setState();
  if (!e?.equipo) { const n = (await ops()).length; await idb('readwrite', s => { s.delete('rows'); return s.delete('version'); }); return { t: 'Ya no estás en un equipo.' + (n ? ' Lo pendiente quedó en este navegador.' : ''), bad: true }; }
  // Primero los datos: la alerta no debe esperar a que suba una foto con mala señal.
  const q = await ops(), rank = { put: 0, del: 1, foto: 2 }; let bad = null;
  for (const o of q.sort((a, b) => rank[a.t] - rank[b.t] || (a.key < b.key ? -1 : 1))) {
    try { await send(o); await drop(o.key); } catch (x) { if (x instanceof Net || x.sesion) throw x; bad = x; }
    if (o.t === 'put' && !bad) { const r = await get('rows') || []; if (!r.some(x => x.id === o.id)) await put('rows', [...r, { ...o.datos, id: o.id }]); }
    if (o.t === 'del' && !bad) await put('rows', (await get('rows') || []).filter(x => x.id !== o.id));
  }
  await rpc('revisar_avisos').catch(x => { if (x instanceof Net) throw x; });
  await pull(q.length ? (await setState()).version : e.version);
  return bad ? { t: 'Hay algo que el servidor no aceptó. ' + bad.message, bad: true } : { t: 'Al día. Última actualización: ' + new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }) + '.', bad: false };
}
function sync() {
  if (!on || !read(EST)) return Promise.resolve();
  if (running) { again = true; return running; }
  running = (async () => {
    do { again = false; try { status = await round(); } catch (e) { status = { t: e instanceof Net ? 'Sin conexión: se enviará solo cuando vuelva la señal.' : e.message, bad: !(e instanceof Net) }; again = false; } } while (again);
    await emit(); await render();
  })().catch(e => console.warn('equipo', e)).finally(() => { running = null; });
  return running;
}

// ---------- lo que usa app.js ----------
const lastId = path => path.split('/').pop();
const store = {
  collection: () => ({ onSnapshot: f => { listeners.push(f); emit(); } }),
  doc: path => ({
    set: async rec => { const id = lastId(path), foto = rec.foto; await enqueue({ t: 'put', id, datos: { ...rec, foto: foto ? id : null }, estado: estadoDe(rec) }); if (foto && fresh.has(foto)) { await enqueue({ t: 'foto', id, blob: fresh.get(foto) }); fresh.delete(foto); } await emit(); render(); sync(); },
    delete: async () => {
      const id = lastId(path), e = read(EST), mine = await ops(), waiting = mine.filter(o => o.id === id);
      if (!waiting.some(o => o.t === 'put')) { // ya está en el servidor: solo la borra su autor o la administración
        if (navigator.onLine && read(SES)) { const r = await api(`/rest/v1/inspecciones?equipo_id=eq.${e.equipo}&id=eq.${id}&select=id`, { method: 'DELETE', headers: { Prefer: 'return=representation' } }); if (!r?.length) throw new Error('sin permiso'); await put('rows', (await get('rows') || []).filter(x => x.id !== id)); await enqueue({ t: 'del', id }); }
        else await enqueue({ t: 'del', id });
      } else await enqueue({ t: 'del', id }); // pudo haberse enviado a medias
      for (const o of waiting) await drop(o.key);
      await emit(); render(); sync();
    }
  })
};
const fresh = new Map(), urls = new Map();
const photos = { upload: async blob => { const id = 'f' + Date.now().toString(36) + seq++; fresh.set(id, blob); return { id }; }, delete: async () => {} };
async function photoUrl(id) {
  if (!urls.has(id)) { const o = (await ops()).find(o => o.t === 'foto' && o.id === id); urls.set(id, URL.createObjectURL(o ? o.blob : await api(photoPath(id), { method: 'GET', raw: true }))); }
  return urls.get(id);
}
window.Equipo = {
  activo: on && !!read(EST),
  use: async n => !window.Equipo.activo ? null : n === 'db' ? store : n === 'assets' ? photos : null,
  foto: photoUrl,
  conectar: o => { estadoDe = o.estado; sync(); }
};

// ---------- pantalla ----------
let mode = 'entrar', recovery = null;
const field = (label, props) => el('label', {}, label, el('input', { required: true, ...props }));
const note = (t, bad) => el('p', { className: 'note' + (bad ? ' warn' : ''), textContent: t });
function form(fields, action, run, ...rest) {
  const out = el('p', { className: 'note', role: 'status' }), b = el('button', { className: 'main', textContent: action });
  const f = el('form', {}, ...fields, el('div', { className: 'row' }, b), out, ...rest);
  f.onsubmit = async e => { e.preventDefault(); b.disabled = true; out.classList.remove('warn'); out.textContent = 'Un momento…'; try { out.textContent = await run(Object.fromEntries(new FormData(f))) || ''; } catch (x) { out.textContent = x.message; out.classList.add('warn'); } b.disabled = false; };
  return f;
}
const done = async () => { // sesión iniciada: si ya tiene equipo, recarga con el historial compartido
  const old = read(EST), e = await setState();
  if (!e?.equipo) { render(); return; }
  if (old?.equipo !== e.equipo) await idb('readwrite', s => { s.delete('rows'); return s.delete('version'); });
  if (window.Equipo.activo && old?.uid === read(SES).uid) return sync();
  location.hash = '#equipo'; location.reload();
};
const link = (t, f) => el('button', { type: 'button', textContent: t, onclick: f });
const MAIL = { type: 'email', name: 'correo', autocomplete: 'email' };
function access() {
  const tabs = el('div', { className: 'row' }, ...[['entrar', 'Entrar'], ['crear', 'Crear cuenta']].map(([m, t]) => { const b = link(t, () => { mode = m; render(); }); b.ariaPressed = String(mode === m); return b; }));
  if (mode === 'olvido') return [form([field('Correo', MAIL)], 'Enviar enlace', async d => { await call('/auth/v1/recover?redirect_to=' + encodeURIComponent(location.href.split('#')[0]), { body: { email: d.correo.trim() } }); return 'Si hay una cuenta con ese correo, te llegará un enlace para cambiar la contraseña.'; }, link('Volver', () => { mode = 'entrar'; render(); }))];
  if (mode === 'crear') return [tabs, form([field('Correo', MAIL), field('Contraseña (mínimo 8 caracteres)', { type: 'password', name: 'clave', minLength: 8, autocomplete: 'new-password' })], 'Crear cuenta', async d => {
    const s = await call('/auth/v1/signup', { body: { email: d.correo.trim(), password: d.clave } });
    if (!s.access_token) return 'Te enviamos un correo. Abre el enlace y después vuelve aquí a entrar.';
    keep(s); await done();
  })];
  return [tabs, form([field('Correo', MAIL), field('Contraseña', { type: 'password', name: 'clave', autocomplete: 'current-password' })], 'Entrar', async d => { keep(await call('/auth/v1/token?grant_type=password', { body: { email: d.correo.trim(), password: d.clave } })); await done(); }, C.recuperar ? link('Olvidé mi contraseña', () => { mode = 'olvido'; render(); }) : null)];
}
async function logout() {
  const n = (await ops()).filter(o => o.t !== 'foto').length;
  if (n && !this.dataset.ok) { this.dataset.ok = 1; this.textContent = `Hay ${n} sin enviar. ¿Salir igual?`; return; }
  const t = await token().catch(() => null); if (t) await call('/auth/v1/logout?scope=local', { token: t }).catch(() => {});
  write(SES, null); write(EST, null); await idb('readwrite', s => { s.delete('rows'); return s.delete('version'); }); location.reload();
}
async function team(e) {
  const waiting = (await ops()).filter(o => o.t !== 'foto').length, old = read(LOCAL) || [], out = [];
  out.push(el('p', { className: 'note' + (status.bad ? ' warn' : ''), role: 'status', textContent: [status.t || 'Conectando…', waiting ? `${waiting} ${waiting === 1 ? 'cambio espera' : 'cambios esperan'} señal para enviarse.` : ''].filter(Boolean).join(' ') }));
  if (!read(SES)) out.push(el('h2', { textContent: 'Vuelve a entrar' }), ...access());
  if (old.length) out.push(el('h2', { textContent: 'Inspecciones de este navegador' }), note(`Hay ${old.length} de antes de unirte. Puedes pasarlas al historial del equipo; no enviarán correos.`), el('div', { className: 'row' }, link('Pasarlas al equipo', async function () {
    this.disabled = true;
    for (const r of old) {
      const { id: before, ...datos } = r, id = String(before).replace(/[^\w-]/g, '').slice(0, 40) + '-' + e.uid.slice(0, 8), blob = r.foto ? await Local?.fotos.get(r.foto).catch(() => null) : null;
      await enqueue({ t: 'put', id, datos: { ...datos, foto: blob ? id : null }, estado: estadoDe(r), viejo: true }); if (blob) await enqueue({ t: 'foto', id, blob });
    }
    write(LOCAL, null); await emit(); render(); sync();
  })));
  const c = el('input', { type: 'checkbox', checked: e.avisos }); c.onchange = async () => { c.disabled = true; try { await rpc('recibir_avisos', { p_si: c.checked }); await setState(); } catch (x) { c.checked = !c.checked; status = { t: x.message, bad: true }; } render(); };
  out.push(el('h2', { textContent: 'Avisos por correo' }), el('label', { className: 'check' }, c, `Avisarme a ${e.correoPropio} cuando una pieza llegue a alerta crítica`));
  if (e.correo === 'falta') out.push(note('El servidor todavía no tiene configurado el correo, así que aún no se envían avisos.', true));
  if (e.correo === 'error') out.push(note('El último aviso por correo no se pudo enviar. Quien administra el servidor puede ver el motivo con la consulta de la guía.', true));
  out.push(el('h2', { textContent: 'Personas del equipo' }), el('ul', { className: 'people' }, ...e.miembros.map(m => el('li', {}, el('span', {}, el('b', { textContent: m.nombre }), el('small', { textContent: [m.correo, m.admin && 'administra', m.avisos ? 'recibe avisos' : 'sin avisos'].filter(Boolean).join(', ') })),
    e.admin && m.id !== e.uid ? link('Quitar', async function () { if (!this.dataset.ok) { this.dataset.ok = 1; this.textContent = `¿Quitar a ${m.nombre}?`; return; } this.disabled = true; try { await rpc('quitar_miembro', { p_id: m.id }); await setState(); } catch (x) { status = { t: x.message, bad: true }; } render(); }) : null))));
  if (e.codigo) out.push(el('h2', { textContent: 'Invitar' }), el('p', {}, 'Comparte este código. Quien lo tenga puede crear su cuenta y ver todo el historial: ', el('b', { className: 'code', textContent: e.codigo })), note('Si quitas a una persona, el código cambia.'));
  out.push(el('div', { className: 'row end' }, link('Actualizar ahora', sync), link('Salir de esta cuenta', logout)));
  return out;
}
let turn = 0;
async function render() {
  if (!on) return;
  const n = ++turn, box = $('eq-body'), e = read(EST), s = read(SES); let kids;
  if (recovery) kids = [el('h2', { textContent: 'Elige una contraseña nueva' }), form([field('Contraseña (mínimo 8 caracteres)', { type: 'password', name: 'clave', minLength: 8, autocomplete: 'new-password' })], 'Guardar', async d => { const u = await call('/auth/v1/user', { method: 'PUT', token: recovery.access_token, body: { password: d.clave } }); keep({ ...recovery, user: u }); recovery = null; await done(); })];
  else if (e) kids = await team(e);
  else if (s) kids = [note(`Entraste como ${s.correo}.`), form([field('Tu nombre', { name: 'nombre', maxLength: 80, autocomplete: 'name' }), field('Código del equipo', { name: 'codigo', autocomplete: 'off', autocapitalize: 'characters' })], 'Unirme al equipo', async d => { await rpc('unirse', { p_codigo: d.codigo, p_nombre: d.nombre }); await done(); }), el('div', { className: 'row end' }, link('Salir de esta cuenta', logout))];
  else kids = [el('p', { textContent: 'Con una cuenta, todo el equipo ve las mismas piezas y recibe un correo cuando una llega a alerta crítica. Puedes seguir midiendo sin cuenta: en ese caso todo queda solo en este navegador.' }), ...access()];
  if (n !== turn) return;
  if (box.contains(document.activeElement) && /INPUT/.test(document.activeElement.tagName) && document.activeElement.type !== 'checkbox' && box.dataset.view === (e ? 'team' : s ? 'join' : mode)) return; // no borrar lo que se está escribiendo
  box.dataset.view = e ? 'team' : s ? 'join' : mode; box.replaceChildren(...kids);
}
if (on) {
  $('nav-equipo').hidden = false;
  const h = new URLSearchParams(location.hash.slice(1)); // vuelta desde el correo de Supabase
  if (h.get('access_token')) {
    const s = { access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: +h.get('expires_in') || 3600 };
    history.replaceState(null, '', location.pathname + location.search + '#equipo');
    if (h.get('type') === 'recovery') recovery = s; else call('/auth/v1/user', { method: 'GET', token: s.access_token }).then(user => { keep({ ...s, user }); return done(); }).catch(() => {});
  } else if (h.get('error_description')) { status = { t: 'El enlace ya no sirve. Pide otro.', bad: true }; history.replaceState(null, '', location.pathname + location.search + '#equipo'); }
  render();
  addEventListener('online', sync); document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  setInterval(() => { if (!document.hidden) sync(); }, 60000);
}
}
