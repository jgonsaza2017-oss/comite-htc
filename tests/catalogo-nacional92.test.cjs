const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/../backend/Codigo.gs','utf8'),ctx);
const run=s=>vm.runInContext(s,ctx);
test('administrador: 35 sedes únicas, regional aún no operativo',()=>{assert.equal(run("(()=>{const z=catalogoEjecucion92_({role:'AUDITOR_1',status:'APROBADO',email:HTE_ADMIN_EMAIL}).zonas;return new Set(z.flatMap(x=>x.sedes)).size===35&&z[1].operativa===false})()"),true);});
test('auditor histórico conserva Bogotá y no gana regionales',()=>assert.equal(run("catalogoEjecucion92_({role:'AUDITOR_2',status:'APROBADO'}).zonas[0].sedes.length"),21));
test('asignación explícita no amplía acceso ni admite tiendas desconocidas',()=>assert.equal(run("JSON.stringify(catalogoEjecucion92_({role:'AUDITOR_2',status:'APROBADO',sedesEjecucion92:['ARMENIA 2','NO EXISTE']}).zonas)"),'[{"zona":"REGIONAL","sedes":["ARMENIA 2"],"operativa":false}]'));
test('catálogo niega comité y usuarios bloqueados; no abre escritura regional',()=>{assert.throws(()=>run("catalogoEjecucion92_({role:'CONSULTA',status:'APROBADO'})"));assert.throws(()=>run("catalogoEjecucion92_({role:'AUDITOR_2',status:'BLOQUEADO'})"));assert.throws(()=>run("hteAuthorized_({}, {role:'AUDITOR_2',status:'APROBADO'}, {accion:'preparar_apertura92',sucursal:'ARMENIA 2'})"));});
