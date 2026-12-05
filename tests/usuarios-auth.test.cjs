const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const ctx=vm.createContext({console,LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},SpreadsheetApp:{flush(){}}});
vm.runInContext(fs.readFileSync(__dirname+'/../backend/Codigo.gs','utf8'),ctx);
const run=s=>vm.runInContext(s,ctx);
const admin=run('HTE_ADMIN_EMAIL');ctx.admin=admin;
const rows=[['111',admin,'AUDITOR_1','APROBADO',''],['222','test@example.com','','PENDIENTE',''],['333','other@example.com','ANDRES','BLOQUEADO','']];
const sheet={getLastRow:()=>rows.length+1,getRange:(r,c,n,m)=>({getValue:()=>rows[r-2][c-1],getDisplayValues:()=>rows.slice(r-2,r-2+n).map(x=>x.slice(c-1,c-1+m)),setValues:v=>{rows[r-2].splice(c-1,m,...v[0]);}})};
const log={appendRow(){}};ctx.ss={getSheetByName:n=>n==='USUARIOS_AUTH'?sheet:log};
ctx.d={accion:'usuarios_actualizar',sub:'222',role:'ORLANDO',status:'APROBADO',baseRole:'',baseStatus:'PENDIENTE'};ctx.u={role:'ORLANDO',status:'APROBADO',email:'test@example.com'};
assert.throws(()=>run('hteAuthorized_(ss,u,d)'));ctx.u={role:'AUDITOR_1',status:'APROBADO',email:admin};run('hteAuthorized_(ss,u,d)');
assert.equal(run('usuariosActualizar92_(ss,d,admin)').ok,true);assert.equal(rows[1][2],'ORLANDO');assert.equal(run('usuariosActualizar92_(ss,d,admin)').ok,false);
ctx.d={...ctx.d,baseRole:'ORLANDO',baseStatus:'APROBADO',status:'BLOQUEADO'};assert.equal(run('usuariosActualizar92_(ss,d,admin)').ok,true);
ctx.d={...ctx.d,baseStatus:'BLOQUEADO',status:'APROBADO'};assert.equal(run('usuariosActualizar92_(ss,d,admin)').ok,true);
ctx.d={...ctx.d,role:'ANDRES',baseStatus:'APROBADO'};assert.equal(run('usuariosActualizar92_(ss,d,admin)').ok,false);
ctx.d={...ctx.d,sub:'111',role:'OSMEL',baseRole:'AUDITOR_1'};assert.equal(run('usuariosActualizar92_(ss,d,admin)').ok,false);
console.log('PASS administración exclusiva, aprobación, bloqueo, reactivación, conflictos e identidad principal protegida');
// Dos participantes de consulta distintos, sin ocupar perfiles históricos.
rows.push(['444','consulta1@example.invalid','','PENDIENTE',''],['555','consulta2@example.invalid','','PENDIENTE','']);
const baseConfig=JSON.stringify({nombre:'',voto:false,definitiva:false});
for(const sub of ['444','555']){
 ctx.d={sub,role:'CONSULTA',status:'APROBADO',baseRole:'',baseStatus:'PENDIENTE',nombre:'Participante '+sub,voto:true,definitiva:sub==='444',baseConfig};
 assert.equal(run('usuariosActualizar92_(ss,d,admin)').ok,true);
 ctx.identity={sub,email:'consulta@example.invalid'};const u=run('hteUser_(ss,identity,false)');assert.equal(u.status,'APROBADO');assert.equal(u.voto,false);assert.equal(u.definitiva,sub==='444');ctx.u=u;
 for(const accion of ['votar','usuarios_listar','sync_disparo_vivo','guardar_auditoria_pistoleo','precios_publicar']){ctx.d={accion,evaluador:'ANDRES',decision:'Baja',sucursal:'YOMASA'};assert.throws(()=>run('hteAuthorized_(ss,u,d)'));}
 ctx.d={accion:'decision_definitiva'};if(sub==='444')run('hteAuthorized_(ss,u,d)');else assert.throws(()=>run('hteAuthorized_(ss,u,d)'));
 ctx.d={accion:'leer_datos',sucursal:'YOMASA'};assert.throws(()=>run('hteAuthorized_(ss,u,d)'));
}
ctx.d={sub:'444',role:'CONSULTA',status:'APROBADO',baseRole:'CONSULTA',baseStatus:'APROBADO',nombre:'Otro',voto:false,definitiva:false,baseConfig};assert.equal(run('usuariosActualizar92_(ss,d,admin)').ok,false);
assert.equal(run('configUsuario92_("ORLANDO",\'{"voto":false}\').voto'),true);
assert.equal(run('configUsuario92_("ANGELICA",\'{"voto":false}\').voto'),false);
console.log('PASS múltiples consultas, permisos independientes, denegación operativa, conflictos de configuración y votos obligatorios protegidos');
rows.push(['666','reject@example.invalid','','PENDIENTE','']);ctx.d={sub:'666',role:'',status:'BLOQUEADO',baseRole:'',baseStatus:'PENDIENTE',nombre:'',voto:false,definitiva:false,baseConfig};assert.equal(run('usuariosActualizar92_(ss,d,admin)').ok,true);assert.equal(rows.find(r=>r[0]==='666')[2],'');assert.equal(rows.find(r=>r[0]==='666')[3],'BLOQUEADO');
