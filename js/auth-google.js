/* V92 AUTH — prueba aislada. No guardar tokens en disco. */
window.HTC=window.HTC||{};
HTC.GoogleAuth=(()=>{
  const CLIENT_ID='162399622305-s6bhse7rpaosg45bto00278v58o4n5rh.apps.googleusercontent.com';
  let token=null,user=null,expires=0,renewing=false,prompted=false,epoch=0;
  function expiry(t){try{return Number(JSON.parse(atob(t.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).exp)*1000||0;}catch(e){return 0;}}
  function renewalNotice(message){for(const id of ["renovacionInicio","renovacionApp"]){el(id)?.classList.remove("d-none");}for(const id of ["textoRenovacionInicio","textoRenovacionApp"]){if(el(id))el(id).textContent=message;}}
  function clearRenewal(){prompted=false;for(const id of ["renovacionInicio","renovacionApp"])el(id)?.classList.add("d-none");}
  function tick(){if(!approved()||!expires||Date.now()<expires-120000)return;renewalNotice("Renueva tu sesión con la misma cuenta de Google. El conteo local se conserva.");if(!prompted&&navigator.onLine){prompted=true;try{window.google?.accounts?.id?.prompt();}catch(e){}}}
  function rawRequest(body,credential){return fetch(API_URL,{method:"POST",headers:{"Content-Type":"text/plain;charset=UTF-8"},body:JSON.stringify({...body,idToken:credential}),credentials:"omit",redirect:"follow",cache:"no-store",referrerPolicy:"no-referrer"});}
  const el=id=>document.getElementById(id);
  const status=t=>{if(el('estadoGoogleAuth'))el('estadoGoogleAuth').textContent=t;};
  const esOperario312=()=>['ADMINISTRADOR_TIENDA','VENDEDOR'].includes(user?.role);
  const approved=()=>!!(user?.status==='APROBADO'&&['AUDITOR_1','AUDITOR_2','OSMEL','ANGELICA','ORLANDO','ANDRES','CONSULTA','ADMINISTRADOR_TIENDA','VENDEDOR'].includes(user.role));
  function canUse(role){return approved()&&(user.role===role||(user.admin===true&&['AUDITOR_1','AUDITOR_2','SUPER_ADMIN'].includes(role)));}
  function mostrar(){
    el('accordionAccesoPrincipal')?.classList.toggle('d-none',!approved()||esOperario312());
    el('accordionAccesoPrincipal')?.classList.toggle('d-flex',approved()&&!esOperario312());
    el('btnSalirGoogleAuth')?.classList.toggle('d-none',!user);
    el('alertaRecuperacionLocal')?.classList.toggle('d-none',!approved()||esOperario312());
    HTC.Operario312?.mostrar(approved()&&esOperario312()?user:null);
    el('btnUsuariosAuth')?.classList.toggle('d-none',!approved()||user?.admin!==true);
    el('btnMaestroPrecios')?.classList.toggle('d-none',!approved()||user?.admin!==true);
    HTC.Usuarios?.refrescar();
    HTC.Salud?.visibilidad();
    if(!approved()||esOperario312())return;
    const aud=user.role.startsWith('AUDITOR_'), admin=user.admin===true;
    const consulta=el('btnConsultaComite');if(consulta){consulta.classList.toggle('d-none',user.role!=='CONSULTA');consulta.disabled=user.role!=='CONSULTA';}
    const sections=el('accordionAccesoPrincipal')?.querySelectorAll(':scope > .accordion-item');
    if(sections?.length===2){sections[0].classList.toggle('d-none',!aud);sections[1].classList.toggle('d-none',aud&&!admin);}
    for(const btn of document.querySelectorAll('#accordionAccesoPrincipal button[onclick*="seleccionarAuditorBase"],#accordionAccesoPrincipal button[onclick*="iniciarPerfil"]')){
      const role=btn.getAttribute('onclick').match(/'(AUDITOR_[12]|ANDRES|ORLANDO|OSMEL|ANGELICA|SUPER_ADMIN|CONSULTA)'/)?.[1];
      const allowed=canUse(role);btn.classList.toggle('d-none',!allowed);btn.disabled=!allowed;
      if(btn.parentElement.classList.contains('col-6'))btn.parentElement.classList.toggle('d-none',!allowed);
    }

  }
  function revocar(code){
    token=null;user=null;epoch++;if(typeof limpiarFotosComite92==='function')limpiarFotosComite92();
    el('appPrincipal')?.classList.add('d-none');
    el('pantallaIdentificacion')?.classList.remove('d-none');
    mostrar();
    try{sessionStorage.setItem('hte_auth92_notice',code);}catch(e){}
    location.reload();
  }
  async function request(body){
    if(!token)throw Error('Inicia sesión con Google');
    if(!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(API_URL))throw Error('Configura la URL AUTH de prueba');
    if(expires&&Date.now()>=expires){renewalNotice('Sesión vencida. Renueva con la misma cuenta; no se enviarán operaciones hasta confirmar.');throw Error('Renovación de sesión requerida');}
    const requestToken=token, requestEpoch=epoch;
    const response=await rawRequest(body,requestToken);
    if(!response.ok)throw Error('HTTP '+response.status);
    const result=await response.clone().json();
    if(epoch!==requestEpoch)throw Error('Sesion finalizada');
    if(result.code==='AUTH_BLOCKED'||result.code==='AUTH_PENDING'){
      revocar(result.code);throw Error(result.error||'Acceso revocado');
    }
    if(result.code==='AUTH_CREDENTIAL'){
      if(token===requestToken){expires=Date.now();renewalNotice('Google requiere renovar tu sesión. Usa la misma cuenta.');}
      throw Error('Renovación de sesión requerida');
    }
    return response;
  }
  async function recibirCredencial(r){
    if(!r?.credential)return status('No se recibió credencial.');
    if(renewing)return;
    if(user){
      if(!approved())return status('Cierra sesión antes de cambiar de cuenta.');
      const previous=user, currentEpoch=epoch;renewing=true;
      try{
        const response=await rawRequest({accion:'auth_renew'},r.credential);
        if(!response.ok)throw Error('HTTP '+response.status);
        const data=await response.json();
        if(epoch!==currentEpoch||user!==previous)return;
        if(!data.ok||!data.user)throw Error('No se confirmó la cuenta');
        if(String(data.user.sub)!==String(previous.sub)||!previous.sub){renewalNotice('Selecciona la misma cuenta de Google. No se cambió tu inventario.');return;}
        if(data.user.status!=='APROBADO'){revocar(data.user.status==='BLOQUEADO'?'AUTH_BLOCKED':'AUTH_PENDING');return;}
        if(data.user.role!==previous.role||data.user.admin!==previous.admin){renewalNotice('El perfil cambió. Guarda tu trabajo y vuelve a iniciar sesión.');return;}
        token=r.credential;expires=expiry(token);user=data.user;clearRenewal();mostrar();
        status(user.email+' · '+(user.admin?'AUDITOR_1 · Superadministrador':user.role));
        if(!esOperario312()&&window.HTC?.Storage)HTC.Storage.procesarCola();
      }catch(e){renewalNotice('No se pudo renovar. Tu sesión local se conserva; vuelve a intentar.');}
      finally{renewing=false;}
      return;
    }
    token=r.credential;expires=expiry(token);status('Verificando cuenta en servidor…');
    try{
      const data=await (await request({accion:'auth_info'})).json();
      if(!data.ok||!data.user)throw Error(data.error||'Sin confirmación');
      user=data.user;
      status(user.email+' · '+(approved()?(user.admin?'AUDITOR_1 · Superadministrador':user.role):user.status==='BLOQUEADO'?'Acceso bloqueado por el administrador.':'Solicitud pendiente: informa al administrador.'));
      mostrar();
      if(approved()&&!esOperario312()){
        if(typeof cargarDatos==='function')await cargarDatos();
        if(user.role.startsWith('AUDITOR_'))await HTC.Auth.verificarRespaldosRecuperables();
      }
    }catch(e){token=null;user=null;mostrar();status('No se pudo validar: '+e.message);}
  }
  function inicializar(){
    mostrar();
    try{const notice=sessionStorage.getItem('hte_auth92_notice');sessionStorage.removeItem('hte_auth92_notice');if(notice)status(notice==='AUTH_BLOCKED'?'Acceso bloqueado por el administrador.':'Acceso pendiente de autorizacion.');}catch(e){}
    if(!window.google?.accounts?.id)return status('No se cargó Google. Recarga.');
    google.accounts.id.initialize({client_id:CLIENT_ID,callback:recibirCredencial,auto_select:false,ux_mode:'popup'});
    for(const id of ['googleLoginButton','googleRenewInicio','googleRenewApp'])if(el(id))google.accounts.id.renderButton(el(id),{theme:'outline',size:'large',text:'continue_with',locale:'es'});
    if(typeof setInterval==='function')setInterval(()=>{tick();if(!document.hidden)HTC.Usuarios?.refrescar();},30000);
    window.addEventListener('online',tick);
  }
  async function cerrarSesion(){if(approved()&&window.HTC?.Storage){try{if((await HTC.Storage.pendientes()).length&&!confirm('Hay envíos pendientes en este dispositivo. Se conservarán localmente. ¿Salir?'))return;}catch(e){if(!confirm('No se pudo verificar el respaldo local. ¿Salir?'))return;}}token=null;user=null;epoch++;if(typeof limpiarFotosComite92==='function')limpiarFotosComite92();window.google?.accounts?.id?.disableAutoSelect();location.reload();}
  return {inicializar,request,approved,canUse,identidadEvidencias:()=>approved()&&expires>Date.now()?JSON.stringify([user.sub,user.role,epoch]):null,puedeDefinitiva:()=>approved()&&(user.admin===true||(user.role==='CONSULTA'&&user.definitiva===true)),usuario:()=>user?{...user}:null,cerrarSesion};
})();
// Separar preferencias y borradores de cada cuenta, sin borrar ni migrar V91/V92 previas.
HTC.Local={
  key(k){const u=HTC.GoogleAuth.usuario();return u&&HTC.GoogleAuth.approved()?'hte_auth92_'+u.sub+(u.admin&&HTC.Auth?.getUsuarioActual()?.carril==='AUDITOR_2'?'_apoyo2':'')+'_'+k:null;},
  getItem(k){const key=this.key(k);return key?localStorage.getItem(key):null;},
  setItem(k,v){const key=this.key(k);if(key)localStorage.setItem(key,v);},
  removeItem(k){const key=this.key(k);if(key)localStorage.removeItem(key);}
};
async function apiFetch(url,opts={}){
  if(!HTC.GoogleAuth.approved())throw Error('Usuario no autorizado');
  const u=new URL(url);
  if(u.origin+u.pathname!==API_URL)throw Error('Endpoint inesperado');
  const body=opts.method==='POST'?JSON.parse(opts.body):{accion:'leer_datos',sucursal:u.searchParams.get('sucursal')||''};
  return HTC.GoogleAuth.request(body);
}
window.addEventListener('load',()=>HTC.GoogleAuth.inicializar());
