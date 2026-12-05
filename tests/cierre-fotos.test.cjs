const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const backend=fs.readFileSync(__dirname+'/../backend/Codigo.gs','utf8');
function fixture(){
 const id='ABCDEFGHIJKLMNOPQRST',folderId='17wfppk_zKqD6yPTAJfRAQzIwnBCwIjA-',url='https://lh3.googleusercontent.com/d/'+id+'=w1000';
 const ss={getId:()=> 'test',getName:()=> 'HTE_AUTH_DATOS_FICTICIOS'};
 const f={getParents:()=>{let once=true;return {hasNext:()=>once,next:()=>{once=false;return {getId:()=>folderId};}}},getName:()=> 'ATALAYAS_2_101092_F1_123.jpg',isTrashed:()=>false,getMimeType:()=> 'image/jpeg',getSize:()=>100,getSharingAccess:()=> 'PRIVATE'};
 const folder={getName:()=> 'HTE_AUTH_FOTOS_PRUEBAS',getSharingAccess:()=> 'PRIVATE'};
 const item={codigo:'101092',foto1:url};const d={respaldoCompleto92:{items:[{...item}]},lotesComite:[{...item}]},vivo={items:[{...item}]};
 const ctx=vm.createContext({ss,d,vivo,SpreadsheetApp:{getActiveSpreadsheet:()=>ss},PropertiesService:{getScriptProperties:()=>({getProperty:k=>k==='HTE_TEST_SPREADSHEET_ID'?'test':folderId})},DriveApp:{Access:{PRIVATE:'PRIVATE'},getFolderById:()=>folder,getFileById:()=>f}});vm.runInContext(backend,ctx);
 return {f,folder,d,vivo,run:()=>vm.runInContext('validarFotosCierre92_(ss,d,"ATALAYAS 2",vivo)',ctx)};
}
test('cierre acepta evidencia vinculada y privada sin escribir en Drive',()=>assert.doesNotThrow(fixture().run));
test('cierre rechaza enlace no vinculado y foto base64',()=>{const x=fixture();x.d.lotesComite[0].foto1='data:image/jpeg;base64,AAAA';assert.throws(x.run,/CIERRE_FOTO_NO_VERIFICADA/);x.d.lotesComite[0].foto1=x.vivo.items[0].foto1;x.vivo.items[0].foto1='';assert.throws(x.run,/CIERRE_FOTO_NO_VERIFICADA/);});
test('cierre rechaza evidencia de otra sede o carpeta y archivos públicos',()=>{let x=fixture();x.f.getName=()=> 'YOMASA_101092_F1_123.jpg';assert.throws(x.run,/CIERRE_FOTO_NO_VERIFICADA/);x=fixture();x.f.getParents=()=>({hasNext:()=>false});assert.throws(x.run,/CIERRE_FOTO_NO_VERIFICADA/);x=fixture();x.f.getSharingAccess=()=> 'ANYONE';assert.throws(x.run,/CIERRE_FOTO_NO_VERIFICADA/);});
test('validación de fotos ocurre antes del registro de intención y cierre no sube imágenes',()=>{const p=backend.slice(backend.indexOf('function prepararCierreSeguro92_'),backend.indexOf('function verificarArchivoCierre92_'));assert.ok(p.indexOf('validarFotosCierre92_(ss,data,sucursal,vivo)')<p.indexOf("'PENDIENTE',new Date()"));const q=backend.slice(backend.indexOf('function guardarCierrePistoleo_'),backend.indexOf('function eventoExiste92_'));assert.doesNotMatch(q,/subirBase64ADrive_/);});
