const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/../backend/Codigo.gs','utf8'),ctx);
const consenso=v=>{ctx.v=v;return vm.runInContext('consensoComite92_(v)',ctx);};
test('comité: dos obligatorios, adicionales no bloquean por ausencia, diferencias no aprueban',()=>{
 assert.equal(consenso({OSMEL:'Baja'}),'En votación (0/2)');
 assert.equal(consenso({ORLANDO:'Baja',ANGELICA:'Baja'}),'En votación (1/2)');
 assert.equal(consenso({ORLANDO:'Baja',ANDRES:'Baja'}),'APROBADO: Baja');
 assert.equal(consenso({ORLANDO:'Baja',ANDRES:'Traslado'}),'REVISAR DIFERENCIAS');
 assert.equal(consenso({ORLANDO:'Baja',ANDRES:'Baja',OSMEL:'Traslado'}),'REVISAR DIFERENCIAS');
});
