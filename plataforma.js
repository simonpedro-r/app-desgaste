// Lo que la página de Claude entrega ya hecho y fuera de ella hay que resolver en el navegador:
// descargas, fotos del historial y uso sin internet. Dentro de Claude, `Local` es null.
const Local = window.claude?.use ? null : (() => {
  const TYPES = { pdf: 'application/pdf', jpg: 'image/jpeg', csv: 'text/csv' };
  // En iPhone y iPad la descarga directa falla en apps instaladas: ahí se usa el menú Compartir.
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const downloads = {
    async save({ filename, data }) {
      const file = new File([data], filename, { type: data.type || TYPES[filename.split('.').pop()] || '' });
      if (ios && navigator.canShare?.({ files: [file] })) {
        try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; }
      }
      const a = document.createElement('a'), url = URL.createObjectURL(file);
      a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  };

  // Fotos del historial, en IndexedDB: localStorage es muy pequeño para imágenes.
  let db;
  const store = (mode, fn) => {
    db ||= new Promise((ok, no) => { const r = indexedDB.open('desgaste-fotos', 1); r.onupgradeneeded = () => r.result.createObjectStore('fotos'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    return db.then(d => new Promise((ok, no) => { const t = d.transaction('fotos', mode), r = fn(t.objectStore('fotos')); t.oncomplete = () => ok(r.result); t.onabort = t.onerror = () => no(t.error); }));
  };
  const urls = new Map();
  const fotos = {
    async save(blob) {
      navigator.storage?.persist?.().catch(() => {}); // pide al navegador que no borre los datos por falta de espacio
      const id = 'f' + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
      await store('readwrite', s => s.put(blob, id)); return id;
    },
    get: id => store('readonly', s => s.get(id)),
    remove: id => { URL.revokeObjectURL(urls.get(id)); urls.delete(id); return store('readwrite', s => s.delete(id)); },
    async url(id) { if (!urls.has(id)) { const b = await fotos.get(id); if (!b) return null; urls.set(id, URL.createObjectURL(b)); } return urls.get(id); }
  };
  return { downloads, fotos };
})();

// ---------- uso sin internet ----------
if (Local) addEventListener('DOMContentLoaded', () => {
  const net = document.getElementById('net'), ready = document.getElementById('offline-state');
  const online = () => { net.hidden = navigator.onLine; };
  addEventListener('online', online); addEventListener('offline', online); online();
  document.getElementById('offline-help').hidden = false;
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) {
    ready.textContent = 'Abriste la app desde un archivo: ya funciona sin internet en este equipo.'; return;
  }
  const sw = navigator.serviceWorker;
  sw.addEventListener('message', e => { if (e.data?.nueva) document.getElementById('update').hidden = false; });
  // Las marcas y la foto se guardan como borrador, así que recargar no las pierde.
  document.getElementById('update-go').onclick = () => location.reload();
  document.getElementById('update-no').onclick = () => { document.getElementById('update').hidden = true; };
  const had = !!sw.controller;
  sw.register('sw.js').then(() => sw.ready).then(r => {
    ready.textContent = 'Lista: esta app ya abre sin internet en este dispositivo.';
    if (!had) return;
    const check = () => { if (navigator.onLine) r.active.postMessage('revisar'); };
    check(); addEventListener('online', check);
  }).catch(() => { ready.textContent = 'No se pudo guardar la app en este dispositivo. Recarga la página con conexión para intentarlo de nuevo.'; });
});
