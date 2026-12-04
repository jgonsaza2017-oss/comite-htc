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
test('instrucciones obligatorias y propuestas sin aprobación automática',()=>{
 const detalle=(decision,motivo)=>{ctx.d={decision,motivo};return vm.runInContext('detalleVoto92_(d)',ctx)};
 assert.equal(detalle('Descuento','Descuento: 20%'),'Descuento — Descuento: 20%');
 assert.throws(()=>detalle('Descuento','Descuento: 100.01%'));
 assert.throws(()=>detalle('Traslado',''));
 assert.equal(detalle('Otra opción','Revisar con bodega'),'Otra opción — Revisar con bodega');
 assert.equal(consenso({ORLANDO:'Descuento — Descuento: 20%',ANDRES:'Descuento — Descuento: 20%'}),'REVISAR APROBACIÓN DEFINITIVA');
});
test('definitiva: autorización exclusiva y trazabilidad separada del voto',()=>{
 ctx.Utilities={formatDate:()=> '2026-12-04 10:00:00'};
 ctx.d={accion:'decision_definitiva',decision:'Descuento',motivo:'Descuento: 20%',responsable:'Gerencia',justificacion:'Acuerdo documentado'};
 assert.match(vm.runInContext('textoDefinitiva92_(d,"admin@example.invalid")',ctx),/^APROBADO DEFINITIVO: Descuento — Descuento: 20%.*Decidió: Gerencia.*Registró: admin@example.invalid/);
 assert.throws(()=>vm.runInContext('hteAuthorized_(null,{role:"ORLANDO",status:"APROBADO",email:"otro@example.invalid"},d)',ctx));
 assert.doesNotThrow(()=>vm.runInContext('hteAuthorized_(null,{role:"AUDITOR_1",status:"APROBADO",email:HTE_ADMIN_EMAIL},d)',ctx));
 assert.throws(()=>vm.runInContext('textoDefinitiva92_({...d,responsable:""},"admin@example.invalid")',ctx));
});
