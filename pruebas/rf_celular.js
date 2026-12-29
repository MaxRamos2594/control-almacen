// Registro fotográfico en un celular de verdad (emulado: pantalla táctil, modo móvil): el Layout y la barra
// flotante se ven, y también los filtros de Registros (antes los paneles arrancaban plegados en el celular y,
// con su título oculto en pantalla completa, la pantalla quedaba en blanco).
// Requiere los emuladores encendidos (npm run emuladores).
const path = require('path');
let fallas = 0;
function verificar(condicion, texto){ console.log(`${condicion ? '✓' : '✗'} ${texto}`); if(!condicion) fallas++; }
const { abrirApp, limpiarEmuladores } = require('./app');
const { devices } = require('playwright');
(async ()=>{
  await limpiarEmuladores();
  const { browser, page } = await abrirApp();
  await page.waitForFunction(()=> $('status-text').textContent === 'Sincronizado en vivo', null, { timeout: 20000 });
  await page.evaluate(async ()=>{
    const hace = (min)=> firebase.firestore.Timestamp.fromMillis(Date.now() - min*60000);
    await bloquesRef.doc('BA').set({ nombre:'A', pasillo:true, pasillo_desde:'A', pasillo_hasta:'B', pasillo_filas:2, solo_piso_inicio:1, nicho_compacto:true, creado_en: hace(60) });
    await bloquesRef.doc('BC').set({ nombre:'C', volteado:true, alinear_izquierda:true, pasillo:true, nicho_compacto:true, creado_en: hace(50) });
    const rack = async (letra, bid)=>{ for(const [i, nivel] of [[1,'arriba'],[2,'arriba'],[3,'abajo'],[4,'abajo']]) await posicionesRef.doc(`${letra}0${i}`).set({ tipo:'rack', nicho:letra, bloque_id:bid, nivel, estado:'vacio', bloqueada:false, pallet_codigo:null }); };
    const piso = async (letra, bid, pares)=>{ for(const [cod, fila, columna] of pares) await posicionesRef.doc(letra+cod).set({ tipo:'piso', nicho:letra, bloque_id:bid, nivel:null, fila, columna, estado:'vacio', bloqueada:false, pallet_codigo:null }); };
    let pos = 0;
    for(const x of ['X1','X2','X3']){
      await nichosRef.doc(x).set({ bloque_id:'BA', orden:pos, pos_visual:pos++, tipo:'solo_piso', creado_en: hace(10) });
      const p = []; for(let i=0;i<6;i++) p.push([String(1+i).padStart(2,'0'), i, 'izq'], [String(7+i).padStart(2,'0'), i, 'der']);
      await piso(x, 'BA', p);
    }
    for(const l of ['A','B','C','D']){ await nichosRef.doc(l).set({ bloque_id:'BA', orden:pos, pos_visual:pos++, tipo:'rack_piso', niveles:2, piso_filas:1, creado_en: hace(10) }); await rack(l, 'BA'); await piso(l, 'BA', [['05',0,'izq'],['10',0,'der']]); }
    for(const [l, p] of [['AB',0],['AC',1],['AD',2]]){ await nichosRef.doc(l).set({ bloque_id:'BC', orden:p, pos_visual:p, tipo:'rack_piso', niveles:2, piso_filas:1, creado_en: hace(10) }); await rack(l, 'BC'); await piso(l, 'BC', [['05',0,'izq'],['06',0,'der']]); }
  });
  await page.waitForFunction(()=> Object.keys(nichos).length === 10 && posiciones['AD06'], null, { timeout: 30000 });
  const { ADMIN } = require('./app');
  for(const [nombre, dev] of [['Android', devices['Pixel 7']], ['iPhone', devices['iPhone 13']]]){
    const ctx = await browser.newContext(Object.assign({}, dev, { locale:'es-PE' })); const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e=> errs.push(e.message)); p.on('dialog', d=> d.accept());
    await p.goto(page.url().replace(/#.*$/, ''));
    await p.fill('#login-email', ADMIN.email); await p.fill('#login-pass', ADMIN.pass); await p.click('#login-btn');
    await p.waitForSelector('#app-shell', { state: 'visible', timeout: 20000 });
    await p.waitForFunction(()=> Object.keys(nichos).length === 10, null, { timeout: 20000 });
    await p.evaluate(()=>{ switchTab('regfoto'); setRfSubtab('layout'); });
    await p.waitForTimeout(1500);
    const lay = await p.evaluate(()=>{ const m = $('rfl-mapa'), f = $('rfl-flot'), vis = el=> !!el && el.getClientRects().length > 0 && el.offsetWidth > 0 && el.offsetHeight > 0;
      return { mapa: vis(m), flot: vis(f), slots: [...document.querySelectorAll('#rfl-mapa .slot')].filter(vis).length, plegados: [...document.querySelectorAll('#view-regfoto .rfl-panel.collapsed, #view-regfoto .rf-flot-sec.collapsed')].length }; });
    await p.screenshot({ path: path.join(__dirname, 'salida', `rf_celular_${nombre}.png`) });
    await p.evaluate(()=> setRfSubtab('lista')); await p.waitForTimeout(800);
    const lista = await p.evaluate(()=>{ const f = document.querySelector('#rfsub-panel-lista .rf-flot-sec .rf-filtros'); return !!f && f.offsetHeight > 0; });
    verificar(lay.mapa && lay.flot && lay.slots > 20 && lay.plegados === 0 && lista && !errs.length,
      `${nombre}: el Layout se ve (${lay.slots} posiciones, barra flotante visible, ${lay.plegados} panel(es) plegado(s)) y los filtros de Registros también${errs.length ? ' · errores: ' + errs.join(' | ') : ''}`);
    await ctx.close();
  }
  await browser.close();
  console.log(fallas ? `\n${fallas} verificación(es) fallida(s).` : '\nTodo correcto.');
  process.exit(fallas ? 1 : 0);
})().catch(e=>{ console.error(e); process.exit(1); });
