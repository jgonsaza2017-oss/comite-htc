const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const f=fs.readFileSync('pestanas/pistoleo/pistoleo.js','utf8'), b=fs.readFileSync('backend/Codigo.gs','utf8');
const part=(a,z)=>f.slice(f.indexOf(a),f.indexOf(z,f.indexOf(a)+a.length));
const norm=x=>String(x??'').trim().toUpperCase();
const item=()=>({codigo:'001',cantTeorica:3,cantFisica:1,serialesTeoricos:['S1','S2','S3'],serialesEscaneados:['S1'],costoUnit:100});
const session=(s='BOSA JARDÍN',id='bosa')=>({sucursal:s,auditoriaId92:id,auditor:'AUDITOR 1',mitadesCargadas:['AUDITOR 1'],items:[item()],sobrantes:[],cruces:[]});
function frontend(){
 const alerts=[],queue=[],state=session();
 const c=vm.createContext({window:{},HTC:{GoogleAuth:{usuario:()=>({sub:'ficticio'}),approved:()=>true},Auth:{sedesPerfilEjecucion92:()=>['BOSA JARDÍN','CC TINTAL']},Local:{getItem:()=>''},Storage:{id:()=> 'evento-ficticio',pendientes:async()=>queue,encolar:async body=>queue.push({body}),procesarCola:async()=>false,fail:e=>assert.fail(e.message)}}, TextEncoder, normSuc:norm,normalizarClavePistoleo:norm,normCat:(v,d)=>v||d||'',repararCodificacionTextoHTC:x=>x,plusConFotoPedida:new Set(),serialesDeshechosLocal:new Set(),ajustesDeshacerPorPlu:{},sobrantesEliminadosLocal:new Set(),normalizarContadorCarrilUnico92_:()=>{},sesionPistoleo:state,reinicioEnCurso92:false,obtenerAuditorActivoPistoleo:()=> 'AUDITOR 1',cumpleFiltroModoPistoleo:()=>true,guardarSesionPistoleoLocal:async()=>true,alert:m=>alerts.push(m)});
 vm.runInContext(fs.readFileSync('js/reporte-auditoria.js','utf8'),c);
 vm.runInContext(part('function recalcularFisicoItem(', 'async function inicializarModuloPistoleo(')+part('function cambiarMarcaFaltante309_','function botonMarca309_')+part('function abrirCruceSobrante(', 'function toggleEscanerCamara('),c);
 return {c,alerts,queue,state};
}
function backend(){
 const c=vm.createContext({LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})}});vm.runInContext(b,c);
 vm.runInContext(`var m=[{auditoriaId92:'bosa',sucursal:'BOSA JARDÍN',auditor:'AUDITOR 1',items:[{codigo:'001',cantTeorica:3,cantFisica:1,serialesTeoricos:[],serialesEscaneados:[]}],sobrantes:[{codigo:'002',serial:'',sobrante:1,costoUnit:100}],cruces:[]},null],writes=0;var ss={getSheetByName:n=>{if(n==='Sesion_Pistoleo_Vivo')return {};if(n==='CIERRES_SEGUROS_92')return null;writes++;throw Error('ESCRITURA');}};obtenerHojaSesionVivo_=()=>({});filaSesion92_=()=>2;leerSesion92_=()=>m;escribirSesion92_=()=>{writes++};`,c);return c;
}
test('interfaz rechaza cruce de PLU diferentes sin cambiar conteo ni sobrantes',async()=>{const {c,state,alerts}=frontend();state.sobrantes=[{codigo:'002',sobrante:1,costoUnit:100}];const before=JSON.stringify(state);c.abrirCruceSobrante(0);await c.ejecutarCruceInventario(0,'001');assert.equal(JSON.stringify(state),before);assert.equal(alerts.length,2);assert.match(alerts[1],/PLU distintos/);});
test('servidor rechaza cruce diferente antes de mutar o escribir',()=>{const c=backend(),before=JSON.stringify(c.m);assert.throws(()=>c.aplicarDisparoEnVivo_(c.ss,{sucursal:'BOSA JARDÍN',auditor:'AUDITOR 2',eventId:'evento',auditoriaId92:'bosa',tipo:'CRUCE',codigoFaltante:'001',cruceInfo:{pluFaltante:'001',pluSobrante:'002'}}),/PLU distintos/);assert.equal(JSON.stringify(c.m),before);assert.equal(c.writes,0);});
test('bitácora tampoco permite compensar PLU distintos',()=>{const c=backend();assert.throws(()=>c.guardarCrucesTienda_(c.ss,{sucursal:'BOSA JARDÍN',auditoriaId92:'bosa',cruces:[{pluFaltante:'001',pluSobrante:'002'}]},true),/PLU distintos/);assert.equal(c.writes,0);assert.doesNotThrow(()=>c.verificarMismoPLUCruce92_('001','001'));});
test('confirmación envía un evento durable con sede, identidad, serial y conteo sin mutar físico ni color antes del acuse',async()=>{const {c,state,queue}=frontend();const before=JSON.stringify(state);await c.gestionarFaltante309_('001','S2',1);assert.equal(JSON.stringify(state),before);assert.equal(queue.length,1);const p=queue[0].body;assert.equal(p.tipo,'MARCA_FALTANTE309');assert.equal(p.sucursal,'BOSA JARDÍN');assert.equal(p.auditoriaId92,'bosa');assert.equal(p.auditor,'AUDITOR 1');assert.equal(p.serial,'S2');assert.equal(p.fisicoEsperado,1);assert.equal(p.teoricoEsperado,3);assert.equal(p.delta,1);await c.gestionarFaltante309_('001','S2',1);assert.equal(queue.length,1);});
test('confirmación pendiente de otra sede no bloquea una auditoría independiente',async()=>{const {c,queue}=frontend();await c.gestionarFaltante309_('001','S2',1);c.sesionPistoleo=session('CC TINTAL','tintal');await c.gestionarFaltante309_('001','S2',1);assert.equal(queue.length,2);assert.equal(queue[1].body.sucursal,'CC TINTAL');assert.equal(queue[1].body.auditoriaId92,'tintal');});
test('estado remoto llega al otro auditor y reapertura elimina la marca sin alterar conteo',()=>{const {c,state}=frontend();const remoto=session();remoto.items[0].conciliacion92={serialesFinales:['S2']};const uno=c.consolidarSesionesInventarioTotal(state,remoto,true);assert.equal(uno.items[0].conciliacion92.serialesFinales[0],'S2');assert.equal(uno.items[0].cantFisica,1);delete remoto.items[0].conciliacion92;const dos=c.consolidarSesionesInventarioTotal(uno,remoto,true);assert.equal(dos.items[0].conciliacion92,undefined);assert.equal(dos.items[0].cantFisica,1);});
test('consolidación no mezcla Bosa Jardín con Tintal ni dos auditorías de una misma sede',()=>{const {c,state}=frontend(),tintal=session('CC TINTAL','tintal');tintal.items[0].conciliacion92={serialesFinales:['S3']};const before=JSON.stringify(state);assert.equal(JSON.stringify(c.consolidarSesionesInventarioTotal(state,tintal,true)),before);assert.throws(()=>c.consolidarSesionesInventarioTotal(state,session('BOSA JARDÍN','otra'),true),/auditorías distintas/);});
test('cambio Bosa Jardín → Tintal → recuperar Bosa Jardín usa respaldos separados',async()=>{
 const {c,state}=frontend(),local=new Map(),nube=new Map(),sel={value:'BOSA JARDÍN'},msg={innerText:''};
 state.items[0].conciliacion92={serialesFinales:['S2']};
 const tintal=session('CC TINTAL','tintal');tintal.items[0].serialesEscaneados=['S3'];tintal.items[0].foto1='foto-tintal';
 nube.set('BOSA JARDÍN',JSON.parse(JSON.stringify(state)));nube.set('CC TINTAL',tintal);
 c.window.HTC=c.HTC;c.HTC.Local={getItem:()=>null,setItem(){},removeItem(){}};
 c.HTC.Storage.recuperarSesion=async suc=>local.get(suc)||null;
 c.guardarSesionPistoleoLocal=async()=>{local.set(c.sesionPistoleo.sucursal,JSON.parse(JSON.stringify(c.sesionPistoleo)));return true;};
 c.document={getElementById:id=>id==='txtTiendaPistoleo'?sel:id==='msgCargaLike'?msg:{classList:{add(){}}}};
 c.claveSesionPorSede=x=>x;c.restaurarMarcasSesion92_=()=>{};c.restaurarUIPistoleo=()=>{};c.enfocarPistola=()=>{};c.seleccionarTiendaEnDropdown=suc=>{sel.value=suc;};c.API_URL='ficticio';
 c.apiFetch=async url=>({json:async()=>({ok:true,sesionVivo:JSON.parse(JSON.stringify(nube.get(decodeURIComponent(url.split('=')[1]))))})});
 vm.runInContext(part('async function leerRespaldoSeguro92_','const obtenerAuditorActivoPistoleo')+part('async function unirseASesionVivo()','function enviarDisparoEnVivo('),c);
 sel.value='CC TINTAL';await c.cambiarTiendaActivaPistoleo(sel.value);assert.equal(c.sesionPistoleo,null);await c.unirseASesionVivo();assert.equal(c.sesionPistoleo.auditoriaId92,'tintal');assert.equal(c.sesionPistoleo.items[0].serialesEscaneados[0],'S3');
 sel.value='BOSA JARDÍN';await c.cambiarTiendaActivaPistoleo(sel.value);await c.unirseASesionVivo();assert.equal(c.sesionPistoleo.auditoriaId92,'bosa');assert.equal(c.sesionPistoleo.items[0].serialesEscaneados[0],'S1');assert.equal(c.sesionPistoleo.items[0].conciliacion92.serialesFinales[0],'S2');assert.equal(local.get('CC TINTAL').items[0].foto1,'foto-tintal');
});
test('evento de conciliación confirmado en servidor es idempotente y conserva conteo',()=>{
 const c=backend();const p={sucursal:'BOSA JARDÍN',auditor:'AUDITOR 1',eventId:'marca',auditoriaId92:'bosa',tipo:'MARCA_FALTANTE309',codigo:'001',serial:'',delta:1,fisicoEsperado:1,teoricoEsperado:3};
 const res=c.aplicarDisparoEnVivo_(c.ss,p);assert.equal(res.sesion.items[0].conciliacion92.cantidadFinal,1);assert.equal(res.sesion.items[0].cantFisica,1);assert.equal(c.writes,1);
 const retry=c.aplicarDisparoEnVivo_(c.ss,p);assert.equal(retry.duplicado,true);assert.equal(retry.sesion.items[0].conciliacion92.cantidadFinal,1);assert.equal(c.writes,1);
});
