const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync(__dirname+'/../pestanas/pistoleo/pistoleo.js','utf8');
const part=(a,b)=>code.slice(code.indexOf(a),code.indexOf(b,code.indexOf(a)+a.length));
function fixture(){
 let full=null,light=null,failed=false,remote=null,saved=null,restored=null;
 const msg={innerText:''},sel={value:'YOMASA'};
 const c=vm.createContext({normSuc:x=>String(x||'').trim().toUpperCase(),claveSesionPorSede:x=>x,HTC:{Storage:{recuperarSesion:async(s,strict)=>{assert.equal(strict,true);if(failed)throw Error('disco');return full;},fail(){}},Local:{getItem:()=>light&&JSON.stringify(light)}},document:{getElementById:id=>id==='msgCargaLike'?msg:sel},API_URL:'test',apiFetch:async()=>({json:async()=>({ok:true,sesionVivo:remote})}),sesionPistoleo:null,guardarSesionPistoleoLocal:async()=>{saved=c.sesionPistoleo;return true;},restaurarMarcasSesion92_:()=>{restored=c.sesionPistoleo?.marcasLocales92;},consolidarSesionesInventarioTotal:(a,b)=>a?{...b,...a}:b,seleccionarTiendaEnDropdown(){},restaurarUIPistoleo(){},enfocarPistola(){}});
 c.HTC.Auth={sedesPerfilEjecucion92:()=>['YOMASA']};
 vm.runInContext(part('async function leerRespaldoSeguro92_','async function cambiarTiendaActivaPistoleo')+part('async function unirseASesionVivo','function enviarDisparoEnVivo'),c);
 return {c,msg,full:v=>full=v,light:v=>light=v,fail:()=>failed=true,remote:v=>remote=v,saved:()=>saved,restored:()=>restored};
}
const snapshot={sucursal:'YOMASA',items:[{codigo:'1',foto1:'data:image/jpeg;base64,ABC',serialesEscaneados:['S1']}],marcasLocales92:{seriales:['1|S2']}};
test('recuperacion prefiere copia completa y rechaza sede incorrecta',async()=>{const f=fixture();f.full(snapshot);f.light({...snapshot,items:[{codigo:'1'}]});assert.equal((await f.c.leerRespaldoSeguro92_('YOMASA')).items[0].foto1,snapshot.items[0].foto1);f.full({...snapshot,sucursal:'DIANA TURBAY'});await assert.rejects(f.c.leerRespaldoSeguro92_('YOMASA'),/inconsistente/);});
test('si IndexedDB falla no usa respaldo ligero ni remoto',async()=>{const f=fixture();f.light(snapshot);f.remote(snapshot);f.fail();await assert.rejects(f.c.leerRespaldoSeguro92_('YOMASA'),/disco/);await f.c.unirseASesionVivo();assert.equal(f.saved(),null);assert.match(f.msg.innerText,/No se confirmó/);});
test('union remota recupera primero respaldo local y marcas',async()=>{const f=fixture();f.full(snapshot);f.remote({...snapshot,items:[{codigo:'1',serialesEscaneados:[]}]});await f.c.unirseASesionVivo();assert.equal(f.saved().items[0].foto1,snapshot.items[0].foto1);assert.equal(f.saved().items[0].serialesEscaneados[0],'S1');assert.equal(f.restored().seriales[0],'1|S2');});
test('sede no autorizada no lee respaldo ni consulta nube',async()=>{const f=fixture();f.c.HTC.Auth.sedesPerfilEjecucion92=()=>[];f.c.alert=()=>{};f.c.HTC.Storage.recuperarSesion=async()=>assert.fail('lectura local no autorizada');f.c.apiFetch=async()=>assert.fail('consulta remota no autorizada');await f.c.unirseASesionVivo();assert.equal(f.saved(),null);});
