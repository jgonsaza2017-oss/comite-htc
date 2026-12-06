const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
const src=fs.readFileSync('pestanas/pistoleo/pistoleo.js','utf8');
const ctx=vm.createContext({normalizarClavePistoleo:v=>String(v).trim().toUpperCase()});
vm.runInContext(src.slice(src.indexOf('function prepararVistaCiclica92_('),src.indexOf('function montarSelectorAlcance92_(')),ctx);
const maestro=[{codigo:'001',cantTeorica:3},{codigo:'002',cantTeorica:2},{codigo:'003',cantTeorica:9}];
test('ciclo selecciona PLU sin alterar maestro',()=>{const prev=JSON.stringify(maestro);const r=ctx.prepararVistaCiclica92_(maestro,'001;002');assert.equal(r.referencias,2);assert.equal(r.unidades,5);assert.equal(JSON.stringify(maestro),prev);});
test('ciclo rechaza PLU desconocido',()=>assert.throws(()=>ctx.prepararVistaCiclica92_(maestro,'004'),/no existe/));
test('ciclo rechaza duplicados y alcance vacío',()=>{assert.throws(()=>ctx.prepararVistaCiclica92_(maestro,'001 001'),/repetido/);assert.throws(()=>ctx.prepararVistaCiclica92_(maestro,''),/Ingrese/);});
test('alcance se filtra y persiste antes de abrir',()=>{const f=src.slice(src.indexOf('function subirYUnirMitadLike()'),src.indexOf('async function unirseASesionVivo()'));assert.match(f,/items=items.filter/);assert.match(f,/alcance92\?\{alcance92\}/);assert.ok(f.indexOf('prepararVistaCiclica92_')<f.indexOf("accion:'iniciar_sesion_vivo'"));});
