// Muestras: entrega de muestras a una persona (Productos e inventario → Muestras).
// Persona que recibe → iniciar registro (MU-00001) → productos como en el registro fotográfico (SKU, cantidad, foto) →
// la persona firma en pantalla → ENTREGADO → cargo de entrega en PDF con la firma de quien entregó y la de quien recibió.
// Todos los usuarios con acceso al módulo ven todas las entregas.
// Requiere los emuladores encendidos (npm run emuladores).
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const { abrirApp, limpiarEmuladores, ADMIN } = require('./app');

let fallas = 0;
function verificar(condicion, texto){
  console.log(`${condicion ? '✓' : '✗'} ${texto}`);
  if(!condicion) fallas++;
}
const YOLANDA = { email: 'yolanda@ejemplo.com', pass: 'prueba123' };
const listo = page=> page.waitForFunction(()=> $('status-text').textContent === 'Sincronizado en vivo', null, { timeout: 20000 });
const png = path.join(__dirname, 'salida', 'mu_foto.png');
const firmar = async (page, sel)=>{
  await page.locator(sel).scrollIntoViewIfNeeded();
  const b = await page.locator(sel).boundingBox();
  await page.mouse.move(b.x + 40, b.y + b.height * 0.7); await page.mouse.down();
  for(let k = 1; k <= 14; k++) await page.mouse.move(b.x + 40 + k * 26, b.y + b.height * (0.7 - 0.45 * Math.abs(Math.sin(k / 2))), { steps: 2 });
  await page.mouse.up();
};

(async ()=>{
  await limpiarEmuladores();
  fs.mkdirSync(path.join(__dirname, 'salida'), { recursive: true });
  fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  let { browser, page, errores } = await abrirApp();
  await listo(page);
  await page.evaluate(async email=>{
    await productosRef.doc('P100').set({ descripcion:'PELOTA ROJA', costo: 1 });
    await usuariosRef.doc('yolanda@ejemplo.com').set({ email:'yolanda@ejemplo.com', alias:'YOLANDA', permisos:{ muestras:true } });
    await usuariosRef.doc('pedro@ejemplo.com').set({ email:'pedro@ejemplo.com', alias:'PEDRO RÍOS', permisos:{ muestras:true } });
    // YOLANDA tiene firma guardada (Usuarios → ⑤); un usuario que ya no existe queda como ficha antigua.
    await firmasRef.doc('yolanda@ejemplo.com').set({ email:'yolanda@ejemplo.com', nombre:'YOLANDA', puesto:'ASISTENTE', jefe_almacen:false,
      firma: (()=>{ const cv = document.createElement('canvas'); cv.width = 300; cv.height = 100; const c = cv.getContext('2d'); c.strokeStyle = '#000'; c.lineWidth = 4; c.beginPath(); c.moveTo(20, 50); c.lineTo(280, 60); c.stroke(); return cv.toDataURL('image/png'); })() });
    await firmasRef.doc('antiguo@ejemplo.com').set({ email:'antiguo@ejemplo.com', nombre:'EX USUARIO', puesto:'', jefe_almacen:false });
    await firmasRef.doc(email).set({ email, nombre:'ADMINISTRADOR', puesto:'SUPERVISOR', jefe_almacen:false,
      firma: (()=>{ const cv = document.createElement('canvas'); cv.width = 300; cv.height = 100; const c = cv.getContext('2d'); c.strokeStyle = '#0d2a6b'; c.lineWidth = 3; c.beginPath(); c.moveTo(20, 70); c.bezierCurveTo(80, 0, 140, 110, 280, 30); c.stroke(); return cv.toDataURL('image/png'); })() });
  }, ADMIN.email);
  await page.waitForFunction(()=> !!productos['P100'], null, { timeout: 10000 });

  // Menú: Muestras en "Productos e inventario".
  const grupo = await page.evaluate(()=>{ const g = $('tab-muestras').closest('.drawer-group'); return g.querySelector('.drawer-group-title').innerText + ': ' + [...g.querySelectorAll('button[data-tab]')].map(b=> b.innerText).join(', '); });
  await page.click('#btn-menu'); await page.click('#tab-muestras');
  await page.waitForFunction(()=> $('view-muestras').classList.contains('active') && !$('mu-inicio').hidden, null, { timeout: 10000 });
  verificar(/PRODUCTOS E INVENTARIO: .*Recepciones, Muestras$/i.test(grupo), `Opción "Muestras" en ${grupo}`);

  // Sin persona no inicia.
  await page.click('#btn-mu-iniciar');
  const sinPersona = await page.evaluate(()=> ({ msg: $('mu-msg').textContent, form: !$('mu-form').hidden }));
  verificar(/persona/.test(sinPersona.msg) && !sinPersona.form, `Sin persona no inicia: «${sinPersona.msg}»`);
  await page.fill('#mu-persona', 'juan  pérez gómez'); await page.fill('#mu-obs', 'Para evaluación comercial');
  await page.click('#btn-mu-iniciar');
  await page.waitForFunction(()=> !$('mu-form').hidden && $('mu-bar-corr').textContent === 'MU-00001', null, { timeout: 10000 });

  // Productos como en el registro fotográfico.
  const producto = async (i, sku, cant, desc)=>{
    await page.fill(`#mu-items [data-mu-item="${i}"] [data-mu-campo="sku"]`, sku);
    if(desc) await page.fill(`#mu-items [data-mu-item="${i}"] [data-mu-campo="descripcion"]`, desc);
    await page.fill(`#mu-items [data-mu-item="${i}"] [data-mu-campo="cantidad"]`, String(cant));
    await page.press(`#mu-items [data-mu-item="${i}"] [data-mu-campo="cantidad"]`, 'Enter');   // Enter abre la cámara
    await page.waitForFunction(()=> !$('cam-modal').hidden, null, { timeout: 10000 });
    await page.setInputFiles('#cam-file', [png]);
    await page.waitForFunction(i=> muItems[i].fotos.length === 1 && !!muItems[i].fotos[0].path, i, { timeout: 15000 });
    await page.click('#cam-cerrar');
    await page.waitForFunction(i=> muItems.length === i + 2, i, { timeout: 5000 });
  };
  await producto(0, 'P100', 3);
  const desc1 = await page.evaluate(()=> muItems[0].descripcion);
  // Sin foto no deja firmar.
  await page.fill('#mu-items [data-mu-item="1"] [data-mu-campo="sku"]', 'X-9');
  await page.fill('#mu-items [data-mu-item="1"] [data-mu-campo="descripcion"]', 'LLAVERO AZUL');
  await page.fill('#mu-items [data-mu-item="1"] [data-mu-campo="cantidad"]', '2');
  await page.click('#btn-mu-firmar');
  const faltaFoto = await page.evaluate(()=> ({ msg: $('mu-msg').textContent, modal: !$('mu-firma-modal').hidden }));
  verificar(/foto/.test(faltaFoto.msg) && !faltaFoto.modal, `Un producto sin foto no deja firmar: «${faltaFoto.msg}»`);
  await page.click('#mu-items [data-mu-item="1"] [data-mu-camara="1"]');
  await page.waitForFunction(()=> !$('cam-modal').hidden, null, { timeout: 10000 });
  await page.setInputFiles('#cam-file', [png]);
  await page.waitForFunction(()=> muItems[1].fotos.length === 1 && !!muItems[1].fotos[0].path, null, { timeout: 15000 });
  await page.click('#cam-cerrar');
  await page.waitForFunction(()=> /Guardado/.test($('mu-nube').textContent), null, { timeout: 10000 });
  const borr = await page.evaluate(async ()=> (await muestrasRef.doc('MU-00001').get()).data());
  await page.screenshot({ path: path.join(__dirname, 'salida', 'muestras_nuevo.png'), fullPage: true });
  verificar(desc1 === 'PELOTA ROJA' && borr.estado === 'BORRADOR' && borr.persona === 'JUAN PÉREZ GÓMEZ' && borr.observacion === 'Para evaluación comercial' && borr.items.length === 2 && borr.unidades === 5 && borr.items.every(it=> it.fotos.length === 1 && /^muestras\/MU-00001\//.test(it.fotos[0].path)),
    `Borrador guardado solo: ${borr.persona}, ${borr.items.length} producto(s), ${borr.unidades} und, fotos en muestras/MU-00001/`);

  // Firma de quien recibe: sin firmar no confirma; firmando → ENTREGADO.
  await page.click('#btn-mu-firmar');
  await page.waitForFunction(()=> !$('mu-firma-modal').hidden, null, { timeout: 5000 });
  const quien = await page.textContent('#mu-firma-quien');
  await page.click('#btn-mu-firma-ok');
  const sinFirma = await page.evaluate(async ()=> (await muestrasRef.doc('MU-00001').get()).data().estado);
  await firmar(page, '#mu-firma-cv');
  await page.screenshot({ path: path.join(__dirname, 'salida', 'muestras_firma.png') });
  await page.click('#btn-mu-firma-ok');
  await page.waitForFunction(()=> !$('mu-ok').hidden && $('mu-firma-modal').hidden, null, { timeout: 10000 });
  const ent = await page.evaluate(async ()=> (await muestrasRef.doc('MU-00001').get()).data());
  verificar(/JUAN PÉREZ GÓMEZ/.test(quien) && sinFirma === 'BORRADOR' && ent.estado === 'ENTREGADO' && /^data:image\/png;base64,/.test(ent.firma_recibe || '') && ent.entregado_por === 'Administrador' && !!ent.entregado_en,
    `Firma en pantalla de quien recibe («${quien.replace(/\s+/g, ' ').trim()}»): sin firma no confirma; con firma queda ${ent.estado}`);

  // Cargo de entrega (PDF): datos, productos con foto, constancia y las dos firmas.
  const pdf = await page.evaluate(async ()=>{
    const { jsPDF } = window.jspdf, saveOrig = jsPDF.API.save; let b64 = '', nombre = '';
    jsPDF.API.save = function(n){ nombre = n; b64 = this.output('datauristring').split(',')[1]; };
    try{ document.querySelector('#mu-ok [data-mu-cargo]').click(); for(let i = 0; i < 100 && !b64; i++) await new Promise(r=> setTimeout(r, 200)); } finally { jsPDF.API.save = saveOrig; }
    const d = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(b64), c=> c.charCodeAt(0)) }).promise; const pg = await d.getPage(1);
    const txt = (await pg.getTextContent()).items.map(x=> x.str).join(' ');
    const imgs = (await pg.getOperatorList()).fnArray.filter(f=> f === pdfjsLib.OPS.paintImageXObject || f === pdfjsLib.OPS.paintJpegXObject).length;
    const v = pg.getViewport({ scale: 1.6 }), cv = document.createElement('canvas'); cv.width = v.width; cv.height = v.height; await pg.render({ canvasContext: cv.getContext('2d'), viewport: v }).promise;
    return { nombre, txt, imgs, paginas: d.numPages, png: cv.toDataURL('image/png').split(',')[1] };
  });
  fs.writeFileSync(path.join(__dirname, 'salida', 'muestras_cargo.png'), Buffer.from(pdf.png, 'base64'));
  verificar(pdf.nombre === 'cargo_muestras_MU-00001.pdf' && /CARGO DE ENTREGA/.test(pdf.txt) && /DE MUESTRAS/.test(pdf.txt) && /N° MU-00001/.test(pdf.txt) && /JUAN PÉREZ GÓMEZ/.test(pdf.txt) && /Para evaluación comercial/.test(pdf.txt) &&
    /PELOTA ROJA/.test(pdf.txt) && /LLAVERO AZUL/.test(pdf.txt) && /TOTAL\s+5/.test(pdf.txt) && /ENTREGADO POR/.test(pdf.txt) && /RECIBIDO POR/.test(pdf.txt) && /SUPERVISOR/.test(pdf.txt) && !/S\/|Costo|Valorizado/.test(pdf.txt) && pdf.imgs >= 5,
    `Cargo ${pdf.nombre}: datos, productos (sin costos), total 5 und, firmas de quien entregó (con su puesto) y de quien recibió (${pdf.imgs} imágenes: logo, fotos y 2 firmas)`);

  // Registros: se abre con la fecha de hoy; detalle con la firma; Excel.
  await page.click('#mu-ok [data-mu-ver-reg]');
  await page.waitForFunction(()=> !$('mu-det-modal').hidden, null, { timeout: 10000 });
  const det = await page.evaluate(()=> ({ txt: $('mu-detalle').innerText.replace(/\s+/g, ' '), firma: !!document.querySelector('#mu-detalle .mu-firma-det img'), hoy: $('mu-desde').value === mmHoy() }));
  await (await page.$('#mu-det-modal .rf-det-caja')).screenshot({ path: path.join(__dirname, 'salida', 'muestras_detalle.png') });
  verificar(/MU-00001/.test(det.txt) && /ENTREGADO/.test(det.txt) && /JUAN PÉREZ GÓMEZ/.test(det.txt) && /P100 PELOTA ROJA 3/.test(det.txt) && det.firma && det.hoy, `Registros (fecha de hoy) y detalle con productos y firma de quien recibió`);
  await page.evaluate(()=> muCerrarDetalle());
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btn-mu-excel')]);
  const xl = path.join(__dirname, 'salida', 'muestras.xlsx'); await dl.saveAs(xl);
  const filas = XLSX.utils.sheet_to_json(XLSX.readFile(xl).Sheets['Muestras']);
  verificar(filas.length === 2 && filas[0]['Entregado a'] === 'JUAN PÉREZ GÓMEZ' && filas[1]['Código'] === 'X-9' && filas[1]['Cantidad'] === 2, `Excel: ${filas.length} fila(s) con persona, código y cantidad`);
  // Devolución: primero parcial (2 de 3 P100), luego el resto (Todo); validaciones; PDF entregado vs devuelto.
  const fotoDev = async (i)=>{ await page.click(`[data-mu-dev-camara="${i}"]`); await page.waitForFunction(()=> !$('cam-modal').hidden, null, { timeout: 10000 });
    await page.setInputFiles('#cam-file', [png]); await page.waitForFunction(i=> muDev.items[i].fotos.length > 0 && muDev.items[i].fotos.every(f=> f.path), i, { timeout: 15000 }); await page.click('#cam-cerrar'); };
  await page.evaluate(()=>{ muAbrir('MU-00001'); });
  await page.click('[data-mu-det-devolver="MU-00001"]');
  await page.waitForFunction(()=> !$('mu-dev-modal').hidden, null, { timeout: 5000 });
  await page.fill('[data-mu-dev-cant="0"]', '5'); await page.click('#btn-mu-dev-sig');
  const masDeLoPend = await page.textContent('#mu-dev-msg');
  await page.fill('[data-mu-dev-cant="0"]', '2'); await page.click('#btn-mu-dev-sig');
  const sinFotoDev = await page.textContent('#mu-dev-msg');
  await fotoDev(0);
  await page.fill('#mu-dev-obs', 'Caja abierta');
  await page.screenshot({ path: path.join(__dirname, 'salida', 'muestras_devolucion.png') });
  await page.click('#btn-mu-dev-sig');
  await page.waitForFunction(()=> !$('mu-dev-paso2').hidden, null, { timeout: 5000 });
  await page.click('#btn-mu-dev-ok');
  const sinFirmaDev = await page.textContent('#mu-dev-msg');
  await firmar(page, '#mu-dev-cv');
  await page.click('#btn-mu-dev-ok');
  await page.waitForFunction(()=> $('mu-dev-modal').hidden, null, { timeout: 10000 });
  const d1 = await page.evaluate(async ()=> (await muestrasRef.doc('MU-00001').get()).data());
  const chip1 = await page.evaluate(()=> $('mu-detalle').innerText.replace(/\s+/g, ' '));
  verificar(/entre 0 y 3/.test(masDeLoPend) && /foto/.test(sinFotoDev) && /firma/.test(sinFirmaDev) && d1.estado_devolucion === 'PARCIAL' && d1.devuelto_total === 2 && d1.devoluciones.length === 1 && d1.devoluciones[0].items[0].sku === 'P100' && d1.devoluciones[0].items[0].fotos.length === 1 && d1.devoluciones[0].observacion === 'Caja abierta' && /^data:image\/png/.test(d1.devoluciones[0].firma_devuelve) && /PARCIAL · faltan 3/.test(chip1),
    `Devolución parcial: no deja devolver más de lo pendiente («${masDeLoPend.trim()}»), pide foto y firma; queda PARCIAL (2 de 5, faltan 3)`);
  // Segunda devolución: «Todo» lo pendiente.
  await page.click('[data-mu-det-devolver="MU-00001"]');
  await page.waitForFunction(()=> !$('mu-dev-modal').hidden && muDev.items[0].pend === 1, null, { timeout: 5000 });
  await page.click('[data-mu-dev-todo="0"]'); await page.click('[data-mu-dev-todo="1"]');
  await fotoDev(0); await fotoDev(1);
  await page.click('#btn-mu-dev-sig'); await page.waitForFunction(()=> !$('mu-dev-paso2').hidden, null, { timeout: 5000 });
  await firmar(page, '#mu-dev-cv'); await page.click('#btn-mu-dev-ok');
  await page.waitForFunction(()=> $('mu-dev-modal').hidden, null, { timeout: 10000 });
  const d2 = await page.evaluate(async ()=> (await muestrasRef.doc('MU-00001').get()).data());
  const det2 = await page.evaluate(()=> ({ txt: $('mu-detalle').innerText.replace(/\s+/g, ' '), boton: !!document.querySelector('[data-mu-det-devolver]') }));
  await (await page.$('#mu-det-modal .rf-det-caja')).screenshot({ path: path.join(__dirname, 'salida', 'muestras_detalle_devolucion.png') });
  verificar(d2.estado_devolucion === 'TOTAL' && d2.devuelto_total === 5 && d2.devoluciones.length === 2 && /DEVUELTO TODO/.test(det2.txt) && /Devoluciones \(2\)/.test(det2.txt) && !det2.boton,
    `Segunda devolución con «Todo»: queda DEVUELTO TODO (5 de 5), 2 devoluciones en el detalle y ya no se ofrece «Recepcionar devolución»`);
  const pdfD = await page.evaluate(async ()=>{
    const { jsPDF } = window.jspdf, saveOrig = jsPDF.API.save; let b64 = '', nombre = '';
    jsPDF.API.save = function(n){ nombre = n; b64 = this.output('datauristring').split(',')[1]; };
    try{ document.querySelector('[data-mu-det-dev-pdf]').click(); for(let i = 0; i < 100 && !b64; i++) await new Promise(r=> setTimeout(r, 200)); } finally { jsPDF.API.save = saveOrig; }
    const d = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(b64), c=> c.charCodeAt(0)) }).promise; let txt = '';
    for(let i = 1; i <= d.numPages; i++) txt += (await (await d.getPage(i)).getTextContent()).items.map(x=> x.str).join(' ') + ' ';
    const pg = await d.getPage(1), v = pg.getViewport({ scale: 1.6 }), cv = document.createElement('canvas'); cv.width = v.width; cv.height = v.height; await pg.render({ canvasContext: cv.getContext('2d'), viewport: v }).promise;
    return { nombre, txt, png: cv.toDataURL('image/png').split(',')[1] };
  });
  fs.writeFileSync(path.join(__dirname, 'salida', 'muestras_devolucion_pdf.png'), Buffer.from(pdfD.png, 'base64'));
  verificar(pdfD.nombre === 'muestras_devolucion_MU-00001.pdf' && /ENTREGADO VS DEVUELTO/.test(pdfD.txt) && /DEVOLUCIÓN COMPLETA/.test(pdfD.txt) && /Foto devolución/.test(pdfD.txt) && /TOTAL\s+5\s+5\s+0/.test(pdfD.txt) &&
    /Devoluciones registradas/.test(pdfD.txt) && /Caja abierta/.test(pdfD.txt) && /DEVUELTO POR/.test(pdfD.txt) && /RECIBIDO EN ALMACÉN POR/.test(pdfD.txt) && /ENTREGADO POR/.test(pdfD.txt),
    `PDF ${pdfD.nombre}: entregado vs devuelto por producto (total 5 / 5 / 0), las 2 devoluciones y las firmas de la entrega y de la devolución`);
  await page.evaluate(()=> muCerrarDetalle());

  // Al abrir Usuarios (admin) se arma el directorio: PEDRO RÍOS (sin ficha) se agrega y EX USUARIO queda inactivo.
  await page.evaluate(()=> switchTab('usuarios'));
  await page.waitForFunction(async ()=>{ const a = (await firmasRef.doc('pedro@ejemplo.com').get()).data(), b = (await firmasRef.doc('antiguo@ejemplo.com').get()).data(); return a && a.nombre === 'PEDRO RÍOS' && b.activo === false; }, null, { timeout: 15000 });
  // «Entregar a» sugiere los usuarios activos (con su puesto y si tienen firma) y las personas anteriores.
  await page.evaluate(()=>{ switchTab('muestras'); setMuSubtab('nuevo'); });
  await page.waitForFunction(()=> [...$('mu-personas-dl').options].some(o=> o.value === 'PEDRO RÍOS'), null, { timeout: 10000 });
  const ops = await page.evaluate(()=> [...$('mu-personas-dl').options].map(o=> o.value + ' = ' + o.textContent));
  verificar(ops.includes('YOLANDA = Usuario · ASISTENTE · ✍ firma guardada') && ops.includes('PEDRO RÍOS = Usuario') && ops.includes('JUAN PÉREZ GÓMEZ = Entregas anteriores') && !ops.some(o=> /EX USUARIO/.test(o)),
    `«Entregar a» sugiere usuarios activos y personas anteriores: ${ops.join(' | ')}`);
  // Entrega a un usuario con firma guardada: su firma sale por defecto y se confirma sin dibujar.
  await page.fill('#mu-persona', 'yolanda'); await page.click('#btn-mu-iniciar');
  await page.waitForFunction(()=> !$('mu-form').hidden && $('mu-bar-corr').textContent === 'MU-00002', null, { timeout: 10000 });
  await producto(0, 'P100', 1);
  await page.click('#btn-mu-firmar');
  await page.waitForFunction(()=> !$('mu-firma-modal').hidden && !muFirmaVacia, null, { timeout: 10000 });
  const nota = await page.textContent('#mu-firma-nota');
  await page.screenshot({ path: path.join(__dirname, 'salida', 'muestras_firma_usuario.png') });
  await page.click('#btn-mu-firma-ok');
  await page.waitForFunction(()=> !$('mu-ok').hidden, null, { timeout: 10000 });
  const mu2 = await page.evaluate(async ()=> (await muestrasRef.doc('MU-00002').get()).data());
  verificar(/Firma guardada de YOLANDA/.test(nota) && mu2.estado === 'ENTREGADO' && mu2.persona === 'YOLANDA' && mu2.persona_email === 'yolanda@ejemplo.com' && /^data:image\/png/.test(mu2.firma_recibe || ''),
    `Entrega a un usuario: su firma guardada sale por defecto («${nota.trim()}») y queda en el cargo`);
  verificar(!errores.length, 'Sin errores de JavaScript (admin)' + (errores.length ? ': ' + errores.join(' | ') : ''));
  await browser.close();

  // Otro usuario con el módulo: ve todas las entregas (también la del admin) y la persona aparece en la lista para elegir.
  ({ browser, page, errores } = await abrirApp({ usuario: YOLANDA }));
  await page.waitForFunction(()=> $('view-muestras').classList.contains('active') || !$('tab-muestras').classList.contains('hidden-perm'), null, { timeout: 15000 });
  await page.evaluate(()=> switchTab('muestras')); await page.evaluate(()=> setMuSubtab('nuevo'));
  await page.waitForFunction(()=> [...$('mu-personas-dl').options].some(o=> o.value === 'JUAN PÉREZ GÓMEZ'), null, { timeout: 10000 });
  await page.evaluate(()=> setMuSubtab('lista'));
  await page.evaluate(()=>{ $('mu-desde').value = $('mu-hasta').value = ''; renderMuLista(); });
  await page.waitForFunction(()=> !!document.querySelector('#mu-lista [data-mu-abrir="MU-00001"]'), null, { timeout: 10000 });
  const yol = await page.evaluate(()=> ({ eliminar: (muAbrir('MU-00001'), !!document.querySelector('[data-mu-det-eliminar]')), cargo: !!document.querySelector('[data-mu-det-cargo]') }));
  verificar(!yol.eliminar && yol.cargo, 'Otro usuario ve la entrega del admin y puede bajar su cargo (sin permiso para eliminarla); la persona se sugiere al iniciar');
  verificar(!errores.length, 'Sin errores de JavaScript (usuario)' + (errores.length ? ': ' + errores.join(' | ') : ''));
  await browser.close();
  console.log(fallas ? `\n${fallas} verificación(es) fallida(s).` : '\nTodo correcto.');
  process.exit(fallas ? 1 : 0);
})().catch(e=>{ console.error(e); process.exit(1); });
