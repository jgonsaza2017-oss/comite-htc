const API_URL = 'https://script.google.com/macros/s/AKfycbzbcFvbjwDfA0luWc9K-8mfMMJ70puNXeA0EmpnZ3yVftzcuvYuIDghpk-iHVhpJe4/exec';
const APP_VER = '92foto10aopt';

let MIN_DIAS_COMITE = Number(HTC.Local.getItem('htc_min_dias_comite') || 120);
let pedirFotosActivo = HTC.Local.getItem('htc_pedir_fotos_120') !== '0';

const NOMBRES_EVAL = {
  OSMEL: 'Oswal (Gerente General)',
  ANGELICA: 'Angélica (Gerente Administrativa)',
  ORLANDO: 'Orlando (Director Comercial)',
  ANDRES: 'Andrés (Jefe de Bodega)',
  AUDITOR_1: 'Auditor 1 – Johan',
  AUDITOR_2: 'Auditor 2 – Oscar'
};

const CATALOGO_ESTADOS_TOMA = {
  'Bueno / funcional': [
    'Caja deteriorada y con polvo.',
    'Producto en condiciones normales.'
  ],
  'Funcional con novedad': [
    'Empaque abierto o deteriorado.',
    'Producto con rayones o desgaste físico.'
  ],
  'Baja': [
    'Producto averiado, no funcional y no apto para comercialización.',
    'Producto deteriorado, sin posibilidad de comercialización.'
  ],
  'Otro': []
};

let usuarioActivo = HTC.Local.getItem('htc_usuario') || '';
let vistaActual = 'comite';
let listaComite = [];
let listaFaltantesGlobal = [];
let listaSobrantesGlobal = [];
let listaCrucesGlobal = [];
let serialesModalActuales = [];
let subidasEnCurso = 0;

const modulosCargados = new Set();

function limpiarNumeroLike(val) {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const str = String(val || '').trim().replace(/\./g, '').replace(',', '.');
  const num = parseFloat(str);
  return isNaN(num) ? 0 : num;
}

function normalizarUrlFotoDrive(url) {
  if (!url || typeof url !== 'string') return '';
  if (url.startsWith('data:image')) return url;
  const match = url.match(/(?:\/d\/|id=)([a-zA-Z0-9_-]{20,})/);
  if (match && match[1]) {
    return `https://lh3.googleusercontent.com/d/${match[1]}=w1000`;
  }
  return url;
}

// 10-A: limitar ambos ejes y el tamaño codificado, sin ampliar el original.
function prepararJPEG92(fuente, ancho, alto, maxLado=1280, calidad=0.82) {
  if(!Number.isFinite(ancho)||!Number.isFinite(alto)||ancho<1||alto<1)throw Error('Dimensiones inválidas');
  const canvas=document.createElement('canvas');
  let escala=Math.min(1,maxLado/Math.max(ancho,alto));
  for(let paso=0;paso<5;paso++){
    canvas.width=Math.max(1,Math.round(ancho*escala));canvas.height=Math.max(1,Math.round(alto*escala));
    const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(fuente,0,0,canvas.width,canvas.height);
    for(const q of [calidad,0.74,0.66].filter((q,i,a)=>q<=calidad&&a.indexOf(q)===i)){
      const data=canvas.toDataURL('image/jpeg',q);
      if(/^data:image\/jpeg;base64,/.test(data)&&data.length<=350000)return data;
    }
    escala*=0.8;
  }
  throw Error('No se pudo preparar una imagen dentro del límite');
}
function comprimirImagenRapida(file, maxW = 1280, calidad = 0.82) {
  return new Promise((resolve,reject)=>{
    const urlObj=URL.createObjectURL(file),img=new Image();
    img.onload=()=>{try{resolve(prepararJPEG92(img,img.naturalWidth||img.width,img.naturalHeight||img.height,maxW,calidad));}catch(e){reject(e);}finally{URL.revokeObjectURL(urlObj);}};
    img.onerror=()=>{URL.revokeObjectURL(urlObj);reject(Error('Imagen no legible'));};img.src=urlObj;
  });
}
// Consulta de bytes autenticada: nunca abrir un enlace Drive directamente.
async function cargarEvidenciaPrivada92(accion,datos){
  const sub=HTC.GoogleAuth.usuario()?.sub;
  if(!sub||!HTC.GoogleAuth.approved())throw Error('Sin acceso autorizado');
  const r=await (await apiFetch(API_URL,{method:'POST',body:JSON.stringify({accion,...datos})})).json();
  if(!HTC.GoogleAuth.approved()||HTC.GoogleAuth.usuario()?.sub!==sub||!r.ok||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(r.imagen||''))throw Error('Evidencia no disponible');
  return r.imagen;
}

async function asegurarModuloPestana(nombre) {
  if (modulosCargados.has(nombre)) return;
  const cont = document.getElementById(`contenedor-${nombre}`);
  if (!cont) return;

  if (nombre === 'regional') {
    try {
      const resp = await fetch(`pestanas/regional/regional.html?v=${APP_VER}`);
      if (!resp.ok) throw new Error('Módulo regional aún no creado');
      cont.innerHTML = await resp.text();
      await new Promise((resolve) => {
        const script = document.createElement('script');
        script.src = `pestanas/regional/regional.js?v=${APP_VER}`;
        script.onload = resolve;
        script.onerror = resolve;
        document.body.appendChild(script);
      });
    } catch (e) {
      const perfil = window.HTC?.Auth ? HTC.Auth.getUsuarioActual() : null;
      cont.innerHTML = `
        <div class="card border-success shadow-sm rounded-4 p-4 text-center">
          <span class="badge bg-success-subtle text-success border border-success-subtle rounded-pill px-3 py-1 mb-2" style="width:fit-content;margin:0 auto;">
            🌴 Módulo Regional Independiente · Ruta Preparada
          </span>
          <h5 class="fw-bold text-dark mb-1">Sede Regional: ${perfil?.tiendaRegional || 'Sin sede'}</h5>
          <p class="text-muted small mb-3">
            Auditor activo: <strong>${perfil?.nombre || 'Auditor'} (${perfil?.carril || ''})</strong><br>
            Este espacio está aislado técnicamente de Bogotá y listo para recibir <code>pestanas/regional/regional.html</code> y <code>pestanas/regional/regional.js</code>.
          </p>
        </div>
      `;
    }
    modulosCargados.add(nombre);
    return;
  }

  const resp = await fetch(`pestanas/${nombre}/${nombre}.html?v=${APP_VER}`);
  cont.innerHTML = await resp.text();

  await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `pestanas/${nombre}/${nombre}.js?v=${APP_VER}`;
    script.onload = resolve;
    script.onerror = reject;
    document.body.appendChild(script);
  });

  modulosCargados.add(nombre);
}

window.onload = () => {
  usuarioActivo = '';
  document.getElementById('pantallaIdentificacion').classList.remove('d-none');
  document.getElementById('appPrincipal').classList.add('d-none');
  document.getElementById('barraFlotanteComite').classList.add('d-none');
};

async function identificarUsuario(rol) {
  if(!HTC.GoogleAuth.canUse(rol)) throw Error("Perfil no autorizado");
  usuarioActivo = rol;
  HTC.Local.setItem('htc_usuario', rol);
  await mostrarAppPrincipal();
  await cargarDatos();
}

async function mostrarAppPrincipal() {
  if(!HTC.GoogleAuth.canUse(HTC.Auth.getUsuarioActual()?.carril)) return;
  document.getElementById('pantallaIdentificacion').classList.add('d-none');
  document.getElementById('appPrincipal').classList.remove('d-none');

  const perfil = window.HTC?.Auth ? HTC.Auth.getUsuarioActual() : null;
  const tipoPerfil = perfil?.tipo || 'COMITE';
  document.getElementById('btnNotificaciones92')?.classList.add('d-none');
  if(typeof avisoInicial92!=='undefined') avisoInicial92=false;

  let etiquetaRol = NOMBRES_EVAL[usuarioActivo] || usuarioActivo;
  if (perfil) {
    if (tipoPerfil === 'REGIONAL') {
      etiquetaRol = `${perfil.nombre} (${perfil.carril}) · Regional: ${perfil.tiendaRegional}`;
    } else if (tipoPerfil === 'AUDITOR_BOGOTA') {
      etiquetaRol = `${perfil.nombre} (${perfil.carril}) · Bogotá y Soacha`;
    } else {
      etiquetaRol = `${perfil.nombre} · Comité`;
    }
  }

  const label = document.getElementById('badgeRolUsuario');
  if (label) label.innerText = '👤 ' + etiquetaRol;

  const navMenu = document.getElementById('navSegmentedMenu');

  if (tipoPerfil === 'REGIONAL') {
    // Ruta independiente para Regionales (no toca Fotos, Ejecución Bogotá ni Panel)
    if (navMenu) navMenu.classList.remove('modo-comite');
    document.getElementById('btnTabComite').classList.add('d-none');
    document.getElementById('btnTabCarga').classList.add('d-none');
    document.getElementById('btnTabPistoleo').classList.add('d-none');
    document.getElementById('btnTabDashboard').classList.add('d-none');
    document.getElementById('btnTabRegional').classList.remove('d-none');
    await cambiarVistaPestana('regional');
  } else if (tipoPerfil === 'AUDITOR_BOGOTA') {
    // Módulo existente de Bogotá y Soacha: Fotos, Ejecución y Panel
    if (navMenu) navMenu.classList.remove('modo-comite');
    document.getElementById('btnTabRegional').classList.add('d-none');
    document.getElementById('btnTabComite').classList.add('d-none');
    document.getElementById('btnTabCarga').classList.remove('d-none');
    document.getElementById('btnTabPistoleo').classList.remove('d-none');
    document.getElementById('btnTabDashboard').classList.remove('d-none');
    await cambiarVistaPestana('pistoleo');
  } else {
    // Comité de decisiones: Comité y Panel
    if (navMenu) navMenu.classList.add('modo-comite');
    document.getElementById('btnTabRegional').classList.add('d-none');
    document.getElementById('btnTabComite').classList.remove('d-none');
    document.getElementById('btnTabCarga').classList.add('d-none');
    document.getElementById('btnTabPistoleo').classList.add('d-none');
    document.getElementById('btnTabDashboard').classList.toggle('d-none',usuarioActivo==='CONSULTA');
    await cambiarVistaPestana('comite');
  }

  if (tipoPerfil === 'AUDITOR_BOGOTA' && window.HTC?.Auth?.aplicarFiltroTiendasPorRol) {
    HTC.Auth.aplicarFiltroTiendasPorRol();
  }
  if (window.HTC?.Storage) {
    HTC.Storage.actualizarIndicadorRed();
    HTC.Storage.procesarCola();
  }
}

function cerrarSesionUsuario() {
  sessionStorage.removeItem('htc_sesion_activa');
  HTC.GoogleAuth.cerrarSesion();
}

async function cambiarVistaPestana(nombre) {
  if(!HTC.GoogleAuth.approved())return;
  const tipo=HTC.Auth.getUsuarioActual()?.tipo;
  if(!(tipo==='AUDITOR_BOGOTA'?['fotos','pistoleo','panel']:tipo==='COMITE'?(usuarioActivo==='CONSULTA'?['comite']:['comite','panel']):tipo==='REGIONAL'?['regional']:[]).includes(nombre))return;
  vistaActual = nombre;
  document.getElementById('appPrincipal')?.classList.toggle('modo-comite-gerencial', nombre==='comite');
  await asegurarModuloPestana(nombre);

  const mapas = {
    comite: { cont: 'contenedor-comite', btn: 'btnTabComite' },
    fotos: { cont: 'contenedor-fotos', btn: 'btnTabCarga' },
    pistoleo: { cont: 'contenedor-pistoleo', btn: 'btnTabPistoleo' },
    panel: { cont: 'contenedor-panel', btn: 'btnTabDashboard' },
    regional: { cont: 'contenedor-regional', btn: 'btnTabRegional' }
  };

  Object.entries(mapas).forEach(([clave, info]) => {
    const c = document.getElementById(info.cont);
    const b = document.getElementById(info.btn);
    if (c) c.classList.toggle('d-none', clave !== nombre);
    if (b) b.classList.toggle('active', clave === nombre);
  });

  if (nombre !== 'pistoleo' && typeof detenerEscanerCamara === 'function') detenerEscanerCamara();
  if (nombre === 'comite' && typeof renderComite === 'function') renderComite();
  if (nombre === 'fotos' && typeof renderTablaFotos === 'function') renderTablaFotos();
  if (nombre === 'pistoleo' && typeof inicializarModuloPistoleo === 'function') await inicializarModuloPistoleo();
  if (nombre === 'panel' && typeof renderDashboard === 'function') renderDashboard();
  if (nombre === 'regional' && typeof inicializarModuloRegional === 'function') inicializarModuloRegional();

  const perfil = window.HTC?.Auth ? HTC.Auth.getUsuarioActual() : null;
  if (perfil?.tipo === 'AUDITOR_BOGOTA' && window.HTC?.Auth?.aplicarFiltroTiendasPorRol) {
    HTC.Auth.aplicarFiltroTiendasPorRol();
  }

  const barra = document.getElementById('barraFlotanteComite');
  const appVisible = !document.getElementById('appPrincipal').classList.contains('d-none');
  const tieneItems = typeof listaFiltrada !== 'undefined' && listaFiltrada.length > 0;
  const esComite = perfil?.tipo === 'COMITE';

  if (appVisible && nombre === 'comite' && tieneItems && usuarioActivo && esComite) {
    barra.classList.remove('d-none');
  } else {
    barra.classList.add('d-none');
  }
}

async function cargarDatos() {
  if(!HTC.GoogleAuth.approved())return;
  const loader = document.getElementById('loader');
  if (!document.getElementById('appPrincipal').classList.contains('d-none')) {
    loader.classList.remove('d-none');
  }
  try {
    const resp = await apiFetch(API_URL + (HTC.GoogleAuth.usuario()?.role?.startsWith('AUDITOR_') && typeof sesionPistoleo !== 'undefined' && sesionPistoleo?.sucursal ? '?sucursal='+encodeURIComponent(sesionPistoleo.sucursal) : ''));
    const data = await resp.json();
    if (!data.ok) throw Error(data.error || "Error consultando servidor");
    if(HTC.Precios && (HTC.GoogleAuth.usuario()?.admin || !HTC.GoogleAuth.usuario()?.role?.startsWith('AUDITOR_'))) {
      try { await HTC.Precios.refresh(); } catch (e) { HTC.Precios.clear(); console.warn('Maestro no confirmado:',e.message); }
    }
    if(!HTC.GoogleAuth.approved())return;
    listaComite = (data.comite || [])
      .filter(x => Number(x.dias || 0) >= MIN_DIAS_COMITE)
      .map(x => {
        const vObj = x.votos || {};
        return {
          ...x,
          votos: vObj,
          vOsmel: x.vOsmel || vObj.OSMEL || '',
          vAngelica: x.vAngelica || vObj.ANGELICA || '',
          vOrlando: x.vOrlando || vObj.ORLANDO || '',
          vAndres: x.vAndres || vObj.ANDRES || '',
          foto1: normalizarUrlFotoDrive(x.foto1),
          foto2: normalizarUrlFotoDrive(x.foto2)
        };
      });
    listaFaltantesGlobal = data.faltantes || [];
    listaSobrantesGlobal = data.sobrantes || [];
    listaCrucesGlobal = data.cruces || [];

    loader.classList.add('d-none');
    const perfil = window.HTC?.Auth ? HTC.Auth.getUsuarioActual() : null;
    if (typeof poblarSucursales === 'function') poblarSucursales();
    if (perfil?.tipo === 'AUDITOR_BOGOTA') {
      if (typeof poblarTodasLasTiendasPistoleo === 'function') poblarTodasLasTiendasPistoleo();
      if (window.HTC?.Auth?.aplicarFiltroTiendasPorRol) HTC.Auth.aplicarFiltroTiendasPorRol();
      if (typeof fusionarProgresoEnVivo === 'function' && data.sesionVivo) fusionarProgresoEnVivo(data.sesionVivo);
    }
    if (typeof renderComite === 'function') renderComite();
    if (typeof actualizarNotificaciones92 === 'function') actualizarNotificaciones92(true);
    if (typeof renderTablaFotos === 'function') renderTablaFotos();
    if (vistaActual === 'panel' && typeof renderDashboard === 'function') renderDashboard();
    if (window.HTC?.Storage) HTC.Storage.actualizarIndicadorRed();
  } catch (e) {
    loader.className = 'alert alert-warning text-center rounded-4 py-2 small';
    loader.innerText = 'No se confirmó conexión: '+e.message;
    if (window.HTC?.Storage) HTC.Storage.actualizarIndicadorRed();
  }
}

function ampliarFoto(src) {
  if (!src || src.includes('via.placeholder.com')) return;
  document.getElementById('imgModalGrande').src = normalizarUrlFotoDrive(src);
  new bootstrap.Modal(document.getElementById('modalFoto')).show();
}

function copiarSerialesModal() {
  if (!serialesModalActuales || serialesModalActuales.length === 0) return;
  navigator.clipboard.writeText(serialesModalActuales.join('\n')).then(() => alert('✓ Lista de seriales copiada.'));
}

let streamCamaraWebGlobal = null;
let camaraWebDestino = { numFoto: 1, origen: 'FOTOS' };
let modalCamaraWebInst = null;
let camaraPreferidaId = HTC.Local.getItem('htc_camara_usb_id') || '';

async function abrirCamaraWeb(numFoto, origen) {
  camaraWebDestino = { numFoto, origen };
  document.getElementById('tituloCamaraWeb').innerText = `📷 Foto ${numFoto}`;

  try {
    const tempStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    tempStream.getTracks().forEach(t => t.stop());

    const dispositivos = await navigator.mediaDevices.enumerateDevices();
    const camaras = dispositivos.filter(d => d.kind === 'videoinput');

    const sel = document.getElementById('selectDispositivoCamara');
    sel.innerHTML = camaras.map((cam, idx) => `<option value="${cam.deviceId}">${cam.label || `Cámara ${idx + 1}`}</option>`).join('');

    let idElegido = camaraPreferidaId;
    if (!idElegido || !camaras.some(c => c.deviceId === idElegido)) {
      const externa = camaras.find(c => !/integrated|built-in|front/i.test(c.label));
      idElegido = externa ? externa.deviceId : (camaras[0]?.deviceId || '');
    }

    sel.value = idElegido;
    await iniciarStreamPorId(idElegido);

    modalCamaraWebInst = new bootstrap.Modal(document.getElementById('modalCamaraWeb'));
    modalCamaraWebInst.show();
  } catch (err) {
    alert('No se detectó cámara o faltan permisos en el navegador.');
  }
}

async function cambiarDispositivoCamara(deviceId) {
  if (!deviceId) return;
  camaraPreferidaId = deviceId;
  HTC.Local.setItem('htc_camara_usb_id', deviceId);
  await iniciarStreamPorId(deviceId);
}

async function iniciarStreamPorId(deviceId) {
  if (streamCamaraWebGlobal) {
    streamCamaraWebGlobal.getTracks().forEach(track => track.stop());
    streamCamaraWebGlobal = null;
  }
  const video = document.getElementById('videoCamaraWebGlobal');
  const constraints = deviceId
    ? { video: { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }
    : { video: true, audio: false };
  streamCamaraWebGlobal = await navigator.mediaDevices.getUserMedia(constraints);
  video.srcObject = streamCamaraWebGlobal;
}

function cerrarCamaraWeb() {
  if (streamCamaraWebGlobal) {
    streamCamaraWebGlobal.getTracks().forEach(track => track.stop());
    streamCamaraWebGlobal = null;
  }
  if (modalCamaraWebInst) modalCamaraWebInst.hide();
}

async function capturarFrameCamaraWebGlobal() {
  const video = document.getElementById('videoCamaraWebGlobal');
  if (!video || !video.videoWidth) return;

  const canvas = document.createElement('canvas');
  const MAX_W = 640;
  const scale = Math.min(1, MAX_W / video.videoWidth);
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

  const base64Comprimida = canvas.toDataURL('image/jpeg', 0.62);
  const { numFoto, origen } = camaraWebDestino;
  cerrarCamaraWeb();

  if (origen === 'PISTOLEO' && typeof aplicarFotoCamaraPistoleo === 'function') {
    aplicarFotoCamaraPistoleo(numFoto, base64Comprimida);
  } else if (typeof aplicarFotoCamaraAuditoria === 'function') {
    aplicarFotoCamaraAuditoria(numFoto, base64Comprimida);
  }
}