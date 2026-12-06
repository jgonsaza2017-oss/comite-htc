/* Panel 09-C: lectura administrativa; alertas únicamente por acción explícita o disparador. */
window.HTC=window.HTC||{};
HTC.Salud=(()=>{
 const admin=()=>HTC.GoogleAuth?.approved()&&HTC.GoogleAuth.usuario()?.admin===true;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
 const numero=n=>typeof n==='number'&&Number.isFinite(n)?n.toLocaleString('es-CO',{maximumFractionDigits:1}):'No disponible';
 const bytes=n=>typeof n==='number'&&n>=0&&Number.isFinite(n)?numero(n/1048576)+' MiB':'No disponible';
 const nivel=p=>!Number.isFinite(p)?'NO DISPONIBLE':p>=95?'CRÍTICO':p>=85?'ALTO':p>=70?'PREVENTIVO':'NORMAL';
 function visibilidad(){for(const id of ['btnSaludInicio92','btnSaludApp92'])document.getElementById(id)?.classList.toggle('d-none',!admin());if(!admin())document.getElementById('hteSalud92')?.remove();}
 async function abrir(){
  if(!admin())return;document.getElementById('hteSalud92')?.remove();const d=el('dialog');d.id='hteSalud92';d.style.cssText='width:min(900px,94vw);max-height:90vh;overflow:auto;border:1px solid #cbd5e1;border-radius:16px;padding:20px';
  const cerrar=el('button','Cerrar','btn btn-outline-secondary btn-sm float-end');cerrar.onclick=()=>d.close();const estado=el('p','Sin medición','small text-muted'), grid=el('div',null,'row g-3'), actualizar=el('button','Actualizar indicadores','btn btn-primary btn-sm me-2 mb-2'), alertar=el('button','Comprobar y enviar alertas','btn btn-outline-primary btn-sm mb-2');
  d.append(cerrar,el('h4','Panel de salud · V92'),el('p','Entorno de pruebas. Las métricas locales corresponden únicamente a este navegador y cuenta/carril.','small text-muted'),actualizar,alertar,estado,grid);document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();
  const tarjeta=(titulo,lineas,p)=>{const col=el('div',null,'col-12 col-md-6'),card=el('div',null,'border rounded p-3 h-100');card.append(el('h6',titulo));for(const l of lineas)card.append(el('div',l,'small'));if(Number.isFinite(p)){const color=p>=95?'danger':p>=85?'warning':p>=70?'warning':'success';card.append(el('strong',numero(p)+' % · '+nivel(p),'text-'+color));const bar=el('div',null,'progress mt-2');const fill=el('div',null,'progress-bar bg-'+color);fill.style.width=Math.min(100,Math.max(0,p))+'%';bar.append(fill);card.append(bar);}col.append(card);grid.append(col);};
  async function cargar(enviar=false){if(!admin()||actualizar.disabled)return;actualizar.disabled=alertar.disabled=true;estado.textContent='Midiendo…';grid.replaceChildren();const inicio=performance.now();try{let remoto=null,latencia=null;try{const res=await HTC.GoogleAuth.request({accion:enviar?'salud_alertar92':'salud_leer92'});remoto=await res.json();latencia=performance.now()-inicio;if(!remoto.ok)throw Error('Sin confirmación');}catch(e){remoto=null;}if(!admin()||!d.isConnected)return;
   const h=remoto?.hojas,dr=remoto?.drive,c=remoto?.correo,r=remoto?.registros;
   tarjeta('Google Sheets',h?.disponible?[numero(h.usado)+' / '+numero(h.limite)+' celdas asignadas',h.hojas.length+' hojas; incluye celdas vacías'] : ['No disponible'],h?.porcentaje);
   tarjeta('Google Drive',dr?.disponible?[bytes(dr.usado)+' / '+bytes(dr.limite),'Cuota de la cuenta ejecutora, no solo fotos; carpeta de prueba privada'] : ['No disponible'],dr?.porcentaje);
   const f=remoto?.fotos;tarjeta('Evidencias JPEG en carpeta de prueba',f?.disponible?[numero(f.archivos)+' archivos · '+bytes(f.bytes),f.completo?'Total de archivos JPEG directos de la carpeta':'Medición parcial: al menos estos archivos; revisados '+numero(f.revisados)]:['No disponible']);
   tarjeta('Correo electrónico',c?.disponible?[numero(c.restantes)+' destinatarios restantes hoy','Límite diario total no consultado'] : ['No disponible']);
   tarjeta('Servidor',remoto?['Respuesta autenticada · '+numero(latencia)+' ms', 'Incluye red y ejecución; no mide disponibilidad histórica']:['Sin respuesta confirmada']);
   tarjeta('Cierres y respaldos',r?.disponible?['Confirmados: '+r.cierresConfirmados,'Sin confirmar: '+r.cierresSinConfirmar,'Partes de respaldo: '+r.partesRespaldo,'Filas de sesiones remotas: '+r.filasSesiones+' (no equivale a activas)']:['No disponible']);
   let est=null;try{est=await navigator.storage?.estimate?.();}catch(e){}if(!admin()||!d.isConnected)return;tarjeta('Almacenamiento del navegador',est?[bytes(est.usage)+' / '+bytes(est.quota),'Estimación del origen completo; no es una garantía de espacio libre']:['No disponible'],est?.quota>0?100*est.usage/est.quota:null);
   let pendientes=null,sesiones=null;try{pendientes=await HTC.Storage.pendientes();sesiones=await HTC.Storage.listarSesionesLocales(true);}catch(e){}if(!admin()||!d.isConnected)return;tarjeta('Sincronización local',[navigator.onLine?'Navegador en línea':'Navegador sin red','Eventos pendientes: '+(pendientes?pendientes.length:'No disponible'),'Respaldos locales visibles: '+(sesiones?sesiones.length:'No disponible'),'No representa los demás dispositivos']);
   tarjeta('Integridad y errores',['Validación global de seriales: no medida','Historial global de errores: no disponible','Revisar cierres sin confirmar antes de intervenir']);
   estado.textContent=(remoto?'Servidor: '+new Date(remoto.fecha).toLocaleString('es-CO'):'Medición remota no disponible')+(enviar?' · Alertas: '+(remoto?.aviso?.motivo||'NO CONFIRMADO'):'');
  }finally{actualizar.disabled=alertar.disabled=false;}}
  actualizar.onclick=()=>cargar();alertar.onclick=()=>cargar(true);await cargar();
 }
 return {abrir,visibilidad,nivel};
})();
