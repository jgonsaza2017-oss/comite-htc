const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const read=p=>fs.readFileSync(__dirname+'/../'+p,'utf8');
test('tabla: PLU exacto, IVA pendiente, duplicados, fecha Colombia',()=>{
 const c=vm.createContext({window:{},HTC:{}});vm.runInContext(read('js/maestro-precios.js'),c);const p=c.HTC.Precios;
 const a=p.parse([{PLU:'001', 'Precio venta':12101,IVA:'19%'},{PLU:'002','Precio venta':20000,IVA:''},{PLU:'003','Precio venta':30,IVA:'NO'}]);assert.equal(a.errors.length,0);assert.equal(a.rows[0].plu,'001');assert.equal(a.rows[0].iva,'IVA19');assert.equal(a.rows[1].iva,'PENDIENTE');assert.equal(a.rows[2].iva,'SINIVA');assert.equal(p.parse([{PLU:1,Precio:10},{PLU:1,Precio:20}]).errors.length,1);assert.equal(p.parse([{PLU:'A',Precio:0}]).errors.length,2);assert.equal(p.fecha(new Date('2026-12-04T02:00:00Z')),'2026-12-03');
});
test('servidor: autorización, versiones y conflictos sin modificar historial',()=>{
 class Sh{constructor(){this.rows=[]}getLastRow(){return this.rows.length}getMaxRows(){return 1000}appendRow(r){this.rows.push(r)}getRange(r,c,n=1,m=1){const sh=this;return {setNumberFormat(){return this},getValues(){return Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>sh.rows[r+i-1]?.[c+j-1]??''))},setValues(a){a.forEach((row,i)=>row.forEach((x,j)=>{sh.rows[r+i-1]??=[];sh.rows[r+i-1][c+j-1]=x}));return this}}}}
 const sheets=new Map(),ss={getSheetByName:n=>sheets.get(n),insertSheet:n=>{const sh=new Sh();sheets.set(n,sh);return sh}};let id=0;
 const c=vm.createContext({ss,LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},SpreadsheetApp:{flush(){}},Utilities:{getUuid:()=>String(++id),formatDate:()=> '2026-12-03'}});vm.runInContext(read('backend/Codigo.gs'),c);const run=s=>vm.runInContext(s,c);assert.equal(run('preciosLeer92_(ss).rows.length'),0);assert.throws(()=>run("hteAuthorized_(ss,{status:'APROBADO',role:'ANDRES',email:'x'},{accion:'precios_publicar'})"));assert.doesNotThrow(()=>run("hteAuthorized_(ss,{status:'APROBADO',role:'ANDRES',email:'x'},{accion:'precios_leer'})"));
 const publish=(base,price)=>{c.d={base,rows:[{plu:'001',precio:price,iva:'PENDIENTE'}]};return run("preciosPublicar92_(ss,d,'admin')")};assert.equal(publish('',100).version.id,'1');assert.equal(publish('1',200).version.id,'2');assert.throws(()=>publish('1',300));assert.equal(run('preciosLeer92_(ss).rows[0].precio'),200);assert.equal(run('preciosHistorial92_(ss).length'),2);assert.equal(sheets.get('PRECIOS_1').rows[1][1],100);assert.throws(()=>publish('2',0));assert.equal(run('preciosHistorial92_(ss).length'),2);
});
test('cruce LIKE exacto, precios pendientes y reporte con snapshot',async()=>{
 const c=vm.createContext({window:{},HTC:{},TextEncoder});vm.runInContext(read('js/maestro-precios.js'),c);vm.runInContext(read('js/reporte-auditoria.js'),c);
 const p=c.HTC.Precios;let version='v1',precio=30000;
 c.HTC.GoogleAuth={request:async()=>({json:async()=>({ok:true,version:{id:version},rows:[{plu:'001',precio,iva:'IVA19'}]})})};
 await p.refresh();const items=[{codigo:'001',precioVenta:0,dias:120,cantTeorica:2,cantFisica:1,costoUnit:100},{codigo:'1',precioVenta:0},{codigo:'002',precioVenta:150}];assert.equal(p.aplicarInventario(items).matched,1);assert.equal(items[0].precioVenta,30000);assert.equal(items[1].fuentePrecio,'PENDIENTE');assert.equal(items[2].fuentePrecio,'LIKE');assert.equal(items[0].ivaMaestro,'IVA19');
 version='v2';precio=40000;await p.refresh();assert.equal(items[0].precioVenta,30000);assert.equal(items[0].versionPrecio,'v1');
 const a=c.HTC.ReporteAuditoria.build({items},110);assert.equal(a[2].rows[3][10].value,30000);assert.equal(a[2].rows[3][17],'v1');assert.equal(a[1].rows[3][18],'IVA19');assert.equal(a[1].rows[4][13].value,'Por definir');
});
test('servidor conserva precio de version historica y primer carril',()=>{
 const hist=[['v2','fecha',1,'actor','T2'],['v1','fecha',1,'actor','T1']].reverse();const data={PRECIOS_HISTORIAL_AUTH:hist,T1:[['001',30000,'IVA19']],T2:[['001',40000,'SINIVA']]};
 const ss={getSheetByName:k=>data[k]&&{getLastRow:()=>data[k].length+1,getRange:()=>({getValues:()=>data[k]})}};
 const c=vm.createContext({ss});vm.runInContext(read('backend/Codigo.gs'),c);const run=s=>vm.runInContext(s,c);
 c.s={items:[{codigo:'001',versionPrecio:'v1',precioVenta:1,precioLike:0}]};run('fijarPreciosImportacion92_(ss,s,null)');assert.equal(c.s.items[0].precioVenta,30000);c.first=c.s;
 c.s={items:[{codigo:'001',versionPrecio:'v2',precioVenta:40000}]};run('fijarPreciosImportacion92_(ss,s,first)');assert.equal(c.s.items[0].precioVenta,30000);assert.equal(c.s.items[0].versionPrecio,'v1');assert.equal(run('comprimirSesionLigera_(s).items[0].ivaMaestro'),'IVA19');assert.equal(run('unificarDosMitades_(null,comprimirSesionLigera_(s)).items[0].precioVenta'),30000);
});
