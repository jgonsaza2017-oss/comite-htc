let listaFiltrada = [];
let indiceComite = 0;
let indiceFotoPasarela = 0;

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
function poblarSucursales() {
  const finalizadas=document.getElementById('selEstadoComite')?.value==='COMPLETOS_2_2';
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
  const base = listaComite.filter(x=>sede==='TODAS'||claveClasificacionComite(x.sucursal)===sede);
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
  const texto = (document.getElementById('txtBuscarComite')?.value || '').trim().toLowerCase();
  const claveVoto = obtenerClaveVotoUsuario();

  listaFiltrada = listaComite.filter(item => {
    const sucItem = String(item.sucursal || '').trim().toUpperCase();
    if (sede !== 'TODAS' && sucItem !== sede) return false;
    if(estado!=='COMPLETOS_2_2' && listaComite.filter(x=>claveClasificacionComite(x.sucursal)===sucItem).every(x=>votosRegistradosComite(x)===2)) return false;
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

  const itemsTienda = listaComite.filter(x => String(x.sucursal || '').trim().toUpperCase() === sucursalObjetivo);
  const itemsConDecision = itemsTienda.filter(x => {
    const c = String(x.consenso || '').toUpperCase();
    const votos=['ORLANDO','ANDRES','OSMEL','ANGELICA'].map(k=>leerVotoDeItem(x,k)).filter(Boolean);
    return /^APROBADO\s*:/.test(c) && ['ORLANDO','ANDRES'].every(k=>leerVotoDeItem(x,k)) && new Set(votos).size===1;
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
  const sede=listaComite.filter(x=>claveClasificacionComite(x.sucursal)===claveClasificacionComite(item.sucursal));
  const hechos=sede.filter(x=>clave?leerVotoDeItem(x,clave):votosRegistradosComite(x)===2).length;
  const pct=sede.length?Math.round(hechos*100/sede.length):0;
  const gracias=clave && ultimoVotoConfirmadoComite===item.sucursal;
  const titulo=gracias?(hechos===sede.length?'¡Excelente trabajo!':'¡Gracias por tu voto! Sigamos avanzando.'):clave?'Mi avance en esta sucursal':'Avance del comité en esta sucursal';
  return `<section class="comite-votos-panel mt-2 text-center" aria-live="polite"><div class="comite-seccion-titulo justify-content-center">${titulo}</div><strong class="fs-5">${hechos} / ${sede.length} lotes</strong><div class="comite-avance"><div style="width:${pct}%"></div></div><small>${pct}% · ${sede.length-hechos} pendientes</small></section>`;
}
function votosRegistradosComite(item) { return ['ORLANDO','ANDRES'].filter(r=>leerVotoDeItem(item,r)).length; }

function renderFichaComite() {
  const cont = document.getElementById('tarjetaComiteActual');
  const barra = document.getElementById('barraFlotanteComite');
  const counterEl = document.getElementById('contadorComite');
  if (!cont) return;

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
  const adicionales = [['Oswal','OSMEL'],['Angélica','ANGELICA']].filter(([n,k])=>leerVotoDeItem(item,k));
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
        ${fotoActual ? `<button type="button" class="comite-foto-abrir" aria-label="Ampliar fotografía"><img alt="Evidencia del producto" class="pasarela-img"></button>` : '<div class="comite-foto-vacia">Sin fotografía disponible</div>'}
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
          <button type="button" ${HTC.GoogleAuth.usuario()?.admin ? 'disabled' : ''} class="btn-decision btn-desc w-100" onclick="emitirVotoComite('Descuento')">Descuento</button>
        </div>
        <div class="col-6 col-md-4">
          <button type="button" ${HTC.GoogleAuth.usuario()?.admin ? 'disabled' : ''} class="btn-decision btn-obs w-100" onclick="emitirVotoComite('Obsequio / Merch')">Obsequio</button>
        </div>
        <div class="col-6 col-md-4">
          <button type="button" ${HTC.GoogleAuth.usuario()?.admin ? 'disabled' : ''} class="btn-decision btn-tras w-100" onclick="emitirVotoComite('Traslado')">Traslado</button>
        </div>
        <div class="col-6 col-md-6">
          <button type="button" ${HTC.GoogleAuth.usuario()?.admin ? 'disabled' : ''} class="btn-decision btn-reem w-100" onclick="emitirVotoComite('Reempaque')">Reempaque</button>
        </div>
        <div class="col-12 col-md-6">
          <button type="button" ${HTC.GoogleAuth.usuario()?.admin ? 'disabled' : ''} class="btn-decision btn-baja w-100" onclick="emitirVotoComite('Baja')">Dar de baja</button>
        </div>
      </div>
      </div></div>
    </div>
  `;
  const img=cont.querySelector('.pasarela-img');
  if(img){
    img.src=fotoActual;
    img.addEventListener('error',()=>{img.alt='Fotografía no disponible';},{once:true});
    img.closest('button').addEventListener('click',()=>ampliarFoto(fotoActual));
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

async function emitirVotoComite(decision) {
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
        sucursal: item.sucursal, codigo: item.codigo, seriales: item.seriales || '',
        decision: decision
      })
    });
    const res = await resp.json();
    if (!res?.ok) throw Error(res?.error || "Voto no confirmado");
    item.votos = res.votos || {...item.votos,[claveVoto]:decision};
    ultimoVotoConfirmadoComite = item.sucursal;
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