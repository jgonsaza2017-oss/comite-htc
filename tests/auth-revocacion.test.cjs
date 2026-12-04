const {test}=require('node:test');const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
test('backend niega datos a identidad bloqueada y conserva estado en auth_info',()=>{
 const c=vm.createContext({console,ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({s,setMimeType(){return this}})}});
 vm.runInContext(fs.readFileSync(__dirname+'/../backend/Codigo.gs','utf8'),c);
 vm.runInContext(`hteTestSS_=()=>({});hteIdentity_=()=>({sub:'123'});hteUser_=()=>({role:'CONSULTA',status:'BLOQUEADO'});`,c);
 for(const accion of ['leer_datos','precios_leer','votar','decision_definitiva']){c.e={postData:{contents:JSON.stringify({accion})}};const d=JSON.parse(vm.runInContext('doPost(e).s',c));assert.equal(d.code,'AUTH_BLOCKED');assert.equal(d.ok,false);assert.equal(d.comite,undefined);}
 c.e={postData:{contents:'{"accion":"auth_info"}'}};assert.equal(JSON.parse(vm.runInContext('doPost(e).s',c)).user.status,'BLOQUEADO');
});
test('cliente revoca sesión activa, oculta datos y recarga solo por rechazo explícito',async()=>{
 let callback,reloads=0,notice,hidden=false,reply={ok:true,user:{role:'CONSULTA',status:'APROBADO',email:'test@example.invalid'}};const c=vm.createContext({console,API_URL:'https://script.google.com/macros/s/test/exec',document:{getElementById:id=>({classList:{toggle(){},add(){if(id==='appPrincipal')hidden=true;},remove(){}},querySelectorAll:()=>[]}),querySelectorAll:()=>[]},google:{accounts:{id:{initialize:o=>callback=o.callback,renderButton(){}}}},location:{reload(){reloads++;}},sessionStorage:{setItem:(k,v)=>notice=v,getItem:()=>null,removeItem(){}},fetch:async()=>({ok:true,clone:()=>({json:async()=>reply}),json:async()=>reply}),addEventListener(){}});c.window=c;
 vm.runInContext(fs.readFileSync(__dirname+'/../js/auth-google.js','utf8'),c);c.HTC.GoogleAuth.inicializar();await callback({credential:'test'});assert.equal(c.HTC.GoogleAuth.approved(),true);
 reply={ok:false,error:'Error operativo'};await c.HTC.GoogleAuth.request({accion:'leer_datos'});assert.equal(reloads,0);
 reply={ok:false,code:'AUTH_BLOCKED',error:'Bloqueado'};await assert.rejects(c.HTC.GoogleAuth.request({accion:'leer_datos'}),/Bloqueado/);assert.equal(c.HTC.GoogleAuth.approved(),false);assert.equal(reloads,1);assert.equal(hidden,true);assert.equal(notice,'AUTH_BLOCKED');
});
