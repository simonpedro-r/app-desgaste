// Revisiones guardadas en este teléfono: resumen, lista, detalle e informe en PDF.
// Cada una: { id, fecha, pieza, estado, gastada, queda, mm, lim, margen, nota, foto (Blob con las marcas), mini (data URL) }
const Historial = (() => {
  let base = null, todas = [], filtro = '', U = null, abierta = null, url = '', lista = null;
  const $ = id => document.getElementById(id);
  const db = () => base ||= new Promise((ok, no) => { const r = indexedDB.open('desgaste2', 1); r.onupgradeneeded = () => r.result.createObjectStore('revisiones', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }).catch(e => { base = null; throw e; });
  const usar = async (modo, f) => { const t = (await db()).transaction('revisiones', modo), r = f(t.objectStore('revisiones')); return new Promise((ok, no) => { t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };
  const GRUPOS = [['roja', 'Por cambiar', ['critica', 'cambiar']], ['naranja', 'Preparar cambio', ['aviso']], ['verde', 'Buenas', ['nueva', 'bien']]];
  const color = r => GRUPOS.find(g => g[2].includes(r.estado))[0];
  const cuando = f => { const d = new Date(f), hoy = new Date(), ayer = new Date(); ayer.setDate(hoy.getDate() - 1); const h = d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false }); return d.toDateString() === hoy.toDateString() ? `Hoy, ${h}` : d.toDateString() === ayer.toDateString() ? `Ayer, ${h}` : `${d.toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: d.getFullYear() === hoy.getFullYear() ? undefined : 'numeric' })}, ${h}`; };

  async function guardar(r) { await usar('readwrite', s => s.put(r)); todas = [r, ...todas.filter(x => x.id !== r.id)].sort((a, b) => b.fecha - a.fecha); pintar(); }
  async function borrar(id) { await usar('readwrite', s => s.delete(id)); todas = todas.filter(x => x.id !== id); pintar(); }

  function pintar() {
    const { el } = U, hay = todas.length > 0; $('consejos').hidden = hay; $('revisiones').hidden = !hay; if (!hay) return;
    if (filtro && !todas.some(r => color(r) === filtro)) filtro = '';
    $('resumen').replaceChildren(...GRUPOS.map(([c, t]) => { const n = todas.filter(r => color(r) === c).length, b = el('button', { className: c, disabled: !n, onclick: () => { filtro = filtro === c ? '' : c; pintar(); } }, el('b', { textContent: n }), t); b.ariaPressed = String(filtro === c); return b; }));
    $('ultimas').replaceChildren(...todas.filter(r => !filtro || color(r) === filtro).map(r => el('button', { className: 'revision', onclick: () => abrir(r) }, el('img', { src: r.mini, alt: '' }),
      el('span', {}, el('b', { textContent: r.nota || r.pieza }), el('small', { textContent: (r.nota ? r.pieza + ' · ' : '') + cuando(r.fecha) })), el('span', { className: 'nota ' + color(r), textContent: r.estado === 'nueva' ? 'Nueva' : r.gastada + ' %' }))));
  }

  function abrir(r) {
    const { el, mm } = U; abierta = r; URL.revokeObjectURL(url); url = URL.createObjectURL(r.foto); $('d-foto').src = url; $('d-titulo').textContent = U.DICE[r.estado][1]; $('d-cabeza').className = color(r);
    $('d-cifra').textContent = r.estado === 'nueva' ? 'No se ve desgaste' : `${r.gastada} % desgastada, ${r.queda} % de vida útil`;
    $('d-datos').replaceChildren(...[['Pieza', r.pieza], ['Mide', 'unos ' + mm(r.mm)], ['Se cambia a los', mm(r.lim)], ['Revisada', cuando(r.fecha)]].map(([a, b]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: b }))));
    $('d-nota').value = r.nota; $('d-borrar').textContent = 'Borrar'; $('d-aviso').textContent = ''; $('detalle').showModal(); $('detalle').scrollTop = 0;
  }

  // ---------- informe ----------
  const cargarPDF = () => lista ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/jspdf.umd.min.js'; s.onload = ok; s.onerror = () => { lista = null; s.remove(); no(new Error('pdf')); }; document.head.append(s); });
  const RGB = { roja: [199, 28, 28], naranja: [240, 124, 0], verde: [10, 122, 72] };
  const dataURL = b => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); });
  async function informe(rs) {
    await cargarPDF(); const { mm } = U, p = new jspdf.jsPDF({ unit: 'mm', format: 'a4' }), M = 16, W = 178, tinta = () => p.setTextColor(20, 24, 26), gris = () => p.setTextColor(91, 100, 104), t = (s, x, y, n, f = 'normal', o) => { p.setFont('helvetica', f); p.setFontSize(n); p.text(s, x, y, o); }, corta = (s, w) => { const l = p.splitTextToSize(s, w); return l.length > 1 ? l[0].replace(/.$/, '') + '...' : l[0]; };
    p.setFillColor(255, 196, 0); p.rect(0, 0, 210, 34, 'F'); tinta(); t('Informe de desgaste', M, 17, 22, 'bold'); t(`${rs.length === 1 ? '1 pieza revisada' : rs.length + ' revisiones'}. Creado el ${new Date().toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' })}`, M, 26, 11);
    let y = 44;
    if (rs.length > 1) { GRUPOS.forEach(([c, n], i) => { const x = M + i * 60; p.setFillColor(...RGB[c]); p.roundedRect(x, y, 58, 20, 2, 2, 'F'); c === 'naranja' ? tinta() : p.setTextColor(255); t(String(rs.filter(r => color(r) === c).length), x + 5, y + 14, 24, 'bold'); t(n, x + 53, y + 12.5, 11, 'normal', { align: 'right' }); }); y += 30; }
    const orden = [...rs].sort((a, b) => b.gastada - a.gastada || b.fecha - a.fecha); // lo más urgente primero
    for (const r of orden) {
      const i = p.getImageProperties(await dataURL(r.foto)), k = Math.min(62 / i.width, 46 / i.height), w = i.width * k, h = i.height * k; if (y + 46 > 282) { p.addPage(); y = 18; }
      p.setFillColor(20, 24, 26); p.rect(M, y, 62, 46, 'F'); p.addImage(await dataURL(r.foto), 'JPEG', M + (62 - w) / 2, y + (46 - h) / 2, w, h); p.setFillColor(...RGB[color(r)]); p.rect(M + 62, y, 2.5, 46, 'F');
      const x = M + 70; tinta(); t(corta(r.nota || r.pieza, W - 70), x, y + 6, 13, 'bold'); p.setTextColor(...(color(r) === 'naranja' ? [170, 80, 0] : RGB[color(r)])); t(r.estado === 'nueva' ? 'Está nueva' : `${U.DICE[r.estado][1]}: ${r.gastada} % desgastada, ${r.queda} % de vida útil`, x, y + 15, 12, 'bold');
      tinta(); t(`Pieza: ${corta(r.pieza, 90)}`, x, y + 24, 10.5); t(`Mide unos ${mm(r.mm)} y se cambia a los ${mm(r.lim)}`, x, y + 31, 10.5); gris(); t(`${new Date(r.fecha).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short', hour12: false })}   |   Margen: ±${r.margen} puntos`, x, y + 38, 10); y += 53;
    }
    for (let i = 1, n = p.getNumberOfPages(); i <= n; i++) { p.setPage(i); gris(); t('Medidas aproximadas por foto. Confirma con calibre antes de decidir un cambio.', M, 289, 9); t(`${i} de ${n}`, 194, 289, 9, 'normal', { align: 'right' }); }
    return new File([p.output('blob')], `informe-desgaste-${new Date().toLocaleDateString('sv')}.pdf`, { type: 'application/pdf' });
  }
  async function pdf(b, rs) { const t = b.textContent; b.disabled = true; b.textContent = 'Creando…'; try { await U.entregar(await informe(rs)); b.textContent = t; } catch (e) { b.textContent = e.name === 'AbortError' ? t : 'No se pudo crear'; setTimeout(() => { b.textContent = t; }, 3000); } b.disabled = false; }

  async function iniciar(util) {
    U = util; const fuera = self === top; // dentro de otra página no se puede descargar ni compartir
    for (const i of ['informe', 'd-pdf', 'd-compartir']) $(i).hidden = !fuera;
    $('informe').onclick = () => pdf($('informe'), todas.filter(r => !filtro || color(r) === filtro)); $('d-pdf').onclick = () => pdf($('d-pdf'), [abierta]);
    $('d-compartir').onclick = async () => { try { const i = new Image(); i.src = url; await i.decode(); await U.entregar(await U.cartel(i, abierta)); } catch (e) { if (e.name !== 'AbortError') $('d-aviso').textContent = 'No se pudo compartir.'; } };
    $('d-nota').onchange = async () => { abierta = { ...abierta, nota: $('d-nota').value.trim() }; try { await guardar(abierta); } catch { $('d-aviso').textContent = 'No se pudo guardar la nota.'; } };
    $('d-borrar').onclick = async () => { const b = $('d-borrar'); if (b.textContent === 'Borrar') { b.textContent = 'Sí, borrar'; return; } try { await borrar(abierta.id); $('detalle').close(); } catch { $('d-aviso').textContent = 'No se pudo borrar.'; } };
    try { todas = (await usar('readonly', s => s.getAll())).sort((a, b) => b.fecha - a.fecha); } catch {} pintar();
  }
  return { iniciar, guardar };
})();
