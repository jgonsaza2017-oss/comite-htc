/**
 * HTE AuditPro - Control de Acceso Progresivo, Roles Únicos y Ambientes Aislados
 */
window.HTC = window.HTC || {};

HTC.Auth = (() => {
  // 21 Sedes Bogotá y Soacha
  const TIENDAS_BOGOTA = [
    'SANTA LIBRADA', 'YOMASA', 'DIANA TURBAY', 'UNISUR 1', 'UNISUR 2',
    'ALTAVISTA', 'CENTRO PORVENIR', 'SUBA RINCÓN', 'LUCERO',
    'CC ATALAYAS', 'ATALAYAS 2', 'CENTRO MAYOR', 'CC PLAZA DE LAS AMÉRICAS',
    'CC TINTAL', 'RESTREPO 2', 'RESTREPO 3', 'JUAN REY',
    'LTE LA VICTORIA', 'BOSA JARDÍN', 'EL ENSUEÑO', 'LTE BOSA HOLANDA'
  ];

  // 14 Sedes Regionales Nacionales (UNISUR 2 excluido)
  const TIENDAS_REGIONALES = [
    'SANTO DOMINGO', 'ARMENIA 2', 'ZIPAQUIRA', 'SIMIJACA', 'UBATE',
    'LA GRAN VIA', 'RIOHACHA', 'BELLO', 'BUGA', 'ANAPOIMA',
    'CIRCASIA', 'GIRARDOT', 'TOCAIMA', 'LA MESA 2'
  ];

  let auditorPreseleccionado = null; // { carril: 'AUDITOR_1' | 'AUDITOR_2', nombre: 'JOHAN' | 'OSCAR' }
  let sesionUsuario = null;
  let catalogo92 = null;
  function sedesAutorizadas92(zona, soloOperativas = true) {
    if (!catalogo92 || !HTC.GoogleAuth.approved() || catalogo92.sub !== HTC.GoogleAuth.usuario()?.sub) return [];
    return catalogo92.zonas.filter(z => (!zona || z.zona === zona) && (!soloOperativas || z.operativa === true)).flatMap(z => z.sedes);
  }
  function sedesPerfilEjecucion92(){
    if(sesionUsuario?.tipo==='REGIONAL')return sedesAutorizadas92('REGIONAL');
    if(sesionUsuario?.tipo==='AUDITOR_BOGOTA')return sedesAutorizadas92('BOGOTA');
    return [];
  }
  async function consultarCatalogo92() {
    const sub = HTC.GoogleAuth.usuario()?.sub;
    catalogo92 = null;
    if (!sub || !HTC.GoogleAuth.approved()) throw Error('Sin acceso');
    const r = await apiFetch(API_URL,{method:'POST',body:JSON.stringify({accion:'catalogo_ejecucion92'})});
    const d = await r.json();
    if (!r.ok || !d.ok || !Array.isArray(d.zonas) || !HTC.GoogleAuth.approved() || HTC.GoogleAuth.usuario()?.sub !== sub) throw Error('Catálogo no autorizado');
    catalogo92 = {sub, zonas:d.zonas.map(z=>({zona:z.zona,operativa:z.operativa===true,sedes:Array.isArray(z.sedes)?z.sedes.filter(t=>(z.zona==='BOGOTA'?TIENDAS_BOGOTA:z.zona==='REGIONAL'?TIENDAS_REGIONALES:[]).includes(t)):[]}))};
    return catalogo92.zonas;
  }

  async function seleccionarAuditorBase(carril, nombre) {
    if(!HTC.GoogleAuth.canUse(carril))return;
    auditorPreseleccionado = { carril, nombre };

    const btnJohan = document.getElementById('btnSelAuditorJohan');
    const btnOscar = document.getElementById('btnSelAuditorOscar');
    if (btnJohan) {
      btnJohan.className = carril === 'AUDITOR_1'
        ? 'btn btn-primary w-100 d-flex flex-column p-2 px-3 text-start rounded-3 shadow-sm'
        : 'btn btn-outline-primary w-100 d-flex flex-column p-2 px-3 text-start rounded-3';
    }
    if (btnOscar) {
      btnOscar.className = carril === 'AUDITOR_2'
        ? 'btn btn-primary w-100 d-flex flex-column p-2 px-3 text-start rounded-3 shadow-sm'
        : 'btn btn-outline-primary w-100 d-flex flex-column p-2 px-3 text-start rounded-3';
    }

    const bloqueAmb = document.getElementById('bloqueSelectorAmbiente');
    if (bloqueAmb) bloqueAmb.classList.add('d-none');
    try { await consultarCatalogo92(); } catch(e) { return alert('No se pudieron verificar tus tiendas autorizadas.'); }
    if (auditorPreseleccionado?.carril !== carril) return;
    const bog=document.getElementById('btnAmbienteBogota92');
    const reg=document.getElementById('btnDesplegarRegionales');
    if(bog) bog.classList.toggle('d-none',!sedesAutorizadas92('BOGOTA',false).length);
    if(reg) reg.classList.toggle('d-none',!sedesAutorizadas92('REGIONAL',false).length);
    if (bloqueAmb) bloqueAmb.classList.remove('d-none');
  }

  function mostrarSelectorTiendasRegionales() {
    const bloqueReg = document.getElementById('bloqueTiendasRegionales');
    const selReg = document.getElementById('selectTiendaRegionalInicio');
    if (!bloqueReg || !selReg) return;

    const operativas=sedesAutorizadas92('REGIONAL');
    const btn=document.getElementById('btnIngresarRegional314');
    selReg.innerHTML = '<option value="">-- Elige sede regional --</option>' +
      sedesAutorizadas92('REGIONAL',false).map(t => `<option value="${t}"${operativas.includes(t)?'':' disabled'}>${t}</option>`).join('');
    selReg.disabled=!operativas.length;
    const actualizar=()=>{if(btn){btn.disabled=!operativas.includes(selReg.value)||!sedesAutorizadas92('REGIONAL').includes(selReg.value);btn.textContent=operativas.length?'Ingresar a Regional':'Regional pendiente de habilitación';}};
    selReg.onchange=actualizar;actualizar();
    bloqueReg.classList.remove('d-none');
    if(!selReg.disabled)selReg.focus();
  }

  async function ingresarAmbienteBogota() {
    if (!auditorPreseleccionado) {
      alert('Selecciona primero Auditor 1 – Johan o Auditor 2 – Oscar.');
      return;
    }
    await iniciarPerfil('AUDITOR_BOGOTA', auditorPreseleccionado.carril, auditorPreseleccionado.nombre);
  }

  async function ingresarAmbienteRegional() {
    if (!auditorPreseleccionado) {
      alert('Selecciona primero Auditor 1 – Johan o Auditor 2 – Oscar.');
      return;
    }
    const selReg = document.getElementById('selectTiendaRegionalInicio');
    const tiendaRegional = (selReg ? selReg.value : '').trim().toUpperCase();
    if (!tiendaRegional || !sedesAutorizadas92('REGIONAL').includes(tiendaRegional)) {
      alert(sedesAutorizadas92('REGIONAL').length?'Selecciona una sede regional autorizada.':'Regional aún no está habilitado para tu cuenta.');
      if (selReg) selReg.focus();
      return;
    }
    await iniciarPerfil('REGIONAL', auditorPreseleccionado.carril, auditorPreseleccionado.nombre, tiendaRegional);
  }

  async function iniciarPerfil(tipo, carril, nombreVisible, tiendaRegionalAsignada = '') {
    if(!HTC.GoogleAuth.canUse(carril))return alert('Perfil no autorizado');
    if(sesionUsuario && sesionUsuario.carril!==carril)return alert('Cierra la sesión antes de cambiar de carril.');
    if(carril==='AUDITOR_2' && HTC.GoogleAuth.usuario()?.admin && !sesionUsuario){
      try{if((await HTC.Storage.pendientes()).length && !await HTC.Storage.procesarCola())return alert('Sincroniza primero los pendientes del carril 1.');}catch(e){return alert('No se pudo comprobar la cola local.');}
    }
    if(carril.startsWith('AUDITOR_')?!['AUDITOR_BOGOTA','REGIONAL'].includes(tipo):tipo!=='COMITE')return alert('Módulo no autorizado');
    if(carril.startsWith('AUDITOR_')) {
      try { await consultarCatalogo92(); } catch(e) { return alert('No se pudieron verificar tus permisos.'); }
      if(tipo==='AUDITOR_BOGOTA'&&!sedesAutorizadas92('BOGOTA').length)return alert('Sin tiendas operativas autorizadas.');
      if(tipo==='REGIONAL'&&!sedesAutorizadas92('REGIONAL').includes(tiendaRegionalAsignada))return alert('Tienda regional aún no habilitada.');
    }
    sesionUsuario = {
      tipo, // 'AUDITOR_BOGOTA' | 'REGIONAL' | 'COMITE'
      carril, // 'AUDITOR_1' | 'AUDITOR_2' | nombre miembro comité
      nombre: HTC.GoogleAuth.usuario()?.admin && carril==='AUDITOR_2' ? 'Johan · Apoyo carril 2' : (HTC.GoogleAuth.usuario()?.nombre || nombreVisible),
      ambiente: tipo === 'REGIONAL' ? 'REGIONAL' : (tipo === 'AUDITOR_BOGOTA' ? 'BOGOTA' : 'COMITE'),
      tiendaRegional: tiendaRegionalAsignada,
      ingresoEn: new Date().toISOString()
    };
    sessionStorage.setItem('htc_sesion_activa', JSON.stringify(sesionUsuario));
    HTC.Local.setItem('htc_usuario', carril);

    if (typeof identificarUsuario === 'function') {
      await identificarUsuario(carril);
    }
    if (['AUDITOR_BOGOTA','REGIONAL'].includes(tipo)) {
      aplicarFiltroTiendasPorRol();
    }
  }

  function entrarComiteOtro() {
    const input = document.getElementById('inputNombreComiteOtro');
    const nombre = (input ? input.value : '').trim();
    if (!nombre) {
      alert('Escribe tu nombre para ingresar al Comité de Decisiones.');
      if (input) input.focus();
      return;
    }
    iniciarPerfil('COMITE', nombre.toUpperCase(), nombre.toUpperCase());
  }

  function cerrarSesionPerfil() {
    sessionStorage.removeItem('htc_sesion_activa');
    sesionUsuario = null;
    catalogo92 = null;
    auditorPreseleccionado = null;

    document.getElementById('bloqueSelectorAmbiente')?.classList.add('d-none');
    document.getElementById('bloqueTiendasRegionales')?.classList.add('d-none');
    const btnJohan = document.getElementById('btnSelAuditorJohan');
    const btnOscar = document.getElementById('btnSelAuditorOscar');
    if (btnJohan) btnJohan.className = 'btn btn-outline-primary w-100 d-flex flex-column p-2 px-3 text-start rounded-3';
    if (btnOscar) btnOscar.className = 'btn btn-outline-primary w-100 d-flex flex-column p-2 px-3 text-start rounded-3';

    if (typeof cerrarSesionUsuario === 'function') {
      cerrarSesionUsuario();
    }
  }

  function aplicarFiltroTiendasPorRol() {
    if (!['AUDITOR_BOGOTA','REGIONAL'].includes(sesionUsuario?.tipo)) return;

    const permitidas = sedesPerfilEjecucion92();
    const selects = document.querySelectorAll('select[id*="Tienda"], select[id*="Sucursal"], #selectTiendaPistoleo, #txtTiendaPistoleo');
    selects.forEach(sel => {
      if (sel.id === 'selectTiendaRegionalInicio') return;
      Array.from(sel.options).forEach(opt => {
        const val=opt.value.trim().toUpperCase();
        if(val && val!=='TODAS' && !permitidas.includes(val))opt.remove();
      });
    });
  }

  async function verificarRespaldosRecuperables() {
    const contenedor = document.getElementById('alertaRecuperacionLocal');
    if (!contenedor || !window.HTC?.Storage || !HTC.GoogleAuth.approved() || !HTC.GoogleAuth.usuario().role.startsWith("AUDITOR_")) return;
    try { await consultarCatalogo92(); } catch(e) { contenedor.innerHTML=''; return; }
    const sesiones = await HTC.Storage.listarSesionesLocales();
    const activas = sesiones.filter(s => s && !s.cierreConfirmado92 && s.sesion && Array.isArray(s.sesion.items) && s.sesion.items.length > 0 && sedesAutorizadas92().includes(String(s.sucursal).trim().toUpperCase()));
    if (!activas.length) {
      contenedor.innerHTML = '';
      return;
    }
    contenedor.innerHTML = '<div class="fw-bold small mb-2">Inventarios guardados</div>' + activas.map(s => `
      <div class="alert alert-info d-flex justify-content-between align-items-center py-2 px-3 mb-2 shadow-sm rounded-4">
        <div class="small">
          <strong>♻️ ${s.sucursal}</strong><br>
          <span class="badge bg-dark ms-1">${s.totalItems} refs</span>
        </div>
        <button type="button" class="btn btn-sm btn-primary fw-semibold" onclick="HTC.Auth.retomarConteoLocal('${s.sucursal}')">
          Continuar
        </button>
      </div>
    `).join('');
  }

  async function retomarConteoLocal(sucursal) {
    if(retomarConteoLocal.enCurso315D)return;
    retomarConteoLocal.enCurso315D=true;
    try {
      const cuenta=HTC.GoogleAuth.usuario();
      const vigente=()=>HTC.GoogleAuth.approved() && HTC.GoogleAuth.usuario()?.sub===cuenta?.sub && HTC.GoogleAuth.usuario()?.role===cuenta?.role;
      if(!cuenta?.sub||!vigente()||!['AUDITOR_1','AUDITOR_2'].includes(cuenta.role))return alert('Perfil no autorizado');
      sucursal=String(sucursal||'').trim().toUpperCase();
      try { await consultarCatalogo92(); } catch(e) { return alert('No se pudieron verificar tus permisos.'); }
      if(!vigente()||!sedesAutorizadas92().includes(sucursal))return alert('Sede no autorizada');
      const perfilInicial=sesionUsuario;
      const carril=perfilInicial?.carril||cuenta.role;
      // En el inicio IndexedDB pertenece a la cuenta base; el apoyo 2 del
      // administrador tiene otro espacio y nunca debe recibir esta copia.
      if(!perfilInicial && auditorPreseleccionado && auditorPreseleccionado.carril!==carril)
        return alert('Este listado pertenece a tu carril base. Ingresa al carril seleccionado y recupera desde Ejecución.');
      if(!HTC.GoogleAuth.canUse(carril))return alert('Perfil no autorizado');
      if(perfilInicial&&!sedesPerfilEjecucion92().includes(sucursal))return alert('Selecciona primero la zona del respaldo.');
      const buscar=async()=> (await HTC.Storage.listarSesionesLocales(true)).find(r=>r.sucursal===sucursal&&!r.cierreConfirmado92&&String(r.sesion?.sucursal||'').trim().toUpperCase()===sucursal&&r.sesion?.items?.length);
      const respaldo=await buscar();
      if(!vigente()||sesionUsuario!==perfilInicial)return;
      if(!respaldo)return alert('No hay respaldo activo disponible');
      if(!perfilInicial){
        // Una sesión consolidada de la nube puede no incluir sesion.auditor.
        // El carril se obtiene de la cuenta/espacio autorizado, no de ese dato.
        if(!confirm('Recuperar '+sucursal+' como '+carril.replace('_',' ')+'?'))return;
        const regional=TIENDAS_REGIONALES.includes(sucursal);
        await iniciarPerfil(regional?'REGIONAL':'AUDITOR_BOGOTA',carril,carril==='AUDITOR_1'?'JOHAN':'OSCAR',regional?sucursal:'');
      }
      if(!vigente()||sesionUsuario?.carril!==carril||!HTC.GoogleAuth.canUse(carril)||!sedesPerfilEjecucion92().includes(sucursal))return;
      const perfilActual=sesionUsuario;
      if(!await buscar())return alert('El respaldo ya no está activo.');
      if(!vigente()||sesionUsuario!==perfilActual)return;
      if(typeof cambiarTiendaActivaPistoleo!=='function')return alert('No se pudo abrir Ejecución.');
      // Reutiliza la transición que respalda la sede anterior y restaura
      // las marcas locales. No sobreescribe una sesión activa con una copia vieja.
      await cambiarTiendaActivaPistoleo(sucursal);
    } catch(e) { alert('No se pudo recuperar el respaldo: '+e.message); }
    finally { retomarConteoLocal.enCurso315D=false; }
  }

  function getUsuarioActual() {
    return sesionUsuario;
  }

  return {
    TIENDAS_BOGOTA,
    sedesAutorizadas92,
    sedesPerfilEjecucion92,
    consultarCatalogo92,
    TIENDAS_REGIONALES,
    seleccionarAuditorBase,
    mostrarSelectorTiendasRegionales,
    ingresarAmbienteBogota,
    ingresarAmbienteRegional,
    iniciarPerfil,
    entrarComiteOtro,
    cerrarSesionPerfil,
    aplicarFiltroTiendasPorRol,
    verificarRespaldosRecuperables,
    retomarConteoLocal,
    getUsuarioActual
  };
})();