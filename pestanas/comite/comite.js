let listaFiltrada = [];
let indiceComite = 0;
let indiceFotoPasarela = 0;

// Caché privada exclusivamente en memoria, con cola de precarga acotada.
function crearCacheFotosComite92(cargar, identidad, ahora=()=>Date.now()) {
  const cache=new Map(), pendientes=new Map(); let cola=[], activos=0, generacion=0, cuenta=null;
  const limite=30, ttl=60000;
  function limpiar(){generacion++;cache.clear();for(const t of cola){pendientes.delete(t.key);t.reject(Error('Precarga cancelada'));}cola=[];pendientes.clear();cuenta=null;}
  function contexto(){const id=identidad();if(id!==cuenta){limpiar();cuenta=id;}return id;}
  function avanzar(){while(activos<2&&cola.length){const t=cola.shift();if(t.gen!==generacion||contexto()!==t.id){t.reject(Error('Sesión finalizada'));continue;}activos++;
    Promise.resolve().then(()=>cargar(t.datos)).then(data=>{if(t.gen!==generacion||contexto()!==t.id)throw Error('Sesión finalizada');cache.set(t.key,{data,vence:ahora()+ttl});while(cache.size>limite)cache.delete(cache.keys().next().value);if(pendientes.get(t.key)===t)pendientes.delete(t.key);t.resolve(data);}).catch(e=>{if(pendientes.get(t.key)===t)pendientes.delete(t.key);t.reject(e);}).finally(()=>{activos--;if(pendientes.get(t.key)===t)pendientes.delete(t.key);avanzar();});
  }}
  function pedir(datos,prioridad=false){const id=contexto();if(!id)return Promise.reject(Error('Sin acceso autorizado'));const key=JSON.stringify([id,datos.fila,datos.sucursal,datos.codigo,datos.auditoriaId92||'',datos.numFoto,datos.referencia]);const c=cache.get(key);if(c){cache.delete(key);if(c.vence>ahora()){cache.set(key,c);return Promise.resolve(c.data);}}
    const anterior=pendientes.get(key);if(anterior){if(prioridad&&cola.includes(anterior)){cola=cola.filter(t=>t!==anterior);cola.unshift(anterior);}return anterior.promise;}
    let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});const t={key,id,datos,gen:generacion,promise,resolve,reject};pendientes.set(key,t);if(prioridad)cola.unshift(t);else cola.push(t);avanzar();return promise;
  }
  function cancelarPrecarga(){for(const t of cola){pendientes.delete(t.key);t.reject(Error('Precarga cancelada'));}cola=[];}
  return {pedir,limpiar,cancelarPrecarga};
}
const cacheFotosComite92=crearCacheFotosComite92(datos=>cargarEvidenciaPrivada92('consultar_foto_comite92',datos),()=>HTC.GoogleAuth.identidadEvidencias?.()||null);
function limpiarFotosComite92(){cacheFotosComite92.limpiar();document.querySelectorAll('.comite-foto-abrir img,#imgModalGrande').forEach(img=>img.removeAttribute('src'));}
function datosFotoComite92(item,n){return {fila:item.fila,sucursal:item.sucursal,codigo:item.codigo,auditoriaId92:item.auditoriaId92||'',numFoto:n,referencia:item['foto'+n]};}
function precargarFotosComite92(item,numFoto){
  const proximos=[item,...listaFiltrada.slice(indiceComite+1,indiceComite+3)];
  for(const lote of proximos)for(const n of [1,2])if(lote['foto'+n]&&!(lote===item&&n===numFoto))cacheFotosComite92.pedir(datosFotoComite92(lote,n)).catch(()=>{});
}

function escapeComite(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function claveClasificacionComite(v) { return String(v || '').trim().toUpperCase(); }
function opcionesComite(id, valores, inicial, etiqueta) {
  const sel = document.getElementById(id);
  if (!sel) return;
  const anterior = sel.value;
  const unicos = [...new Set(valores.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
  sel.replaceChildren(new Option(etiqueta, inicial), ...unicos.map(v=>new Option(v,v)));
  sel.value = unicos.includes(anterior) ? anterior : inicial;
}
// Agrupación por sede y auditoría; los registros legados sin fecha no se inventan.
function claveAuditoriaComite92(item){return JSON.stringify([claveClasificacionComite(item.sucursal),item.auditoriaId92?'ID:'+item.auditoriaId92:'LEGADO:'+String(item.fechaAuditoria||'')]);}
function etiquetaAuditoriaComite92(item){const raw=String(item.fechaAuditoria||item.fechaHistorica||'');const d=new Date(raw);const fecha=raw&&Number.isFinite(d.getTime())?d.toLocaleString('es-CO',{timeZone:'America/Bogota'}):raw||'Sin fecha';return (!item.fechaAuditoria&&item.fechaHistorica?'Fecha historica: ':'')+fecha+' · '+(item.auditoriaId92?String(item.auditoriaId92).slice(0,8):'Histórico sin ID');}
function grupoComite92(items,item){return items.filter(x=>claveAuditoriaComite92(x)===claveAuditoriaComite92(item));}
function visibleAuditoriaComite92(items,item,estado){return ['COMPLETOS_2_2','DEFINITIVAS_PENDIENTES','DEFINITIVAS_REGISTRADAS'].includes(estado)||grupoComite92(items,item).some(x=>votosRegistradosComite(x)<2);}
function poblarAuditoriasComite92(){
  const sel=document.getElementById('selAuditoriaComite');if(!sel)return;
  const anterior=sel.value,sede=document.getElementById('selSucursalComite')?.value||'TODAS',estado=document.getElementById('selEstadoComite')?.value||'TODOS';
  const grupos=new Map();for(const x of listaComite)if((sede==='TODAS'||claveClasificacionComite(x.sucursal)===sede)&&visibleAuditoriaComite92(listaComite,x,estado))grupos.set(claveAuditoriaComite92(x),x);
  sel.replaceChildren(new Option('Todas las auditorías',''),...Array.from(grupos,([k,x])=>new Option(x.sucursal+' · '+etiquetaAuditoriaComite92(x),k)));sel.value=grupos.has(anterior)?anterior:'';
}
function poblarSucursales() {
  const finalizadas=['COMPLETOS_2_2','DEFINITIVAS_PENDIENTES','DEFINITIVAS_REGISTRADAS'].includes(document.getElementById('selEstadoComite')?.value);
  const sedes=[...new Set(listaComite.map(x=>claveClasificacionComite(x.sucursal)))];
  const grupos=sedes.map(s=>{const items=listaComite.filter(x=>claveClasificacionComite(x.sucursal)===s);return {s,n:items.length,v:items.filter(x=>votosRegistradosComite(x)===2).length,parcial:items.some(x=>votosRegistradosComite(x)>0)};});
  const sel=document.getElementById('selSucursalComite');if(!sel)return;
  const anterior=sel.value;
  const visibles=grupos.filter(g=>finalizadas||g.v<g.n);
  sel.replaceChildren(new Option('Todas las sedes','TODAS'),...visibles.map(g=>new Option(`${g.v===g.n?'🟢':g.parcial?'🟡':'🔴'} ${g.s} (${g.v}/${g.n})`,g.s)));
  sel.value=visibles.some(g=>g.s===anterior)?anterior:'TODAS';
}
function poblarClasificacionComite() {
  const sede = document.getElementById('selSucursalComite')?.value || 'TODAS';
  poblarAuditoriasComite92();
  const aud=document.getElementById('selAuditoriaComite')?.value||'';
  const estado=document.getElementById('selEstadoComite')?.value||'TODOS';
  const base = listaComite.filter(x=>(sede==='TODAS'||claveClasificacionComite(x.sucursal)===sede)&&(!aud||claveAuditoriaComite92(x)===aud)&&visibleAuditoriaComite92(listaComite,x,estado));
  opcionesComite('selFamiliaComite',base.map(x=>claveClasificacionComite(x.familia)),'','Todas las familias');
  const familia = document.getElementById('selFamiliaComite')?.value || '';
  opcionesComite('selCategoriaComite',base.filter(x=>!familia||claveClasificacionComite(x.familia)===familia).map(x=>claveClasificacionComite(x.categoria)),'','Todas las categorías');
}
function cambiarClasificacionComite() { poblarClasificacionComite(); aplicarFiltrosComite(true); }
function alternarFiltrosComite(btn) {
  const campos=document.getElementById('comiteFiltrosCampos');
  const oculto=campos.classList.toggle('d-none');
  btn.setAttribute('aria-expanded',String(!oculto)); btn.textContent=oculto?'Mostrar filtros':'Ocultar filtros';
}
let observadorCabeceraComite;
let filtrosComiteInicializados = false;
function ajustarCabeceraComite() {
  const app=document.getElementById('appPrincipal'),header=app?.querySelector('.app-header');
  if(!header)return;
  const actualizar=()=>app.style.setProperty('--comite-header-height',`${Math.ceil(header.getBoundingClientRect().height)+8}px`);
  actualizar();
  if(!observadorCabeceraComite && typeof ResizeObserver!=='undefined'){
    observadorCabeceraComite=new ResizeObserver(actualizar);observadorCabeceraComite.observe(header);
  }
}

function obtenerClaveVotoUsuario() {
  if(window.HTC?.GoogleAuth?.usuario?.()?.admin===true)return 'ADMINMAESTRO';
  if(window.HTC?.GoogleAuth?.usuario?.()?.voto===false)return '';
  const perfil = window.HTC?.Auth ? HTC.Auth.getUsuarioActual() : null;
  const raw = String(perfil?.carril || usuarioActivo || '').trim().toUpperCase();
  if (['OSMEL', 'OSWAL'].includes(raw)) return 'OSMEL';
  if (['ANGELICA', 'ANGÉLICA'].includes(raw)) return 'ANGELICA';
  if (raw === 'ORLANDO') return 'ORLANDO';
  if (['ANDRES', 'ANDRÉS'].includes(raw)) return 'ANDRES';
  return '';
}

function leerVotoDeItem(item, rol) {
  if (!item) return '';
  if (item.votos && item.votos[rol]) return String(item.votos[rol]).trim();
  const mapaLegado = {
    OSMEL: item.vOsmel,
    ANGELICA: item.vAngelica,
    ORLANDO: item.vOrlando,
    ANDRES: item.vAndres
  };
  return String(mapaLegado[rol] || '').trim();
}

function aplicarFiltrosComite(reiniciar = false) {
  const anterior = listaFiltrada[indiceComite];
  const familia = document.getElementById('selFamiliaComite')?.value || '';
  const categoria = document.getElementById('selCategoriaComite')?.value || '';
  const sede = document.getElementById('selSucursalComite')?.value || 'TODAS';
  const estado = document.getElementById('selEstadoComite')?.value || 'TODOS';
  const aud=document.getElementById('selAuditoriaComite')?.value||'';
  const texto = (document.getElementById('txtBuscarComite')?.value || '').trim().toLowerCase();
  const claveVoto = obtenerClaveVotoUsuario();

  listaFiltrada = listaComite.filter(item => {
    const sucItem = String(item.sucursal || '').trim().toUpperCase();
    if (sede !== 'TODAS' && sucItem !== sede) return false;
    if(!visibleAuditoriaComite92(listaComite,item,estado)|| (aud&&claveAuditoriaComite92(item)!==aud)) return false;
    if (familia && claveClasificacionComite(item.familia)!==familia) return false;
    if (categoria && claveClasificacionComite(item.categoria)!==categoria) return false;

    const votos = [
      leerVotoDeItem(item, 'ORLANDO'),
      leerVotoDeItem(item, 'ANDRES')
    ];
    const completos = votos.every(v => v !== '');
    const miVoto = claveVoto ? leerVotoDeItem(item, claveVoto) : '';

    if (estado === 'PENDIENTES_MI_VOTO' && (!claveVoto || miVoto !== '')) return false;
    if (estado === 'COMPLETOS_2_2' && !completos) return false;
    if (estado === 'INCOMPLETOS' && completos) return false;
    if (estado === 'DEFINITIVAS_PENDIENTES' && !pendienteDefinitiva92(item)) return false;
    if (estado === 'DEFINITIVAS_REGISTRADAS' && !definitivaRegistrada92(item)) return false;

    if (texto) {
      const blob = `${item.codigo || ''} ${item.descripcion || ''} ${item.seriales || ''} ${item.observacion || ''} ${sucItem}`.toLowerCase();
      if (!blob.includes(texto)) return false;
    }
    return true;
  });

  const posicion = !reiniciar && anterior?.fila ? listaFiltrada.findIndex(x=>x.fila===anterior.fila) : -1;
  indiceComite = posicion >= 0 ? posicion : 0;
  const resumen=document.getElementById('comiteFiltroResumen');
  if(resumen) resumen.textContent=`${listaFiltrada.length} de ${listaComite.length} lotes`;
  if (indiceComite < 0) indiceComite = 0;
  indiceFotoPasarela = 0;
  renderFichaComite();
}

function renderComite() {
  poblarSucursales();
  poblarClasificacionComite();
  ajustarCabeceraComite();
  if(!filtrosComiteInicializados && document.getElementById('comiteFiltrosCampos')) {
    filtrosComiteInicializados = true;
    const btn=document.querySelector('.comite-toggle-filtros');
    if(btn && window.matchMedia?.('(max-width:576px)').matches) alternarFiltrosComite(btn);
  }
  aplicarFiltrosComite();
  actualizarNotificaciones92();
}

function moverComite(delta) {
  if (!listaFiltrada.length) return;
  indiceComite = (indiceComite + delta + listaFiltrada.length) % listaFiltrada.length;
  indiceFotoPasarela = 0;
  renderFichaComite();
}

function cambiarFotoPasarela(delta, totalFotos) {
  if (!totalFotos || totalFotos <= 1) return;
  indiceFotoPasarela = (indiceFotoPasarela + delta + totalFotos) % totalFotos;
  renderFichaComite();
}

function imprimirOrdenPDFComiteSedeActual() {
  const sedeSel = document.getElementById('selSucursalComite')?.value || 'TODAS';
  const itemActual = listaFiltrada[indiceComite];
  const sucursalObjetivo = sedeSel !== 'TODAS' ? sedeSel : String(itemActual?.sucursal || '').trim().toUpperCase();

  if (!sucursalObjetivo) {
    return alert('Selecciona una sede específica para generar su Orden PDF.');
  }

  if(!itemActual||claveClasificacionComite(itemActual.sucursal)!==sucursalObjetivo)return alert('Selecciona un lote de la auditoría que deseas imprimir.');
  const itemsTienda = grupoComite92(listaComite,itemActual);
  const itemsConDecision = itemsTienda.filter(x => {
    const c = String(x.consenso || '').toUpperCase();
    const votos=['ORLANDO','ANDRES','OSMEL','ANGELICA','ADMINMAESTRO'].map(k=>leerVotoDeItem(x,k)).filter(Boolean);
    return (/^APROBADO DEFINITIVO:/.test(c) && ['ORLANDO','ANDRES'].every(k=>leerVotoDeItem(x,k))) || /^APROBADO\s*:/.test(c) && ['ORLANDO','ANDRES'].every(k=>leerVotoDeItem(x,k)) && new Set(votos).size===1;
  });

  const baseImprimir = itemsConDecision;
  if (!baseImprimir.length) {
    return alert(`No hay decisiones aprobadas 2/2 para la sede ${sucursalObjetivo}.`);
  }

  const razonSocial = baseImprimir[0]?.razonSocial || 'HTC';
  const formateados = baseImprimir.map(it => {
    const votantes = [
      leerVotoDeItem(it, 'OSMEL') ? `Oswal: ${leerVotoDeItem(it, 'OSMEL')}` : '',
      leerVotoDeItem(it, 'ANGELICA') ? `Angélica: ${leerVotoDeItem(it, 'ANGELICA')}` : '',
      leerVotoDeItem(it, 'ORLANDO') ? `Orlando: ${leerVotoDeItem(it, 'ORLANDO')}` : '',
      leerVotoDeItem(it, 'ANDRES') ? `Andrés: ${leerVotoDeItem(it, 'ANDRES')}` : ''
    ].filter(Boolean).join(' · ');

    const decisionPrincipal = it.consenso && !it.consenso.startsWith('Pendiente')
      ? it.consenso
      : (leerVotoDeItem(it, 'OSMEL') || leerVotoDeItem(it, 'ANGELICA') || leerVotoDeItem(it, 'ORLANDO') || leerVotoDeItem(it, 'ANDRES') || 'PENDIENTE DE DEFINICIÓN');

    return {
      codigo: it.codigo,
      descripcion: it.descripcion,
      cantidad: it.cantidad || 1,
      dias: it.dias || 0,
      costoTotal: limpiarNumeroLike(it.costoTotal || (limpiarNumeroLike(it.costoUnit || 0) * (it.cantidad || 1))),
      precioVenta: limpiarNumeroLike(it.precioVenta || 0),
      observacion: `${it.estado || ''} — ${it.observacion || 'Sin observación'}`,
      foto1: it.foto1 || it.foto2 || '',
      decisionComite: decisionPrincipal,
      votantes: votantes || 'Comité Gerencial HTC'
    };
  });

  if (window.HTC?.Reportes?.generarOrdenPDFComite) {
    HTC.Reportes.generarOrdenPDFComite(sucursalObjetivo, razonSocial, formateados);
  } else {
    alert('No se encontró el módulo reportes-cierre.js en la página.');
  }
}

let ultimoVotoConfirmadoComite = '';
function panelAvanceComite(item,clave) {
  const sede=grupoComite92(listaComite,item);
  const hechos=sede.filter(x=>clave?leerVotoDeItem(x,clave):votosRegistradosComite(x)===2).length;
  const pct=sede.length?Math.round(hechos*100/sede.length):0;
  const gracias=clave && ultimoVotoConfirmadoComite===claveAuditoriaComite92(item);
  const titulo=gracias?(hechos===sede.length?'¡Excelente trabajo!':'¡Gracias por tu voto! Sigamos avanzando.'):clave?'Mi avance en esta sucursal':'Avance del comité en esta sucursal';
  return `<section class="comite-votos-panel mt-2 text-center" aria-live="polite"><div class="comite-seccion-titulo justify-content-center">${titulo}</div><strong class="fs-5">${hechos} / ${sede.length} lotes</strong><div class="comite-avance"><div style="width:${pct}%"></div></div><small>${pct}% · ${sede.length-hechos} pendientes</small></section>`;
}
function votosRegistradosComite(item) { return ['ORLANDO','ANDRES'].filter(r=>leerVotoDeItem(item,r)).length; }

function renderFichaComite() {
  const cont = document.getElementById('tarjetaComiteActual');
  const barra = document.getElementById('barraFlotanteComite');
  const counterEl = document.getElementById('contadorComite');
  if (!cont) return;
  cacheFotosComite92.cancelarPrecarga();

  if (!listaFiltrada.length) {
    cont.innerHTML = `
      <div class="card p-4 text-center">
        <div class="fw-bold text-muted mb-1">${ultimoVotoConfirmadoComite ? "¡Gracias por tu voto!" : "No hay lotes para mostrar con este filtro"}</div>
        <small class="text-muted">Cambia la sucursal o el filtro de votos, o actualiza los datos.</small>
      </div>
    `;
    if (barra) barra.classList.add('d-none');
    return;
  }

  const item = listaFiltrada[indiceComite];
  const fotos = [item.foto1, item.foto2].filter(f => f && String(f).trim() !== '');
  if (indiceFotoPasarela >= fotos.length) indiceFotoPasarela = 0;
  const fotoActual = fotos[indiceFotoPasarela] || '';
  const numVotos = votosRegistradosComite(item);
  const claveVoto=obtenerClaveVotoUsuario();
  const miPendiente=claveVoto && !leerVotoDeItem(item,claveVoto);

  const votos = [
    { rol: 'Orlando', val: leerVotoDeItem(item, 'ORLANDO') || '-' },
    { rol: 'Andrés', val: leerVotoDeItem(item, 'ANDRES') || '-' }
  ];
  const adicionales = [['Oswal','OSMEL'],['Angélica','ANGELICA'],['Administrador maestro','ADMINMAESTRO']].filter(([n,k])=>leerVotoDeItem(item,k));
  const votosCompletos = votos.every(v => v.val !== '-');

  const serialesArr = String(item.seriales || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

  const costoUnit = limpiarNumeroLike(item.costoUnit || 0);
  const costoTotal = limpiarNumeroLike(item.costoTotal || (costoUnit * (item.cantidad || 1)));
  const precioMaestro = window.HTC?.Precios?.get(item.codigo);
  const precioVenta = precioMaestro?.precio || limpiarNumeroLike(item.precioVenta || 0);
  const fuentePrecio = precioMaestro ? 'Maestro vigente' : precioVenta > 0 ? 'Registro de auditoría' : 'Sin precio confirmado';

  cont.innerHTML = `
    <div class="ficha-card comite-ficha p-3 mb-3">
      <div class="ficha-top-meta">
        <div class="d-flex flex-wrap align-items-center gap-1">
          <span class="pill-meta pill-code">${escapeComite(item.codigo || 'SIN-COD')}</span>
          <span class="pill-meta pill-store">${escapeComite(item.sucursal || 'SIN SEDE')}</span>
          <span class="pill-meta">${escapeComite(etiquetaAuditoriaComite92(item))}</span>
          <span class="pill-meta pill-days">${escapeComite(item.dias || 0)} días</span>
        </div>
        <div class="d-flex align-items-center gap-2">
          <button type="button" class="btn btn-outline-dark btn-sm py-0 px-2 fw-bold rounded-pill" style="font-size:0.72rem;" onclick="imprimirOrdenPDFComiteSedeActual()">
            🖨️ Orden PDF Tienda
          </button>
          <span class="pill-meta ${votosCompletos ? 'status-aprobado' : 'status-progreso'}">
            ${escapeComite(String(item.consenso||'').includes('/4') ? `En votación (${numVotos}/2)` : item.consenso || (votosCompletos ? 'Comité 2/2 Completo' : 'En evaluación'))}
          </span>
        </div>
      </div>

      <h6 class="fw-bold text-dark mb-2">${escapeComite(item.descripcion || 'Producto sin descripción')}</h6>

      <div class="comite-ficha-grid">
      <div class="comite-evidencias">
      <div class="pasarela-box mb-2">
        ${fotoActual ? `<button type="button" class="comite-foto-abrir" aria-label="Ampliar fotografía"><span class="comite-foto-estado" role="status"><span class="spinner-border spinner-border-sm" aria-hidden="true"></span> Consultando evidencia privada…</span><img hidden alt="Evidencia del producto" class="pasarela-img"></button>` : '<div class="comite-foto-vacia">Sin fotografía disponible</div>'}
        ${fotos.length > 0 ? `<span class="pasarela-contador">${indiceFotoPasarela + 1} / ${fotos.length}</span>` : ''}
        ${fotos.length > 1 ? `
          <button type="button" aria-label="Foto anterior" class="pasarela-btn prev" onclick="cambiarFotoPasarela(-1, ${fotos.length})">‹</button>
          <button type="button" aria-label="Foto siguiente" class="pasarela-btn next" onclick="cambiarFotoPasarela(1, ${fotos.length})">›</button>` : ''}
      </div>
      <div class="novedad-box-pro">
        <span class="novedad-label">Estado y Observación en Tienda</span>
        <div class="novedad-texto">${escapeComite(item.estado || 'Sin estado')} — ${escapeComite(item.observacion || 'Sin observación registrada')}</div>
        ${serialesArr.length > 0 ? `
          <div class="seriales-row-pro">
            <span class="fw-bold text-muted">Seriales (${serialesArr.length}):</span>
            ${serialesArr.slice(0, 4).map(s => `<span class="serial-chip">${escapeComite(s)}</span>`).join('')}
            ${serialesArr.length > 4 ? `<button type="button" class="btn-seriales-pill" onclick="abrirModalSerialesComite()">Ver todos (${serialesArr.length})</button>` : ''}
          </div>
        ` : ''}
      </div>

      ${panelAvanceComite(item,claveVoto)}
      </div>
      <div class="comite-decisiones">
      <section class="comite-economia" aria-label="Información económica">
        <div class="comite-seccion-titulo">Información económica <span>Cantidad: ${escapeComite(item.cantidad || 1)}</span></div>
        <div class="comite-montos">
          <div><small>Costo unitario</small><strong>$${costoUnit.toLocaleString('es-CO')}</strong></div>
          <div><small>Venta unitaria</small><strong>${precioVenta > 0 ? '$'+precioVenta.toLocaleString('es-CO') : 'Pendiente'}</strong></div>
          <div><small>Costo total lote</small><strong>$${costoTotal.toLocaleString('es-CO')}</strong></div>
          <div><small>Venta total lote</small><strong>${precioVenta > 0 ? '$'+(precioVenta*Number(item.cantidad||1)).toLocaleString('es-CO') : 'Pendiente'}</strong></div>
        </div><small class="text-muted">${fuentePrecio}</small>
      </section>
      <section class="comite-votos-panel" aria-label="Estado de votación">
        <div class="comite-seccion-titulo justify-content-center">Estado de votación</div>
        <div class="comite-voto-numero ${votosCompletos?'completo':''}">${numVotos}/2</div>
        <div class="comite-avance" role="progressbar" aria-label="Votos registrados" aria-valuemin="0" aria-valuemax="2" aria-valuenow="${numVotos}"><div style="width:${numVotos*50}%"></div></div>
        <div class="comite-votos-grid">
          ${votos.map(v => `<div class="comite-voto ${v.val==='-'?'pendiente':'registrado'}"><strong>${v.rol}</strong><span>${v.val==='-'?'Pendiente':escapeComite(v.val)}</span></div>`).join('')}
        </div>
        ${adicionales.length ? `<div class="small mt-2">Participaciones adicionales: ${adicionales.map(([n,k])=>escapeComite(n+': '+leerVotoDeItem(item,k))).join(' · ')}</div>` : ''}
        <div class="comite-mensaje-voto">${miPendiente?(numVotos===1&&['ORLANDO','ANDRES'].includes(claveVoto)?'Solo falta tu voto':'Tu voto está pendiente'):claveVoto?'Tu voto está registrado':'Consulta del comité'}</div>
      </section>
      <div class="comite-seccion-titulo justify-content-center">Registrar decisión</div>
      <div class="row g-2 comite-botones">
        <div class="col-6 col-md-4">
          <button type="button" ${(!claveVoto || /^APROBADO DEFINITIVO:/.test(item.consenso||'')) ? 'disabled' : ''} class="btn-decision btn-desc w-100" onclick="abrirDetalleVoto92('Descuento')">Descuento</button>
        </div>
        <div class="col-6 col-md-4">
          <button type="button" ${(!claveVoto || /^APROBADO DEFINITIVO:/.test(item.consenso||'')) ? 'disabled' : ''} class="btn-decision btn-obs w-100" onclick="abrirDetalleVoto92('Obsequio / Merch')">Obsequio</button>
        </div>
        <div class="col-6 col-md-4">
          <button type="button" ${(!claveVoto || /^APROBADO DEFINITIVO:/.test(item.consenso||'')) ? 'disabled' : ''} class="btn-decision btn-tras w-100" onclick="abrirDetalleVoto92('Traslado')">Traslado</button>
        </div>
        <div class="col-6 col-md-6">
          <button type="button" ${(!claveVoto || /^APROBADO DEFINITIVO:/.test(item.consenso||'')) ? 'disabled' : ''} class="btn-decision btn-reem w-100" onclick="abrirDetalleVoto92('Reempaque')">Reempaque</button>
        </div>
        <div class="col-12 col-md-6">
          <button type="button" ${(!claveVoto || /^APROBADO DEFINITIVO:/.test(item.consenso||'')) ? 'disabled' : ''} class="btn-decision btn-baja w-100" onclick="abrirDetalleVoto92('Baja')">Dar de baja</button>
        </div>
        <div class="col-12"><button type="button" ${(!claveVoto || /^APROBADO DEFINITIVO:/.test(item.consenso||'')) ? 'disabled' : ''} class="btn btn-outline-secondary btn-sm w-100" onclick="abrirDetalleVoto92('Otra opción')">Otra opción</button></div>
      </div>
      ${/^APROBADO DEFINITIVO:/.test(item.consenso||'')?`<div class="alert alert-success small mt-2">${escapeComite(item.consenso)}</div>`:''}
      ${HTC.GoogleAuth.puedeDefinitiva()?`<button class="btn btn-outline-success btn-sm w-100 mt-2" ${votosCompletos?'':'disabled'} onclick="abrirDefinitiva92()">${/^APROBADO DEFINITIVO:/.test(item.consenso||'')?'Revisar decisión definitiva':'Decisión definitiva'}</button>`:''}
      </div></div>
    </div>
  `;
  const img=cont.querySelector('.pasarela-img');
  if(img){
    const numFoto=[1,2].filter(n=>item['foto'+n]&&String(item['foto'+n]).trim()!=='')[indiceFotoPasarela];
    const boton=img.closest('button'), estado=boton.querySelector('.comite-foto-estado'), identidad=HTC.GoogleAuth.identidadEvidencias();boton.disabled=true;
    const vigente=()=>img.isConnected&&identidad&&HTC.GoogleAuth.identidadEvidencias()===identidad;
    cacheFotosComite92.pedir(datosFotoComite92(item,numFoto),true).then(data=>{if(!vigente())return;img.src=data;img.hidden=false;estado.hidden=true;boton.disabled=false;boton.onclick=()=>{if(vigente())ampliarFoto(data);};}).catch(()=>{if(img.isConnected){estado.textContent='Evidencia no disponible. Pulsa para reintentar.';boton.disabled=false;boton.onclick=()=>renderFichaComite();}});
    precargarFotosComite92(item,numFoto);
  }
  const galeria=cont.querySelector('.pasarela-box');
  if(galeria && fotos.length>1){
    let inicio=null;
    galeria.addEventListener('touchstart',e=>{inicio=e.changedTouches[0].clientX;},{passive:true});
    galeria.addEventListener('touchend',e=>{if(inicio===null)return;const delta=e.changedTouches[0].clientX-inicio;inicio=null;if(Math.abs(delta)>55)cambiarFotoPasarela(delta<0?1:-1,fotos.length);},{passive:true});
  }

  if (counterEl) counterEl.innerText = `${indiceComite + 1} de ${listaFiltrada.length}`;
  const perfil = window.HTC?.Auth ? HTC.Auth.getUsuarioActual() : null;
  const esComite = perfil ? perfil.tipo === 'COMITE' : (!usuarioActivo.startsWith('AUDITOR') && usuarioActivo !== 'REGIONAL');
  if (barra && vistaActual === 'comite' && usuarioActivo && esComite) {
    barra.classList.remove('d-none');
  }
}

function abrirModalSerialesComite() {
  const item = listaFiltrada[indiceComite];
  if (!item) return;
  const seriales = String(item.seriales || '').split(',').map(s => s.trim()).filter(Boolean);
  serialesModalActuales = seriales;
  document.getElementById('modalSerialesTitulo').innerText = `${item.codigo} · ${item.descripcion || ''}`;
  document.getElementById('modalSerialesSubtitulo').innerText = `Sede: ${item.sucursal || '-'} · ${seriales.length} seriales`;
  document.getElementById('modalSerialesLista').innerHTML = seriales.length
    ? seriales.map(s => `<div class="py-1 px-2 border-bottom font-monospace small">${escapeComite(s)}</div>`).join('')
    : '<div class="text-muted small">Sin seriales registrados.</div>';
  new bootstrap.Modal(document.getElementById('modalSeriales')).show();
}

function abrirDetalleVoto92(decision) {
  const item=listaFiltrada[indiceComite];if(!item||!obtenerClaveVotoUsuario())return;
  const dlg=document.createElement('dialog');dlg.style.cssText='max-width:min(94vw,480px);width:100%;border:0;border-radius:14px;padding:20px;box-shadow:0 12px 40px #0004';
  const descuento=decision==='Descuento';
  dlg.innerHTML=`<form><h5>${escapeComite(decision)}</h5>${descuento?'<label class="form-label">Modalidad</label><select class="form-select mb-2" name="modo"><option value="pct">Porcentaje</option><option value="precio">Precio final COP</option></select><input class="form-control" name="valor" type="number" min="0" max="100" step="0.01" required><p class="small mt-2" data-calculo></p>':'<label class="form-label">'+escapeComite(({Traslado:'Sucursal o bodega de destino','Obsequio / Merch':'Condición comercial',Reempaque:'Instrucciones de acondicionamiento',Baja:'Justificación','Otra opción':'Propuesta'})[decision])+'</label><textarea class="form-control" name="detalle" maxlength="500" required rows="4"></textarea>'}<div class="d-flex justify-content-end gap-2 mt-3"><button type="button" class="btn btn-outline-secondary btn-sm" data-cancel>Cancelar</button><button class="btn btn-primary btn-sm" type="submit">Confirmar voto</button></div></form>`;
  document.body.append(dlg);const f=dlg.querySelector('form');
  if(descuento){const precio=Number(window.HTC?.Precios?.get(item.codigo)?.precio||item.precioVenta||0), costo=Number(item.costoUnit||0), qty=Number(item.cantidad||0);const calc=()=>{const pct=f.elements.modo.value==='pct',v=Number(f.elements.valor.value);f.elements.valor.max=pct?100:999999999999;f.elements.valor.step=pct?'0.01':'1';const nuevo=pct?Math.round(precio*(1-v/100)):v;dlg.querySelector('[data-calculo]').textContent=precio>0||!pct?'Precio final: $'+nuevo.toLocaleString('es-CO')+' · Resultado bruto lote: $'+((nuevo-costo)*qty).toLocaleString('es-CO'):'Precio vigente pendiente; usa precio final explícito.';};f.addEventListener('input',calc);calc();}
  dlg.querySelector('[data-cancel]').onclick=()=>dlg.close();dlg.addEventListener('close',()=>dlg.remove());
  f.onsubmit=e=>{e.preventDefault();if(listaFiltrada[indiceComite]!==item){dlg.close();return;}let motivo;if(descuento){const pct=f.elements.modo.value==='pct',v=Number(f.elements.valor.value);if(pct&&!(Number(window.HTC?.Precios?.get(item.codigo)?.precio||item.precioVenta)>0)){alert('Precio vigente pendiente');return;}motivo=pct?'Descuento: '+v+'%':'Precio final COP: '+v;}else motivo=f.elements.detalle.value.trim();if(!motivo)return;dlg.close();emitirVotoComite(decision,motivo);};dlg.showModal();
}
async function emitirVotoComite(decision,motivo) {
  const item = listaFiltrada[indiceComite];
  if (!item) return;
  const claveVoto = obtenerClaveVotoUsuario();
  if (!claveVoto) {
    alert('Selecciona un perfil del Comité Gerencial (Oswal, Angélica, Orlando o Andrés) para emitir un voto.');
    return;
  }

  if (item._votoEnCurso) return;
  item._votoEnCurso = true;

  try {
    const resp = await apiFetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({
        accion: 'votar',
        evaluador: claveVoto,
        fila: item.fila || item.rowIndex || '',
        sucursal: item.sucursal, codigo: item.codigo, auditoriaId92:item.auditoriaId92||'', seriales: item.seriales || '',
        decision: decision, motivo: motivo
      })
    });
    const res = await resp.json();
    if (!res?.ok) throw Error(res?.error || "Voto no confirmado");
    item.votos = res.votos || {...item.votos,[claveVoto]:decision};
    ultimoVotoConfirmadoComite = claveAuditoriaComite92(item);
    item.consenso = res.consenso;
    renderFichaComite();
  } catch (e) {
    alert('Voto no confirmado: ' + e.message);
    return;
  } finally { item._votoEnCurso = false; }

  const siguiente = listaFiltrada.slice(indiceComite+1).find(x=>!leerVotoDeItem(x,claveVoto));
  renderComite();
  const idx = siguiente ? listaFiltrada.findIndex(x=>x.fila===siguiente.fila) : -1;
  if(idx>=0){indiceComite=idx;indiceFotoPasarela=0;renderFichaComite();}
}
function abrirDefinitiva92(){
 const item=listaFiltrada[indiceComite];if(!item||!HTC.GoogleAuth.puedeDefinitiva()||votosRegistradosComite(item)!==2)return;
 const dlg=document.createElement('dialog');dlg.style.cssText='max-width:min(94vw,520px);width:100%;border:0;border-radius:12px;padding:20px';
 dlg.innerHTML=`<form><h5>Decisión definitiva</h5><label class="form-label">Quién tomó la decisión</label><input class="form-control mb-2" name="responsable" required maxlength="120"><label class="form-label">Acción aprobada</label><select class="form-select mb-2" name="decision">${['Descuento','Obsequio / Merch','Traslado','Reempaque','Baja','Otra opción'].map(x=>`<option>${escapeComite(x)}</option>`).join('')}</select><label class="form-label">Instrucción definitiva</label><input class="form-control mb-2" name="motivo" required maxlength="500"><p class="small text-muted" data-ayuda></p><label class="form-label">Justificación</label><textarea class="form-control" name="justificacion" required maxlength="500"></textarea><div class="d-flex gap-2 mt-3 justify-content-end"><button type="button" class="btn btn-outline-secondary" data-cancel>Cancelar</button><button class="btn btn-success" type="submit">Confirmar</button></div></form>`;
 document.body.append(dlg);const f=dlg.querySelector('form'),ayuda=()=>{dlg.querySelector('[data-ayuda]').textContent=f.elements.decision.value==='Descuento'?'Escribe Descuento: 20% o Precio final COP: 30000':'Indica destino, condiciones o instrucciones según la acción.';};f.elements.decision.onchange=ayuda;ayuda();dlg.querySelector('[data-cancel]').onclick=()=>dlg.close();dlg.addEventListener('close',()=>dlg.remove());
 f.onsubmit=async e=>{e.preventDefault();if(listaFiltrada[indiceComite]!==item)return;const b=f.querySelector('[type=submit]');b.disabled=true;try{const resp=await apiFetch(API_URL,{method:'POST',body:JSON.stringify({accion:'decision_definitiva',fila:item.fila,sucursal:item.sucursal,codigo:item.codigo,auditoriaId92:item.auditoriaId92||'',seriales:item.seriales||'',cantidad:item.cantidad,costoUnit:item.costoUnit,base:item.consenso||'',votos:item.votos,decision:f.elements.decision.value,motivo:f.elements.motivo.value.trim(),responsable:f.elements.responsable.value.trim(),justificacion:f.elements.justificacion.value.trim()})});const r=await resp.json();if(!r.ok)throw Error(r.error||'No confirmada');item.consenso=r.consenso;dlg.close();renderComite();}catch(e){alert(e.message);b.disabled=false;}};dlg.showModal();
}


// Notificaciones derivadas de los lotes autorizados, sin almacenar votos adicionales.
function definitivaRegistrada92(item){return /^APROBADO DEFINITIVO:/.test(String(item.consenso||''));}
function pendienteDefinitiva92(item){return votosRegistradosComite(item)===2&&!definitivaRegistrada92(item);}
function resumenNotificaciones92(items,rol){
 const obligatorio=['ORLANDO','ANDRES'].includes(rol);
 const sedes=[...new Set(items.map(x=>claveClasificacionComite(x.sucursal)))];
 return {votos:obligatorio?items.filter(x=>!leerVotoDeItem(x,rol)&&!definitivaRegistrada92(x)):[],definitivas:items.filter(pendienteDefinitiva92),registradas:items.filter(definitivaRegistrada92),revisados:obligatorio?items.filter(x=>leerVotoDeItem(x,rol)).length:items.filter(x=>votosRegistradosComite(x)===2).length,sedes:sedes.filter(s=>items.filter(x=>claveClasificacionComite(x.sucursal)===s).every(x=>votosRegistradosComite(x)===2)).length};
}
let avisoInicial92=false;
function actualizarNotificaciones92(inicial=false){
 const btn=document.getElementById('btnNotificaciones92');if(!btn)return;
 const perfil=window.HTC?.Auth?.getUsuarioActual();const visible=perfil?.tipo==='COMITE'&&HTC.GoogleAuth.approved();btn.classList.toggle('d-none',!visible);if(!visible)return;
 const r=resumenNotificaciones92(listaComite,obtenerClaveVotoUsuario());const n=r.votos.length+r.definitivas.length;
 btn.querySelector('span').textContent=String(n);btn.setAttribute('aria-label',`Notificaciones del comité: ${n} pendientes`);
 if(inicial&&!avisoInicial92){avisoInicial92=true;if(n)abrirNotificaciones92();}
}
function abrirNotificaciones92(){
 if(window.HTC?.Auth?.getUsuarioActual()?.tipo!=='COMITE'||!HTC.GoogleAuth.approved())return;
 const dlg=document.getElementById('notificaciones92');if(!dlg)return;
 const r=resumenNotificaciones92(listaComite,obtenerClaveVotoUsuario());const admin=HTC.GoogleAuth.puedeDefinitiva();
 const cuerpo=dlg.querySelector('[data-noticias]');cuerpo.replaceChildren();
 const resumen=document.createElement('p');resumen.className='small text-muted';resumen.textContent=`${r.revisados} lotes revisados · ${r.sedes} sucursales con votación completa`;cuerpo.append(resumen);
 for(const [titulo,items,filtro] of [['Decisiones definitivas pendientes',r.definitivas,'DEFINITIVAS_PENDIENTES'],['Mis votos pendientes',r.votos,'PENDIENTES_MI_VOTO'],['Decisiones definitivas registradas',r.registradas,'DEFINITIVAS_REGISTRADAS']]){
  const h=document.createElement('h6');h.className='mt-3';h.textContent=`${titulo} (${items.length})`;cuerpo.append(h);
  if(!items.length)continue;
  if(filtro==='DEFINITIVAS_PENDIENTES'&&!admin){const nota=document.createElement('p');nota.className='small text-muted';nota.textContent='Requiere registro por un administrador autorizado.';cuerpo.append(nota);}
  for(const item of items){const b=document.createElement('button');b.type='button';b.className='btn btn-outline-secondary btn-sm text-start w-100 mb-1';b.textContent=`${item.sucursal} · ${item.codigo} · ${item.descripcion||''}`;b.onclick=()=>irNotificacion92(item,filtro);cuerpo.append(b);}
 }
 if(!dlg.open)dlg.showModal();
}
async function irNotificacion92(item,filtro){
 document.getElementById('notificaciones92')?.close();await cambiarVistaPestana('comite');
 document.getElementById('selEstadoComite').value=filtro;document.getElementById('txtBuscarComite').value='';poblarSucursales();document.getElementById('selSucursalComite').value='TODAS';if(document.getElementById('selAuditoriaComite'))document.getElementById('selAuditoriaComite').value='';document.getElementById('selFamiliaComite').value='';poblarClasificacionComite();document.getElementById('selCategoriaComite').value='';aplicarFiltrosComite(true);
 const idx=listaFiltrada.findIndex(x=>x.fila===item.fila&&x.codigo===item.codigo&&x.sucursal===item.sucursal);if(idx>=0){indiceComite=idx;indiceFotoPasarela=0;renderFichaComite();}else alert('El lote ya no está pendiente o cambió. Refresca los datos.');
}
