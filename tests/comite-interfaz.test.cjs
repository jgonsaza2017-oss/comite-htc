const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const code=fs.readFileSync(__dirname+'/../pestanas/comite/comite.js','utf8');
function fixture(){
 const els=Object.fromEntries(['selSucursalComite','selFamiliaComite','selCategoriaComite','selEstadoComite','txtBuscarComite','comiteFiltroResumen'].map(id=>[id,{value:'',replaceChildren(...opts){this.options=opts;}}]));
 const listaComite=[{fila:2,sucursal:'A',familia:'ACCESORIOS',categoria:'AUDIFONOS',codigo:'1',votos:{ORLANDO:'Descuento'}},{fila:3,sucursal:'A',familia:'ACCESORIOS',categoria:'CARGADORES',codigo:'2',votos:{ANDRES:'Traslado'}},{fila:4,sucursal:'B',familia:'LINEA BLANCA',categoria:'NEVERAS',codigo:'3',votos:{ANDRES:'Baja',ORLANDO:'Baja',OSMEL:'Baja',ANGELICA:'Baja'}}];
 const ctx=vm.createContext({listaComite,usuarioActivo:'ANDRES',window:{},document:{getElementById:id=>els[id]},Option:function(text,value){this.text=text;this.value=value;}});vm.runInContext(code,ctx);vm.runInContext('renderFichaComite=()=>{}',ctx);return {els,run:s=>vm.runInContext(s,ctx)};
}
test('comité: filtros combinados, categorías dependientes, votos existentes y escape HTML',()=>{
 const {els,run}=fixture();run('poblarSucursales(); poblarClasificacionComite(); aplicarFiltrosComite()');assert.equal(run('listaFiltrada.length'),2);
 els.selSucursalComite.value='A';run('cambiarClasificacionComite()');assert.equal(run('listaFiltrada.length'),2);assert.equal(els.selFamiliaComite.options.length,2);
 els.selFamiliaComite.value='ACCESORIOS';run('cambiarClasificacionComite()');assert.equal(els.selCategoriaComite.options.length,3);
 els.selCategoriaComite.value='AUDIFONOS';run('aplicarFiltrosComite(true)');assert.equal(run('listaFiltrada[0].codigo'),'1');
 els.selCategoriaComite.value='';els.selEstadoComite.value='PENDIENTES_MI_VOTO';run('aplicarFiltrosComite(true)');assert.equal(run('listaFiltrada.length'),1);assert.equal(run('listaFiltrada[0].codigo'),'1');
 els.selEstadoComite.value='COMPLETOS_2_2';run('poblarSucursales()');els.selSucursalComite.value='B';run('cambiarClasificacionComite()');assert.equal(els.selFamiliaComite.value,'');assert.equal(run('listaFiltrada.length'),1);assert.equal(run('votosRegistradosComite(listaFiltrada[0])'),2);
 assert.equal(run('escapeComite("<script>")'),'&lt;script&gt;');
});

test('notificaciones: votos personales, decisiones pendientes y acceso a sedes con votos completos',()=>{
 const {els,run}=fixture();
 assert.equal(run("resumenNotificaciones92(listaComite,'ANDRES').votos.length"),1);
 assert.equal(run("resumenNotificaciones92(listaComite,'ORLANDO').votos.length"),1);
 assert.equal(run("resumenNotificaciones92(listaComite,'SUPERVISION').votos.length"),0);
 assert.equal(run("resumenNotificaciones92(listaComite,'ANDRES').definitivas.length"),1);
 els.selEstadoComite.value='DEFINITIVAS_PENDIENTES';run('poblarSucursales(); aplicarFiltrosComite(true)');assert.equal(run('listaFiltrada[0].codigo'),'3');
 run("listaComite[2].consenso='APROBADO DEFINITIVO: Baja'; aplicarFiltrosComite(true)");assert.equal(run('listaFiltrada.length'),0);
 assert.equal(run("resumenNotificaciones92(listaComite,'ANDRES').definitivas.length"),0);
 els.selEstadoComite.value='DEFINITIVAS_REGISTRADAS';run('poblarSucursales(); aplicarFiltrosComite(true)');assert.equal(run('listaFiltrada[0].codigo'),'3');
});
