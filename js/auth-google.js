/* V92 AUTH — prueba aislada. No guardar tokens en disco. */
window.HTC=window.HTC||{};
HTC.GoogleAuth=(()=>{
  const CLIENT_ID='162399622305-s6bhse7rpaosg45bto00278v58o4n5rh.apps.googleusercontent.com';
  let token=null,user=null;
  const el=id=>document.getElementById(id);
  const status=t=>{if(el('estadoGoogleAuth'))el('estadoGoogleAuth').textContent=t;};
  const approved=()=>!!(user?.status==='APROBADO'&&['AUDITOR_1','AUDITOR_2','OSMEL','ANGELICA','ORLANDO','ANDRES','CONSULTA'].includes(user.role));
  function canUse(role){return approved()&&(user.role===role||(user.admin===true&&['AUDITOR_1','AUDITOR_2','SUPER_ADMIN'].includes(role)));}
  function mostrar(){
    el('accordionAccesoPrincipal')?.classList.toggle('d-none',!approved());
    el('accordionAccesoPrincipal')?.classList.toggle('d-flex',approved());
    el('btnSalirGoogleAuth')?.classList.toggle('d-none',!user);
    el('alertaRecuperacionLocal')?.classList.toggle('d-none',!approved());
    el('btnUsuariosAuth')?.classList.toggle('d-none',!approved()||user?.admin!==true);
    el('btnMaestroPrecios')?.classList.toggle('d-none',!approved()||user?.admin!==true);
    if(!approved())return;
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
    token=null;user=null;
    el('appPrincipal')?.classList.add('d-none');
    el('pantallaIdentificacion')?.classList.remove('d-none');
    mostrar();
    try{sessionStorage.setItem('hte_auth92_notice',code);}catch(e){}
    location.reload();
  }
  async function request(body){
    if(!token)throw Error('Inicia sesión con Google');
    if(!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(API_URL))throw Error('Configura la URL AUTH de prueba');
    const requestToken=token;
    const response=await fetch(API_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({...body,idToken:token}),credentials:'omit',redirect:'follow',cache:'no-store',referrerPolicy:'no-referrer'});
    if(!response.ok)throw Error('HTTP '+response.status);
    const result=await response.clone().json();
    if(token!==requestToken)throw Error('Sesion finalizada');
    if(result.code==='AUTH_BLOCKED'||result.code==='AUTH_PENDING'){
      revocar(result.code);throw Error(result.error||'Acceso revocado');
    }
    return response;
  }
  async function recibirCredencial(r){
    if(!r?.credential)return status('No se recibió credencial.');
    if(user)return status('Cierra sesión antes de cambiar de cuenta.');
    token=r.credential;status('Verificando cuenta en servidor…');
    try{
      const data=await (await request({accion:'auth_info'})).json();
      if(!data.ok||!data.user)throw Error(data.error||'Sin confirmación');
      user=data.user;
      status(user.email+' · '+(approved()?(user.admin?'AUDITOR_1 · Superadministrador':user.role):user.status==='BLOQUEADO'?'Acceso bloqueado por el administrador.':'Solicitud pendiente: informa al administrador.'));
      mostrar();
      if(approved()){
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
    google.accounts.id.renderButton(el('googleLoginButton'),{theme:'outline',size:'large',text:'continue_with',locale:'es'});
  }
  async function cerrarSesion(){if(approved()&&window.HTC?.Storage){try{if((await HTC.Storage.pendientes()).length&&!confirm('Hay envíos pendientes en este dispositivo. Se conservarán localmente. ¿Salir?'))return;}catch(e){if(!confirm('No se pudo verificar el respaldo local. ¿Salir?'))return;}}token=null;user=null;window.google?.accounts?.id?.disableAutoSelect();location.reload();}
  return {inicializar,request,approved,canUse,puedeDefinitiva:()=>approved()&&(user.admin===true||(user.role==='CONSULTA'&&user.definitiva===true)),usuario:()=>user?{...user}:null,cerrarSesion};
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
