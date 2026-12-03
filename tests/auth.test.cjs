const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
let claims={},status=200;
const ctx=vm.createContext({console,UrlFetchApp:{fetch:()=>({getResponseCode:()=>status,getContentText:()=>JSON.stringify(claims)})},ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({s,setMimeType(){return this}})}});
vm.runInContext(fs.readFileSync(__dirname+'/../backend/Codigo.gs','utf8'),ctx);
const run=s=>vm.runInContext(s,ctx);
claims={aud:run('HTE_OAUTH_CLIENT_ID'),iss:'https://accounts.google.com',exp:String(Date.now()/1000+100),email_verified:'true',sub:'123456',email:'x@gmail.com'};
ctx.token='x'.repeat(150);assert.equal(run('hteIdentity_(token)').sub,'123456');
for(const [k,v] of [['aud','wrong'],['iss','wrong'],['exp','0'],['email_verified','false']]){const old=claims[k];claims[k]=v;assert.throws(()=>run('hteIdentity_(token)'));claims[k]=old;}
status=400;assert.throws(()=>run('hteIdentity_(token)'));status=200;assert.throws(()=>run('hteIdentity_(null)'));
const u={role:'AUDITOR_1',status:'APROBADO'};ctx.u=u;ctx.d={accion:'sync_disparo_vivo',sucursal:'ALTAVISTA',auditor:'AUDITOR 1'};run('hteAuthorized_(null,u,d)');
ctx.d.auditor='AUDITOR 2';assert.throws(()=>run('hteAuthorized_(null,u,d)'));ctx.d.auditor='AUDITOR 1';ctx.d.sucursal='BELLO';assert.throws(()=>run('hteAuthorized_(null,u,d)'));
ctx.d={accion:'votar',evaluador:'ANDRES',decision:'Baja'};assert.throws(()=>run('hteAuthorized_(null,u,d)'));ctx.u={role:'ANDRES',status:'APROBADO'};run('hteAuthorized_(null,u,d)');ctx.d.evaluador='ORLANDO';assert.throws(()=>run('hteAuthorized_(null,u,d)'));ctx.u.status='PENDIENTE';assert.throws(()=>run('hteAuthorized_(null,u,d)'));
const get=JSON.parse(run('doGet({})').s);assert.equal(get.ok,false);assert.equal(get.comite,undefined);
assert.equal(JSON.parse(run('doPost({postData:{contents:"{}"}})').s).ok,false);
console.log('PASS claims simulados, rechazo sin autorización, carriles, sedes, votos y GET cerrado');

ctx.u={role:'AUDITOR_1',status:'APROBADO',email:run('HTE_ADMIN_EMAIL')};ctx.d={accion:'sync_disparo_vivo',sucursal:'ALTAVISTA',auditor:'AUDITOR 2'};run('hteAuthorized_(null,u,d)');
ctx.d={accion:'registrar_bitacora_pistoleo',registro:{sucursal:'ALTAVISTA',carril:'AUDITOR_2',auditor:'OSCAR'}};run('hteAuthorized_(null,u,d)');assert.equal(ctx.d.registro.auditor,'JOHAN (ADMIN)');
ctx.d={accion:'votar',evaluador:'ANDRES',decision:'Baja'};assert.throws(()=>run('hteAuthorized_(null,u,d)'));
ctx.u={role:'AUDITOR_2',status:'APROBADO',email:'oscar@example.com'};ctx.d={accion:'leer_datos',sucursal:'ALTAVISTA'};run('hteAuthorized_(null,u,d)');ctx.d={accion:'sync_disparo_vivo',sucursal:'ALTAVISTA',auditor:'AUDITOR 2'};run('hteAuthorized_(null,u,d)');ctx.d.auditor='AUDITOR 1';assert.throws(()=>run('hteAuthorized_(null,u,d)'));
console.log('PASS administrador ambos carriles, atribución, sin voto; Oscar recuperación de nube y carril propio');
