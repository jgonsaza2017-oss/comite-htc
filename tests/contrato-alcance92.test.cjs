const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('backend/Codigo.gs','utf8'),ctx=vm.createContext({});
vm.runInContext(src.slice(src.indexOf('function alcanceSesion92_('),src.indexOf('function comprimirSesionLigera_(')),ctx);
const ciclo=(codigos,items=codigos)=>({alcance92:{tipo:'CICLICO',codigos},items:items.map(codigo=>({codigo}))});
test('alcance canónico e independiente de orden',()=>{assert.equal(JSON.stringify(ctx.alcanceSesion92_(ciclo(['B','A']))),'{"tipo":"CICLICO","codigos":["A","B"]}');assert.doesNotThrow(()=>ctx.verificarAlcances92_([ciclo(['B','A']),ciclo(['A','B'])]));});
test('rechaza alcance incompleto, duplicado o ajeno',()=>{for(const s of [ciclo(['A','B'],['A']),ciclo(['A'],['B']),ciclo(['A','A']),ciclo([])])assert.throws(()=>ctx.alcanceSesion92_(s));});
test('total legado compatible; no mezclar ciclos',()=>{assert.doesNotThrow(()=>ctx.verificarAlcances92_([{}, {alcance92:{tipo:'TOTAL',codigos:[]}}]));assert.throws(()=>ctx.verificarAlcances92_([{},ciclo(['A'])]));assert.throws(()=>ctx.verificarAlcances92_([ciclo(['A']),ciclo(['B'])]));});
test('ciclo válido admite operaciones',()=>{assert.doesNotThrow(()=>ctx.exigirInventarioOperativo92_(ciclo(['A'])));assert.doesNotThrow(()=>ctx.exigirInventarioOperativo92_({}));});
