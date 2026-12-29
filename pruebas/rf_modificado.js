// Registro fotográfico → Registros: «✏ Modificado por» (última modificación: reapertura, cantidades, posición o
// fusión) al costado de quien creó el registro, filtro por fecha de modificación (desde / hasta) y PDF con fotos
// de lo filtrado. Requiere los emuladores encendidos (npm run emuladores).
const fs = require('fs');
const path = require('path');
const { abrirApp, limpiarEmuladores, ADMIN } = require('./app');

let fallas = 0;
function verificar(condicion, texto){ console.log(`${condicion ? '✓' : '✗'} ${texto}`); if(!condicion) fallas++; }

(async ()=>{
  await limpiarEmuladores();
  const { browser, page, errores } = await abrirApp();
  await page.waitForFunction(()=> $('status-text').textContent === 'Sincronizado en vivo', null, { timeout: 20000 });
  await page.evaluate(async email=>{
    const base = { estado:'CONFIRMADO', usuario:'JOHAN', usuario_email: email, participante:'CD VENEZUELA', fecha_creacion:'2026-11-03T15:50:00.000Z', cant_items:1, unidades:38 };
    const it = [{ sku:'P1', descripcion:'PELOTA', cantidad:38, fotos:[] }];
    const reg = (id, extra)=> registrosFotoRef.doc(id).set(Object.assign({ items: it, skus:['P1'] }, base, extra));
    // 1: cantidades editadas por MARIA el 10/12; luego reabierto y modificado por PEDRO el 20/12 (la última).
    await reg('RF-00001', { posicion:'AA01', ajustes_admin:[{ por:'MARIA', en:'2026-12-10T15:00:00.000Z', items:[], detalle:'P1: 40 → 38' }], modificaciones:[{ por:'PEDRO', en:'2026-12-20T15:00:00.000Z' }], modificado_por:'PEDRO', modificado_en:'2026-12-20T15:00:00.000Z' });
    // 2: posición cambiada por MARIA el 05/12.
    await reg('RF-00002', { posicion:'AA02', posicion_cambiada_por:'MARIA', posicion_cambiada_en:'2026-12-05T15:00:00.000Z' });
    // 3: nunca modificado.
    await reg('RF-00003', { posicion:'AA03' });
  }, ADMIN.email);
  await page.evaluate(()=>{ switchTab('regfoto'); setRfSubtab('lista'); });
  await page.waitForFunction(()=> rfLeidos && document.querySelectorAll('#rf-lista [data-rf-abrir]').length === 3, null, { timeout: 15000 });
  const fila = id=> page.evaluate(id=> [...document.querySelectorAll(`#rf-lista [data-rf-abrir="${id}"] .s`)].map(x=> x.innerText).find(t=> /🏬/.test(t)).replace(/\s+/g, ' ').trim(), id);
  const f1 = await fila('RF-00001'), f2 = await fila('RF-00002'), f3 = await fila('RF-00003');
  await page.screenshot({ path: path.join(__dirname, 'salida', 'rf_modificado.png') });
  verificar(/👤 JOHAN · ✏ Modificado por PEDRO · 20\/12\/26/.test(f1) && /✏ Modificado por MARIA · 5\/12\/26/.test(f2) && !/Modificado/.test(f3),
    `Al costado de quien creó sale la última modificación: «${f1}» | «${f2}» | «${f3}»`);
  // Filtro por fecha de modificación.
  const ids = ()=> page.evaluate(()=> [...document.querySelectorAll('#rf-lista [data-rf-abrir]')].map(b=> b.dataset.rfAbrir).join());
  await page.fill('#rf-mod-desde', '2026-12-01'); await page.fill('#rf-mod-hasta', '2026-12-10'); await page.dispatchEvent('#rf-mod-hasta', 'change');
  const a = await ids();
  await page.fill('#rf-mod-desde', '2026-12-15'); await page.fill('#rf-mod-hasta', ''); await page.dispatchEvent('#rf-mod-desde', 'change');
  const b = await ids();
  await page.fill('#rf-mod-desde', ''); await page.dispatchEvent('#rf-mod-desde', 'change');
  const c = await ids();
  await page.fill('#rf-q', 'pedro'); await page.dispatchEvent('#rf-q', 'input');
  const d = await ids(); await page.fill('#rf-q', ''); await page.dispatchEvent('#rf-q', 'input');
  verificar(a === 'RF-00002' && b === 'RF-00001' && c.split(',').length === 3 && d === 'RF-00001', `Modif. desde/hasta: 01–10/12 → ${a}; desde 15/12 → ${b}; sin filtro → ${c}; buscar «pedro» → ${d}`);
  // PDF con fotos de lo filtrado (aquí los 2 modificados desde el 01/12).
  await page.fill('#rf-mod-desde', '2026-12-01'); await page.dispatchEvent('#rf-mod-desde', 'change');
  const pdf = await page.evaluate(async ()=>{
    const { jsPDF } = window.jspdf, saveOrig = jsPDF.API.save; let b64 = '', nombre = '';
    jsPDF.API.save = function(n){ nombre = n; b64 = this.output('datauristring').split(',')[1]; };
    try{ $('btn-rf-lista-pdf').click(); for(let i = 0; i < 100 && !b64; i++) await new Promise(r=> setTimeout(r, 200)); } finally { jsPDF.API.save = saveOrig; }
    const dd = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(b64), ch=> ch.charCodeAt(0)) }).promise; let txt = '';
    for(let i = 1; i <= dd.numPages; i++) txt += (await (await dd.getPage(i)).getTextContent()).items.map(x=> x.str).join(' ') + ' ';
    return { nombre, txt, paginas: dd.numPages, msg: $('rf-lista-msg').textContent };
  });
  verificar(pdf.paginas === 2 && /Registro fotográfico RF-00001/.test(pdf.txt) && /Registro fotográfico RF-00002/.test(pdf.txt) && !/RF-00003/.test(pdf.txt) && /Modificado por:\s+PEDRO · 20\/12\/26/.test(pdf.txt) && /Generado por:\s+JOHAN/.test(pdf.txt) && /PDF listo: 2 registro/.test(pdf.msg),
    `«📄 PDF con fotos» de lo filtrado: ${pdf.paginas} página(s) (RF-00001 y RF-00002), con «Modificado por»; ${pdf.msg}`);
  verificar(!errores.length, 'Sin errores de JavaScript' + (errores.length ? ': ' + errores.join(' | ') : ''));
  await browser.close();
  console.log(fallas ? `\n${fallas} verificación(es) fallida(s).` : '\nTodo correcto.');
  process.exit(fallas ? 1 : 0);
})().catch(e=>{ console.error(e); process.exit(1); });
