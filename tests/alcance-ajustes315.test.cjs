const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('pestanas/pistoleo/pistoleo.html','utf8'),src=fs.readFileSync('pestanas/pistoleo/pistoleo.js','utf8');
const fn=src.slice(src.indexOf('function montarSelectorAlcance92_()'),src.indexOf('function subirYUnirMitadLike()'));
test('ajustes accesibles antes de tener inventario y alcance dentro del panel lateral',()=>{
 const carga=html.split('<!-- BLOQUE 2')[0], ajustes=html.slice(html.indexOf('<!-- BLOQUE 5'));
 assert.match(carga,/data-bs-toggle="offcanvas" data-bs-target="#offcanvasAjustesPistoleo"/);
 assert.doesNotMatch(carga,/alcanceAjustes92/);
 assert.match(ajustes,/id="offcanvasAjustesPistoleo"[\s\S]*id="alcanceAjustes92"/);
 assert.equal((html.match(/id="alcanceAjustes92"/g)||[]).length,1);
});
function fixture(){let panel,handler,created=0;const tipo={value:'TOTAL',addEventListener:(event,fn)=>{assert.equal(event,'change');handler=fn;}},ciclo={hidden:true};const destino={appendChild:p=>{panel=p;}};
 const c=vm.createContext({document:{getElementById:id=>id==='alcanceAjustes92'?destino:id==='tipoInventario92'&&panel?tipo:null,createElement:()=>{created++;return {querySelector:id=>id==='#tipoInventario92'?tipo:ciclo};}}});vm.runInContext(fn,c);return {c,tipo,ciclo,panel:()=>panel,created:()=>created,change:()=>handler()};}
test('selector se monta una sola vez en ajustes y conserva total como opcion inicial',()=>{const f=fixture();f.c.montarSelectorAlcance92_();f.c.montarSelectorAlcance92_();assert.equal(f.created(),1);assert.match(f.panel().innerHTML,/<option value="TOTAL">/);assert.match(f.panel().innerHTML,/id="plusCiclico92"/);assert.equal(f.ciclo.hidden,true);});
test('cambiar a ciclico muestra PLU y volver a total los oculta',()=>{const f=fixture();f.c.montarSelectorAlcance92_();f.tipo.value='CICLICO';f.change();assert.equal(f.ciclo.hidden,false);f.tipo.value='TOTAL';f.change();assert.equal(f.ciclo.hidden,true);});

test('un unico boton de ajustes visible desde la carga, con o sin inventario activo',()=>{
 const carga=html.split('<!-- BLOQUE 2')[0];
 assert.equal((html.match(/data-bs-target="#offcanvasAjustesPistoleo"/g)||[]).length,1);
 assert.match(carga,/data-bs-toggle="offcanvas" data-bs-target="#offcanvasAjustesPistoleo"/);
 assert.equal((html.match(/id="offcanvasAjustesPistoleo"/g)||[]).length,1);
 assert.match(html,/id="btnModoSoloObs"/);
});
