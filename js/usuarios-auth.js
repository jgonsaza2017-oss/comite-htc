/* Administrar solicitudes Google existentes, exclusivamente en AUTH. */
window.HTC=window.HTC||{};
HTC.Usuarios=(()=>{
 const roles=[['AUDITOR_2','Oscar · Auditor 2'],['ORLANDO','Orlando · Comité'],['ANDRES','Andrés · Comité'],['OSMEL','Gerencia · participación opcional'],['ANGELICA','Angélica · participación opcional'],['CONSULTA','Participante adicional · comité y consulta económica'],['ADMINISTRADOR_TIENDA','Administrador de tienda · solo pistoleo'],['VENDEDOR','Vendedor · solo pistoleo']];
 const call=async body=>{const d=await (await HTC.GoogleAuth.request(body)).json();if(!d.ok)throw Error(d.error||'Operación rechazada');return d;};
 let ocupado=false;
 // Sin asignación explícita se conserva el acceso histórico de Bogotá; nunca se amplía a Regional automáticamente.
 function sedesIniciales314(u){return Array.isArray(u.sedesEjecucion92)?[...u.sedesEjecucion92]:[...HTC.Auth.TIENDAS_BOGOTA];}
 async function refrescar(){
  const botones=['btnSolicitudesInicio92','btnSolicitudesApp92'].map(id=>document.getElementById(id)).filter(Boolean);
  const admin=HTC.GoogleAuth.approved()&&HTC.GoogleAuth.usuario()?.admin===true;
  botones.forEach(b=>b.classList.toggle('d-none',!admin));if(!admin||ocupado)return;
  ocupado=true;try{const d=await call({accion:'usuarios_pendientes'});if(!HTC.GoogleAuth.approved()||!HTC.GoogleAuth.usuario()?.admin)return;botones.forEach(b=>{b.querySelector('span').textContent=String(d.total);});}catch(e){botones.forEach(b=>{b.querySelector('span').textContent='?';});}finally{ocupado=false;}
 }
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
 async function abrir(){
  if(!HTC.GoogleAuth.usuario()?.admin)return;
  document.getElementById('hteUsuariosDialog')?.remove();
  const dialog=node('dialog');dialog.id='hteUsuariosDialog';dialog.style.cssText='border:1px solid #cbd5e1;border-radius:16px;padding:24px;width:min(760px,94vw);max-height:85vh;overflow:auto';
  const cerrar=node('button','Cerrar','btn btn-outline-secondary btn-sm float-end');cerrar.onclick=()=>dialog.close();dialog.append(cerrar,node('h4','Administración de usuarios'),node('p','Cada persona debe iniciar sesión con Google una vez para generar su solicitud. Solo autoriza correos verificados por la empresa.','text-muted'));
  const status=node('p'),lista=node('div');dialog.append(status,lista);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove());dialog.showModal();
  async function cargar(){lista.replaceChildren();status.textContent='Consultando usuarios…';try{const d=await call({accion:'usuarios_listar'});status.textContent=d.usuarios.filter(u=>u.status==='PENDIENTE').length+' solicitudes pendientes · '+d.usuarios.length+' cuentas registradas';for(const u of [...d.usuarios].sort((a,b)=>Number(b.status==='PENDIENTE')-Number(a.status==='PENDIENTE'))){const cuenta=node('details','','border rounded mb-2');cuenta.setAttribute('name','hte-usuarios-315e');
   const resumen=node('summary','','p-2');resumen.style.cssText='cursor:pointer;overflow-wrap:anywhere';
   const estadoVisual={APROBADO:['#166534','#dcfce7'],BLOQUEADO:['#991b1b','#fee2e2'],PENDIENTE:['#92400e','#fef3c7']}[u.status]||['#475569','#e2e8f0'];
   const marca=node('span',`${u.role||'Sin perfil'} · ${u.status||'Por verificar'}`,'d-block small ms-3 mt-1 rounded px-2 py-1 fw-semibold');
   marca.style.cssText=`color:${estadoVisual[0]};background:${estadoVisual[1]};width:fit-content;max-width:95%;`;
   resumen.append(node('strong',u.email),marca,node('span',u.nombre||(u.role==='AUDITOR_1'?'Auditor 1 · cuenta principal':'Nombre sin registrar'),'d-block small ms-3 mt-1 text-muted'));
   const box=node('div','','px-3 pb-3 pt-2 border-top');cuenta.append(resumen,box);lista.append(cuenta);
   if(u.role==='AUDITOR_1'){box.append(node('p','Cuenta principal protegida.','small text-muted mb-0'));continue;}
   const select=node('select','','form-select mb-2');const placeholder=node('option','Seleccionar perfil');placeholder.value='';select.append(placeholder);for(const [v,t] of roles){const o=node('option',t);o.value=v;select.append(o);}select.value=u.role||'';select.disabled=!!u.role;
   const nombre=node('input','','form-control mb-2');nombre.type='text';nombre.maxLength=120;nombre.placeholder='Nombre completo del participante';nombre.value=u.nombre||'';
   const campo=(texto)=>{const label=node('label','','d-block small mb-2');const check=node('input');check.type='checkbox';check.className='form-check-input me-2';label.append(check,document.createTextNode(texto));return {label,check};};
   const voto=campo('Permitir voto opcional (solo Gerencia o Angélica)'),def=campo('Permitir registrar decisión definitiva (consulta autorizada)');
   voto.check.checked=u.role?u.voto===true:true;def.check.checked=u.definitiva===true;
   const esOperario=()=>['ADMINISTRADOR_TIENDA','VENDEDOR'].includes(select.value);
   const asignacion=node('div','','border rounded p-2 mb-2');
   asignacion.append(node('label','Sucursal asignada','form-label small'));
   const sede=node('select','','form-select mb-2');const sinSede=node('option','Seleccionar sucursal');sinSede.value='';sede.append(sinSede);
   for(const s of [...HTC.Auth.TIENDAS_BOGOTA,...HTC.Auth.TIENDAS_REGIONALES]){const o=node('option',s);o.value=s;sede.append(o);}
   sede.value=u.asignacionOperario312?.sucursal||'';
   asignacion.append(sede,node('label','Carril del auditor al que apoya','form-label small'));
   const carril=node('select','','form-select');for(const [v,t] of [['','Seleccionar carril'],['AUDITOR 1','Auditor 1'],['AUDITOR 2','Auditor 2']]){const o=node('option',t);o.value=v;carril.append(o);}
   carril.value=u.asignacionOperario312?.carril||'';asignacion.append(carril);
   const asignacionAud=node('div','','border rounded p-2 mb-2');
   asignacionAud.append(node('label','Sedes autorizadas del auditor','form-label small'),node('p','Marca las sedes permitidas. Regional solo funciona si el simulacro está habilitado.','small text-muted mb-1'));
   const sedesAud=node('div','','row g-1');const iniciales=new Set(sedesIniciales314(u));const checks=[];
   for(const [zona,sedes] of [['Bogotá y Soacha',HTC.Auth.TIENDAS_BOGOTA],['Regional',HTC.Auth.TIENDAS_REGIONALES]]){
     sedesAud.append(node('strong',zona,'col-12 small mt-2'));
     for(const s of sedes){const l=node('label','','col-6 small');const c=node('input');c.type='checkbox';c.className='form-check-input me-1';c.value=s;c.checked=iniciales.has(s);checks.push(c);l.append(c,document.createTextNode(s));sedesAud.append(l);}
   }
   asignacionAud.append(sedesAud);
   const permiteVoto=()=>['OSMEL','ANGELICA'].includes(select.value), permiteDef=()=>select.value==='CONSULTA';
   const mostrarPermiso=(campo,visible)=>{campo.label.hidden=!visible;campo.label.className=(visible?'d-block':'d-none')+' small mb-2';campo.check.disabled=!visible;};
   const actualizar=()=>{asignacionAud.hidden=select.value!=='AUDITOR_2';mostrarPermiso(voto,permiteVoto());mostrarPermiso(def,permiteDef());nombre.required=select.value==='CONSULTA';asignacion.hidden=!esOperario();};select.onchange=actualizar;actualizar();
   const guardar=async (estado,rechazo=false)=>{if(!select.value&&!rechazo)return alert('Selecciona un perfil');if(!rechazo&&select.value==='CONSULTA'&&!nombre.value.trim())return alert('Escribe el nombre completo');if(!rechazo&&estado==='APROBADO'&&esOperario()&&(!sede.value||!carril.value))return alert('Asigna sucursal y carril');if(!confirm('¿Confirmar cambio de acceso para '+u.email+'?'))return;accion.disabled=true;if(config)config.disabled=true;try{await call({accion:'usuarios_actualizar',sub:u.sub,role:rechazo?'':select.value,status:estado,baseRole:u.role,baseStatus:u.status,nombre:nombre.value.trim(),voto:!rechazo&&permiteVoto()&&voto.check.checked,definitiva:!rechazo&&permiteDef()&&def.check.checked,baseConfig:JSON.stringify({nombre:u.nombre||'',voto:u.voto===true,definitiva:u.definitiva===true}),...(!rechazo&&estado==='APROBADO'&&select.value==='AUDITOR_2'?{sedesEjecucion92:checks.filter(c=>c.checked).map(c=>c.value),baseSedes92:JSON.stringify(u.sedesEjecucion92??null)}:{}),...(!rechazo&&esOperario()&&sede.value&&carril.value?{asignacionOperario312:{sucursal:sede.value,carril:carril.value},baseOperario312:JSON.stringify(u.asignacionOperario312??null)}:{})});await cargar();await refrescar();}catch(e){status.textContent=e.message;accion.disabled=false;if(config)config.disabled=false;}};
   const accion=node('button',u.status==='APROBADO'?'Bloquear acceso':'Autorizar acceso','btn btn-outline-primary btn-sm me-2');accion.onclick=()=>guardar(u.status==='APROBADO'?'BLOQUEADO':'APROBADO');const config=u.status==='APROBADO'?node('button','Guardar permisos','btn btn-outline-secondary btn-sm'):null;if(config)config.onclick=()=>guardar('APROBADO');box.append(select,nombre,asignacion,asignacionAud,voto.label,def.label,accion);if(config)box.append(config);if(u.status==='PENDIENTE'&&!u.role){const rechazar=node('button','Rechazar solicitud','btn btn-outline-danger btn-sm');rechazar.onclick=()=>guardar('BLOQUEADO',true);box.append(rechazar);}
  }}catch(e){status.textContent=e.message;}}
  await cargar();
 }
 return {abrir,refrescar,sedesIniciales314};
})();
