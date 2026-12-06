const test=require('node:test');
const assert=require('node:assert/strict');
const {prepararAlcance,resumirAlcance}=require('../pestanas/regional/inventario-alcance.js');
const maestro=[{codigo:'001',cantSistema:5},{codigo:'002',cantSistema:2}];
test('total y obsolescencia conservan maestro completo, sin modificar entrada',()=>{for(const tipo of ['TOTAL','OBSOLESCENCIA']) assert.deepEqual(prepararAlcance(tipo,maestro).codigos,['001','002']);assert.equal(maestro[0].codigo,'001');});
test('cíclico excluye PLU no seleccionados de las diferencias',()=>{const a=prepararAlcance('CICLICO',maestro,['002']);assert.deepEqual(resumirAlcance(a,[{codigo:'002',cantFisica:0}]),{tipo:'CICLICO',completo:true,resultados:[{codigo:'002',cantSistema:2,cantFisica:0,diferencia:-2}]});});
test('pendiente no significa faltante ni cero',()=>{const r=resumirAlcance(prepararAlcance('TOTAL',maestro),[]);assert.equal(r.completo,false);assert.equal(r.resultados[0].diferencia,null);});
test('rechaza selección inválida, duplicados, cantidades y conteos fuera del ciclo',()=>{for(const s of [[],['999'],['001','001']]) assert.throws(()=>prepararAlcance('CICLICO',maestro,s));assert.throws(()=>prepararAlcance('TOTAL',[...maestro,maestro[0]]));assert.throws(()=>prepararAlcance('TOTAL',[{codigo:'1',cantSistema:-1}]));assert.throws(()=>resumirAlcance(prepararAlcance('CICLICO',maestro,['001']),[{codigo:'002',cantFisica:1}]));});
