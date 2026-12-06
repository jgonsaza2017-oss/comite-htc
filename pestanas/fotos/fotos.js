// V92 AUTH - consulta y carga de evidencias pendientes con trazabilidad.
let loteFotosSeleccionado = null;
let filtroEstadoFotos = 'PENDIENTES';
let lotesFotosVivo92 = [];
let fotosCargando92 = false;
let fotosCargadas92 = false;
let errorFotos92 = '';
let vistaFoto92 = 0;
let guardandoPendiente92=false, streamPendiente92=null, numeroPendiente92=0, revisionCamara92=0;
const elFoto92 = id => document.getElementById(id);
function poblarSucursalesFotos() {
  const sel=elFoto92('selSucursalFotos'); if(!sel)return;
  const anterior=sel.value;
  const sedes=[...new Set(lotesFotosVivo92.map(x=>x.sucursal))].sort();
  sel.replaceChildren(new Option('Todas las sedes','TODAS'),...sedes.map(s=>new Option(s,s)));
  if(sedes.includes(anterior))sel.value=anterior;
}
async function actualizarListaFotos92(){
  if(guardandoPendiente92||fotosCargando92||!elFoto92('listaLotesFotos'))return;
  fotosCargando92=true;errorFotos92='';cerrarEditorFotosAuditoria();
  renderTablaFotos();
  try {
    const r=await (await apiFetch(API_URL,{method:'POST',body:JSON.stringify({accion:'listar_fotos_vivo'})})).json();
    if(!r.ok||!Array.isArray(r.lotes))throw Error('Consulta no confirmada');
    lotesFotosVivo92=r.lotes;fotosCargadas92=true;poblarSucursalesFotos();
  }catch(e){errorFotos92='No se pudo consultar la nube. Pulsa Actualizar lista.';lotesFotosVivo92=[];fotosCargadas92=true;poblarSucursalesFotos();}
  finally{fotosCargando92=false;renderTablaFotos();}
}
function cambiarFiltroEstadoFotos(v){filtroEstadoFotos=v;renderTablaFotos();}
function obtenerLotesFotosFiltrados(){
  const sede=elFoto92('selSucursalFotos')?.value||'TODAS',q=(elFoto92('txtBuscarFotos')?.value||'').trim().toLowerCase();
  return lotesFotosVivo92.filter(x=>(sede==='TODAS'||x.sucursal===sede)&&(filtroEstadoFotos==='TODOS'||(filtroEstadoFotos==='COMPLETOS' ? x.foto1&&x.foto2 : !(x.foto1&&x.foto2)))&&[x.codigo,x.descripcion,x.sucursal,x.seriales].join(' ').toLowerCase().includes(q));
}
function renderTablaFotos(){
  const cont=elFoto92('listaLotesFotos');if(!cont)return;
  if(!fotosCargadas92&&!fotosCargando92){void actualizarListaFotos92();return;}
  cont.replaceChildren();
  const sede=elFoto92('selSucursalFotos')?.value||'TODAS';
  const base=lotesFotosVivo92.filter(x=>sede==='TODAS'||x.sucursal===sede),completos=base.filter(x=>x.foto1&&x.foto2).length;
  const barra=document.createElement('div');barra.className='d-flex flex-wrap gap-1 p-2 bg-light border rounded-3';
  for(const [v,t] of [['PENDIENTES','Sin foto / Incompletos ('+(base.length-completos)+')'],['COMPLETOS','Completos ('+completos+')'],['TODOS','Todos ('+base.length+')']]){
    const b=document.createElement('button');b.type='button';b.className='btn btn-sm '+(v===filtroEstadoFotos?'btn-primary':'btn-outline-secondary');b.textContent=t;b.onclick=()=>cambiarFiltroEstadoFotos(v);barra.append(b);
  }
  cont.append(barra);
  const items=obtenerLotesFotosFiltrados();
  if(fotosCargando92||errorFotos92||!items.length){const t=document.createElement('div');t.className='text-center small py-3';t.textContent=fotosCargando92?'Consultando sesiones en la nube...':errorFotos92||'No hay lotes en este filtro.';cont.append(t);return;}
  items.forEach((x,n)=>{const b=document.createElement('button');b.type='button';b.className='btn btn-light border text-start';b.textContent=x.codigo+' · '+x.sucursal+' — '+x.descripcion+' | Antigüedad: '+x.dias+'d | Corte actual ≥'+x.minDias+'d'+(Number(x.dias)<Number(x.minDias)?' (evidencia conservada)':'')+' | '+(Number(x.foto1)+Number(x.foto2))+'/2 fotos';b.onclick=()=>seleccionarLoteFotos(n);cont.append(b);});
}
async function seleccionarLoteFotos(idx){
  const item=obtenerLotesFotosFiltrados()[idx];if(!item)return;
  if(guardandoPendiente92)return;cerrarCamaraPendiente92();
  loteFotosSeleccionado=item;const revision=++vistaFoto92;
  elFoto92('msgPendiente92').textContent='';
  for(const n of [1,2])elFoto92('contCargaFoto'+n).classList.toggle('d-none',Boolean(item['foto'+n])||Number(item.cantidad)<=0);
  elFoto92('panelEditorFotosAuditoria').classList.remove('d-none');
  elFoto92('tituloLoteFotos').textContent=item.codigo+' · '+item.sucursal+' — '+item.descripcion;
  elFoto92('detalleEstadoSerialesFoto').textContent='Antigüedad LIKE: '+item.dias+' días | Corte actual: ≥'+item.minDias+' días | Estado: '+(item.estado||'')+' | '+(item.observacion||'')+' | Seriales: '+(item.seriales||[]).join(', ');
  for(const n of [1,2]){const img=elFoto92('audImg'+n);img.removeAttribute('src');elFoto92('histFoto'+n).textContent=item['foto'+n]?'Consultando criterio histórico...':'';img.alt=item['foto'+n]?'Cargando evidencia...':'Foto pendiente';}
  await Promise.all([1,2].map(async n=>{if(!item['foto'+n])return;const img=elFoto92('audImg'+n);try{const r=await (await apiFetch(API_URL,{method:'POST',body:JSON.stringify({accion:'consultar_foto_vivo',sucursal:item.sucursal,auditoriaId92:item.auditoriaId92||'',codigo:item.codigo,numFoto:n})})).json();if(revision!==vistaFoto92)return;if(!r.ok||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(r.imagen||''))throw Error('No disponible');img.src=r.imagen;elFoto92('histFoto'+n).textContent=textoHistFoto92(r.trazabilidad);}catch(e){if(revision===vistaFoto92){img.alt='Evidencia vinculada; no se pudo visualizar';elFoto92('histFoto'+n).textContent='Criterio histórico no disponible';}}}));
}
function cerrarEditorFotosAuditoria(){cerrarCamaraPendiente92();vistaFoto92++;loteFotosSeleccionado=null;elFoto92('panelEditorFotosAuditoria')?.classList.add('d-none');for(const n of [1,2])elFoto92('audImg'+n)?.removeAttribute('src');}

function cerrarCamaraPendiente92(){revisionCamara92++;if(streamPendiente92)streamPendiente92.getTracks().forEach(t=>t.stop());streamPendiente92=null;elFoto92('camaraPendiente92')?.classList.add('d-none');const v=elFoto92('videoPendiente92');if(v)v.srcObject=null;}
async function abrirCamaraPendiente92(n){
 if(!loteFotosSeleccionado||guardandoPendiente92||loteFotosSeleccionado['foto'+n])return;
 cerrarCamaraPendiente92();const rev=revisionCamara92;numeroPendiente92=n;
 try{const st=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});if(rev!==revisionCamara92||!loteFotosSeleccionado){st.getTracks().forEach(t=>t.stop());return;}streamPendiente92=st;elFoto92('videoPendiente92').srcObject=st;elFoto92('camaraPendiente92').classList.remove('d-none');}catch(e){if(rev===revisionCamara92)elFoto92('msgPendiente92').textContent='No se pudo abrir la cámara. Usa Subir / Celular.';}
}
function capturarPendiente92(){const v=elFoto92('videoPendiente92');if(!v?.videoWidth||!streamPendiente92||!loteFotosSeleccionado)return;let b;try{b=prepararJPEG92(v,v.videoWidth,v.videoHeight);}catch(e){elFoto92('msgPendiente92').textContent='No se pudo preparar la imagen.';return;}const n=numeroPendiente92;cerrarCamaraPendiente92();void guardarPendiente92(n,b,loteFotosSeleccionado);}
async function cargarPendiente92(n,input){const file=input.files[0], item=loteFotosSeleccionado;input.value='';if(!file||!item||guardandoPendiente92)return;cerrarCamaraPendiente92();try{const b=await comprimirImagenRapida(file);if(item===loteFotosSeleccionado)await guardarPendiente92(n,b,item);}catch(e){elFoto92('msgPendiente92').textContent='No se pudo preparar la imagen.';}}
// Un reintento de transporte conserva la misma captura y el contexto de cuenta.
async function enviarCapturaPendiente92_(body,vigente){
 const capturaId92=HTC.Storage.id(),sub=HTC.GoogleAuth.usuario()?.sub;
 for(let intento=0;intento<2;intento++){
  if(!vigente()||!navigator.onLine||!HTC.GoogleAuth.approved()||!sub||HTC.GoogleAuth.usuario()?.sub!==sub)throw Error('Captura no confirmada');
  try{const res=await apiFetch(API_URL,{method:'POST',body:JSON.stringify({...body,capturaId92})});if(!res.ok)throw Error('HTTP '+res.status);return await res.json();}
  catch(e){if(intento===1)throw e;}
 }
}
async function guardarPendiente92(n,b,item){
 if(guardandoPendiente92||item!==loteFotosSeleccionado||item['foto'+n])return;
 if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(b||'')){elFoto92('msgPendiente92').textContent='Imagen JPEG inválida.';return;}
 guardandoPendiente92=true;const msg=elFoto92('msgPendiente92');msg.textContent='Guardando evidencia en la nube...';let ok=false;
 try{const r=await enviarCapturaPendiente92_({accion:'completar_foto_vivo',sucursal:item.sucursal,auditoriaId92:item.auditoriaId92||'',codigo:item.codigo,numFoto:n,base64Data:b},()=>item===loteFotosSeleccionado);if(!r.ok)throw Error('No confirmado');ok=true;item['foto'+n]=true;if(item===loteFotosSeleccionado){elFoto92('audImg'+n).src=b;elFoto92('histFoto'+n).textContent=textoHistFoto92(r.trazabilidad);elFoto92('contCargaFoto'+n).classList.add('d-none');}renderTablaFotos();msg.textContent='Foto '+n+' guardada y vinculada.';}catch(e){msg.textContent='No se confirmó el guardado. Actualiza la lista antes de reintentar.';}finally{guardandoPendiente92=false;}
}

function textoHistFoto92(t){return t ? `Corte al guardar: ≥${t.minDias} días · Antigüedad LIKE: ${t.dias} días` : "Criterio histórico no registrado";}
