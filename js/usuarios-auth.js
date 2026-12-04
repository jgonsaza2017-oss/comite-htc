/* Administrar solicitudes Google existentes, exclusivamente en AUTH. */
window.HTC=window.HTC||{};
HTC.Usuarios=(()=>{
 const roles=[['AUDITOR_2','Oscar · Auditor 2'],['ORLANDO','Orlando · Comité'],['ANDRES','Andrés · Comité'],['OSMEL','Gerencia · participación opcional'],['ANGELICA','Angélica · participación opcional']];
 const call=async body=>{const d=await (await HTC.GoogleAuth.request(body)).json();if(!d.ok)throw Error(d.error||'Operación rechazada');return d;};
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
 async function abrir(){
  if(!HTC.GoogleAuth.usuario()?.admin)return;
  document.getElementById('hteUsuariosDialog')?.remove();
  const dialog=node('dialog');dialog.id='hteUsuariosDialog';dialog.style.cssText='border:1px solid #cbd5e1;border-radius:16px;padding:24px;width:min(760px,94vw);max-height:85vh;overflow:auto';
  const cerrar=node('button','Cerrar','btn btn-outline-secondary btn-sm float-end');cerrar.onclick=()=>dialog.close();dialog.append(cerrar,node('h4','Administración de usuarios'),node('p','Cada persona debe iniciar sesión con Google una vez para generar su solicitud. Solo autoriza correos verificados por la empresa.','text-muted'));
  const status=node('p'),lista=node('div');dialog.append(status,lista);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove());dialog.showModal();
  async function cargar(){lista.replaceChildren();status.textContent='Consultando usuarios…';try{const d=await call({accion:'usuarios_listar'});status.textContent=d.usuarios.length+' cuentas registradas';for(const u of d.usuarios){const box=node('div','','border rounded p-2 mb-2');box.append(node('strong',u.email),node('p',`${u.role||'Sin perfil'} · ${u.status}`,'small mb-2'));lista.append(box);if(u.role==='AUDITOR_1')continue;
   const select=node('select','','form-select mb-2');for(const [v,t] of roles){const o=node('option',t);o.value=v;select.append(o);}select.value=u.role||'';select.disabled=!!u.role;
   const action=node('button',u.status==='APROBADO'?'Bloquear acceso':'Autorizar acceso','btn btn-outline-primary btn-sm');box.append(select,action);action.onclick=async()=>{if(!select.value)return alert('Selecciona un perfil');if(!confirm('¿Confirmar cambio de acceso para '+u.email+'?'))return;action.disabled=true;try{await call({accion:'usuarios_actualizar',sub:u.sub,role:select.value,status:u.status==='APROBADO'?'BLOQUEADO':'APROBADO',baseRole:u.role,baseStatus:u.status});await cargar();}catch(e){status.textContent=e.message;action.disabled=false;}};
  }}catch(e){status.textContent=e.message;}}
  await cargar();
 }
 return {abrir};
})();
