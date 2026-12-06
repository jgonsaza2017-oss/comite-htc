const test=require('node:test'),assert=require('node:assert/strict');
const {leerMaestro,leerCantidad}=require('../pestanas/regional/regional.js');
const api=require('../pestanas/regional/inventario-alcance.js');
test('CSV mantiene ceros iniciales',()=>assert.deepEqual(leerMaestro('codigo,cantSistema\n001,4'),[{codigo:'001',cantSistema:4}]));
test('CSV rechaza cantidades inválidas y encabezado',()=>{assert.throws(()=>leerMaestro('codigo,cantSistema\nA,-1'));assert.throws(()=>leerMaestro('PLU,cantidad\nA,2'));});
test('conteo vacío no equivale a cero',()=>{assert.equal(leerCantidad(''),null);assert.equal(leerCantidad('0'),0);assert.throws(()=>leerCantidad('2.5'));});
test('cíclico importado excluye otros PLU',()=>{const a=api.prepararAlcance('CICLICO',leerMaestro('codigo,cantSistema\n001,4\n002,2'),['001']);assert.equal(api.resumirAlcance(a,[{codigo:'001',cantFisica:0}]).resultados.length,1);});
