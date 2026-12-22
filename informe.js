// Informe en PDF de una inspección. Recibe textos ya formateados y la foto con cotas (Blob JPEG o null).
const Informe = (() => {
  let lib;
  const load = () => lib ||= new Promise((ok, no) => {
    if (window.jspdf) return ok(window.jspdf);
    const s = document.createElement('script'); s.src = 'lib/jspdf.umd.min.js';
    s.onload = () => ok(window.jspdf); s.onerror = () => { lib = null; s.remove(); no(new Error('jspdf')); }; document.head.append(s);
  });
  // Las letras estándar del PDF solo cubren el alfabeto latino occidental.
  const EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
  const clean = v => [...String(v ?? '').normalize('NFC').replace(/[\u202f\u2007\t]/g, ' ').replace(/−/g, '-').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/\r|\p{Extended_Pictographic}(?<![©®™])/gu, '')]
    .filter(c => c !== '\ufe0f' && c !== '\u200d').map(c => c === '\n' || (c >= ' ' && c <= '~') || (c >= '\xa0' && c <= 'ÿ') || EXTRA.includes(c) ? c : '?').join('');
  const dataUrl = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
  const COLOR = { ok: [29, 122, 70], plan: [39, 52, 156], critical: [196, 48, 10], change: [196, 48, 10], odd: [180, 80, 10], none: [86, 91, 120] };
  const INK = [20, 23, 43], MUTE = [86, 91, 120], LINE = [213, 216, 230], BLUE = [39, 52, 156];

  async function pdf({ ejemplo, estado, veredicto, consejo, datos, medidas, senales, nota, resp, foto }) {
    const { jsPDF } = await load(), d = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const L = 16, W = 178, END = 278; let y = 0;
    const set = (size, color = INK, bold = false) => { d.setFont('helvetica', bold ? 'bold' : 'normal'); d.setFontSize(size); d.setTextColor(...color); };
    const lh = size => size * .3528 * 1.3;
    const room = h => { if (y + h > END) { d.addPage(); y = 18; } };
    const lines = (t, w) => d.splitTextToSize(clean(t), w);
    const para = (t, size, color, bold) => { set(size, color, bold); for (const s of lines(t, W)) { room(lh(size)); set(size, color, bold); d.text(s, L, y + size * .3528); y += lh(size); } };
    const head = t => { room(20); y += 5; para(t, 12.5, INK, true); y += 1.5; };

    d.setProperties({ title: clean(`Informe de desgaste ${datos[0]?.[1] ?? ''}`), creator: 'Desgaste por foto' }); d.setLanguage('es');
    d.setFillColor(...BLUE); d.rect(0, 0, 210, 22, 'F'); set(17, [255, 255, 255], true); d.text('Informe de inspección de desgaste', L, 14);
    y = 28;
    if (ejemplo) { para('EJEMPLO: imagen y valores simulados. No corresponde a una pieza real.', 10.5, COLOR.critical, true); y += 2; }

    // estado
    set(10.5); const adv = lines(consejo, W - 12), vh = 13 + adv.length * lh(10.5);
    d.setFillColor(...COLOR[estado]); d.rect(L, y, W, vh, 'F'); set(16, [255, 255, 255], true); d.text(clean(veredicto), L + 6, y + 8.5);
    set(10.5, [255, 255, 255]); adv.forEach((s, i) => d.text(s, L + 6, y + 14.5 + i * lh(10.5))); y += vh + 5;

    // datos, en dos columnas
    const cw = W / 2 - 4;
    for (let i = 0; i < datos.length; i += 2) {
      set(10.5); const pair = datos.slice(i, i + 2).map(([k, v]) => [k, lines(v || '-', cw)]), h = 5 + Math.max(...pair.map(p => p[1].length)) * lh(10.5) + 1.5;
      room(h); pair.forEach(([k, v], c) => { const x = L + c * (cw + 8); set(8.5, MUTE); d.text(clean(k), x, y + 3); set(10.5, INK, true); v.forEach((s, n) => d.text(s, x, y + 7.8 + n * lh(10.5))); });
      y += h + 1;
    }

    // medidas
    head('Medidas');
    const cols = [['Medida', 50], ['Valor', 38], ['Nueva', 24], ['Límite', 24], ['Vida usada', 21], ['Estado', 21]];
    const row = (cells, bold, color) => {
      set(9.5, color, bold); const t = cells.map((v, i) => lines(v, cols[i][1] - 2)), h = Math.max(...t.map(v => v.length)) * lh(9.5) + 3;
      room(h); set(9.5, color, bold); let x = L; t.forEach((v, i) => { v.forEach((s, n) => d.text(s, x, y + 4.2 + n * lh(9.5))); x += cols[i][1]; });
      y += h; d.setDrawColor(...LINE); d.setLineWidth(.2); d.line(L, y, L + W, y);
    };
    row(cols.map(c => c[0]), false, MUTE); medidas.forEach(m => row(m, false, INK));

    if (senales.length) { head('Señales de cambio marcadas'); senales.forEach(s => para('•  ' + s, 10.5)); }
    if (nota) { head('Observaciones'); para(nota, 10.5); }

    // foto: usa el espacio que queda y deja lugar para la firma; si es poco, pasa a otra página con su título
    if (foto) {
      const src = await dataUrl(foto), p = d.getImageProperties(src), full = Math.min(150, W * p.height / p.width);
      SIGN = 27;
      let h = Math.min(full, END - y - 18 - SIGN); if (h < Math.min(full, 75)) { d.addPage(); y = 13; h = full; }
      head('Foto con cotas');
      const w = h * p.width / p.height; d.addImage(src, 'JPEG', L + (W - w) / 2, y, w, h, undefined, 'NONE'); y += h + 4;
    } else { head('Foto con cotas'); para('Esta inspección no tiene foto guardada.', 10.5, MUTE); }

    room(27); y += 16; d.setDrawColor(...INK); d.setLineWidth(.3); d.line(L, y, L + 75, y); d.line(L + 95, y, L + 170, y);
    set(9, MUTE); d.text(d.splitTextToSize(clean(resp ? 'Responsable: ' + resp : 'Responsable'), 75).slice(0, 2), L, y + 4.5); d.text('Firma', L + 95, y + 4.5);

    const n = d.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      d.setPage(i); set(8, MUTE); d.text('Medida por foto. El margen ± no incluye la deformación de la lente ni una hoja mal puesta. Confirma con calibre', L, 286);
      d.text('antes de decidir un cambio. No sustituye una inspección ni certifica el cumplimiento de normas.', L, 289.6); d.text(`${i} de ${n}`, L + W, 289.6, { align: 'right' });
    }
    return d.output('blob');
  }
  return { pdf };
})();
