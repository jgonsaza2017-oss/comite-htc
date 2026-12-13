const {test}=require('node:test'), assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs');
const c=vm.createContext({window:{},HTC:{},TextEncoder,console});
vm.runInContext(fs.readFileSync(__dirname+'/../js/reporte-auditoria.js','utf8'),c);
const api=c.HTC.ReporteAuditoria;
const seriales={codigo:'001',dias:150,cantTeorica:3,cantFisica:1,costoUnit:100,serialesTeoricos:['A','B','C'],serialesEscaneados:['A'],costosPorSerial:{B:110,C:150}};
const sesion=i=>({items:[i],sobrantes:[],cruces:[]});
const filas=i=>api.build(sesion(i),120)[3].rows;
test('faltantes por defecto pendientes, sin cobro final automático',()=>{
 const a=api.clasificarFaltantes(seriales);assert.equal(a.cantidad,2);assert.equal(a.finales,0);assert.equal(filas(seriales)[3][21].value,'PENDIENTE CONCILIACION');
});
test('confirmar un serial conserva el total y las fórmulas de costo e IVA',()=>{
 const i={...seriales,conciliacion92:{serialesFinales:['B']}};const before=JSON.stringify(i),a=filas(i),b=filas(seriales);
 assert.equal(a[3][21].value,'FALTANTE FINAL');assert.equal(a[4][21].value,'PENDIENTE CONCILIACION');assert.equal(a[3][21].style,9);assert.equal(a[4][21].style,8);
 for(let j=3;j<a.length;j++)assert.equal(JSON.stringify(a[j].slice(0,21)),JSON.stringify(b[j].slice(0,21)));assert.equal(JSON.stringify(i),before);
});
test('serial recuperado, ajeno o ambiguo nunca cuenta como faltante final',()=>{
 const i={...seriales,cantFisica:2,serialesEscaneados:['A','B'],conciliacion92:{serialesFinales:['A','B','X']}};assert.equal(api.clasificarFaltantes(i).finales,0);
 assert.equal(api.clasificarFaltantes({...i,serialesEscaneados:['A'],conciliacion92:{serialesFinales:['C']}}).finales,0);
});
test('sin serial: permite cantidades parciales sin duplicar unidades ni costo',()=>{
 const i={codigo:'002',dias:150,cantTeorica:5,cantFisica:2,costoUnit:100,conciliacion92:{cantidadFinal:1,teorico:5,fisico:2}};const a=filas(i);
 assert.equal(a[3][15],2);assert.equal(a[4][15],1);assert.equal(a[3][7],3);assert.equal(a[5][9].formula,'SUM(J4:J5)');assert.equal(a[3][21].style,8);assert.equal(a[4][21].style,9);
 assert.equal(api.clasificarFaltantes({...i,cantFisica:3}).finales,0);assert.equal(api.clasificarFaltantes({...i,conciliacion92:{...i.conciliacion92,cantidadFinal:4}}).finales,0);
});
test('el XLSX contiene los dos estilos de conciliación',()=>{
 const b=api.bytes(sesion({...seriales,conciliacion92:{serialesFinales:['B']}}),120);const t=Buffer.from(b).toString('utf8');assert.match(t,/fills count="6"/);assert.match(t,/cellXfs count="10"/);assert.match(t,/r="V4" s="9"/);assert.match(t,/r="V5" s="8"/);
});
