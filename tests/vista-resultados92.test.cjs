const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const f=fs.readFileSync('pestanas/pistoleo/pistoleo.js','utf8');
const line=f.split('\n').find(l=>l.startsWith('const cumpleFiltroModoPistoleo ='));
const ctx=vm.createContext({sesionPistoleo:{alcance92:{tipo:'CICLICO'}},soloObsolescenciaActivo:true,MIN_DIAS_COMITE:120});
vm.runInContext(line,ctx);
test('cíclico incluye referencias recientes en diferencias',()=>assert.equal(vm.runInContext('cumpleFiltroModoPistoleo({dias:5})',ctx),true));
test('total conserva filtro de obsolescencia',()=>{ctx.sesionPistoleo={};assert.equal(vm.runInContext('cumpleFiltroModoPistoleo({dias:5})',ctx),false);assert.equal(vm.runInContext('cumpleFiltroModoPistoleo({dias:150})',ctx),true);});
test('vista y selector no dependen de variable local del cierre',()=>{const seg=f.slice(f.indexOf('function mostrarSublistaPistoleo('),f.indexOf('function toggleEscanerCamara('));assert.doesNotMatch(seg,/confirmacionCiclica92/);assert.match(seg,/todosFaltantes = .*cumpleFiltroModoPistoleo/);});
test('intento de cruce cíclico informa bloqueo sin mutar',()=>{const c=vm.createContext({sesionPistoleo:{alcance92:{tipo:'CICLICO'}},alert:m=>assert.match(m,/no habilitados/)});vm.runInContext(f.slice(f.indexOf('function abrirCruceSobrante('),f.indexOf('async function ejecutarCruceInventario(')),c);assert.doesNotThrow(()=>c.abrirCruceSobrante(0));});
