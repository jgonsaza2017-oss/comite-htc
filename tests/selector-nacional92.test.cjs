const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('js/roles-inicio.js','utf8');
function setup(zonas){let sub='a';const HTC={GoogleAuth:{approved:()=>true,usuario:()=>({sub})}};const ctx=vm.createContext({window:{HTC},HTC,API_URL:'test',apiFetch:async()=>({ok:true,json:async()=>({ok:true,zonas})})});vm.runInContext(source,ctx);return {auth:HTC.Auth,change:()=>sub='b'};}
test('catálogo ausente no concede sedes',()=>assert.equal(setup([]).auth.sedesAutorizadas92('BOGOTA').length,0));
test('solo muestra sedes asignadas reconocidas',async()=>{const {auth}=setup([{zona:'BOGOTA',operativa:true,sedes:['UNISUR 2','INVENTADA']}]);await auth.consultarCatalogo92();assert.equal(JSON.stringify(auth.sedesAutorizadas92('BOGOTA')),'["UNISUR 2"]');});
test('regional visible pero no operativo',async()=>{const {auth}=setup([{zona:'REGIONAL',operativa:false,sedes:['ARMENIA 2']}]);await auth.consultarCatalogo92();assert.equal(auth.sedesAutorizadas92('REGIONAL').length,0);assert.equal(auth.sedesAutorizadas92('REGIONAL',false).length,1);});
test('cambio de cuenta invalida catálogo',async()=>{const {auth,change}=setup([{zona:'BOGOTA',operativa:true,sedes:['UNISUR 2']}]);await auth.consultarCatalogo92();change();assert.equal(auth.sedesAutorizadas92('BOGOTA').length,0);});
