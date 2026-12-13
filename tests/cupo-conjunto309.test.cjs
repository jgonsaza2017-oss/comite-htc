const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('backend/Codigo.gs','utf8'),c=vm.createContext({});vm.runInContext(src,c);
const lane=(f,t=5)=>({items:[{codigo:'A',cantTeorica:t,cantFisica:f}],sobrantes:[]});
test('total permite apoyo mientras exista cupo conjunto',()=>assert.doesNotThrow(()=>c.verificarCupoConjunto309_([lane(2),lane(2)],lane(2).items[0])));
test('total completo no acepta un conteo adicional',()=>assert.throws(()=>c.verificarCupoConjunto309_([lane(3),lane(2)],lane(3).items[0]),/conjunto completo/));
test('maestro incompatible entre auditores se rechaza',()=>assert.throws(()=>c.verificarCupoConjunto309_([lane(1),lane(1,6)],lane(1).items[0]),/incompatible/));
test('consolidado total conserva aportes de ambos auditores',()=>{const r=c.unificarDosMitades_(lane(2),lane(1));assert.equal(r.items[0].cantFisica,3);assert.equal(r.items[0].fisicoPorAuditor['AUDITOR 1'],2);assert.equal(r.items[0].fisicoPorAuditor['AUDITOR 2'],1);});
test('un solo auditor conserva aporte individual',()=>{const r=c.unificarDosMitades_(lane(2),null);assert.equal(r.items[0].fisicoPorAuditor['AUDITOR 1'],2);});
