// ============================================================================
// 1. ESTADO GLOBAL Y PERSISTENCIA LOCAL POR SEDE (PROTEGIDO CONTRA RECARGAS)
// ============================================================================
var sesionPistoleo = JSON.parse(HTC.Local.getItem('htc_sesion_pistoleo') || 'null');
var plusConFotoPedida = new Set(JSON.parse(HTC.Local.getItem('htc_plus_foto_pedida') || '[]'));
var serialesDeshechosLocal = new Set(JSON.parse(HTC.Local.getItem('htc_seriales_deshechos') || '[]'));
var ajustesDeshacerPorPlu = JSON.parse(HTC.Local.getItem('htc_ajustes_deshacer_plu') || '{}');
var sobrantesEliminadosLocal = new Set(JSON.parse(HTC.Local.getItem('htc_sobrantes_eliminados') || '[]'));

var itemPistoleoFotoActual = null;
var sublistaPistoleoVista = 'FALTANTES';
var filtroFamiliaPistoleo = null;
var filtroCategoriaPistoleo = null;
var html5QrScanner = null;
var syncVivoEnCurso = false;
var intervaloSyncPistoleo = window.intervaloSyncPistoleo || null;
var soloObsolescenciaActivo = HTC.Local.getItem('htc_solo_obsolescencia') === '1';
var tecladoManualBarraActivo = false;

const cumpleFiltroModoPistoleo = (it) => sesionPistoleo?.alcance92?.tipo==='CICLICO' || !soloObsolescenciaActivo || Number(it.dias || 0) >= MIN_DIAS_COMITE;

const repararCodificacionTextoHTC = (txt) => String(txt || '')
  .replace(/Ã³/g, 'ó').replace(/Ã“/g, 'Ó').replace(/Ã±/g, 'ñ').replace(/Ã‘/g, 'Ñ')
  .replace(/Ã©/g, 'é').replace(/Ã‰/g, 'É').replace(/Ã¡/g, 'á').replace(/Ã/g, 'Á')
  .replace(/Ã­/g, 'í').replace(/Ã/g, 'Í').replace(/Ãº/g, 'ú').replace(/Ãš/g, 'Ú');

const normSuc = (n) => {
  const limpio = repararCodificacionTextoHTC(n);
  const base = typeof normalizarSucursalHTC === 'function' ? normalizarSucursalHTC(limpio) : limpio.trim().toUpperCase().replace(/\s+/g, ' ');
  if (!base) return '';
  if(base==='ZIPAQUIRÁ')return 'ZIPAQUIRA';
  if(base==='UBATÉ')return 'UBATE';
  if(base==='LA GRAN VÍA')return 'LA GRAN VIA';
  if (/^(LTE VICTORIA|LA VICTORIA)$/.test(base)) return 'LTE LA VICTORIA';
  if (/^(BOSA HOLANDA)$/.test(base)) return 'LTE BOSA HOLANDA';
  if (/^(PLAZA DE LAS AMERICAS|CC PLAZA AMERICAS)$/.test(base)) return 'CC PLAZA DE LAS AMERICAS';
  if (/^(PORVENIR)$/.test(base)) return 'CENTRO PORVENIR';
  return base;
};

const normCat = (v, fb = '') => {
  const limpio = repararCodificacionTextoHTC(v);
  return typeof normalizarTextoCatalogoHTC === 'function' ? normalizarTextoCatalogoHTC(limpio, fb) : (limpio.trim().toUpperCase().replace(/\s+/g, ' ') || fb);
};

const limpiarClave = (v) => String(v || '').trim().replace(/\.0+$/, '').replace(/\s+/g, '').toUpperCase();
const claveSesionPorSede = (sucursal) => { const s = normSuc(sucursal).replace(/[^A-Z0-9]+/g, '_'); return s ? `htc_sesion_sede_${s}` : ''; };

function normalizarClavePistoleo(val) {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number') return (!Number.isFinite(val) || val === 0) ? '' : limpiarClave(val.toLocaleString('fullwide', { useGrouping: false }));
  let str = String(val).trim();
  if (/^\d+([.,]\d+)?e\+\d+$/i.test(str)) {
    const num = Number(str.replace(',', '.'));
    if (Number.isFinite(num)) str = num.toLocaleString('fullwide', { useGrouping: false });
  }
  return limpiarClave(str);
}

function parsearNumeroLikeSeguro(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof limpiarNumeroLike === 'function') { const n = limpiarNumeroLike(val); if (Number.isFinite(n)) return n; }
  const num = Number(String(val || '').trim().replace(/\s+/g, '').replace(/\.(?=\d{3}(?:,|$))/g, '').replace(',', '.'));
  return Number.isFinite(num) ? num : 0;
}

// ============================================================================
// 2. BARRA ÚNICA INTELIGENTE (PISTOLA SIN TECLADO MÓVIL + TECLADO MANUAL)
// ============================================================================
function alternarTecladoBarraPistoleo(forzarEstado) {
  const inp = document.getElementById('inputPistolaBarcode');
  const btn = document.getElementById('btnToggleTecladoBarcode');
  if (!inp) return;

  tecladoManualBarraActivo = typeof forzarEstado === 'boolean' ? forzarEstado : !tecladoManualBarraActivo;
  if (tecladoManualBarraActivo) {
    inp.setAttribute('inputmode', 'text');
    inp.placeholder = 'Escribe código o serial y presiona Enter...';
    if (btn) btn.className = 'btn btn-warning text-dark fw-bold rounded-start-pill px-3';
  } else {
    inp.setAttribute('inputmode', 'none');
    inp.placeholder = 'Pistolear código o serial...';
    if (btn) btn.className = 'btn btn-outline-secondary fw-bold rounded-start-pill px-3';
  }
  inp.focus();
}

function confirmarDisparoDesdeBarra(esBotonManual = false) {
  const inp = document.getElementById('inputPistolaBarcode');
  if (!inp) return;
  const val = inp.value;
  inp.value = '';
  const modo = (esBotonManual || tecladoManualBarraActivo) ? 'MANUAL' : 'PISTOLA';
  if (val && val.trim()) {
    procesarDisparoPistola(val, modo);
  }
  if (tecladoManualBarraActivo) {
    alternarTecladoBarraPistoleo(false);
  } else {
    inp.focus();
  }
}

// ============================================================================
// 3. CATÁLOGO COMPLETO DE TIENDAS, PERFIL, RAZÓN SOCIAL Y PERSISTENCIA BLINDADA
// ============================================================================
function poblarTodasLasTiendasPistoleo() {
  const sel = document.getElementById('txtTiendaPistoleo');
  if (!sel) return;
  const actual = normSuc(sel.value || sesionPistoleo?.sucursal || HTC.Auth.getUsuarioActual()?.tiendaRegional || HTC.Local.getItem('htc_tienda_activa') || '');

  const basePermitida = HTC.Auth.sedesPerfilEjecucion92();
  const tiendasSet = new Set(basePermitida.map(normSuc).filter(Boolean));

  const ordenadas = [...tiendasSet].sort((a, b) => a.localeCompare(b));
  sel.innerHTML = '<option value="">Seleccionar tienda...</option>' +
    ordenadas.map(t => `<option value="${t}">${t}</option>`).join('');

  if (actual && tiendasSet.has(actual)) {
    sel.value = actual;
  }
}

function seleccionarTiendaEnDropdown(nombreTienda) {
  const sel = document.getElementById('txtTiendaPistoleo');
  const norm = normSuc(nombreTienda);
  if (!sel || !norm) return;
  if (!HTC.Auth.sedesPerfilEjecucion92().includes(norm) || ![...sel.options].some(o => o.value === norm)) return;
  sel.value = norm;
  HTC.Local.setItem('htc_tienda_activa', norm);
}

// Preferir el respaldo completo (incluye fotos); nunca sustituirlo por uno ligero
// si IndexedDB falla. Un respaldo de otra sede no es recuperable en esta ruta.
async function leerRespaldoSeguro92_(sucursal) {
  const sede=normSuc(sucursal);
  if(!sede) return null;
  const completo=await HTC.Storage.recuperarSesion(sede,true);
  if(completo){
    if(normSuc(completo.sucursal)!==sede||!Array.isArray(completo.items))throw Error('Respaldo local inconsistente');
    return completo;
  }
  const raw=HTC.Local.getItem(claveSesionPorSede(sede));
  if(!raw)return null;
  const ligero=JSON.parse(raw);
  if(normSuc(ligero?.sucursal)!==sede||!Array.isArray(ligero.items))throw Error('Respaldo local inconsistente');
  return ligero;
}

async function cambiarTiendaActivaPistoleo(valor) {
  const suc = normSuc(valor);
  if (!suc || !HTC.Auth.sedesPerfilEjecucion92().includes(suc)) return;
  if (sesionPistoleo && normSuc(sesionPistoleo.sucursal) && normSuc(sesionPistoleo.sucursal) !== suc) {
    try { HTC.Local.setItem(claveSesionPorSede(sesionPistoleo.sucursal), JSON.stringify({...sesionPistoleo,items:sesionPistoleo.items.map(({foto1,foto2,...resto})=>resto)})); } catch(e) { console.warn(e); }
    if (!window.HTC?.Storage || !await guardarSesionPistoleoLocal()) {
      seleccionarTiendaEnDropdown(sesionPistoleo.sucursal);
      alert("No se pudo respaldar el inventario actual. No se cambió de tienda."); return;
    }
  }

  if(sesionPistoleo && normSuc(sesionPistoleo.sucursal)===suc){actualizarBadgesContextoPistoleo();return;}
  let guardada;
  try {guardada=await leerRespaldoSeguro92_(suc);} catch(e){
    HTC.Storage.fail(e);
    if(sesionPistoleo?.sucursal)seleccionarTiendaEnDropdown(sesionPistoleo.sucursal);
    alert('No se pudo verificar el respaldo de la tienda. No se cambió el inventario.');return;
  }
  HTC.Local.setItem('htc_tienda_activa', suc);

  if (guardada?.items?.length) {
    sesionPistoleo = guardada;
    restaurarMarcasSesion92_();
    guardarSesionPistoleoLocal();
    restaurarUIPistoleo();
  } else if (sesionPistoleo && normSuc(sesionPistoleo.sucursal) === suc) {
    actualizarBadgesContextoPistoleo();
  } else {
    sesionPistoleo = null;
    restaurarMarcasSesion92_();
    HTC.Local.removeItem('htc_sesion_pistoleo');
    document.getElementById('zonaTrabajoPistoleo')?.classList.add('d-none');
    document.getElementById('panelFotoInmediataPistoleo')?.classList.add('d-none');
  }
  enfocarPistola();
}

const obtenerAuditorActivoPistoleo = () => {
  const perfil = window.HTC?.Auth ? HTC.Auth.getUsuarioActual() : null;
  if (perfil && (perfil.carril === 'AUDITOR_1' || perfil.carril === 'AUDITOR_2')) {
    return perfil.carril.replace('_', ' ');
  }
  return (document.getElementById('selAuditorMitad')?.value || HTC.Local.getItem('htc_auditor_activo') || 'AUDITOR 1').trim().toUpperCase();
};

function cambiarAuditorActivoPistoleo(valor) {
  const aud = String(valor || 'AUDITOR 1').trim().toUpperCase();
  HTC.Local.setItem('htc_auditor_activo', aud);
  enfocarPistola();
}

function cambiarRazonSocialPistoleo(valor) {
  const rs = normCat(valor);
  HTC.Local.setItem('htc_razon_social_activa', rs);
  if (sesionPistoleo) { sesionPistoleo.razonSocial = rs; guardarSesionPistoleoLocal(); actualizarBadgesContextoPistoleo(); }
  enfocarPistola();
}

function restaurarAuditorActivoUI() {
  poblarTodasLasTiendasPistoleo();
  const aud = obtenerAuditorActivoPistoleo();
  const selAud = document.getElementById('selAuditorMitad');
  if (selAud && aud && [...selAud.options].some(o => o.value === aud)) {selAud.value = aud;selAud.disabled=true;}
  const rs = sesionPistoleo?.razonSocial || HTC.Local.getItem('htc_razon_social_activa') || '';
  const selRs = document.getElementById('selRazonSocialPistoleo');
  if (selRs && rs && [...selRs.options].some(o => o.value === rs)) selRs.value = rs;
  const tienda = sesionPistoleo?.sucursal || HTC.Local.getItem('htc_tienda_activa') || '';
  if (tienda) seleccionarTiendaEnDropdown(tienda);
}

function actualizarBadgesContextoPistoleo() {
  if (!sesionPistoleo) return;
  sesionPistoleo.sucursal = normSuc(sesionPistoleo.sucursal);
  seleccionarTiendaEnDropdown(sesionPistoleo.sucursal);
  const rs = normCat(sesionPistoleo.razonSocial || document.getElementById('selRazonSocialPistoleo')?.value) || '';
  const bTienda = document.getElementById('badgeTiendaPistoleo');
  if (bTienda) bTienda.innerText = rs ? `🏪 ${sesionPistoleo.sucursal} · ${rs}` : `🏪 ${sesionPistoleo.sucursal}`;
}

function guardarEstadoDeshacerLocal() {
  HTC.Local.setItem('htc_seriales_deshechos', JSON.stringify([...serialesDeshechosLocal]));
  HTC.Local.setItem('htc_ajustes_deshacer_plu', JSON.stringify(ajustesDeshacerPorPlu));
  HTC.Local.setItem('htc_sobrantes_eliminados', JSON.stringify([...sobrantesEliminadosLocal]));
}

function restaurarMarcasSesion92_() {
  const m=sesionPistoleo?.marcasLocales92 || {};
  plusConFotoPedida=new Set(m.fotos||[]); serialesDeshechosLocal=new Set(m.seriales||[]);
  ajustesDeshacerPorPlu={...(m.ajustes||{})}; sobrantesEliminadosLocal=new Set(m.sobrantes||[]);
}

function normalizarContadorCarrilUnico92_(s){
  const carriles=[...new Set((s?.mitadesCargadas||[]).map(x=>String(x).replace(/_/g,' ')))];
  if(carriles.length!==1||!['AUDITOR 1','AUDITOR 2'].includes(carriles[0]))return false;
  let cambio=false;
  for(const i of s.items||[]){
    const teo=(i.serialesTeoricos||[]).map(normalizarClavePistoleo),esc=(i.serialesEscaneados||[]).map(normalizarClavePistoleo);
    if(!teo.length||new Set(teo).size!==teo.length||new Set(esc).size!==esc.length||esc.some(x=>!x||!teo.includes(x))||Number(i.cantFisica)!==esc.length)continue;
    const nuevo={[carriles[0]]:esc.length};
    if(JSON.stringify(i.fisicoPorAuditor||{})!==JSON.stringify(nuevo)){i.fisicoPorAuditor=nuevo;cambio=true;}
  }
  return cambio;
}

function guardarSesionPistoleoLocal() {
  if (!sesionPistoleo) return Promise.resolve(false);
  sesionPistoleo.sucursal = normSuc(sesionPistoleo.sucursal);
  normalizarContadorCarrilUnico92_(sesionPistoleo);
  sesionPistoleo.marcasLocales92={fotos:[...plusConFotoPedida],seriales:[...serialesDeshechosLocal],ajustes:{...ajustesDeshacerPorPlu},sobrantes:[...sobrantesEliminadosLocal]};
  const respaldo = window.HTC?.Storage ? HTC.Storage.guardarSesion(sesionPistoleo) : Promise.resolve(false);
  try {
    const ligera = {
      ...sesionPistoleo,
      items: (sesionPistoleo.items || []).map(({ foto1, foto2, ...resto }) => resto)
    };
    HTC.Local.setItem('htc_sesion_pistoleo', JSON.stringify(ligera));
    const key = claveSesionPorSede(sesionPistoleo.sucursal);
    if (key) HTC.Local.setItem(key, JSON.stringify(ligera));
  } catch (e) { HTC.Storage?.fail(e); }
  return respaldo;
}

const marcarPluFotoPedida = (cod) => { const c = normalizarClavePistoleo(cod); if (c) { plusConFotoPedida.add(c); HTC.Local.setItem('htc_plus_foto_pedida', JSON.stringify([...plusConFotoPedida])); } };
const quitarMarcaPluFotoPedida = (cod) => { const c = normalizarClavePistoleo(cod); if (c) { plusConFotoPedida.delete(c); HTC.Local.setItem('htc_plus_foto_pedida', JSON.stringify([...plusConFotoPedida])); } };

// ============================================================================
// 4. CÁLCULO DE FALTANTES, BAJAS Y CONSOLIDACIÓN ENTRE AUDITORES
// ============================================================================
function calcularUnidadesBajaItem(it) {
  const sBaja = (it.serialesBaja || []).length;
  if (sBaja > 0) return sBaja;
  return String(it.estado || '').trim().toUpperCase() === 'BAJA' ? Number(it.cantFisica || 0) : 0;
}

function calcularCostoBajaItem(it) {
  const sBaja = it.serialesBaja || [];
  if (sBaja.length > 0 && it.costosPorSerial) {
    return sBaja.reduce((acc, s) => acc + Number(it.costosPorSerial[normalizarClavePistoleo(s)] ?? it.costoUnit ?? 0), 0);
  }
  return calcularUnidadesBajaItem(it) * Number(it.costoUnit || 0);
}

function calcularCostoFaltanteItem(item) {
  const diff = Math.max(0, Number(item.cantTeorica || 0) - Number(item.cantFisica || 0));
  if (diff <= 0) return 0;
  if (item.costosPorSerial && Object.keys(item.costosPorSerial).length > 0 && (item.serialesTeoricos || []).length > 0) {
    const escSet = new Set((item.serialesEscaneados || []).map(normalizarClavePistoleo));
    const pendientes = item.serialesTeoricos.filter(s => !escSet.has(normalizarClavePistoleo(s)));
    if (pendientes.length > 0) {
      return pendientes.reduce((acc, s) => acc + Number(item.costosPorSerial[normalizarClavePistoleo(s)] ?? item.costoUnit ?? 0), 0);
    }
  }
  return diff * Number(item.costoUnit || 0);
}

function recalcularFisicoItem(item) {
  item.fisicoPorAuditor = item.fisicoPorAuditor || {};
  item.serialesBaja = [...new Set((item.serialesBaja || []).map(normalizarClavePistoleo).filter(Boolean))];
  if (item.serialesTeoricos?.length > 0) {
    item.cantTeorica = item.serialesTeoricos.length;
    item.serialesBaja.forEach(sb => { if (!item.serialesEscaneados.includes(sb)) item.serialesEscaneados.push(sb); });
    item.cantFisica = Math.min(item.cantTeorica, item.serialesEscaneados.length);
    return;
  }
  const sumaAud = Object.values(item.fisicoPorAuditor).reduce((a, b) => a + (Number(b) || 0), 0);
  const minPorBaja = String(item.estado || '').trim().toUpperCase() === 'BAJA' ? Math.max(1, Number(item.cantFisica || 0)) : 0;
  item.cantFisica = Math.min(Number(item.cantTeorica || 0), Math.max(sumaAud, (item.serialesEscaneados || []).length, Number(item.cantFisica || 0), minPorBaja));
}

// 12-A9: impedir que una recuperación amplíe o reduzca el alcance fijado.
function firmaAlcanceLocal92_(s) {
  const a=s?.alcance92;
  if(a==null || (a.tipo==='TOTAL' && Array.isArray(a.codigos) && !a.codigos.length))return 'TOTAL';
  if(a.tipo!=='CICLICO'||!Array.isArray(a.codigos)||!a.codigos.length)throw Error('Alcance local inválido');
  const codigos=a.codigos.map(normalizarClavePistoleo).sort();
  const items=(s.items||[]).map(i=>normalizarClavePistoleo(i.codigo)).sort();
  if(codigos.some(c=>!c)||new Set(codigos).size!==codigos.length||JSON.stringify(codigos)!==JSON.stringify(items))throw Error('Alcance local incompleto o duplicado');
  return JSON.stringify(codigos);
}
function verificarAlcanceLocal92_(base,entrante){
  const a=firmaAlcanceLocal92_(base),b=firmaAlcanceLocal92_(entrante);
  if(a!==b)throw Error('No se pueden mezclar alcances de inventario distintos');
  return a!=='TOTAL';
}
function consolidarSesionesInventarioTotal(base, entrante, precioRemoto=false) {
  if (!base) { if (entrante) { firmaAlcanceLocal92_(entrante); entrante.sucursal = normSuc(entrante.sucursal); } return entrante; }
  if (!entrante) { firmaAlcanceLocal92_(base); base.sucursal = normSuc(base.sucursal); return base; }
  const sucBase = normSuc(base.sucursal), sucEntrante = normSuc(entrante.sucursal);
  if (sucBase && sucEntrante && sucBase !== sucEntrante) return base;
  if(base.auditoriaId92&&entrante.auditoriaId92&&base.auditoriaId92!==entrante.auditoriaId92)throw Error('No se pueden mezclar auditorías distintas');

  const ciclico92=verificarAlcanceLocal92_(base,entrante);
  const mapa = new Map();
  const unir = (it) => {
    const cod = normalizarClavePistoleo(String(it.codigo || '').split('(')[0]);
    if (!cod) return;
    const serTeo = [...new Set((it.serialesTeoricos || []).map(normalizarClavePistoleo).filter(Boolean))];
    const serBaja = [...new Set((it.serialesBaja || []).map(normalizarClavePistoleo).filter(Boolean))];
    const serEsc = [...new Set([...(it.serialesEscaneados || []), ...serBaja].map(normalizarClavePistoleo).filter(Boolean))]
      .filter(s => !serialesDeshechosLocal.has(`${cod}|${s}`));
    const f1 = (it.foto1 && it.foto1 !== 'OK') ? it.foto1 : '';
    const f2 = (it.foto2 && it.foto2 !== 'OK') ? it.foto2 : '';
    const yaPedida = Boolean(it.fotoSolicitadaPLU || f1 || f2 || String(it.estado || '').toUpperCase() === 'BAJA' || plusConFotoPedida.has(cod));

    if (!mapa.has(cod)) {
      const nuevo = {
        ...it, codigo: cod, descripcion: repararCodificacionTextoHTC(it.descripcion),
        familia: normCat(it.familia, 'SIN FAMILIA'), categoria: normCat(it.categoria, 'SIN CATEGORIA'),
        cantTeorica: serTeo.length || Number(it.cantTeorica || 0), cantFisica: Number(it.cantFisica || 0),
        precioVenta: Number(it.precioVenta || it.precio || 0),
        fisicoPorAuditor: { ...(it.fisicoPorAuditor || {}) }, costosPorSerial: { ...(it.costosPorSerial || {}) },
        serialesTeoricos: serTeo, serialesEscaneados: serEsc, serialesBaja: serBaja,
        foto1: f1, foto2: f2, fotoSolicitadaPLU: yaPedida
      };
      recalcularFisicoItem(nuevo);
      mapa.set(cod, nuevo);
      return;
    }

    const act = mapa.get(cod);
    if (act.familia === 'SIN FAMILIA' && it.familia) act.familia = normCat(it.familia, 'SIN FAMILIA');
    if (act.categoria === 'SIN CATEGORIA' && it.categoria) act.categoria = normCat(it.categoria, 'SIN CATEGORIA');
    act.costosPorSerial = { ...(act.costosPorSerial || {}), ...(it.costosPorSerial || {}) };
    act.serialesTeoricos = [...new Set([...(act.serialesTeoricos || []), ...serTeo])];
    act.cantTeorica = act.serialesTeoricos.length || Math.max(act.cantTeorica, Number(it.cantTeorica || 0));
    act.serialesBaja = [...new Set([...(act.serialesBaja || []), ...serBaja])];
    act.serialesEscaneados = [...new Set([...(act.serialesEscaneados || []), ...serEsc, ...act.serialesBaja])]
      .filter(s => !serialesDeshechosLocal.has(`${cod}|${s}`));

    act.fisicoPorAuditor = act.fisicoPorAuditor || {};
    Object.entries(it.fisicoPorAuditor || {}).forEach(([aud, c]) => { act.fisicoPorAuditor[aud] = Math.max(Number(act.fisicoPorAuditor[aud] || 0), Number(c || 0)); });

    if (act.serialesTeoricos.length > 0) {
      act.cantFisica = Math.min(act.cantTeorica, act.serialesEscaneados.length);
    } else {
      const sumaAud = Object.values(act.fisicoPorAuditor).reduce((a, b) => a + (Number(b) || 0), 0);
      const calc = Math.max(Number(act.cantFisica || 0), Number(it.cantFisica || 0), act.serialesEscaneados.length, sumaAud);
      act.cantFisica = Math.max(0, Math.min(act.cantTeorica, calc - Number(ajustesDeshacerPorPlu[cod] || 0)));
    }
    act.dias = Math.max(Number(act.dias || 0), Number(it.dias || 0));
    if (Number(it.costoUnit || 0) > 0 && !act.costoUnit) act.costoUnit = Number(it.costoUnit);
    // Una base reimportada nunca cambia la valoración existente. La nube confirmada prevalece.
    if (precioRemoto && it.__precioRemoto92) {
      // La marca confirmada por el servidor prevalece, incluso al reabrir.
      if(it.conciliacion92)act.conciliacion92=JSON.parse(JSON.stringify(it.conciliacion92));
      else delete act.conciliacion92;
      for(const k of ['precioVenta','precioLike','ivaMaestro','versionPrecio','fuentePrecio']) { if(Object.prototype.hasOwnProperty.call(it,k)) act[k]=it[k]; else delete act[k]; }
    }
    if (!act.foto1 && f1) act.foto1 = f1;
    if (!act.foto2 && f2) act.foto2 = f2;
    if (yaPedida || act.foto1 || act.foto2) act.fotoSolicitadaPLU = true;
    if (it.estado && it.estado !== 'Bueno / funcional') act.estado = it.estado;
    if (!act.observacion && it.observacion && it.observacion !== 'Caja deteriorada y con polvo.') act.observacion = it.observacion;
  };

  (base.items || []).forEach(unir);
  (entrante.items || []).forEach(it=>unir(precioRemoto?{...it,__precioRemoto92:true}:it));
  for(const it of mapa.values())delete it.__precioRemoto92;

  const itemsCons = [...mapa.values()];
  const codsOk = new Set(itemsCons.map(i => normalizarClavePistoleo(i.codigo)));
  const sersOk = new Set();
  itemsCons.forEach(i => { (i.serialesTeoricos || []).forEach(s => sersOk.add(normalizarClavePistoleo(s))); (i.serialesEscaneados || []).forEach(s => sersOk.add(normalizarClavePistoleo(s))); });

  const sobMapa = new Map();
  [...(base.sobrantes || []), ...(entrante.sobrantes || [])].forEach(s => {
    const cSob = normalizarClavePistoleo(s.codigo), sSob = normalizarClavePistoleo(s.serial), key = `${cSob}|${sSob}`;
    if (ciclico92 && !codsOk.has(cSob)) throw Error('Sobrante fuera del alcance cíclico');
    if (sobrantesEliminadosLocal.has(key) || (!ciclico92 && codsOk.has(cSob)) || sersOk.has(sSob) || sersOk.has(cSob)) return;
    if (!sobMapa.has(key)) sobMapa.set(key, { ...s, codigo: cSob, serial: sSob });
    else { const prev = sobMapa.get(key); prev.sobrante = Math.max(Number(prev.sobrante || 0), Number(s.sobrante || 0)); prev.costoUnit = Number(s.costoUnit || prev.costoUnit || 0); prev.valorSobrante = prev.sobrante * prev.costoUnit; }
  });

  const crucesMap = new Map();
  [...(base.cruces || []), ...(entrante.cruces || [])].forEach(c => crucesMap.set(`${c.codigoSobrante}|${c.serialSobrante}|${c.codigoFaltante}`, c));

  const consolidada={
    ...base, ...entrante, sucursal: sucEntrante || sucBase,
    ...((base.auditoriaId92||entrante.auditoriaId92)?{auditoriaId92:base.auditoriaId92||entrante.auditoriaId92}:{}),
    auditor: base.auditor || entrante.auditor, marcasLocales92: base.marcasLocales92 || {},
    razonSocial: normCat(entrante.razonSocial || base.razonSocial || HTC.Local.getItem('htc_razon_social_activa') || ''),
    mitadesCargadas: [...new Set([...(base.mitadesCargadas || []), ...(entrante.mitadesCargadas || []), base.auditor, entrante.auditor].filter(Boolean))],
    items: itemsCons, sobrantes: [...sobMapa.values()], cruces: [...crucesMap.values()]
  };
  normalizarContadorCarrilUnico92_(consolidada);
  return consolidada;
}

// ============================================================================
// 5. INICIALIZACIÓN, AUTO-RECUPERACIÓN DE SESIÓN Y SINCRONIZACIÓN EN VIVO
// ============================================================================
async function inicializarModuloPistoleo() {
  try { await HTC.Auth.consultarCatalogo92(); } catch(e) { poblarTodasLasTiendasPistoleo(); return alert('No se pudieron verificar las tiendas autorizadas.'); }
  if(sesionPistoleo && !HTC.Auth.sedesPerfilEjecucion92().includes(normSuc(sesionPistoleo.sucursal))) {
    // Detach only the in-memory view; persisted backups remain intact.
    sesionPistoleo=null;restaurarMarcasSesion92_();
    document.getElementById('zonaTrabajoPistoleo')?.classList.add('d-none');
    document.getElementById('panelFotoInmediataPistoleo')?.classList.add('d-none');
  }
  if (!sesionPistoleo?.items?.length) {
    const tiendaAct = normSuc(HTC.Auth.getUsuarioActual()?.tiendaRegional || HTC.Local.getItem('htc_tienda_activa') || '');
    if(tiendaAct && HTC.Auth.sedesPerfilEjecucion92().includes(tiendaAct)){
      try {
        const rec=await leerRespaldoSeguro92_(tiendaAct);
        if(rec?.items?.length){sesionPistoleo=rec;restaurarMarcasSesion92_();}
      } catch(e){HTC.Storage.fail(e);alert('No se pudo recuperar el respaldo local. No se reemplazará por una copia incompleta.');return;}
    }
  }
  montarSelectorAlcance92_();
  restaurarAuditorActivoUI();
  setTimeout(poblarTodasLasTiendasPistoleo, 800);
  aplicarEtiquetasMinDiasPistoleo();
  if (sesionPistoleo?.items?.length) { sesionPistoleo.sucursal = normSuc(sesionPistoleo.sucursal); restaurarUIPistoleo(); }
  const bdgInit = document.getElementById('badgeSyncVivoPistoleo');
  if (bdgInit) bdgInit.innerText = "⚪ Por verificar";
  HTC.Storage.actualizarIndicadorRed();
  if (!window.intervaloSyncPistoleo) {
    window.intervaloSyncPistoleo = setInterval(async () => {
      if (vistaActual === 'pistoleo' && sesionPistoleo && !syncVivoEnCurso && !unirseASesionVivo.enCurso315 && !document.hidden) {
        syncVivoEnCurso = true;
        const hora = new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        try {
          const sesionConsultada=sesionPistoleo;
          const d = await (await apiFetch(API_URL + "?sucursal=" + encodeURIComponent(sesionConsultada.sucursal))).json();
          if(sesionPistoleo!==sesionConsultada || vistaActual!=='pistoleo' || unirseASesionVivo.enCurso315)return;
          if (!d.ok) throw Error(d.error || "Consulta rechazada");
          if (d.sesionVivo && normSuc(d.sesionVivo.sucursal) === normSuc(sesionPistoleo.sucursal)) fusionarProgresoEnVivo(d.sesionVivo);
          const bdg = document.getElementById('badgeSyncVivoPistoleo');
          if (bdg) HTC.Storage.actualizarIndicadorRed();
        } catch (e) {
          const bdg = document.getElementById('badgeSyncVivoPistoleo');
          if (bdg) HTC.Storage.fail(e);
        } finally { syncVivoEnCurso = false; }
      }
    }, 4500);
  }
  setTimeout(() => enfocarPistola(), 120);
}

const enfocarPistola = () => { const inp = document.getElementById('inputPistolaBarcode'); if (inp && vistaActual === 'pistoleo') inp.focus(); };

function obtenerCampoFilaLike(cleanObj, posiblesClaves) {
  const norm = (s) => repararCodificacionTextoHTC(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
  const keys = Object.keys(cleanObj);
  for (const buscada of posiblesClaves) {
    const target = norm(buscada);
    const k = keys.find(key => norm(key) === target);
    if (k !== undefined && String(cleanObj[k] ?? '').trim() !== '') return cleanObj[k];
  }
  return '';
}

// 12-A6: prevalidación de alcance cíclico, sin alterar una sesión activa.
function prepararVistaCiclica92_(items, texto) {
  const seleccion=String(texto||'').split(/[\s,;]+/).map(normalizarClavePistoleo).filter(Boolean);
  if(!seleccion.length)throw Error('Ingrese los PLU del ciclo');
  if(new Set(seleccion).size!==seleccion.length)throw Error('PLU repetido en el ciclo');
  const mapa=new Map(items.map(i=>[normalizarClavePistoleo(i.codigo),i]));
  if(seleccion.some(c=>!mapa.has(c)))throw Error('PLU seleccionado no existe en el maestro LIKE');
  const elegidos=seleccion.map(c=>mapa.get(c));
  return {codigos:seleccion,referencias:elegidos.length,unidades:elegidos.reduce((n,i)=>n+Number(i.cantTeorica||0),0)};
}
function montarSelectorAlcance92_(){
  const destino=document.getElementById('alcanceAjustes92');
  if(!destino||document.getElementById('tipoInventario92'))return;
  const panel=document.createElement('div');panel.className='border rounded-3 p-2 bg-light';
  panel.innerHTML='<label for="tipoInventario92" class="form-label small fw-bold">Alcance de nueva auditoría</label><select id="tipoInventario92" class="form-select form-select-sm"><option value="TOTAL">Inventario total (flujo actual)</option><option value="CICLICO">Inventario cíclico</option></select><div id="panelCiclico92" hidden><label for="plusCiclico92" class="form-label small mt-2">PLU separados por espacios, comas o líneas</label><textarea id="plusCiclico92" class="form-control form-control-sm" rows="3"></textarea><small class="text-muted">Se abrirá una auditoría limitada a los PLU seleccionados.</small></div>';
  destino.appendChild(panel);
  const tipo=panel.querySelector('#tipoInventario92');
  tipo.addEventListener('change',()=>{panel.querySelector('#panelCiclico92').hidden=tipo.value!=='CICLICO';});
}

function subirYUnirMitadLike() {
  const file = document.getElementById('inputExcelLike')?.files[0];
  const tipo92=document.getElementById('tipoInventario92')?.value||'TOTAL';
  const seleccion92=document.getElementById('plusCiclico92')?.value||'';
  const auditorMitad = obtenerAuditorActivoPistoleo();
  const razonSocialSel = normCat(document.getElementById('selRazonSocialPistoleo')?.value || '');
  let tiendaNombre = normSuc(document.getElementById('txtTiendaPistoleo')?.value || '');
  const msg = document.getElementById('msgCargaLike');

  if (!HTC.Auth.sedesPerfilEjecucion92().includes(tiendaNombre)) { msg.innerText='Selecciona una sede autorizada.'; return; }
  if(tipo92==='CICLICO'&&!file){msg.innerText='Selecciona el Excel LIKE para abrir el ciclo.';return;}
  if (!file) { msg.innerText = '📡 Unificando avances actuales desde Google Sheets...'; unirseASesionVivo(); return; }

  msg.innerText = `Leyendo base total de ${auditorMitad} y cruzando avances...`;
  const reader = new FileReader();
  reader.onerror = () => { msg.innerText = '⚠️ No se pudo leer el archivo. Verifica que no esté abierto en Excel.'; };
  reader.onload = async function(e) {
    try {
      const wb = XLSX.read(e.target.result, { type: 'array', raw: true });
      const hoja = wb.SheetNames.includes('Toma(pistoleo)') ? 'Toma(pistoleo)' : wb.SheetNames[0];
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[hoja], { defval: '', raw: true });
      const mapa = {}, vistos = new Set();
      let rsDetectada = razonSocialSel;

      rows.forEach((r) => {
        const clean = Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim(), v]));
        const sucRaw = String(obtenerCampoFilaLike(clean, ['Sucursal', 'Tienda', 'Sede', 'Punto de Venta']) || '').trim().toUpperCase();
        if (!sucRaw || sucRaw.includes('REGISTROS')) return;
        const codigo = normalizarClavePistoleo(String(obtenerCampoFilaLike(clean, ['Código Producto', 'Codigo Producto', 'Codigo', 'PLU']) || '').split('(')[0]);
        const serial = normalizarClavePistoleo(obtenerCampoFilaLike(clean, ['Serial 1', 'Serial', 'Serial1', 'IMEI']));
        const desc = repararCodificacionTextoHTC(String(obtenerCampoFilaLike(clean, ['Producto', 'Descripcion', 'Descripción', 'Nombre']) || '').trim());
        const sucFila = normSuc(sucRaw);
        const rsFila = normCat(obtenerCampoFilaLike(clean, ['Razon Social', 'Razón Social', 'Empresa']));
        if (!rsDetectada && rsFila) rsDetectada = rsFila;
        if (!tiendaNombre && sucFila) { tiendaNombre = sucFila; seleccionarTiendaEnDropdown(tiendaNombre); }
        if (sucFila !== tiendaNombre) throw Error("Excel contiene otra sede: " + sucFila);
        if (!codigo || codigo === '0' || !desc || desc === '0') return;
        if (serial && serial !== 'NAN' && serial !== 'NONE') { if (vistos.has(`${codigo}|${serial}`)) return; vistos.add(`${codigo}|${serial}`); }

        const dias = parsearNumeroLikeSeguro(obtenerCampoFilaLike(clean, ['Dias en inventario', 'Días en inventario', 'Antiguedad', 'Antigüedad']) || 0);
        const costo = parsearNumeroLikeSeguro(obtenerCampoFilaLike(clean, ['Costo de compra', 'Costo']) || 0);
        const precioVenta = parsearNumeroLikeSeguro(obtenerCampoFilaLike(clean, ['Precio de venta', 'Precio Venta', 'PVP', 'Precio', 'Valor Venta']) || 0);
        const estadoExcel = String(obtenerCampoFilaLike(clean, ['Novedades(estado)', 'Estado']) || '').trim();
        const obsExcel = String(obtenerCampoFilaLike(clean, ['Observacion', 'Observación']) || '').trim();
        const cantFila = parsearNumeroLikeSeguro(obtenerCampoFilaLike(clean, ['Existencias', 'Existencia', 'Cantidad']) || 1) || 1;

        if (!mapa[codigo]) {
          mapa[codigo] = {
            codigo, descripcion: desc,
            categoria: normCat(obtenerCampoFilaLike(clean, ['Categoria', 'Categoría', 'Subcategoria']), 'SIN CATEGORIA'),
            familia: normCat(obtenerCampoFilaLike(clean, ['Familia']), 'SIN FAMILIA'),
            cantTeorica: 0, cantFisica: 0, fisicoPorAuditor: {}, costosPorSerial: {},
            serialesTeoricos: [], serialesEscaneados: [], serialesBaja: [],
            dias, costoUnit: costo, precioVenta, estado: estadoExcel || 'Bueno / funcional',
            observacion: obsExcel || 'Caja deteriorada y con polvo.', obsAdicional: '', esEstadoOtro: false,
            fotoSolicitadaPLU: estadoExcel.toUpperCase() === 'BAJA' || plusConFotoPedida.has(codigo), foto1: '', foto2: ''
          };
        }
        if (dias > mapa[codigo].dias) mapa[codigo].dias = dias;
        if (costo > 0 && !mapa[codigo].costoUnit) mapa[codigo].costoUnit = costo;
        if (precioVenta > 0 && !mapa[codigo].precioVenta) mapa[codigo].precioVenta = precioVenta;
        if (serial && serial !== 'NAN' && serial !== 'NONE') {
          if (!mapa[codigo].serialesTeoricos.includes(serial)) mapa[codigo].serialesTeoricos.push(serial);
          mapa[codigo].costosPorSerial[serial] = costo;
          mapa[codigo].cantTeorica = mapa[codigo].serialesTeoricos.length;
        } else { mapa[codigo].cantTeorica += cantFila; }
      });

      let items = Object.values(mapa);
      if (!items.length) { msg.innerText = '⚠️ No se encontraron productos válidos en ese Excel.'; return; }
      let alcance92;
      if(tipo92==='CICLICO'){
        const alcance=prepararVistaCiclica92_(items,seleccion92);
        if(!window.confirm(`Abrir ciclo de ${alcance.referencias} PLU y ${alcance.unidades} unidades teóricas?`))return;
        alcance92={tipo:'CICLICO',codigos:alcance.codigos};
        items=items.filter(i=>alcance92.codigos.includes(normalizarClavePistoleo(i.codigo)));
      }

      let precioAviso='';
      try {
        await HTC.Precios.refresh();
      } catch(e) {
        HTC.Precios.clear();
        precioAviso=' · Maestro no confirmado; precios LIKE o pendientes';
      }
      const crucePrecio=HTC.Precios.aplicarInventario(items);
      const sucursalFinal = normSuc(tiendaNombre || 'TIENDA');
      seleccionarTiendaEnDropdown(sucursalFinal);
      if (rsDetectada) HTC.Local.setItem('htc_razon_social_activa', rsDetectada);

      let sesionNueva = { ...(alcance92?{alcance92}:{}), minDias:120, sucursal: sucursalFinal, razonSocial: rsDetectada, auditor: auditorMitad, mitadesCargadas: [auditorMitad], items, sobrantes: [], cruces: [] };
      const baseImportada = JSON.parse(JSON.stringify(sesionNueva));
      const sesionPrevia = (sesionPistoleo && normSuc(sesionPistoleo.sucursal) === sucursalFinal)
        ? sesionPistoleo
        : await leerRespaldoSeguro92_(sucursalFinal);
      if(sesionPistoleo && normSuc(sesionPistoleo.sucursal)!==sucursalFinal && !await guardarSesionPistoleoLocal())throw Error("Respaldo local no confirmado");
      const origenApertura=sesionPistoleo, subApertura=HTC.GoogleAuth.usuario()?.sub;
      const vigenteApertura=()=>HTC.GoogleAuth.approved()&&HTC.GoogleAuth.usuario()?.sub===subApertura&&sesionPistoleo===origenApertura&&obtenerAuditorActivoPistoleo()===auditorMitad&&normSuc(document.getElementById('txtTiendaPistoleo')?.value)===sucursalFinal;
      if(!navigator.onLine||!vigenteApertura())throw Error('La apertura requiere conexión y sesión vigente');
      const pedirApertura=async body=>{const r=await apiFetch(API_URL,{method:'POST',body:JSON.stringify(body)});if(!r.ok)throw Error('HTTP '+r.status);const d=await r.json();if(!d.ok)throw Error(d.error||'Apertura no confirmada');return d;};
      const prep=await pedirApertura({accion:'preparar_apertura92',sucursal:sucursalFinal});
      if(!vigenteApertura()||prep.sucursal!==sucursalFinal||! /^[a-f0-9]{64}$/.test(prep.baseApertura92||''))throw Error('Apertura no verificable');
      if(sesionPrevia&&(!prep.activa||String(sesionPrevia.auditoriaId92||'')!==String(prep.auditoriaId92||'')))throw Error('Respaldo local de otra auditoría; no se mezcló ni eliminó');
      if(sesionPrevia)verificarAlcanceLocal92_(sesionPrevia,baseImportada);
      baseImportada.auditoriaId92=prep.auditoriaId92||'';
      const apertura=await pedirApertura({accion:'iniciar_sesion_vivo',sesion:baseImportada,eventId:HTC.Storage.id(),baseApertura92:prep.baseApertura92});
      if(!vigenteApertura()||!apertura.sesion||normSuc(apertura.sesion.sucursal)!==sucursalFinal||(!prep.activa&&!apertura.sesion.auditoriaId92)||(prep.activa&&String(apertura.sesion.auditoriaId92||'')!==String(prep.auditoriaId92||'')))throw Error('Apertura no confirmada en esta pantalla; recupera desde nube');
      if(!sesionPistoleo || normSuc(sesionPistoleo.sucursal)!==sucursalFinal){sesionPistoleo=sesionPrevia;restaurarMarcasSesion92_();}
      sesionNueva.auditoriaId92=apertura.sesion.auditoriaId92||'';
      if (sesionPrevia && normSuc(sesionPrevia.sucursal) === sucursalFinal) {sesionNueva.minDias=sesionPrevia.minDias||120;sesionNueva = consolidarSesionesInventarioTotal(sesionPrevia, sesionNueva);}

      sesionPistoleo = consolidarSesionesInventarioTotal(sesionNueva,apertura.sesion,true);
      if(!await guardarSesionPistoleoLocal())throw Error("Respaldo local no confirmado; recupera desde nube");
      restaurarUIPistoleo();
      if (typeof poblarSucursales === 'function') poblarSucursales();
      const und = items.reduce((a, b) => a + Number(b.cantTeorica || 0), 0);
      msg.innerText = `✅ Base cargada (${auditorMitad}): ${items.length} refs (${und} und.) en ${sesionPistoleo.sucursal}. · Maestro: ${crucePrecio.matched}/${crucePrecio.total} PLU en archivo${precioAviso}`;
      enfocarPistola();

      msg.innerText += " · Apertura confirmada en nube";
    } catch (err) { msg.innerText = '⚠️ Error al leer el Excel: ' + (err?.message || 'formato inválido.'); }
  };
  reader.readAsArrayBuffer(file);
}

async function unirseASesionVivo() {
  const msg = document.getElementById('msgCargaLike');
  const sucSel = normSuc(document.getElementById('txtTiendaPistoleo')?.value || sesionPistoleo?.sucursal || '');
  if(!HTC.Auth.sedesPerfilEjecucion92().includes(sucSel))return alert('Sede no autorizada');
  if(unirseASesionVivo.enCurso315)return;
  unirseASesionVivo.enCurso315=true;
  msg.innerText = '📡 Conectando y cruzando avances desde Google Sheets...';
  try {
    if (!sucSel) { msg.innerText = "Selecciona una sede antes de consultar."; return; }
    const anterior=sesionPistoleo;
    if(anterior && normSuc(anterior.sucursal)!==sucSel && !await guardarSesionPistoleoLocal())throw Error('Respaldo local no confirmado');
    const local=anterior && normSuc(anterior.sucursal)===sucSel ? anterior : await leerRespaldoSeguro92_(sucSel);
    const data = await (await apiFetch(API_URL + "?sucursal=" + encodeURIComponent(sucSel))).json();
    if(!data.ok)throw Error(data.error||'Consulta rechazada');
    if(sesionPistoleo!==anterior || normSuc(document.getElementById('txtTiendaPistoleo')?.value || sucSel)!==sucSel)throw Error('Cambió la sesión durante la consulta');
    if (!data.sesionVivo?.items?.length) { msg.innerText = '⚠️ Aún no hay inventario cargado en la nube.'; return; }
    const sucRem = normSuc(data.sesionVivo.sucursal);
    if (sucSel && sucRem && sucSel !== sucRem) {
      msg.innerText = `⚠️ En la nube está cargada ${sucRem}, pero tienes seleccionada ${sucSel}. Selecciona ${sucRem} para unirte.`;
      return;
    }
    // Las marcas de deshacer pertenecen a la sede recuperada, no a la anterior.
    sesionPistoleo=local;
    restaurarMarcasSesion92_();
    sesionPistoleo=consolidarSesionesInventarioTotal(local,data.sesionVivo,true);
    seleccionarTiendaEnDropdown(sucRem);
    if(!await guardarSesionPistoleoLocal())throw Error('Respaldo local no confirmado');
    restaurarUIPistoleo();
    if (typeof poblarSucursales === 'function') poblarSucursales();
    msg.innerText = `✅ Conectado y cruzado en ${sesionPistoleo.sucursal} (${sesionPistoleo.items.length} refs).`;
    enfocarPistola();
  } catch (e) { HTC.Storage.fail(e); msg.innerText = '⚠️ No se confirmó la recuperación: '+e.message; }
  finally { unirseASesionVivo.enCurso315=false; }
}

function enviarDisparoEnVivo(payload) {
  if (!sesionPistoleo?.sucursal) return;
  const aud = obtenerAuditorActivoPistoleo();
  const perfil = window.HTC?.Auth ? HTC.Auth.getUsuarioActual() : null;

  const eventId = HTC.Storage.id();
  const body = {accion:'sync_disparo_vivo',sucursal:normSuc(sesionPistoleo.sucursal),auditor:aud,...payload,eventId,auditoriaId92:sesionPistoleo.auditoriaId92||''};
  HTC.Storage.encolar(body).then(() => {
    if (payload.codigo && ['ITEM_OK','DESHACER_ITEM','SOBRANTE','ELIMINAR_SOB'].includes(payload.tipo)) return HTC.Storage.encolarLectura({
      sucursal:body.sucursal,auditoriaId92:body.auditoriaId92,carril:aud.replace(/\s+/g,'_'),auditor:perfil?.nombre||aud,codigo:payload.codigo,descripcion:payload.descripcion||'',delta:['DESHACER_ITEM','ELIMINAR_SOB'].includes(payload.tipo)?-1:1,modo:payload.modo||'PISTOLA',estado:payload.estado||'',observacion:payload.observacion||''});
  }).catch(HTC.Storage.fail);
}

function fusionarProgresoEnVivo(remoto) {
  if(reinicioEnCurso92)return;
  if (!sesionPistoleo || !remoto || normSuc(remoto.sucursal) !== normSuc(sesionPistoleo.sucursal) || !HTC.Auth.sedesPerfilEjecucion92().includes(normSuc(remoto.sucursal))) return;
  const firma = (s) => JSON.stringify({ items: s.items.map(i => [i.codigo, i.cantTeorica, i.cantFisica, i.fisicoPorAuditor, i.serialesEscaneados, i.serialesBaja, i.foto1, i.foto2, i.estado, i.precioVenta, i.versionPrecio, i.ivaMaestro, i.fuentePrecio, i.precioLike, i.conciliacion92]), sobrantes: s.sobrantes, cruces: s.cruces });
  const antes = firma(sesionPistoleo);
  const idAntes=sesionPistoleo.auditoriaId92;
  const diasAntes=MIN_DIAS_COMITE;
  const consolidada315 = consolidarSesionesInventarioTotal(sesionPistoleo, remoto, true);
  // Una consulta idéntica no invalida operaciones que conservan la referencia activa.
  if(JSON.stringify(consolidada315)!==JSON.stringify(sesionPistoleo))sesionPistoleo=consolidada315;
  aplicarCriterioSesion92_(remoto.minDias);
  if (antes !== firma(sesionPistoleo)||diasAntes!==MIN_DIAS_COMITE||idAntes!==sesionPistoleo.auditoriaId92) {
    guardarSesionPistoleoLocal();
    actualizarKPIsPistoleo();
    const txtBusq = document.getElementById('inputBuscarPistoleado')?.value || '';
    if (txtBusq) buscarProductoPistoleado(txtBusq);
  }
}

// ============================================================================
// 6. CONTROLES DE MODO (OBSOLESCENCIA, FOTOS, DÍAS Y REINICIO)
// ============================================================================
function actualizarBotonFotosUI() {
  const btn = document.getElementById('btnToggleFotos120');
  if (!btn) return;
  btn.className = pedirFotosActivo ? 'btn-toggle-fotos-estado modo-on w-100 py-1' : 'btn-toggle-fotos-estado modo-off w-100 py-1';
  btn.innerHTML = pedirFotosActivo ? `📸 Fotos &ge;${MIN_DIAS_COMITE}d: ON` : `🚫 Fotos &ge;${MIN_DIAS_COMITE}d: OFF`;
}

function alternarPedirFotos120() {
  pedirFotosActivo = !pedirFotosActivo;
  HTC.Local.setItem('htc_pedir_fotos_120', pedirFotosActivo ? '1' : '0');
  actualizarBotonFotosUI();
  enfocarPistola();
}

function actualizarBotonSoloObsUI() {
  const btn = document.getElementById('btnModoSoloObs');
  if (!btn) return;
  btn.disabled=sesionPistoleo?.alcance92?.tipo==='CICLICO';
  if(btn.disabled){btn.innerText='Inventario cíclico';return;}
  btn.className = soloObsolescenciaActivo ? 'btn btn-warning text-dark btn-sm py-1 px-2 fw-bold rounded-pill border border-dark' : 'btn btn-outline-dark btn-sm py-1 px-2 fw-bold rounded-pill';
  btn.innerHTML = soloObsolescenciaActivo ? `🎯 Solo Obs. &ge;${MIN_DIAS_COMITE}d` : '🌐 Toda la tienda';
}

function alternarModoSoloObsolescencia() {
  if(sesionPistoleo?.alcance92?.tipo==='CICLICO')return;
  soloObsolescenciaActivo = !soloObsolescenciaActivo;
  HTC.Local.setItem('htc_solo_obsolescencia', soloObsolescenciaActivo ? '1' : '0');
  actualizarBotonSoloObsUI();
  if (sesionPistoleo) actualizarKPIsPistoleo();
  const txtBusq = document.getElementById('inputBuscarPistoleado')?.value || '';
  if (txtBusq) buscarProductoPistoleado(txtBusq);
  enfocarPistola();
}

function aplicarCriterioSesion92_(v){
  const dias=Number.isInteger(v)&&v>=1&&v<=36500?v:120;
  if(sesionPistoleo)sesionPistoleo.minDias=dias;
  MIN_DIAS_COMITE=dias;
  aplicarEtiquetasMinDiasPistoleo();
}
function aplicarEtiquetasMinDiasPistoleo() {
  const inp = document.getElementById('inputMinDiasComite');
  if (inp) {inp.value = MIN_DIAS_COMITE;inp.disabled=!HTC.GoogleAuth?.usuario()?.admin;}
  actualizarBotonFotosUI();
  actualizarBotonSoloObsUI();
  const badgeAlerta = document.getElementById('badgeAlertaObsDias');
  if (badgeAlerta) badgeAlerta.innerHTML = `⚠️ &ge; ${MIN_DIAS_COMITE} DÍAS`;
  const lblBtnSub = document.getElementById('lblBtnSubDias');
  if (lblBtnSub) lblBtnSub.innerText = MIN_DIAS_COMITE;
}

async function aprobarMinDiasComite() {
  const dias=Number(document.getElementById('inputMinDiasComite')?.value);
  const sede=normSuc(sesionPistoleo?.sucursal);
  if(!HTC.GoogleAuth?.usuario()?.admin){alert('Solo el superadministrador puede cambiar el criterio.');aplicarEtiquetasMinDiasPistoleo();return;}
  if(!sede){alert('Primero carga o recupera la auditoría.');aplicarEtiquetasMinDiasPistoleo();return;}
  if(!Number.isInteger(dias)||dias<1||dias>36500){alert('Introduce un número entero de días entre 1 y 36500.');return;}
  try {
    const origen=sesionPistoleo;
    const r=await (await apiFetch(API_URL,{method:'POST',body:JSON.stringify({accion:'configurar_dias_vivo',sucursal:sede,auditoriaId92:origen.auditoriaId92||'',minDias:dias})})).json();
    if(!r.ok)throw Error('Cambio no confirmado por el servidor');
    if(sesionPistoleo!==origen||normSuc(sesionPistoleo?.sucursal)!==sede)return;
    aplicarCriterioSesion92_(r.minDias);guardarSesionPistoleoLocal();actualizarKPIsPistoleo();
    if(typeof actualizarListaFotos92==='function' && vistaActual==='fotos')actualizarListaFotos92();
  }catch(e){alert('No se pudo guardar el criterio en la nube. Conserva el criterio anterior y vuelve a intentar.');aplicarEtiquetasMinDiasPistoleo();}
  enfocarPistola();
}

const sincronizarYRefrescarLider = async () => { await unirseASesionVivo(); };

var reinicioEnCurso92 = false;
async function reiniciarSesionPistoleo() {
  if(reinicioEnCurso92)return;
  const origen=sesionPistoleo, sucActual=normSuc(origen?.sucursal), id=origen?.auditoriaId92;
  const sub=HTC.GoogleAuth.usuario()?.sub, carril=obtenerAuditorActivoPistoleo();
  if(!HTC.GoogleAuth.approved()||!HTC.GoogleAuth.usuario()?.admin||!sub||!id||!sucActual||!navigator.onLine){alert('Reinicio requiere administrador, conexión y auditoría identificada. No se eliminó nada.');return;}
  if(!confirm(`¿Descartar la auditoría activa de ${sucActual}, incluidos ambos carriles? Se conservará un respaldo remoto y no se borrarán fotografías físicas ni cierres históricos.`))return;
  reinicioEnCurso92=true;
  const zona=document.body, inertAnterior=zona.inert;
  zona.inert=true;
  const vigente=()=>HTC.GoogleAuth.approved()&&HTC.GoogleAuth.usuario()?.sub===sub&&obtenerAuditorActivoPistoleo()===carril&&sesionPistoleo===origen;
  const pedir=async body=>{const r=await apiFetch(API_URL,{method:'POST',body:JSON.stringify(body)});if(!r.ok)throw Error('HTTP '+r.status);const d=await r.json();if(!d.ok)throw Error(d.error||'Servidor no confirmó');return d;};
  try{
    if(!await guardarSesionPistoleoLocal()||!vigente())throw Error('Respaldo local no confirmado');
    const snapshot=JSON.stringify(origen);
    if(!await HTC.Storage.procesarCola()||(await HTC.Storage.pendientes()).length||!vigente()||JSON.stringify(origen)!==snapshot)throw Error('Hay movimientos pendientes o cambios; vuelve a intentar');
    const p=await pedir({accion:'preparar_reinicio92',sucursal:sucActual});
    if(!vigente()||JSON.stringify(origen)!==snapshot||p.sucursal!==sucActual||p.auditoriaId92!==id||! /^[a-f0-9]{64}$/.test(p.huella||''))throw Error('La auditoría remota no coincide');
    const r=await pedir({accion:'confirmar_reinicio92',sucursal:sucActual,auditoriaId92:id,huella:p.huella});
    if(!vigente()||JSON.stringify(origen)!==snapshot||r.sucursal!==sucActual||r.auditoriaId92!==id||r.huella!==p.huella||!Number.isInteger(r.archivoFila)||r.archivoFila<2||!Number.isInteger(r.partes)||r.partes<1)throw Error('Comprobante no verificable; se conserva el respaldo local');
    if(!await HTC.Storage.eliminarSesionDescartada92(sucActual,snapshot)||!vigente())throw Error('No se pudo retirar el respaldo local de forma segura');
    if (sucActual) HTC.Local.removeItem(claveSesionPorSede(sucActual));
    ['htc_sesion_pistoleo', 'htc_plus_foto_pedida', 'htc_seriales_deshechos', 'htc_ajustes_deshacer_plu', 'htc_sobrantes_eliminados'].forEach(k => HTC.Local.removeItem(k));
    plusConFotoPedida.clear(); serialesDeshechosLocal.clear(); sobrantesEliminadosLocal.clear(); ajustesDeshacerPorPlu = {};
    filtroFamiliaPistoleo = null; filtroCategoriaPistoleo = null; sesionPistoleo = null;
    document.getElementById('zonaTrabajoPistoleo').classList.add('d-none');
    document.getElementById('panelFotoInmediataPistoleo').classList.add('d-none');
    document.getElementById('msgCargaLike').innerText = 'Conteo descartado y respaldado en el servidor. Carga una nueva base.';
  }catch(e){alert('Reinicio no confirmado localmente: '+e.message);}
  finally{zona.inert=inertAnterior;reinicioEnCurso92=false;}
}

function restaurarUIPistoleo() {
  if (!sesionPistoleo) return;
  aplicarCriterioSesion92_(sesionPistoleo.minDias);
  restaurarAuditorActivoUI();
  document.getElementById('zonaTrabajoPistoleo').classList.remove('d-none');
  actualizarBadgesContextoPistoleo();
  actualizarKPIsPistoleo();
}

// ============================================================================
// 7. PROCESAMIENTO DE PISTOLEO, BAJA Y DESHACER
// ============================================================================
function reproducirBeep(tipo) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.frequency.value = tipo === 'OK' ? 880 : (tipo === 'FOTO' ? 620 : 260);
    gain.gain.value = tipo === 'OK' ? 0.12 : 0.18;
    osc.start(); setTimeout(() => { osc.stop(); ctx.close(); }, tipo === 'OK' ? 90 : 240);
  } catch (e) {}
}

// 12-A8: barrera de movimientos cíclicos, antes de activar la apertura.
function permitePluCiclico92_(sesion,codigo) {
  if(sesion?.alcance92?.tipo!=='CICLICO')return true;
  const clave=normalizarClavePistoleo(codigo);
  return !!clave && Array.isArray(sesion.alcance92.codigos) && sesion.alcance92.codigos.some(c=>normalizarClavePistoleo(c)===clave);
}
function procesarDisparoPistola(valorRaw, modoIngreso = 'PISTOLA') {
  if(reinicioEnCurso92)return;
  const lecturaNorm = normalizarClavePistoleo(valorRaw);
  const lecturaSinPar = normalizarClavePistoleo(String(valorRaw || '').split('(')[0]);
  if (!lecturaNorm || !sesionPistoleo) return;

  const auditorActual = obtenerAuditorActivoPistoleo();
  const alerta = document.getElementById('alertaUltimoPistoleo');

  const yaEscaneado = sesionPistoleo.items.find(x => (x.serialesEscaneados || []).some(s => normalizarClavePistoleo(s) === lecturaNorm));
  if (yaEscaneado) {
    if(sesionPistoleo.alcance92?.tipo==='CICLICO'){
      reproducirBeep('ALERTA'); alerta.className='alert alert-danger small'; alerta.textContent='Serial ya registrado; movimiento bloqueado.'; return;
    }
    reproducirBeep('ALERTA');
    alerta.className = 'alert alert-danger small fw-bold mb-0 py-2 rounded-3 d-flex justify-content-between align-items-center gap-2';
    alerta.innerHTML = `<span>⚠️ <strong>SERIAL YA REGISTRADO:</strong> <code>${lecturaNorm}</code> (${yaEscaneado.descripcion}).</span>
      <button type="button" class="btn btn-outline-danger btn-sm fw-bold flex-shrink-0" onclick="forzarSobranteManual('${lecturaNorm}', '${yaEscaneado.codigo}')">+1 Sobrante</button>`;
    return;
  }

  const item = sesionPistoleo.items.find(x => (x.serialesTeoricos || []).some(s => normalizarClavePistoleo(s) === lecturaNorm))
    || sesionPistoleo.items.find(x => { const c = normalizarClavePistoleo(x.codigo); return c === lecturaNorm || (lecturaSinPar && c === lecturaSinPar); });

  if ((!item || !permitePluCiclico92_(sesionPistoleo,item.codigo)) && sesionPistoleo.alcance92?.tipo==='CICLICO') {
    reproducirBeep('ALERTA');
    alerta.className='alert alert-warning small fw-bold mb-0 py-2 rounded-3';
    alerta.textContent='PLU o serial fuera del alcance cíclico; no se registró movimiento.';
    return;
  }
  if (!item) {
    const sobExiste = sesionPistoleo.sobrantes.find(s => normalizarClavePistoleo(s.codigo) === lecturaNorm || normalizarClavePistoleo(s.serial) === lecturaNorm);
    reproducirBeep('ALERTA');
    if (sobExiste) {
      alerta.className = 'alert alert-danger small fw-bold mb-0 py-2 rounded-3 d-flex justify-content-between align-items-center gap-2';
      alerta.innerHTML = `<span>⚠️ <strong>SOBRANTE YA REGISTRADO:</strong> <code>${lecturaNorm}</code> (${sobExiste.sobrante} und.).</span>
        <button type="button" class="btn btn-outline-danger btn-sm fw-bold flex-shrink-0" onclick="forzarSobranteManual('${lecturaNorm}', '')">+1 Más</button>`;
    } else {
      registrarSobrante(lecturaNorm, 'Producto no registrado en teórico LIKE', lecturaNorm, 0);
      alerta.className = 'alert alert-info small fw-bold mb-0 py-2 rounded-3';
      alerta.innerHTML = `➕ <strong>SOBRANTE NUEVO:</strong> <code>${lecturaNorm}</code> no figura en LIKE. Conserva la diferencia de este PLU.`;
      guardarSesionPistoleoLocal();
      actualizarKPIsPistoleo();
    }
    return;
  }

  if (!cumpleFiltroModoPistoleo(item)) {
    reproducirBeep('ALERTA');
    alerta.className = 'alert alert-warning small fw-bold mb-0 py-2 rounded-3';
    alerta.innerHTML = `🚫 <strong>OMITIDO (${item.dias}d):</strong> <code>${item.codigo}</code> tiene menos de ${MIN_DIAS_COMITE} días.`;
    return;
  }

  if (item.cantFisica >= item.cantTeorica) {
    reproducirBeep('ALERTA');
    alerta.className = 'alert alert-danger small fw-bold mb-0 py-2 rounded-3 d-flex justify-content-between align-items-center gap-2';
    alerta.innerHTML = `<span>⚠️ <strong>CÓDIGO YA COMPLETO (${item.cantFisica}/${item.cantTeorica}):</strong> <code>${item.codigo}</code>.</span>
      <button type="button" class="btn btn-outline-danger btn-sm fw-bold flex-shrink-0" onclick="forzarSobranteManual('${lecturaNorm}', '${item.codigo}')">+1 Sobrante</button>`;
    return;
  }

  const codNorm = normalizarClavePistoleo(item.codigo);
  const serialDisparado = (lecturaNorm !== codNorm && lecturaSinPar !== codNorm) ? lecturaNorm : '';
  if (item.serialesTeoricos?.length && !serialDisparado) {
    reproducirBeep('ALERTA');
    alerta.className = 'alert alert-warning small fw-bold mb-0 py-2 rounded-3';
    alerta.textContent = 'Este producto requiere su serial individual. Escanea el serial o selecciona el serial fisico verificado.';
    return;
  }
  if (serialDisparado) serialesDeshechosLocal.delete(`${codNorm}|${serialDisparado}`);
  if (ajustesDeshacerPorPlu[codNorm] > 0) ajustesDeshacerPorPlu[codNorm] = Math.max(0, ajustesDeshacerPorPlu[codNorm] - 1);
  guardarEstadoDeshacerLocal();

  item.fisicoPorAuditor = item.fisicoPorAuditor || {};
  item.fisicoPorAuditor[auditorActual] = Number(item.fisicoPorAuditor[auditorActual] || 0) + 1;
  if (serialDisparado && !item.serialesEscaneados.includes(serialDisparado)) item.serialesEscaneados.push(serialDisparado);
  recalcularFisicoItem(item);
  limpiarMarcaConteo309_(item,serialDisparado);

  const esBaja = String(item.estado || '').trim().toUpperCase() === 'BAJA';
  const tieneFoto = Boolean((item.foto1 && item.foto1 !== 'OK') || (item.foto2 && item.foto2 !== 'OK'));
  const yaPedida = Boolean(tieneFoto || item.fotoSolicitadaPLU || plusConFotoPedida.has(codNorm));

  if (item.dias >= MIN_DIAS_COMITE && pedirFotosActivo && !yaPedida && !esBaja) {
    item.fotoSolicitadaPLU = true;
    marcarPluFotoPedida(codNorm);
    reproducirBeep('FOTO');
    alerta.className = 'alert alert-warning small fw-bold mb-0 py-2 rounded-3';
    alerta.innerHTML = `📸 <strong>PLU ${item.codigo}</strong> (${item.dias} días) — Toma foto (${item.cantFisica}/${item.cantTeorica} und.)`;
    abrirPanelFotoInmediata(item, serialDisparado);
  } else {
    reproducirBeep('OK');
    alerta.className = 'alert alert-success small fw-bold mb-0 py-2 rounded-3';
    alerta.innerHTML = `✅ <strong>${item.codigo}</strong> - ${item.descripcion} (${item.cantFisica}/${item.cantTeorica} und. · ${item.dias}d)`;
  }

  guardarSesionPistoleoLocal();
  actualizarKPIsPistoleo();
  const txtBusq = document.getElementById('inputBuscarPistoleado')?.value || '';
  if (txtBusq) buscarProductoPistoleado(txtBusq);
  enviarDisparoEnVivo({ tipo: 'ITEM_OK', codigo: item.codigo, descripcion: item.descripcion, serial: serialDisparado, modo: modoIngreso, estado: item.estado, observacion: item.observacion, foto1: item.foto1 || '', foto2: item.foto2 || '' });
}

function marcarItemComoBaja(codigo, serialSeleccionado = '', obsMotivo = '') {
  if (!sesionPistoleo) return;
  const codNorm = normalizarClavePistoleo(codigo);
  const item = sesionPistoleo.items.find(x => normalizarClavePistoleo(x.codigo) === codNorm);
  if (!item) return;

  const auditorActual = obtenerAuditorActivoPistoleo();
  item.serialesBaja = item.serialesBaja || [];
  item.serialesEscaneados = item.serialesEscaneados || [];

  let serNorm = normalizarClavePistoleo(serialSeleccionado);
  if (!serNorm && item.serialesTeoricos?.length > 0) {
    const bajaSet = new Set(item.serialesBaja.map(normalizarClavePistoleo));
    const escSet = new Set(item.serialesEscaneados.map(normalizarClavePistoleo));
    serNorm = normalizarClavePistoleo(
      item.serialesTeoricos.find(s => !escSet.has(normalizarClavePistoleo(s))) ||
      item.serialesEscaneados.slice().reverse().find(s => !bajaSet.has(normalizarClavePistoleo(s))) || ''
    );
  }

  if (serNorm) {
    serialesDeshechosLocal.delete(`${codNorm}|${serNorm}`);
    if (!item.serialesBaja.includes(serNorm)) item.serialesBaja.push(serNorm);
    if (!item.serialesEscaneados.includes(serNorm)) item.serialesEscaneados.push(serNorm);
  } else {
    item.esEstadoOtro = false;
    item.estado = 'Baja';
    if (Number(item.cantFisica || 0) < Number(item.cantTeorica || 0)) {
      item.fisicoPorAuditor = item.fisicoPorAuditor || {};
      item.fisicoPorAuditor[auditorActual] = Number(item.fisicoPorAuditor[auditorActual] || 0) + 1;
      item.cantFisica = Math.min(Number(item.cantTeorica || 0), Number(item.cantFisica || 0) + 1);
    }
  }

  if (obsMotivo) item.observacion = obsMotivo;
  item.fotoSolicitadaPLU = true;
  marcarPluFotoPedida(codNorm);
  recalcularFisicoItem(item);
  limpiarMarcaConteo309_(item,serNorm);
  guardarEstadoDeshacerLocal();
  guardarSesionPistoleoLocal();
  actualizarKPIsPistoleo();

  const alerta = document.getElementById('alertaUltimoPistoleo');
  if (alerta) {
    alerta.className = 'alert alert-warning small fw-bold mb-0 py-2 rounded-3';
    alerta.innerHTML = `🛑 <strong>ENVIADO A BAJA:</strong> <code>${item.codigo}</code>${serNorm ? ` (Serial <code>${serNorm}</code>)` : ''} · Descontado de faltantes.`;
  }
  const txtBusq = document.getElementById('inputBuscarPistoleado')?.value || '';
  if (txtBusq) buscarProductoPistoleado(txtBusq);
  enviarDisparoEnVivo({ tipo: 'ITEM_OK', codigo: item.codigo, descripcion: item.descripcion, serial: serNorm, estado: 'Baja', observacion: item.observacion });
  enfocarPistola();
}

function quitarItemDeBaja(codigo, serialOpcional = '') {
  if (!sesionPistoleo) return;
  const codNorm = normalizarClavePistoleo(codigo);
  const serNorm = normalizarClavePistoleo(serialOpcional);
  const item = sesionPistoleo.items.find(x => normalizarClavePistoleo(x.codigo) === codNorm);
  if (!item) return;

  if (serNorm) {
    item.serialesBaja = (item.serialesBaja || []).filter(s => normalizarClavePistoleo(s) !== serNorm);
    item.serialesEscaneados = (item.serialesEscaneados || []).filter(s => normalizarClavePistoleo(s) !== serNorm);
    serialesDeshechosLocal.add(`${codNorm}|${serNorm}`);
    guardarEstadoDeshacerLocal();
    recalcularFisicoItem(item);
  } else {
    item.estado = 'Bueno / funcional';
    item.serialesBaja = [];
    item.cantFisica = Math.max(0, Number(item.cantFisica || 0) - 1);
  }
  guardarSesionPistoleoLocal();
  actualizarKPIsPistoleo();
  enfocarPistola();
}

function pistolearUnidadDesdeFaltante(codigo, serialPendiente = '') {
  const objetivo = serialPendiente || codigo;
  if (objetivo) procesarDisparoPistola(objetivo, 'MANUAL');
  enfocarPistola();
}

function deshacerPistoleoCodigo(codigo, serialOpcional = '') {
  if (!sesionPistoleo) return;
  const codNorm = normalizarClavePistoleo(codigo);
  const item = sesionPistoleo.items.find(x => normalizarClavePistoleo(x.codigo) === codNorm);
  if (!item || Number(item.cantFisica || 0) <= 0) return;

  let serialQuitado = '';
  if (item.serialesEscaneados?.length) {
    const idx = serialOpcional ? item.serialesEscaneados.findIndex(s => normalizarClavePistoleo(s) === normalizarClavePistoleo(serialOpcional)) : item.serialesEscaneados.length - 1;
    if (idx >= 0) serialQuitado = item.serialesEscaneados.splice(idx, 1)[0];
  }
  if(item.serialesTeoricos?.length&&!serialQuitado)return;
  if (serialQuitado) {
    const sNorm = normalizarClavePistoleo(serialQuitado);
    serialesDeshechosLocal.add(`${codNorm}|${sNorm}`);
    item.serialesBaja = (item.serialesBaja || []).filter(s => normalizarClavePistoleo(s) !== sNorm);
  }
  ajustesDeshacerPorPlu[codNorm] = Number(ajustesDeshacerPorPlu[codNorm] || 0) + 1;
  guardarEstadoDeshacerLocal();

  item.cantFisica = Math.max(0, Number(item.cantFisica || 0) - 1);
  limpiarMarcaConteo309_(item,serialQuitado);
  if (item.cantFisica === 0) { item.fotoSolicitadaPLU = false; item.serialesBaja = []; quitarMarcaPluFotoPedida(codNorm); }

  guardarSesionPistoleoLocal();
  actualizarKPIsPistoleo();
  const txtBusq = document.getElementById('inputBuscarPistoleado')?.value || '';
  if (txtBusq) buscarProductoPistoleado(txtBusq);
  enviarDisparoEnVivo({ tipo: 'DESHACER_ITEM', codigo: item.codigo, descripcion: item.descripcion, serial: serialQuitado, cantFisica: item.cantFisica });
  enfocarPistola();
}

function quitarSerialEspecifico(codigoPlu, serialQuitar) {
  if (!sesionPistoleo) return;
  const codNorm = normalizarClavePistoleo(codigoPlu), serNorm = normalizarClavePistoleo(serialQuitar);
  const item = (sesionPistoleo.items || []).find(it => normalizarClavePistoleo(it.codigo) === codNorm);
  if (!item || !(item.serialesEscaneados||[]).some(s=>normalizarClavePistoleo(s)===serNorm) || !confirm(`¿Desea quitar el serial ${serialQuitar} del inventario ya realizado?`)) return;

  item.serialesEscaneados = (item.serialesEscaneados || []).filter(s => normalizarClavePistoleo(s) !== serNorm);
  item.serialesBaja = (item.serialesBaja || []).filter(s => normalizarClavePistoleo(s) !== serNorm);
  serialesDeshechosLocal.add(`${codNorm}|${serNorm}`);
  guardarEstadoDeshacerLocal();
  item.cantFisica = Math.max(0, Number(item.cantFisica || 0) - 1);
  limpiarMarcaConteo309_(item,serNorm);
  if (item.cantFisica === 0) { item.fotoSolicitadaPLU = false; quitarMarcaPluFotoPedida(codNorm); }
  guardarSesionPistoleoLocal();
  actualizarKPIsPistoleo();
  const txtBusq = document.getElementById('inputBuscarPistoleado')?.value || '';
  if (txtBusq) buscarProductoPistoleado(txtBusq);
  enviarDisparoEnVivo({ tipo: 'DESHACER_ITEM', codigo: item.codigo, descripcion: item.descripcion, serial: serNorm, cantFisica: item.cantFisica });
}

// ============================================================================
// 8. MODAL FLOTANTE DE FOTOS (FOTO 1 / FOTO 2) Y ESTADO FÍSICO 2x2
// ============================================================================
function irASlideFotoPistoleo(indice) {
  const esFoto2 = indice === 1;
  document.getElementById('contenedorSlideFoto1')?.classList.toggle('d-none', esFoto2);
  document.getElementById('contenedorSlideFoto2')?.classList.toggle('d-none', !esFoto2);
  const b1 = document.getElementById('btnTabFoto1'), b2 = document.getElementById('btnTabFoto2');
  if (b1) b1.className = esFoto2 ? 'btn btn-outline-dark fw-bold py-0 px-2' : 'btn btn-dark fw-bold py-0 px-2';
  if (b2) b2.className = esFoto2 ? 'btn btn-dark fw-bold py-0 px-2' : 'btn btn-outline-dark fw-bold py-0 px-2';
  const lbl = document.getElementById('lblSlideFotoActual');
  if (lbl) lbl.innerText = `📷 Foto ${esFoto2 ? 2 : 1} de 2`;
}

function abrirPanelFotoInmediata(item, serialDisparado = '') {
  if (!item) return;
  itemPistoleoFotoActual = item;
  itemPistoleoFotoActual._serialActualModal = serialDisparado;
  item.fotoSolicitadaPLU = true;
  marcarPluFotoPedida(item.codigo);
  document.getElementById('panelFotoInmediataPistoleo').classList.remove('d-none');
  document.getElementById('pFotoTitulo').innerText = `PLU ${item.codigo} · ${item.descripcion} (${item.dias}d · ${item.cantFisica}/${item.cantTeorica})`;
  const tieneF1 = Boolean(item.foto1 && item.foto1 !== 'OK');
  const origen=sesionPistoleo;
  for(const n of [1,2]){
    const img=document.getElementById('pImg'+n), campo='foto'+n, valor=item[campo];
    img.removeAttribute('src');img.alt='Foto '+n+' pendiente';
    if(/^data:image\/jpeg;base64,/.test(valor||'')){img.src=valor;continue;}
    if(!valor||valor==='OK')continue;
    img.alt='Consultando foto '+n+'...';
    cargarEvidenciaPrivada92('consultar_foto_vivo',{sucursal:origen.sucursal,auditoriaId92:origen.auditoriaId92||'',codigo:item.codigo,numFoto:n,referencia:valor}).then(data=>{if(sesionPistoleo===origen&&itemPistoleoFotoActual===item&&item[campo]===valor){img.src=data;}}).catch(()=>{if(sesionPistoleo===origen&&itemPistoleoFotoActual===item&&item[campo]===valor)img.alt='Foto vinculada; consulta no disponible';});
  }
  document.getElementById('txtObsAdicional').value = item.obsAdicional || '';
  document.getElementById('msgFotoPistoleo').innerText = '';
  irASlideFotoPistoleo(tieneF1 && !(item.foto2 && item.foto2 !== 'OK') ? 1 : 0);
  seleccionarEstadoToma(['Bueno / funcional', 'Funcional con novedad', 'Baja'].includes(item.estado) ? item.estado : 'Bueno / funcional', item.observacion, false);
}

function seleccionarEstadoToma(estadoNombre, obsPrevia = '', cerrarSiEsBaja = true) {
  if (!itemPistoleoFotoActual) return;
  const map = { 'Bueno / funcional': ['btnEst_Bueno', 'activo-bueno'], 'Funcional con novedad': ['btnEst_Novedad', 'activo-novedad'], 'Baja': ['btnEst_Baja', 'activo-baja'], 'Otro': ['btnEst_Otro', 'activo-pendiente'] };
  Object.entries(map).forEach(([est, [id, cls]]) => { const b = document.getElementById(id); if (b) b.className = 'btn-estado-toma w-100' + (est === estadoNombre ? ' ' + cls : ''); });

  const esOtro = estadoNombre === 'Otro';
  itemPistoleoFotoActual.esEstadoOtro = esOtro;
  document.getElementById('bloqueObsOtro').classList.toggle('d-none', !esOtro);
  document.getElementById('bloqueObsEstandar').classList.toggle('d-none', esOtro);

  if (!esOtro) {
    itemPistoleoFotoActual.estado = estadoNombre;
    const ops = CATALOGO_ESTADOS_TOMA[estadoNombre] || [];
    const sel = document.getElementById('selectObsEstandar');
    sel.innerHTML = ops.map(op => `<option value="${op}">${op}</option>`).join('');
    if (obsPrevia && ops.includes(obsPrevia)) sel.value = obsPrevia;
  }
  actualizarObservacionItemPistoleo();

  if (estadoNombre === 'Baja' && cerrarSiEsBaja) {
    const serModal = itemPistoleoFotoActual._serialActualModal || '';
    marcarItemComoBaja(itemPistoleoFotoActual.codigo, serModal, itemPistoleoFotoActual.observacion);
    cerrarPanelEvaluacionPistoleo();
  }
}

function actualizarObservacionItemPistoleo() {
  if (!itemPistoleoFotoActual) return;
  if (itemPistoleoFotoActual.esEstadoOtro) {
    itemPistoleoFotoActual.estado = document.getElementById('txtEstadoPersonalizado').value.trim() || 'Otro';
    itemPistoleoFotoActual.observacion = document.getElementById('txtObsPersonalizada').value.trim() || 'Sin observación adicional';
  } else {
    const base = document.getElementById('selectObsEstandar').value;
    const extra = document.getElementById('txtObsAdicional').value.trim();
    itemPistoleoFotoActual.obsAdicional = extra;
    itemPistoleoFotoActual.observacion = extra ? `${base} (${extra})` : base;
  }
  guardarSesionPistoleoLocal();
  actualizarKPIsPistoleo();
}

const cerrarPanelEvaluacionPistoleo = () => {
  cerrarCamaraWebEnVivo();
  document.getElementById('panelFotoInmediataPistoleo').classList.add('d-none');
  enfocarPistola();
};

function cancelarFotoInmediataPistoleo() {
  cerrarCamaraWebEnVivo();
  if (itemPistoleoFotoActual) {
    const tieneFoto = Boolean((itemPistoleoFotoActual.foto1 && itemPistoleoFotoActual.foto1 !== 'OK') || (itemPistoleoFotoActual.foto2 && itemPistoleoFotoActual.foto2 !== 'OK'));
    if (!tieneFoto) { itemPistoleoFotoActual.fotoSolicitadaPLU = false; quitarMarcaPluFotoPedida(itemPistoleoFotoActual.codigo); }
    guardarSesionPistoleoLocal();
    actualizarKPIsPistoleo();
  }
  document.getElementById('panelFotoInmediataPistoleo')?.classList.add('d-none');
  enfocarPistola();
}

// Reintento acotado de la misma captura: no genera otro ID tras perder la respuesta.
async function subirCaptura92_(body, vigente){
  const capturaId92=HTC.Storage.id(), sub=HTC.GoogleAuth.usuario()?.sub;
  for(let intento=0;intento<2;intento++){
    if(!vigente()||!navigator.onLine||!HTC.GoogleAuth.approved()||!sub||HTC.GoogleAuth.usuario()?.sub!==sub)throw Error('Captura conservada localmente');
    try{
      const r=await apiFetch(API_URL,{method:'POST',body:JSON.stringify({...body,capturaId92})});
      if(!r.ok)throw Error('HTTP '+r.status);
      return await r.json();
    }catch(e){if(intento===1)throw e;}
  }
}
async function capturarFotoPistoleoLocal(numFoto, inputEl) {
  const file = inputEl.files[0];
  if (!file || !itemPistoleoFotoActual) return;
  const itemObjetivo = itemPistoleoFotoActual, sesionOrigen=sesionPistoleo;
  let base64;try{base64=await comprimirImagenRapida(file);}catch(e){HTC.Storage.fail(e);return;}
  inputEl.value = '';
  if(sesionPistoleo!==sesionOrigen||itemPistoleoFotoActual!==itemObjetivo)return;
  itemObjetivo.fotoSolicitadaPLU = true;
  marcarPluFotoPedida(itemObjetivo.codigo);

  if (numFoto === 1) { itemObjetivo.foto1 = base64; document.getElementById('pImg1').src = base64; irASlideFotoPistoleo(1); }
  else { itemObjetivo.foto2 = base64; document.getElementById('pImg2').src = base64; }
  if(!await guardarSesionPistoleoLocal()){HTC.Storage.fail(Error("Foto sin respaldo local confirmado"));return;}
  actualizarKPIsPistoleo();

  const msgEl = document.getElementById('msgFotoPistoleo');
  if (msgEl) msgEl.innerText = `☁️ Subiendo Foto ${numFoto} del PLU ${itemObjetivo.codigo} a Drive...`;
  try {
    if(sesionPistoleo!==sesionOrigen)return;
    const res = await subirCaptura92_({ accion: 'subir_foto_directa', sucursal: normSuc(sesionOrigen.sucursal), auditoriaId92:sesionOrigen.auditoriaId92||'', codigo: itemObjetivo.codigo, numFoto, base64Data: base64 },()=>sesionPistoleo===sesionOrigen&&sesionOrigen.items.includes(itemObjetivo)&&itemObjetivo['foto'+numFoto]===base64);
    if(sesionPistoleo!==sesionOrigen||!sesionOrigen.items.includes(itemObjetivo)||itemObjetivo['foto'+numFoto]!==base64)return;
    if (res?.ok && res.fotoUrl) {
      const urlFinal = normalizarUrlFotoDrive(res.fotoUrl);
      if (numFoto === 1) itemObjetivo.foto1 = urlFinal; else itemObjetivo.foto2 = urlFinal;
      guardarSesionPistoleoLocal();
      actualizarKPIsPistoleo();
      enviarDisparoEnVivo({ tipo: 'FOTO_ITEM', codigo: itemObjetivo.codigo, ['foto'+numFoto]:urlFinal });
      if (msgEl) msgEl.innerText = `✅ Foto ${numFoto} guardada en Drive.`;
    } else if (msgEl) msgEl.innerText = `⚠️ Foto ${numFoto} guardada en IndexedDB del equipo.`;
  } catch (e) { if (msgEl) msgEl.innerText = `⚠️ Sin red: Foto ${numFoto} blindada en el equipo.`; }
}

// ============================================================================
// 9. ACTUALIZACIÓN DE 4 KPIs, BARRA DE PROGRESO, BUSCADOR Y SUBLISTAS
// ============================================================================
function actualizarKPIsPistoleo() {
  if (!sesionPistoleo) return;
  let teo = 0, fisTotal = 0, bajaUnd = 0, bajaVal = 0, faltUnd = 0, faltVal = 0;
  const itemsActivos = sesionPistoleo.items.filter(cumpleFiltroModoPistoleo);

  itemsActivos.forEach(it => {
    teo += it.cantTeorica;
    fisTotal += it.cantFisica;
    bajaUnd += calcularUnidadesBajaItem(it);
    bajaVal += calcularCostoBajaItem(it);
    const diff = Math.max(0, it.cantTeorica - it.cantFisica);
    if (diff > 0) { faltUnd += diff; faltVal += calcularCostoFaltanteItem(it); }
  });

  const fisBuenos = Math.max(0, fisTotal - bajaUnd);
  const sobUnd = sesionPistoleo.sobrantes.reduce((a, s) => a + s.sobrante, 0);
  const sobVal = sesionPistoleo.sobrantes.reduce((a, s) => a + s.valorSobrante, 0);
  const itemsEnBaja = itemsActivos.filter(it => calcularUnidadesBajaItem(it) > 0);
  const obsItems = sesionPistoleo.items.filter(it => it.cantFisica > 0 && (it.dias >= MIN_DIAS_COMITE || calcularUnidadesBajaItem(it) > 0));

  document.getElementById('progresoPistoleoTxt').innerText = `${fisTotal} / ${teo} unidades pistoleadas${soloObsolescenciaActivo ? ` (Solo ≥${MIN_DIAS_COMITE}d)` : ''}`;
  const pctAvance = teo > 0 ? Math.min(100, Math.round((fisTotal / teo) * 100)) : 0;
  const barraVis = document.getElementById('barraProgresoVisualPistoleo');
  if (barraVis) barraVis.style.width = `${pctAvance}%`;

  document.getElementById('kpiPistOk').innerText = fisBuenos;
  document.getElementById('kpiPistFaltValor').innerText = '$' + Math.round(faltVal).toLocaleString('es-CO');
  document.getElementById('kpiPistFaltCant').innerText = `${faltUnd} und.`;
  document.getElementById('kpiPistBajaCant').innerText = bajaUnd;
  document.getElementById('kpiPistBajaValor').innerText = '$' + Math.round(bajaVal).toLocaleString('es-CO');
  document.getElementById('kpiPistSobCant').innerText = sobUnd;
  document.getElementById('kpiPistSobValor').innerText = '$' + Math.round(sobVal).toLocaleString('es-CO');

  document.getElementById('badgeSubFalt').innerText = itemsActivos.filter(it => it.cantTeorica > it.cantFisica).length;
  document.getElementById('badgeSubBaja').innerText = itemsEnBaja.length;
  document.getElementById('badgeSubSob').innerText = sesionPistoleo.sobrantes.length;
  document.getElementById('badgeSubObs120').innerText = obsItems.length;

  mostrarSublistaPistoleo(sublistaPistoleoVista);
}

// 309-C2: decisión local; no modifica existencias ni genera movimientos de conteo.
function cambiarMarcaFaltante309_(item, serial, delta) {
  const api=HTC.ReporteAuditoria, a=api.clasificarFaltantes(item);
  if (!a.cantidad || ![1,-1].includes(delta)) return false;
  const norm=normalizarClavePistoleo;
  const teo=[...new Set((item.serialesTeoricos||[]).map(norm).filter(Boolean))];
  if(teo.length){
    const esc=new Set((item.serialesEscaneados||[]).map(norm));
    const bajas=new Set((item.serialesBaja||[]).map(norm));
    const pendientes=teo.filter(x=>!esc.has(x));
    const sn=norm(serial);
    if(pendientes.length!==a.cantidad||!pendientes.includes(sn)||bajas.has(sn))return false;
    const finales=new Set(pendientes.filter(x=>a.estadoSerial(x)==='FALTANTE_FINAL'&&!bajas.has(x)));
    if(delta===1){if(finales.has(sn))return false;finales.add(sn);}
    else {if(!finales.delete(sn))return false;}
    item.conciliacion92={serialesFinales:[...finales]};
  }else{
    if(serial)return false;
    const cantidadFinal=a.finales+delta;
    if(cantidadFinal<0||cantidadFinal>a.cantidad)return false;
    item.conciliacion92={cantidadFinal,teorico:Number(item.cantTeorica),fisico:Number(item.cantFisica)};
  }
  return true;
}
function limpiarMarcaConteo309_(item, serial){
  if(!item.conciliacion92)return;
  if(item.serialesTeoricos?.length){
    const sn=normalizarClavePistoleo(serial);
    item.conciliacion92.serialesFinales=(item.conciliacion92.serialesFinales||[]).filter(x=>normalizarClavePistoleo(x)!==sn);
  }else delete item.conciliacion92;
}
async function gestionarFaltante309_(codigo,serial,delta){
  if(!sesionPistoleo||reinicioEnCurso92)return;
  const origen=sesionPistoleo, sucursal=normSuc(origen.sucursal), auditoriaId92=origen.auditoriaId92||'';
  const sub=HTC.GoogleAuth.usuario()?.sub, auditor=obtenerAuditorActivoPistoleo();
  if(!sub||!HTC.GoogleAuth.approved()||!HTC.Auth.sedesPerfilEjecucion92().includes(sucursal))return;
  const cod=normalizarClavePistoleo(codigo);
  const item=origen.items.find(x=>normalizarClavePistoleo(x.codigo)===cod);
  if(!item||!cumpleFiltroModoPistoleo(item))return;
  // Validar sobre una copia: el color definitivo se muestra al confirmar el servidor.
  if(!cambiarMarcaFaltante309_(JSON.parse(JSON.stringify(item)),serial,delta))return;
  const clave=JSON.stringify([sub,auditor,sucursal,auditoriaId92,cod]);
  const enCurso=gestionarFaltante309_.enCurso||(gestionarFaltante309_.enCurso=new Set());
  if(enCurso.has(clave))return;
  enCurso.add(clave);
  const vigente=()=>HTC.GoogleAuth.approved()&&HTC.GoogleAuth.usuario()?.sub===sub&&obtenerAuditorActivoPistoleo()===auditor&&sesionPistoleo===origen;
  try{
    if(!await guardarSesionPistoleoLocal())throw Error('Respaldo local no confirmado');
    const pendientes=await HTC.Storage.pendientes();
    if(!vigente())return;
    if(pendientes.some(x=>x.body.tipo==='MARCA_FALTANTE309'&&normSuc(x.body.sucursal)===sucursal&&String(x.body.auditoriaId92||'')===auditoriaId92&&normalizarClavePistoleo(x.body.codigo)===cod))return alert('Ya hay una decisión pendiente de sincronización para este PLU.');
    const eventId=HTC.Storage.id();
    await HTC.Storage.encolar({accion:'sync_disparo_vivo',tipo:'MARCA_FALTANTE309',sucursal,auditoriaId92,auditor,codigo:item.codigo,serial:normalizarClavePistoleo(serial),delta,fisicoEsperado:Number(item.cantFisica),teoricoEsperado:Number(item.cantTeorica),eventId});
    await HTC.Storage.procesarCola();
    if(HTC.GoogleAuth.usuario()?.sub!==sub||obtenerAuditorActivoPistoleo()!==auditor)return;
    if((await HTC.Storage.pendientes()).some(x=>x.body.eventId===eventId))alert('Decisión guardada en la cola. El color cambiará cuando la nube confirme.');
  }catch(e){HTC.Storage.fail(e);alert('No se confirmó la decisión: '+e.message);}
  finally{enCurso.delete(clave);}
}
function botonMarca309_(item,serial,delta,label){
  const enc=x=>encodeURIComponent(String(x)).replace(/'/g,'%27');
  return `<button type="button" class="btn btn-sm ${delta===1?'btn-outline-danger':'btn-outline-warning'} py-0 px-2" data-plu="${enc(item.codigo)}" data-serial="${enc(serial)}" onclick="event.stopPropagation();gestionarFaltante309_(decodeURIComponent(this.dataset.plu),decodeURIComponent(this.dataset.serial),${delta})">${label}</button>`;
}
function renderizarChipsSerialesPLU(item) {
  const escSet = new Set((item.serialesEscaneados || []).map(normalizarClavePistoleo));
  const bajaSet = new Set((item.serialesBaja || []).map(normalizarClavePistoleo));
  const teo = item.serialesTeoricos || [];
  const conciliacion=HTC.ReporteAuditoria.clasificarFaltantes(item);

  if (!teo.length) {
    return `<div class="d-flex justify-content-between align-items-center">
      <span class="text-muted" style="font-size:0.74rem;">Producto sin serial individual. <strong style="color:#c2410c">Por conciliar: ${conciliacion.cantidad-conciliacion.finales}</strong> · <strong style="color:#dc2626">Final: ${conciliacion.finales}</strong></span>
      <div class="d-flex gap-1">
        ${conciliacion.cantidad>conciliacion.finales?botonMarca309_(item,'',1,'Confirmar faltante +1'):''}
        ${conciliacion.finales?botonMarca309_(item,'',-1,'Reabrir 1'):''}
        <button type="button" class="btn btn-success btn-sm py-0 px-2 fw-bold" style="font-size:0.72rem;" onclick="pistolearUnidadDesdeFaltante('${item.codigo}', '')">🎯 +1</button>
        <button type="button" class="btn text-white btn-sm py-0 px-2 fw-bold" style="font-size:0.72rem;background:#FF7F50;" onclick="marcarItemComoBaja('${item.codigo}', '')">🛑 Baja</button>
      </div>
    </div>`;
  }

  return `<div style="font-size:11.5px;font-weight:700;color:#1e293b;margin-bottom:6px;">Seriales / IMEI del PLU ${item.codigo} (${teo.length}):</div>
    <div style="display:flex;flex-wrap:wrap;gap:6px;">${teo.map(s => {
      const sn = normalizarClavePistoleo(s);
      const esOk = escSet.has(sn), esBaja = bajaSet.has(sn);
      const final=conciliacion.estadoSerial(sn)==='FALTANTE_FINAL';
      const bg = esBaja ? '#fff4ef' : (esOk ? '#ecfdf5' : final?'#fef2f2':'#fff7ed');
      const bd = esBaja ? '#FF7F50' : (esOk ? '#34d399' : final?'#f87171':'#fb923c');
      const cl = esBaja ? '#c2410c' : (esOk ? '#047857' : final?'#dc2626':'#c2410c');
      const txt = esBaja ? `${s} • 🛑 BAJA` : (esOk ? `${s} • ✓ OK` : `${s} • ${final?'Faltante final':'Por conciliar'}`);
      const clk = esBaja ? `onclick="quitarItemDeBaja('${item.codigo}', '${sn}')"` : (esOk ? `onclick="quitarSerialEspecifico('${item.codigo}', '${sn}')"` : `onclick="pistolearUnidadDesdeFaltante('${item.codigo}', '${sn}')"`);
      return `<div class="d-inline-flex align-items-center gap-1">
        <button type="button" ${clk} style="padding:4px 8px;border-radius:8px;border:1.5px solid ${bd};background:${bg};color:${cl};font-family:monospace;font-size:11px;font-weight:700;">${txt}</button>
        ${!esOk&&!esBaja?botonMarca309_(item,sn,final?-1:1,final?'Reabrir':'Confirmar faltante'):''}
        ${!esBaja ? `<button type="button" onclick="marcarItemComoBaja('${item.codigo}', '${sn}')" title="Enviar serial ${sn} a Baja" style="padding:3px 6px;border-radius:6px;border:1px solid #FF7F50;background:#fff4ef;color:#c2410c;font-size:10px;font-weight:700;">🛑</button>` : ''}
      </div>`;
    }).join('')}</div>`;
}

function buscarProductoPistoleado(textoFiltro = '') {
  const cont = document.getElementById('contenedorBuscadorPistoleados');
  if (!cont || !sesionPistoleo) return;
  const qTexto = String(textoFiltro || '').trim().toUpperCase(), q = normalizarClavePistoleo(textoFiltro);
  if (!qTexto) { cont.innerHTML = ''; return; }

  const encontrados = sesionPistoleo.items.filter(it =>
    normalizarClavePistoleo(it.codigo).includes(qTexto) || String(it.descripcion || '').toUpperCase().includes(qTexto) ||
    (it.serialesEscaneados || []).some(s => normalizarClavePistoleo(s).includes(q)) || (it.serialesTeoricos || []).some(s => normalizarClavePistoleo(s).includes(q))
  );

  cont.innerHTML = encontrados.length ? encontrados.slice(0, 15).map(it => {
    const faltan = Math.max(0, Number(it.cantTeorica || 0) - Number(it.cantFisica || 0));
    const badgeColor = faltan === 0 ? 'bg-success' : (Number(it.cantFisica || 0) > 0 ? 'bg-warning text-dark' : 'bg-danger');
    return `<div class="d-flex justify-content-between align-items-start py-2 px-2 border bg-white rounded-3 mb-1 small gap-2">
      <div class="w-100">
        <span class="badge ${badgeColor}">${it.codigo}</span> <strong class="ms-1">${it.descripcion}</strong>
        <div class="text-muted mb-1" style="font-size:0.72rem;">Físico: <strong>${it.cantFisica}</strong> / ${it.cantTeorica} · ${faltan > 0 ? `<span class="text-danger fw-bold">Faltan: ${faltan}</span>` : '<span class="text-success fw-bold">✓ Completo</span>'} · ${it.dias}d</div>
        ${renderizarChipsSerialesPLU(it)}
      </div>
      ${Number(it.cantFisica || 0) > 0 ? `<button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2 fw-bold flex-shrink-0" style="font-size:0.7rem;" onclick="deshacerPistoleoCodigo('${it.codigo}')">↩ Quitar 1</button>` : ''}
    </div>`;
  }).join('') : `<div class="text-muted small py-2">Sin resultados para "<strong>${textoFiltro}</strong>".</div>`;
}

function construirBarraFiltrosDOM(todosFaltantes) {
  const wrap = document.createElement('div');
  wrap.className = 'row g-1 mb-2';
  const famMap = new Map(), catMap = new Map();
  todosFaltantes.forEach(i => { const f = normCat(i.familia, 'SIN DATO'); famMap.set(f, (famMap.get(f) || 0) + (i.cantTeorica - i.cantFisica)); });
  if (filtroFamiliaPistoleo && !famMap.has(filtroFamiliaPistoleo)) { filtroFamiliaPistoleo = null; filtroCategoriaPistoleo = null; }
  todosFaltantes.filter(i => !filtroFamiliaPistoleo || normCat(i.familia, 'SIN DATO') === filtroFamiliaPistoleo)
    .forEach(i => { const c = normCat(i.categoria, 'SIN DATO'); catMap.set(c, (catMap.get(c) || 0) + (i.cantTeorica - i.cantFisica)); });

  if (filtroCategoriaPistoleo && !catMap.has(filtroCategoriaPistoleo)) filtroCategoriaPistoleo = null;

  const crearSelect = (colClass, titulo, mapa, valActual, onChangeFn) => {
    const col = document.createElement('div'); col.className = colClass;
    const sel = document.createElement('select'); sel.className = 'form-select form-select-sm fw-bold';
    sel.style.cssText = `font-size:0.74rem;${valActual ? 'border:1.5px solid #dc2626;background:#fef2f2;color:#b91c1c;' : ''}`;
    const optAll = document.createElement('option'); optAll.value = ''; optAll.textContent = `${titulo} (${mapa.size})`; sel.appendChild(optAll);
    [...mapa.entries()].sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0])).forEach(([k, falt]) => {
      const opt = document.createElement('option'); opt.value = k; opt.textContent = `🔴 ${k} (Faltan ${falt})`;
      if (valActual === k) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', () => onChangeFn(sel.value || null));
    col.appendChild(sel); return col;
  };

  wrap.appendChild(crearSelect('col-5', 'Todas las Familias', famMap, filtroFamiliaPistoleo, (v) => { filtroFamiliaPistoleo = v; filtroCategoriaPistoleo = null; mostrarSublistaPistoleo('FALTANTES'); }));
  wrap.appendChild(crearSelect('col-5', 'Todas las Categorías', catMap, filtroCategoriaPistoleo, (v) => { filtroCategoriaPistoleo = v; mostrarSublistaPistoleo('FALTANTES'); }));
  const colBtn = document.createElement('div'); colBtn.className = 'col-2';
  const btn = document.createElement('button'); btn.type = 'button';
  btn.className = (filtroFamiliaPistoleo || filtroCategoriaPistoleo) ? 'btn btn-danger btn-sm w-100 fw-bold' : 'btn btn-outline-secondary btn-sm w-100 fw-bold';
  btn.style.fontSize = '0.72rem'; btn.textContent = (filtroFamiliaPistoleo || filtroCategoriaPistoleo) ? '✕ Todo' : 'Todo';
  btn.addEventListener('click', () => { filtroFamiliaPistoleo = null; filtroCategoriaPistoleo = null; mostrarSublistaPistoleo('FALTANTES'); });
  colBtn.appendChild(btn); wrap.appendChild(colBtn);
  return wrap;
}

const filtrarPorSemaforo = (lista) => lista.filter(it => (!filtroFamiliaPistoleo || normCat(it.familia, 'SIN DATO') === filtroFamiliaPistoleo) && (!filtroCategoriaPistoleo || normCat(it.categoria, 'SIN DATO') === filtroCategoriaPistoleo));

function toggleDetalleFaltantePistoleo(codigo) {
  const codNorm = normalizarClavePistoleo(codigo);
  const panel = document.getElementById(`detalle-faltante-seriales-${codNorm}`);
  const item = sesionPistoleo?.items.find(x => normalizarClavePistoleo(x.codigo) === codNorm);
  if (!panel || !item) return;
  if (!panel.classList.contains('d-none')) { panel.classList.add('d-none'); return; }
  panel.innerHTML = renderizarChipsSerialesPLU(item);
  panel.classList.remove('d-none');
}

function mostrarSublistaPistoleo(tipo) {
  sublistaPistoleoVista = tipo;
  const cont = document.getElementById('contenedorSublistaPistoleo');
  document.getElementById('btnSubFaltantes').style.border = tipo === 'FALTANTES' ? '2px solid #dc2626' : '2px solid transparent';
  document.getElementById('btnSubBaja').style.border = tipo === 'BAJA' ? '2px solid #FF7F50' : '2px solid transparent';
  document.getElementById('btnSubSobrantes').style.border = tipo === 'SOBRANTES' ? '2px solid #7F50FF' : '2px solid transparent';

  if (tipo === 'FALTANTES') {
    const todosFaltantes = sesionPistoleo.items.filter(it => cumpleFiltroModoPistoleo(it) && it.cantTeorica > it.cantFisica);
    cont.innerHTML = '';
    cont.appendChild(construirBarraFiltrosDOM(todosFaltantes));
    const faltantes = filtrarPorSemaforo(todosFaltantes);
    if (!faltantes.length) { cont.innerHTML += todosFaltantes.length ? '<div class="text-muted small fw-bold text-center py-3">Sin faltantes en el filtro seleccionado. Pulsa Todo para consultar los demás.</div>' : '<div class="text-success small fw-bold text-center py-3">🎉 ¡Cero faltantes en el alcance actual!</div>'; return; }

    const abrirDirecto = Boolean(filtroFamiliaPistoleo || filtroCategoriaPistoleo) && faltantes.length <= 25;
    const wrap = document.createElement('div');
    wrap.innerHTML = faltantes.map(f => {
      const diff = f.cantTeorica - f.cantFisica, valorFaltLinea = calcularCostoFaltanteItem(f);
      const escSet = new Set((f.serialesEscaneados || []).map(normalizarClavePistoleo));
      const pend = (f.serialesTeoricos || []).filter(s => !escSet.has(normalizarClavePistoleo(s)));
      const codNorm = normalizarClavePistoleo(f.codigo), primerSerialPend = pend.length ? normalizarClavePistoleo(pend[0]) : '';
      return `<div class="p-3 border bg-white rounded-3 mb-2 shadow-sm" style="cursor:pointer;" onclick="toggleDetalleFaltantePistoleo('${f.codigo}')">
        <div class="d-flex justify-content-between align-items-start gap-2">
          <div>
            <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
              <span class="badge bg-dark px-2 py-1" style="font-size:0.78rem;">${f.codigo}</span>
              <span class="badge bg-light text-dark border" style="font-size:0.66rem;">${f.familia || ''} · ${f.categoria || ''}</span>
              <strong style="font-size:0.9rem;color:#0f172a;">${f.descripcion}</strong>
            </div>
            <div class="text-muted" style="font-size:0.78rem;">Teórico: <strong>${f.cantTeorica}</strong> · Físico: <strong>${f.cantFisica}</strong> · <span class="text-danger fw-bold">Faltan: ${diff}</span></div>
            ${pend.length ? `<div class="text-muted font-monospace mt-1" style="font-size:0.72rem;">Seriales: ${pend.slice(0, 3).join(', ')}${pend.length > 3 ? ` (+${pend.length - 3} más)` : ''}</div>` : ''}
          </div>
          <div class="text-end flex-shrink-0">
            <div class="fw-bold text-danger" style="font-size:0.95rem;">$${Math.round(valorFaltLinea).toLocaleString('es-CO')}</div>
            <div class="d-flex justify-content-end gap-1 mt-1">
              <button type="button" class="btn btn-success btn-sm py-0 px-2 fw-bold" style="font-size:0.7rem;" onclick="event.stopPropagation(); pistolearUnidadDesdeFaltante('${f.codigo}', '${primerSerialPend}')">🎯 +1</button>
              <button type="button" class="btn text-white btn-sm py-0 px-2 fw-bold" style="font-size:0.7rem;background:#FF7F50;" onclick="event.stopPropagation(); marcarItemComoBaja('${f.codigo}', '${primerSerialPend}')">🛑 Baja</button>
            </div>
          </div>
        </div>
        <div id="detalle-faltante-seriales-${codNorm}" class="${abrirDirecto ? '' : 'd-none'} mt-2 pt-2 border-top" onclick="event.stopPropagation()">${abrirDirecto ? renderizarChipsSerialesPLU(f) : ''}</div>
      </div>`;
    }).join('');
    cont.appendChild(wrap);
  } else if (tipo === 'BAJA') {
    const itemsBaja = sesionPistoleo.items.filter(it => cumpleFiltroModoPistoleo(it) && calcularUnidadesBajaItem(it) > 0);
    if (!itemsBaja.length) { cont.innerHTML = '<div class="text-muted small text-center py-3">Sin productos marcados en Baja.</div>'; return; }
    cont.innerHTML = itemsBaja.map(it => {
      const undB = calcularUnidadesBajaItem(it), valB = calcularCostoBajaItem(it);
      const sersBaja = (it.serialesBaja || []).join(', ');
      const primerSerBaja = (it.serialesBaja || [])[0] || '';
      return `<div class="d-flex justify-content-between align-items-center p-2 rounded-3 mb-1 small gap-2" style="background:#fff4ef;border:1.5px solid #FF7F50;">
        <div>
          <span class="badge bg-dark">${it.codigo}</span> <span class="badge text-white fw-bold" style="background:#FF7F50;">🛑 BAJA (${undB} und.)</span> <strong class="ms-1">${it.descripcion}</strong>
          ${sersBaja ? `<div class="text-dark font-monospace mt-1" style="font-size:0.72rem;">Seriales Baja: ${sersBaja}</div>` : ''}
          <div class="text-muted" style="font-size:0.7rem;">${it.observacion || 'Baja en toma física'}</div>
        </div>
        <div class="text-end flex-shrink-0">
          <div class="fw-bold text-dark">$${Math.round(valB).toLocaleString('es-CO')}</div>
          <button type="button" class="btn btn-outline-danger btn-sm py-0 px-2 fw-bold mt-1" style="font-size:0.68rem;" onclick="quitarItemDeBaja('${it.codigo}', '${primerSerBaja}')">↩ Quitar Baja</button>
        </div>
      </div>`;
    }).join('');
  } else if (tipo === 'SOBRANTES') {
    if (!sesionPistoleo.sobrantes.length) { cont.innerHTML = '<div class="text-muted small text-center py-3">Sin sobrantes registrados.</div>'; return; }
    cont.innerHTML = sesionPistoleo.sobrantes.map((s, idx) => `
      <div class="d-flex justify-content-between align-items-center py-2 px-2 border-bottom bg-white rounded-3 mb-1 small gap-2">
        <div><span class="badge text-white" style="background:#7F50FF;">${s.codigo}</span> <strong class="ms-1">${s.descripcion}</strong>${s.serial ? `<div class="text-muted font-monospace" style="font-size:0.7rem;">Serial: ${s.serial}</div>` : ''}</div>
        <div class="d-flex align-items-center gap-1 flex-shrink-0">
          <span class="badge bg-info text-dark">+${s.sobrante}</span>
          ${sesionPistoleo.alcance92?.tipo==='CICLICO'?'<small class="text-muted">Cruce no disponible en cíclico</small>':!sesionPistoleo.items.some(it=>normalizarClavePistoleo(it.codigo)===normalizarClavePistoleo(s.codigo)&&cumpleFiltroModoPistoleo(it)&&it.cantTeorica>it.cantFisica)?'<small class="text-muted">Diferencia independiente</small>':`<button type="button" class="btn btn-warning text-dark btn-sm py-0 px-2 fw-bold" style="font-size:0.68rem;" onclick="abrirCruceSobrante(${idx})">🔄 Cruzar</button>`}
          <button type="button" class="btn btn-outline-danger btn-sm py-0 px-2" style="font-size:0.68rem;" onclick="eliminarSobranteIdx(${idx})">✕</button>
        </div>
      </div>`).join('');
  } else {
    const obsItems = filtrarPorSemaforo(sesionPistoleo.items.filter(it => it.cantFisica > 0 && (it.dias >= MIN_DIAS_COMITE || calcularUnidadesBajaItem(it) > 0)));
    cont.innerHTML = obsItems.length ? obsItems.map(it => {
      const tieneF = Boolean((it.foto1 && it.foto1 !== 'OK') || (it.foto2 && it.foto2 !== 'OK'));
      return `<div class="d-flex justify-content-between align-items-center py-2 px-2 border-bottom bg-white rounded-3 mb-1 small gap-2">
        <div style="cursor:pointer;" onclick="abrirPanelFotoInmediata(sesionPistoleo.items.find(x => x.codigo === '${it.codigo}'))">
          <span class="badge bg-dark">${it.codigo}</span> <span class="badge bg-warning text-dark">${it.estado}</span> <strong class="ms-1">${it.descripcion}</strong>
          <div class="text-muted" style="font-size:0.7rem;">${it.dias}d · Físico: ${it.cantFisica}/${it.cantTeorica} · ${it.observacion}</div>
        </div>
        <span class="badge ${tieneF ? 'bg-success' : 'bg-danger'}" style="cursor:pointer;" onclick="abrirPanelFotoInmediata(sesionPistoleo.items.find(x => x.codigo === '${it.codigo}'))">${tieneF ? 'Foto PLU OK' : '📸 Subir foto'}</span>
      </div>`;
    }).join('') : `<div class="text-muted small text-center py-3">Sin ítems &ge; ${MIN_DIAS_COMITE} días o en Baja.</div>`;
  }
}

// ============================================================================
// 10. SOBRANTES, CRUCES, ESCÁNER QR Y EXPORTACIÓN EXCEL REAL (.XLSX 4 PESTAÑAS)
// ============================================================================
function forzarSobranteManual(lectura, codigoRef) {
  if (!sesionPistoleo) return;
  const item = codigoRef ? sesionPistoleo.items.find(x => x.codigo === codigoRef) : null;
  registrarSobrante(item ? item.codigo : lectura, item ? item.descripcion : 'Producto no registrado en teórico LIKE', lectura, item ? item.costoUnit : 0);
  guardarSesionPistoleoLocal(); actualizarKPIsPistoleo(); enfocarPistola();
}

function registrarSobrante(codigo, descripcion, serial, costoUnit) {
  if(!permitePluCiclico92_(sesionPistoleo,codigo))return;
  if(sesionPistoleo?.alcance92?.tipo==='CICLICO' && serial && sesionPistoleo.items.some(i=>(i.serialesEscaneados||[]).some(v=>normalizarClavePistoleo(v)===normalizarClavePistoleo(serial))))return;
  const cSob = normalizarClavePistoleo(codigo), sSob = normalizarClavePistoleo(serial);
  sobrantesEliminadosLocal.delete(`${cSob}|${sSob}`); guardarEstadoDeshacerLocal();
  const ex = sesionPistoleo.sobrantes.find(s => normalizarClavePistoleo(s.codigo) === cSob && normalizarClavePistoleo(s.serial) === sSob);
  if (ex) { ex.sobrante += 1; ex.valorSobrante = ex.sobrante * ex.costoUnit; }
  else sesionPistoleo.sobrantes.push({ codigo: cSob, descripcion, serial: sSob, sobrante: 1, costoUnit: Number(costoUnit || 0), valorSobrante: Number(costoUnit || 0) });
  enviarDisparoEnVivo({ tipo: 'SOBRANTE', codigo: cSob, descripcion, serial: sSob, costoUnit });
}

function eliminarSobranteIdx(idx) {
  const item = sesionPistoleo?.sobrantes[idx];
  if (!item) return;
  const cSob = normalizarClavePistoleo(item.codigo), sSob = normalizarClavePistoleo(item.serial);
  if (item.sobrante > 1) { item.sobrante -= 1; item.valorSobrante = item.sobrante * item.costoUnit; }
  else { sobrantesEliminadosLocal.add(`${cSob}|${sSob}`); guardarEstadoDeshacerLocal(); sesionPistoleo.sobrantes.splice(idx, 1); }
  guardarSesionPistoleoLocal(); actualizarKPIsPistoleo();
  enviarDisparoEnVivo({ tipo: 'ELIMINAR_SOB', idxSob: idx, codigo: cSob, serial: sSob }); enfocarPistola();
}

function abrirCruceSobrante(idxSob) {
  if(sesionPistoleo?.alcance92?.tipo==='CICLICO')return alert('Cruces cíclicos aún no habilitados; conserva la diferencia para revisión.');
  const sob = sesionPistoleo?.sobrantes[idxSob];
  const faltantes = sesionPistoleo?.items.filter(it => sob && normalizarClavePistoleo(it.codigo)===normalizarClavePistoleo(sob.codigo) && cumpleFiltroModoPistoleo(it) && it.cantTeorica > it.cantFisica) || [];
  if (!sob || !faltantes.length) return alert('No se permite compensar diferencias de PLU distintos.');
  document.getElementById('contenedorSublistaPistoleo').innerHTML = `
    <div class="p-2 bg-warning-subtle border border-warning rounded-3 mb-2">
      <div class="d-flex justify-content-between align-items-center mb-1">
        <strong class="text-dark small">🔄 Cruzar sobrante: <code>${sob.codigo}</code></strong>
        <button type="button" class="btn-close btn-sm" onclick="mostrarSublistaPistoleo('SOBRANTES')"></button>
      </div>
      <div class="d-flex flex-column gap-1" style="max-height:210px;overflow-y:auto;">
        ${faltantes.map(f => `<button type="button" class="btn btn-light border text-start btn-sm" onclick="ejecutarCruceInventario(${idxSob}, '${f.codigo}')"><strong>${f.codigo}</strong> · ${f.descripcion} <small class="text-danger">(Faltan: ${f.cantTeorica - f.cantFisica})</small></button>`).join('')}
      </div>
    </div>`;
}

async function ejecutarCruceInventario(idxSob, codigoFaltante) {
  const sob = sesionPistoleo?.sobrantes[idxSob], itemFalt = sesionPistoleo?.items.find(x => x.codigo === codigoFaltante);
  if (!sob || !itemFalt || itemFalt.cantFisica >= itemFalt.cantTeorica) return;
  if(sesionPistoleo.alcance92?.tipo==='CICLICO')return; // Cruces pendientes de validación específica.
  if(normalizarClavePistoleo(sob.codigo)!==normalizarClavePistoleo(itemFalt.codigo))return alert('No se permite compensar diferencias de PLU distintos.');
  itemFalt.cantFisica += 1;
  itemFalt.observacion = `${itemFalt.observacion || ''} | Cruce vs sobrante ${sob.codigo}`.trim();
  const cruceObj = {
    pluFaltante: itemFalt.codigo,
    descFaltante: itemFalt.descripcion,
    pluSobrante: sob.codigo,
    serialSobrante: sob.serial || "",
    descSobrante: sob.descripcion,
    cantidad: 1,
    motivo: 'Cruce físico en punto de venta',
    diferencialCosto: Number(sob.costoUnit || 0) - Number(itemFalt.costoUnit || 0)
  };
  sesionPistoleo.cruces = sesionPistoleo.cruces || [];
  sesionPistoleo.cruces.push(cruceObj);

  if (sob.sobrante > 1) { sob.sobrante -= 1; sob.valorSobrante = sob.sobrante * sob.costoUnit; }
  else sesionPistoleo.sobrantes.splice(idxSob, 1);

  guardarSesionPistoleoLocal();
  actualizarKPIsPistoleo();
  mostrarSublistaPistoleo('SOBRANTES');
  if (window.HTC?.Storage) {
    const perfil = window.HTC?.Auth ? HTC.Auth.getUsuarioActual() : null;
    HTC.Storage.guardarCruces(sesionPistoleo.sucursal, perfil?.nombre || obtenerAuditorActivoPistoleo(), [cruceObj],sesionPistoleo.auditoriaId92||'');
  }
  enviarDisparoEnVivo({ tipo: 'CRUCE', idxSob, codigoFaltante, cruceInfo: cruceObj });
  enfocarPistola();
}

function toggleEscanerCamara() {
  const box = document.getElementById('contenedorCamaraQR');
  if (!box.classList.contains('d-none')) { detenerEscanerCamara(); return; }
  box.classList.remove('d-none');
  html5QrScanner = new Html5Qrcode('readerQR');
  html5QrScanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 250, height: 140 } }, (txt) => { procesarDisparoPistola(txt, 'PISTOLA'); detenerEscanerCamara(); }, () => {})
    .catch(() => { alert('No se pudo acceder a la cámara.'); box.classList.add('d-none'); });
}

function detenerEscanerCamara() {
  document.getElementById('contenedorCamaraQR')?.classList.add('d-none');
  if (html5QrScanner) { html5QrScanner.stop().then(() => html5QrScanner.clear()).catch(() => {}); html5QrScanner = null; }
}

function dividirLotesComitePorSerialBaja(it) {
  const serEsc = it.serialesEscaneados?.length ? it.serialesEscaneados : it.serialesTeoricos;
  const bajaSet = new Set((it.serialesBaja || []).map(normalizarClavePistoleo));
  const suc = normSuc(sesionPistoleo.sucursal);
  const base = { sucursal: suc, razonSocial: sesionPistoleo.razonSocial || '', familia: it.familia || '', categoria: it.categoria || '', codigo: it.codigo, descripcion: it.descripcion, dias: it.dias, costoUnit: it.costoUnit, precioVenta: Number(it.precioVenta || 0) };

  if (bajaSet.size && serEsc.length) {
    const enBaja = serEsc.filter(s => bajaSet.has(normalizarClavePistoleo(s)));
    const buenos = serEsc.filter(s => !bajaSet.has(normalizarClavePistoleo(s)));
    const lotes = [];
    if (buenos.length > 0) lotes.push({ ...base, cantidad: buenos.length, seriales: buenos.join(', '), costoTotal: it.costoUnit * buenos.length, estado: it.estado === 'Baja' ? 'Bueno / funcional' : (it.estado || 'Bueno / funcional'), observacion: it.observacion || 'Caja deteriorada y con polvo.', foto1: it.foto1 !== 'OK' ? it.foto1 : '', foto2: it.foto2 !== 'OK' ? it.foto2 : '' });
    if (enBaja.length > 0) lotes.push({ ...base, cantidad: enBaja.length, seriales: enBaja.join(', '), costoTotal: calcularCostoBajaItem(it), estado: 'Baja', observacion: `Baja en toma física (Serial: ${enBaja.join(', ')})`, foto1: '', foto2: '' });
    return lotes;
  }
  return [{ ...base, cantidad: it.cantFisica, seriales: serEsc.join(', '), costoTotal: it.costoUnit * it.cantFisica, estado: it.estado || 'Bueno / funcional', observacion: it.observacion || 'Caja deteriorada y con polvo.', foto1: it.foto1 !== 'OK' ? it.foto1 : '', foto2: it.foto2 !== 'OK' ? it.foto2 : '' }];
}

function exportarActaPistoleoExcelXLSX() {
  if (!sesionPistoleo) return alert('No hay una auditoria activa para exportar.');
  try { HTC.ReporteAuditoria.descargar(sesionPistoleo, Number(MIN_DIAS_COMITE)); }
  catch (e) { console.error(e); alert('No se pudo generar el reporte: ' + e.message); }
}

function firmaConteoCierre92_(s) {
  const norm=x=>String(x??'').trim().toUpperCase();
  const seriales=a=>(a||[]).map(norm).sort();
  const orden=a=>a.map(x=>JSON.stringify(x)).sort();
  return JSON.stringify([orden((s.items||[]).map(i=>[norm(i.codigo),Number(i.cantTeorica||0),Number(i.cantFisica||0),seriales(i.serialesTeoricos),seriales(i.serialesEscaneados),seriales(i.conciliacion92?.serialesFinales),Number(i.conciliacion92?.cantidadFinal||0)])),orden((s.sobrantes||[]).map(i=>[norm(i.codigo),norm(i.serial),Number(i.sobrante||0)]))]);
}

function liberarVistaCerrada92_(suc,respaldo){
    if(respaldo.auditoriaId92 && JSON.stringify(sesionPistoleo)===JSON.stringify(respaldo)){
      HTC.Local.removeItem(claveSesionPorSede(suc));
      for(const k of ['htc_sesion_pistoleo','htc_plus_foto_pedida','htc_seriales_deshechos','htc_ajustes_deshacer_plu','htc_sobrantes_eliminados'])HTC.Local.removeItem(k);
      sesionPistoleo=null;restaurarMarcasSesion92_();
      filtroFamiliaPistoleo=null;filtroCategoriaPistoleo=null;
      document.getElementById('zonaTrabajoPistoleo')?.classList.add('d-none');
      document.getElementById('panelFotoInmediataPistoleo')?.classList.add('d-none');
      document.getElementById('msgCargaLike').innerText='Auditoría cerrada. Puedes cargar una nueva base.';
    }
}
function prepararConfirmacionCiclica92_(s,confirmar){
  if(s?.alcance92?.tipo!=='CICLICO')return null;
  firmaAlcanceLocal92_(s);
  if(!s.auditoriaId92)throw Error('Identificador de auditoría requerido');
  const diferencias=[];
  for(const i of s.items){
    const teorica=Number(i.cantTeorica),fisica=Number(i.cantFisica);
    if(i.cantTeorica==null||i.cantFisica==null||!Number.isSafeInteger(teorica)||!Number.isSafeInteger(fisica)||fisica<0||teorica<fisica)throw Error('Cantidad inválida');
    if(fisica<teorica||fisica===0){
      if(!confirmar(`PLU ${i.codigo}: existencia teórica ${teorica}, física ${fisica}. ¿Confirma que terminó de contar esta referencia?`))throw Error('Conteo pendiente de confirmación: '+i.codigo);
      diferencias.push({codigo:i.codigo,teorica,fisica});
    }
  }
  return {auditoriaId92:s.auditoriaId92,diferencias};
}
async function cerrarYEnviarAuditoriaTienda() {
  if (!sesionPistoleo) return;
  const btn = document.getElementById('btnCerrarTiendaSync'), msg = document.getElementById('msgCierrePistoleo');
  btn.disabled = true; msg.innerText = 'Sincronizando y guardando cierre en Sheets...';
  const suc = normSuc(sesionPistoleo.sucursal);
  let respaldo, identidad, carril, confirmacionCiclica92;
  try {
    identidad=HTC.GoogleAuth.usuario()?.sub; carril=obtenerAuditorActivoPistoleo();
    if(!await guardarSesionPistoleoLocal())throw Error("Respaldo local no confirmado");
    if (!await HTC.Storage.procesarCola() || (await HTC.Storage.pendientes()).length) throw Error("Hay movimientos pendientes");
    if(!await guardarSesionPistoleoLocal())throw Error("Respaldo local no confirmado");
    respaldo=JSON.parse(JSON.stringify(sesionPistoleo));
    confirmacionCiclica92=prepararConfirmacionCiclica92_(respaldo,m=>window.confirm(m));
    const dPre = await (await apiFetch(API_URL + "?sucursal="+encodeURIComponent(suc))).json();
    if (!dPre.ok || (!dPre.sesionVivo&&!respaldo.auditoriaId92) || (dPre.sesionVivo&&normSuc(dPre.sesionVivo.sucursal)!==suc)) throw Error("Sesión remota no confirmada");
    // If already released, only the server's exact archived receipt can confirm a retry.
    if(dPre.sesionVivo&&String(dPre.sesionVivo.auditoriaId92||'')===String(respaldo.auditoriaId92||'')&&firmaConteoCierre92_(respaldo)!==firmaConteoCierre92_(dPre.sesionVivo))throw Error('Conteo o conciliación local y remota no coinciden; conciliar antes del cierre');
    if(HTC.GoogleAuth.usuario()?.sub!==identidad||obtenerAuditorActivoPistoleo()!==carril||JSON.stringify(sesionPistoleo)!==JSON.stringify(respaldo))throw Error('El inventario cambió durante la verificación');
  } catch(e) { msg.innerText="⚠️ Cierre detenido: "+e.message; btn.disabled=false; return; }

  const faltantes = sesionPistoleo.items.filter(it => cumpleFiltroModoPistoleo(it) && it.cantTeorica > it.cantFisica).map(it => ({
    codigo: it.codigo, descripcion: it.descripcion, familia: it.familia || '', categoria: it.categoria || '',
    seriales: it.serialesTeoricos.filter(s => !it.serialesEscaneados.includes(s)).join(', '),
    cantTeorica: it.cantTeorica, cantFisica: it.cantFisica, faltante: it.cantTeorica - it.cantFisica,
    costoUnit: it.costoUnit, valorCobro: calcularCostoFaltanteItem(it)
  }));
  const lotesComite = sesionPistoleo.items
    .filter(it => it.cantFisica > 0 && (it.dias >= MIN_DIAS_COMITE || calcularUnidadesBajaItem(it) > 0))
    .flatMap(it => dividirLotesComitePorSerialBaja(it));

  try {
    const res = await (await apiFetch(API_URL, { method: 'POST', body: JSON.stringify({ accion: 'guardar_auditoria_pistoleo', sucursal: suc, razonSocial: sesionPistoleo.razonSocial || '', auditor: carril, modoCierre92: confirmacionCiclica92?"CICLICO":soloObsolescenciaActivo?"OBSOLESCENCIA":"TOTAL", ...(confirmacionCiclica92?{confirmacionCiclica92}:{}), respaldoCompleto92: respaldo, faltantes, sobrantes: respaldo.sobrantes, lotesComite }) })).json();
    if(!res.ok||res.cierreConfirmado92!==true||String(res.auditoriaId92||'')!==String(respaldo.auditoriaId92||'')||! /^[a-f0-9]{64}$/.test(res.huellaCierre92||'')||res.faltantesGuardados!==faltantes.length||res.sobrantesGuardados!==respaldo.sobrantes.length||res.insertadosComite!==lotesComite.length)throw Error(res.error||'Servidor no devolvió comprobante completo');
    if(HTC.GoogleAuth.usuario()?.sub!==identidad||obtenerAuditorActivoPistoleo()!==carril||JSON.stringify(sesionPistoleo)!==JSON.stringify(respaldo))throw Error('Cierre remoto confirmado, pero el inventario local cambió; se conserva el respaldo activo');
    if(!await HTC.Storage.marcarCierreConfirmado(suc,respaldo,res.huellaCierre92))throw Error('Cierre remoto confirmado; no se pudo marcar respaldo local');
    msg.innerText = `✅ Cierre guardado y respaldo verificado. Faltantes: ${res.faltantesGuardados} · Sobrantes: ${res.sobrantesGuardados} · Comité/Baja: ${res.insertadosComite}`;
    liberarVistaCerrada92_(suc,respaldo);
    HTC.Auth.verificarRespaldosRecuperables();
    cargarDatos();
  } catch (e) { msg.innerText = '⚠️ Cierre no confirmado localmente: '+e.message+'. Se conserva el respaldo.'; }
  finally { btn.disabled = false; }
}

// ============================================================================
// 11. CÁMARA WEB / USB / CELULAR EN VIVO PARA FOTOS DE PRODUCTO
// ============================================================================
var streamCamaraWeb = window.streamCamaraWeb || null;
var numFotoCamaraWeb = window.numFotoCamaraWeb || 1;

async function abrirCamaraWebEnVivo(numFoto) {
  window.numFotoCamaraWeb = numFoto;
  const caja = document.getElementById('cajaVideoCamaraWeb');
  const video = document.getElementById('videoCamaraWeb');
  if (!caja || !video) return;

  cerrarCamaraWebEnVivo();
  try {
    window.streamCamaraWeb = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    });
    video.srcObject = window.streamCamaraWeb;
    caja.classList.remove('d-none');
  } catch (err) {
    alert('No se pudo abrir la cámara en vivo (' + err.message + '). Usa el botón "Subir / Celular" o revisa el permiso de cámara en el candado del navegador.');
  }
}

function cerrarCamaraWebEnVivo() {
  if (window.streamCamaraWeb) {
    window.streamCamaraWeb.getTracks().forEach(t => t.stop());
    window.streamCamaraWeb = null;
  }
  const caja = document.getElementById('cajaVideoCamaraWeb');
  if (caja) caja.classList.add('d-none');
}

async function capturarFrameCamaraWeb() {
  const video = document.getElementById('videoCamaraWeb');
  if (!video || !video.videoWidth || !itemPistoleoFotoActual) return;

  let base64;try{base64=prepararJPEG92(video,video.videoWidth,video.videoHeight);}catch(e){HTC.Storage.fail(e);return;}
  cerrarCamaraWebEnVivo();

  const numFoto = window.numFotoCamaraWeb || 1;
  const itemObjetivo = itemPistoleoFotoActual, sesionOrigen=sesionPistoleo;
  itemObjetivo.fotoSolicitadaPLU = true;
  marcarPluFotoPedida(itemObjetivo.codigo);

  if (numFoto === 1) {
    itemObjetivo.foto1 = base64;
    document.getElementById('pImg1').src = base64;
    irASlideFotoPistoleo(1);
  } else {
    itemObjetivo.foto2 = base64;
    document.getElementById('pImg2').src = base64;
  }

  if(!await guardarSesionPistoleoLocal()){HTC.Storage.fail(Error("Foto sin respaldo local confirmado"));return;}
  if(sesionPistoleo!==sesionOrigen)return;
  actualizarKPIsPistoleo();

  const msgEl = document.getElementById('msgFotoPistoleo');
  if (msgEl) msgEl.innerText = `☁️ Subiendo Foto ${numFoto} a Drive...`;
  subirCaptura92_({accion:'subir_foto_directa',sucursal:normSuc(sesionOrigen.sucursal),auditoriaId92:sesionOrigen.auditoriaId92||'',codigo:itemObjetivo.codigo,numFoto,base64Data:base64},()=>sesionPistoleo===sesionOrigen&&sesionOrigen.items.includes(itemObjetivo)&&itemObjetivo['foto'+numFoto]===base64)
    .then(res => {
      if(sesionPistoleo!==sesionOrigen||!sesionOrigen.items.includes(itemObjetivo)||itemObjetivo['foto'+numFoto]!==base64)return;
      if (res?.ok && res.fotoUrl) {
        const urlFinal = normalizarUrlFotoDrive(res.fotoUrl);
        if (numFoto === 1) itemObjetivo.foto1 = urlFinal;
        else itemObjetivo.foto2 = urlFinal;
        guardarSesionPistoleoLocal();
        actualizarKPIsPistoleo();
        enviarDisparoEnVivo({ tipo: 'FOTO_ITEM', codigo: itemObjetivo.codigo, ['foto'+numFoto]:urlFinal });
        if (msgEl) msgEl.innerText = `✅ Foto ${numFoto} guardada en Drive.`;
      }
    })
    .catch(() => { if (msgEl) msgEl.innerText = `⚠️ Foto ${numFoto} blindada en el equipo.`; });
}