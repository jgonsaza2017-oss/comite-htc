const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const backend=fs.readFileSync(__dirname+'/../backend/Codigo.gs','utf8');
const front=fs.readFileSync(__dirname+'/../pestanas/pistoleo/pistoleo.js','utf8');
function fixture(){
 let contador=0;
 const ctx=vm.createContext({Utilities:{getUuid:()=>`uuid-servidor-${++contador}`},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})}});
 vm.runInContext(backend,ctx);
 vm.runInContext(`var ss={getSheetByName:()=>null}, m=[null,null], writes=0;
 obtenerHojaSesionVivo_=()=>({});filaSesion92_=()=>2;
 leerSesion92_=()=>JSON.parse(JSON.stringify(m));
 escribirSesion92_=(sh,f,s,a,b)=>{m=[a,b];writes++;};
 fijarPreciosImportacion92_=()=>{};
 var abrir=(aud,evento,id)=>guardarSesionPistoleoVivo_(ss,{sucursal:'UNISUR 2',auditor:aud,items:[],...(id?{auditoriaId92:id}:{})},evento);`,ctx);
 return s=>vm.runInContext(s,ctx);
}
test('11A: nueva sesión recibe ID servidor; segundo carril y reintento conservan el ID',()=>{
 const run=fixture();
 assert.equal(run("abrir('AUDITOR 1','evento-inicial-0001').sesion.auditoriaId92"),'uuid-servidor-1');
 assert.equal(run("abrir('AUDITOR 2','evento-inicial-0002').sesion.auditoriaId92"),'uuid-servidor-1');
 assert.equal(run("abrir('AUDITOR 1','evento-inicial-0001').sesion.auditoriaId92"),'uuid-servidor-1');
 assert.equal(run('m[0].auditoriaId92===m[1].auditoriaId92'),true);
 assert.equal(run('writes'),2);
});
test('11A: no permite ID propuesto distinto ni combina carriles con IDs diferentes',()=>{
 const run=fixture();run("abrir('AUDITOR 1','evento-inicial-0001')");
 assert.throws(()=>run("abrir('AUDITOR 2','evento-inicial-0002','otro-id')"),/auditoría cambió/);
 assert.equal(run('writes'),1);
 assert.throws(()=>run("identidadSesion92_([{auditoriaId92:'a'},{auditoriaId92:'b'}])"),/incompatibles/);
});
test('11A: sesión histórica sin ID no se migra automáticamente',()=>{
 const run=fixture();run("abrir('AUDITOR 1')");
 assert.equal(run("abrir('AUDITOR 2','evento-inicial-0002').sesion.auditoriaId92"),undefined);
 assert.equal(run('m[0].auditoriaId92'),undefined);
});
test('11A: consolidación local rechaza IDs incompatibles antes de mezclar datos',()=>{
 const ctx=vm.createContext({normSuc:s=>s});
 const inicio=front.indexOf('function consolidarSesionesInventarioTotal(');
 const fin=front.indexOf('// ============================================================================',inicio);
 vm.runInContext(front.slice(inicio,fin),ctx);
 assert.throws(()=>vm.runInContext("consolidarSesionesInventarioTotal({sucursal:'UNISUR 2',auditoriaId92:'a'},{sucursal:'UNISUR 2',auditoriaId92:'b'})",ctx),/auditorías distintas/);
});
