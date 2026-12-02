// Maestro de costos (Productos e inventario → Maestro de costos): un costo por código con historial
// (fecha y hora, usuario, de → a, origen). Pegar costos, editar uno, traer de Compras, guardar una compra
// (actualiza el costo solo), permiso «Editar costos» y el historial que no se puede borrar.
// Requiere los emuladores encendidos (npm run emuladores).
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const { abrirApp, limpiarEmuladores } = require('./app');

let fallas = 0;
function verificar(condicion, texto){
  console.log(`${condicion ? '✓' : '✗'} ${texto}`);
  if(!condicion) fallas++;
}
const YOLANDA = { email: 'yolanda@ejemplo.com', pass: 'prueba123' };
const listo = page=> page.waitForFunction(()=> $('status-text').textContent === 'Sincronizado en vivo', null, { timeout: 20000 });
const hist = (page, sku)=> page.evaluate(async sku=> (await costosHistRef.where('sku', '==', sku).get()).docs.map(d=> d.data()).sort((a, b)=> String(a.en).localeCompare(String(b.en))), sku);

(async ()=>{
  await limpiarEmuladores();
  fs.mkdirSync(path.join(__dirname, 'salida'), { recursive: true });
  let { browser, page, errores } = await abrirApp();
  await listo(page);
  await page.evaluate(async ()=>{
    await productosRef.doc('P1').set({ descripcion:'PELOTA', costo: 8 });
    await productosRef.doc('P2').set({ descripcion:'MUÑECA', costo: 0 });
    await productosRef.doc('P3').set({ descripcion:'CARRITO', costo: 3 });
    await usuariosRef.doc('yolanda@ejemplo.com').set({ email:'yolanda@ejemplo.com', alias:'YOLANDA', permisos:{ costos:true, productos:true, eliminar:true } });
    await comprasCargasRef.doc('COM-00001').set({ correlativo:'COM-00001', estado:'ACTIVO', filas: 1 });
    await comprasTotalesRef.add({ carga_correlativo:'COM-00001', sku:'P3', correl_sku:'#1 - P3', descripcion:'CARRITO', costo_unit: 3.75, cant_validada: 10 });
  });
  await page.waitForFunction(()=> productos['P1'] && productos['P2'] && productos['P3'], null, { timeout: 10000 });

  await page.click('#btn-menu'); await page.click('#tab-costos');
  await page.waitForFunction(()=> $('view-costos').classList.contains('active') && /3/.test($('mc-res').textContent), null, { timeout: 10000 });
  const ini = await page.evaluate(()=> ({ res: $('mc-res').innerText.replace(/\s+/g, ' '), filas: document.querySelectorAll('#mc-lista tr').length, menu: $('tab-costos').closest('.drawer-group').querySelector('.drawer-group-title').innerText }));
  verificar(/PRODUCTOS E INVENTARIO/i.test(ini.menu) && ini.filas === 3 && /3 código\(s\) en el catálogo · 2 con costo · 1 sin costo/.test(ini.res), `Maestro de costos en el menú; ${ini.res}`);

  // Pegar costos: P1 cambia (8 → 10), P2 sin costo (→ 5), P3 igual; vista previa antes de guardar.
  await page.click('#btn-mc-pegar');
  await page.fill('#mc-txt', 'CÓDIGO\tCOSTO\nP1\t10\nP2\t5\nP3\t3');
  await page.click('#btn-mc-validar');
  const prev = await page.evaluate(()=> $('mc-prev').innerText.replace(/\s+/g, ' '));
  verificar(/3 código\(s\): 1 cambian de costo · 1 sin costo \(se asigna\) · 1 igual/.test(prev) && /P1 PELOTA 8[.,]00 10[.,]00/.test(prev), `Vista previa: ${prev.slice(0, 120)}…`);
  await page.click('#btn-mc-guardar');
  await page.waitForFunction(()=> /2 costo\(s\) guardado/.test($('mc-msg').textContent), null, { timeout: 10000 });
  const h1 = await hist(page, 'P1'), d1 = await page.evaluate(async ()=> (await productosRef.doc('P1').get()).data());
  verificar(d1.costo === 10 && h1.length === 1 && h1[0].de === 8 && h1[0].a === 10 && h1[0].por === 'Administrador' && /Listado pegado/.test(h1[0].origen) && !!h1[0].en && d1.costo_actualizado_por === 'Administrador' && /Listado pegado/.test(d1.costo_origen),
    `Pegar costos: P1 8 → 10, con historial (${h1[0] && h1[0].por}, ${h1[0] && h1[0].en}, ${h1[0] && h1[0].origen})`);

  // Editar uno (✏): P1 10 → 12.5.
  await page.evaluate(()=>{ window.__prompt = window.prompt; window.prompt = ()=> '12.5'; });
  await page.click('[data-mc-editar="P1"]');
  await page.waitForFunction(()=> productos['P1'].costo === 12.5, null, { timeout: 10000 });
  await page.evaluate(()=>{ window.prompt = window.__prompt; });
  // Traer costos de Compras: P3 3 → 3.75 (origen «Compra COM-00001»).
  await page.click('#btn-mc-compras');
  await page.waitForSelector('#btn-mc-guardar', { timeout: 10000 });
  const prevC = await page.evaluate(()=> $('mc-prev').innerText.replace(/\s+/g, ' '));
  await page.click('#btn-mc-guardar');
  await page.waitForFunction(()=> productos['P3'].costo === 3.75, null, { timeout: 10000 });
  const h3 = await hist(page, 'P3');
  verificar(/P3 CARRITO 3[.,]00 3[.,]75 COM-00001/.test(prevC) && h3.length === 1 && h3[0].origen === 'Compra COM-00001', `Traer de Compras: ${prevC.slice(0, 90)}… → historial «${h3[0] && h3[0].origen}»`);

  // Historial de P1: 2 cambios, el más reciente primero, con fecha, usuario, de → a y origen.
  await page.click('[data-mc-hist="P1"]');
  await page.waitForFunction(()=> document.querySelectorAll('#mc-hist tbody tr').length === 2, null, { timeout: 10000 });
  const hp = await page.evaluate(()=> [...document.querySelectorAll('#mc-hist tbody tr')].map(t=> t.innerText.replace(/\s+/g, ' ').trim()));
  await (await page.$('#mc-hist-modal .rfj-modal-caja')).screenshot({ path: path.join(__dirname, 'salida', 'costos_historial.png') });
  await page.click('#btn-mc-hist-cerrar');
  verificar(/Administrador 10[.,]00 12[.,]50 Edición en el Maestro de costos/.test(hp[0]) && /Administrador 8[.,]00 10[.,]00 Listado pegado/.test(hp[1]), `Historial de P1: ${hp.join(' | ')}`);
  await page.screenshot({ path: path.join(__dirname, 'salida', 'costos.png'), fullPage: true });

  // Excel: hoja de costos y de historial.
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btn-mc-excel')]);
  const xl = path.join(__dirname, 'salida', 'costos.xlsx'); await dl.saveAs(xl);
  const wb = XLSX.readFile(xl), c1 = XLSX.utils.sheet_to_json(wb.Sheets['Costos']), c2 = XLSX.utils.sheet_to_json(wb.Sheets['Historial']);
  verificar(c1.length === 3 && c1.find(r=> r['Código'] === 'P1')['Costo (S/)'] === 12.5 && c2.length === 4 && c2[0]['Costo nuevo'] === 3.75, `Excel: ${c1.length} código(s) y ${c2.length} cambio(s) en el historial`);

  // Guardar una compra actualiza el costo solo (origen «Compra COM-…»).
  const antes = await page.evaluate(()=> productos['P2'].costo);
  await page.evaluate(()=> costoGuardar([{ sku:'P2', costo: 6 }], 'Compra COM-00002 (N° 77)'));
  const h2 = await hist(page, 'P2');
  verificar(antes === 5 && h2.length === 2 && h2[1].de === 5 && h2[1].a === 6 && h2[1].origen === 'Compra COM-00002 (N° 77)', `Una compra actualiza el costo: P2 5 → 6 («${h2[1] && h2[1].origen}»)`);
  // El historial no se puede editar ni borrar (reglas).
  const reglas = await page.evaluate(async ()=>{ const d = (await costosHistRef.limit(1).get()).docs[0]; const r = []; for(const f of [()=> d.ref.update({ a: 0 }), ()=> d.ref.delete()]) r.push(await f().then(()=> 'pasó', e=> e.code)); return r.join(); });
  verificar(reglas === 'permission-denied,permission-denied', `El historial no se puede cambiar ni borrar (${reglas})`);
  verificar(!errores.length, 'Sin errores de JavaScript (admin)' + (errores.length ? ': ' + errores.join(' | ') : ''));
  await browser.close();

  // Usuario sin «Editar costos»: ve el maestro y el historial, pero no puede cambiar costos (tampoco en Productos).
  ({ browser, page, errores } = await abrirApp({ usuario: YOLANDA }));
  await listo(page);
  await page.evaluate(()=>{ switchTab('costos'); mcAlEntrar(); });
  await page.waitForFunction(()=> document.querySelectorAll('#mc-lista tr').length === 3, null, { timeout: 10000 });
  const yol = await page.evaluate(()=> ({ pegar: !$('btn-mc-pegar').hidden, compras: !$('btn-mc-compras').hidden, editar: !!document.querySelector('[data-mc-editar]'), hist: !!document.querySelector('[data-mc-hist="P1"]') }));
  await page.evaluate(()=>{ switchTab('productos'); });
  await page.evaluate(()=>{ $('pr-codigo').value = 'P1'; $('pr-desc').value = 'PELOTA'; $('pr-costo').value = '99'; });
  await page.click('#btn-guardar-producto');
  const prMsg = await page.evaluate(()=> $('pr-msg').textContent);
  verificar(!yol.pegar && !yol.compras && !yol.editar && yol.hist && /Editar costos/.test(prMsg), `Sin «Editar costos»: solo ve costos e historial; en Productos no cambia el costo («${prMsg}»)`);
  await browser.close();
  console.log(fallas ? `\n${fallas} verificación(es) fallida(s).` : '\nTodo correcto.');
  process.exit(fallas ? 1 : 0);
})().catch(e=>{ console.error(e); process.exit(1); });
