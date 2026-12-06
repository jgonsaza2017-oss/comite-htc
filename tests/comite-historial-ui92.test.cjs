const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(__dirname+'/../pestanas/comite/comite.js','utf8');
const ctx=vm.createContext({});vm.runInContext(src,ctx);const run=s=>vm.runInContext(s,ctx);
run(`var a={sucursal:'UNISUR 2',auditoriaId92:'A',votos:{ORLANDO:'x',ANDRES:'x'}},b={sucursal:'UNISUR 2',auditoriaId92:'B',votos:{}};`);
test('auditorías distintas de una sede no se mezclan',()=>{assert.equal(run('grupoComite92([a,b],a).length'),1);assert.equal(run('visibleAuditoriaComite92([a,b],a,"TODOS")'),false);assert.equal(run('visibleAuditoriaComite92([a,b],b,"TODOS")'),true);assert.equal(run('visibleAuditoriaComite92([a,b],a,"COMPLETOS_2_2")'),true);});
test('identidad de evidencia se transmite y legado conserva fecha',()=>{assert.equal(run('datosFotoComite92(a,1).auditoriaId92'),'A');assert.notEqual(run('claveAuditoriaComite92({sucursal:"X",fechaAuditoria:"1"})'),run('claveAuditoriaComite92({sucursal:"X",fechaAuditoria:"2"})'));});
test('votos y definitiva envían ID; PDF limita grupo',()=>{assert.match(src,/accion: 'votar',[\s\S]*?auditoriaId92:item.auditoriaId92/);assert.match(src,/accion:'decision_definitiva'[^\n]*auditoriaId92:item.auditoriaId92/);assert.match(src,/const itemsTienda = grupoComite92\(listaComite,itemActual\)/);});
