/* V92: apoyo de tienda. Sin decisiones ni copia local del inventario completo. */
window.HTC=window.HTC||{};
HTC.Operario312=(()=>{
  const el=id=>document.getElementById(id);
  let usuario=null,sesion=null,pendiente=null,ocupado=false,generacion=0,bloqueadoLocal=false;
  const aviso=t=>{el('op312Estado').textContent=t;};
  const clave=u=>'hte_operario312_pendiente_'+u.sub;
  const alcance=u=>JSON.stringify([u?.sub,u?.asignacionOperario312]);
  const estado=()=>{
    el('op312Form').classList.toggle('d-none',!sesion||!!pendiente||bloqueadoLocal);
    el('op312Registrar').disabled=ocupado||!sesion||!!pendiente||bloqueadoLocal;
    el('op312Actualizar').disabled=ocupado||bloqueadoLocal||!usuario?.asignacionOperario312;
    el('op312Reintentar').classList.toggle('d-none',!pendiente);
    el('op312Descartar').classList.toggle('d-none',!pendiente);
    el('op312Reintentar').disabled=ocupado||!pendiente||pendiente.sucursal!==usuario?.asignacionOperario312?.sucursal||pendiente.carril!==usuario?.asignacionOperario312?.carril;
    el('op312Descartar').disabled=ocupado;
  };
  function pintar(){
    const cont=el('op312Faltantes');cont.replaceChildren();
    const filtro=el('op312Filtro').value.trim().toUpperCase();
    const faltantes=(sesion?.items||[]).filter(i=>i.cantFisica<i.cantTeorica);
    const visibles=faltantes.filter(i=>!filtro||[i.codigo,i.descripcion,...i.serialesPendientes].some(s=>String(s||'').toUpperCase().includes(filtro)));
    const resumen=document.createElement('p');resumen.textContent=sesion?`${faltantes.length} referencias con faltantes físicos`:'Sin inventario cargado';cont.append(resumen);
    for(const i of visibles.slice(0,100)){
      const fila=document.createElement('div');fila.className='border-bottom py-2';
      const titulo=document.createElement('strong');titulo.textContent=`${i.codigo} · ${i.descripcion||''}`;fila.append(titulo);
      const cant=document.createElement('div');cant.textContent=`Físico ${i.cantFisica} / ${i.cantTeorica} · Faltan ${i.cantTeorica-i.cantFisica}`;fila.append(cant);
      if(i.serialesPendientes.length){const serial=document.createElement('div');serial.textContent='Seriales pendientes: '+i.serialesPendientes.join(', ');fila.append(serial);}
      cont.append(fila);
    }
    if(visibles.length>100){const p=document.createElement('p');p.textContent='Se muestran 100 referencias. Usa el buscador.';cont.append(p);}
    estado();
  }
  async function llamada(body){const r=await (await HTC.GoogleAuth.request(body)).json();if(!r.ok){const e=Error(r.error||'Operación no confirmada');e.code=r.code;throw e;}return r;}
  async function cargar(g){
    const sucursal=usuario.asignacionOperario312.sucursal;
    const r=await llamada({accion:'operario_leer312',sucursal});
    if(g!==generacion)return;
    sesion=r.sesion||null;pintar();
    aviso(pendiente?'Hay una lectura pendiente de confirmar. Reintenta antes de continuar.':sesion?'Inventario recuperado. Puedes pistolear.':'No hay auditoría abierta en tu carril. Solicita al auditor que la habilite.');
  }
  async function actualizar(){
    if(ocupado||bloqueadoLocal||!usuario?.asignacionOperario312)return;
    const g=generacion;ocupado=true;estado();
    try{await cargar(g);}catch(e){if(g===generacion){sesion=null;pintar();aviso(e.message);}}
    finally{if(g===generacion){ocupado=false;estado();}}
  }
  async function enviar(){
    if(ocupado||!pendiente||!usuario?.asignacionOperario312)return;
    const a=usuario.asignacionOperario312;
    if(pendiente.sucursal!==a.sucursal||pendiente.carril!==a.carril){aviso('La asignación cambió. Consulta al auditor antes de retirar esta lectura.');return;}
    const g=generacion,u=usuario;ocupado=true;estado();
    try{
      const {sucursal,auditoriaId92,eventId,lectura}=pendiente;
      await llamada({accion:'operario_pistolear312',sucursal,auditoriaId92,eventId,lectura});
      if(g!==generacion)return;
      localStorage.removeItem(clave(u));pendiente=null;el('op312Lectura').value='';
      // La lectura ya fue confirmada: un fallo de actualización nunca la reenvía.
      try{await cargar(g);if(g===generacion)aviso('Lectura confirmada.');}catch(e){if(g===generacion){sesion=null;pintar();aviso('Lectura confirmada. Actualiza el inventario antes de continuar.');}}
    }catch(e){if(g===generacion){if(e.code==='LECTURA_RECHAZADA_312'){try{localStorage.removeItem(clave(u));pendiente=null;el('op312Lectura').value='';aviso(e.message+' No se registró movimiento.');}catch(err){aviso('No se pudo retirar la solicitud local. Verifica con el auditor.');}}else aviso(e.message+' No repitas la lectura con otro ID; reintenta o verifica con el auditor.');}}
    finally{if(g===generacion){ocupado=false;estado();if(!pendiente&&sesion)el('op312Lectura').focus();}}
  }
  async function registrar(e){
    e.preventDefault();if(ocupado||bloqueadoLocal||pendiente||!sesion||!usuario)return;
    const lectura=el('op312Lectura').value.trim();if(!lectura)return;
    try{
      const p={sucursal:sesion.sucursal,carril:usuario.asignacionOperario312.carril,auditoriaId92:sesion.auditoriaId92,eventId:crypto.randomUUID(),lectura};
      localStorage.setItem(clave(usuario),JSON.stringify(p));pendiente=p;
    }catch(e){aviso('No se pudo guardar el identificador de la lectura. No se envió nada.');return;}
    await enviar();
  }
  function retirar(){
    if(ocupado||!pendiente||!usuario)return;
    if(!confirm('Retira esta solicitud solo después de que el auditor verifique si la lectura fue registrada. No se modificará ningún conteo. ¿Continuar?'))return;
    try{localStorage.removeItem(clave(usuario));pendiente=null;sesion=null;el('op312Lectura').value='';pintar();aviso('Solicitud local retirada. Recupera el inventario para continuar.');}catch(e){aviso('No se pudo retirar la solicitud.');}
  }
  function mostrar(u){
    const panel=el('operario312');if(!panel)return;
    panel.classList.toggle('d-none',!u);
    if(!u){generacion++;usuario=null;sesion=null;pendiente=null;ocupado=false;return;}
    if(usuario&&alcance(u)===alcance(usuario)){usuario=u;return;}
    generacion++;usuario=u;sesion=null;ocupado=false;pendiente=null;bloqueadoLocal=false;
    el('op312Asignacion').textContent=u.asignacionOperario312?`${u.asignacionOperario312.sucursal} · Apoyo ${u.asignacionOperario312.carril}`:'Sin sucursal y carril asignados';
    el('op312Lectura').value='';el('op312Filtro').value='';
    el('op312Form').onsubmit=registrar;el('op312Actualizar').onclick=actualizar;el('op312Reintentar').onclick=enviar;el('op312Descartar').onclick=retirar;el('op312Filtro').oninput=pintar;
    try{pendiente=JSON.parse(localStorage.getItem(clave(u))||'null');}catch(e){bloqueadoLocal=true;pintar();aviso('No se pudo comprobar la lectura pendiente. Consulta al auditor.');return;}
    pintar();aviso('Recupera el inventario antes de comenzar.');
    if(u.asignacionOperario312)actualizar();
  }
  return {mostrar};
})();
