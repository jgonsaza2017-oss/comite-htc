let sesionPistoleo = JSON.parse(localStorage.getItem('htc_sesion_pistoleo') || 'null');
let plusConFotoPedida = new Set(JSON.parse(localStorage.getItem('htc_plus_foto_pedida') || '[]'));
let serialesDeshechosLocal = new Set(JSON.parse(localStorage.getItem('htc_seriales_deshechos') || '[]'));
let ajustesDeshacerPorPlu = JSON.parse(localStorage.getItem('htc_ajustes_deshacer_plu') || '{}');
let sobrantesEliminadosLocal = new Set(JSON.parse(localStorage.getItem('htc_sobrantes_eliminados') || '[]'));

let itemPistoleoFotoActual = null;
let sublistaPistoleoVista = 'FALTANTES';
let filtroFamiliaPistoleo = null;
let filtroCategoriaPistoleo = null;
let html5QrScanner = null;
let syncVivoEnCurso = false;
let intervaloSyncPistoleo = null;

// Helpers simples
const normSuc = (n) => typeof normalizarSucursalHTC === 'function'
  ? normalizarSucursalHTC(n)
  : String(n || '').trim().toUpperCase().replace(/\s+/g, ' ').replace(/^(LTE VICTORIA|LA VICTORIA)$/, 'LTE LA VICTORIA');

const normCat = (v, fb = '') => typeof normalizarTextoCatalogoHTC === 'function'
  ? normalizarTextoCatalogoHTC(v, fb)
  : (String(v || '').trim().toUpperCase().replace(/\s+/g, ' ') || fb);

const limpiarClave = (v) => String(v || '').trim().replace(/\.0+$/, '').replace(/\s+/g, '').toUpperCase();

function normalizarClavePistoleo(val) {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number') {
    return (!Number.isFinite(val) || val === 0) ? '' : limpiarClave(val.toLocaleString('fullwide', { useGrouping: false }));
  }
  let str = String(val).trim();
  if (/^\d+([.,]\d+)?e\+\d+$/i.test(str)) {
    const num = Number(str.replace(',', '.'));
    if (Number.isFinite(num)) str = num.toLocaleString('fullwide', { useGrouping: false });
  }
  return limpiarClave(str);
}

function parsearNumeroLikeSeguro(val) {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof limpiarNumeroLike === 'function') {
    const n = limpiarNumeroLike(val);
    if (Number.isFinite(n)) return n;
  }
  const num = Number(String(val || '').trim().replace(/\s+/g, '').replace(/\.(?=\d{3}(?:,|$))/g, '').replace(',', '.'));
  return Number.isFinite(num) ? num : 0;
}

function obtenerAuditorActivoPistoleo() {
  return (document.getElementById('selAuditorMitad')?.value || localStorage.getItem('htc_auditor_activo') || 'AUDITOR 1').trim().toUpperCase();
}

function cambiarAuditorActivoPistoleo(valor) {
  const aud = String(valor || 'AUDITOR 1').trim().toUpperCase();
  localStorage.setItem('htc_auditor_activo', aud);
  const sel = document.getElementById('selAuditorMitad');
  if (sel && sel.value !== aud) sel.value = aud;
  enfocarPistola();
}

function cambiarRazonSocialPistoleo(valor) {
  const rs = normCat(valor);
  localStorage.setItem('htc_razon_social_activa', rs);
  if (sesionPistoleo) {
    sesionPistoleo.razonSocial = rs;
    guardarSesionPistoleoLocal();
    actualizarBadgesContextoPistoleo();
  }
  enfocarPistola();
}

function restaurarAuditorActivoUI() {
  const aud = localStorage.getItem('htc_auditor_activo');
  const selAud = document.getElementById('selAuditorMitad');
  if (selAud && aud && [...selAud.options].some(o => o.value === aud)) selAud.value = aud;

  const rs = (sesionPistoleo && sesionPistoleo.razonSocial) || localStorage.getItem('htc_razon_social_activa') || '';
  const selRs = document.getElementById('selRazonSocialPistoleo');
  if (selRs && rs && [...selRs.options].some(o => o.value === rs)) selRs.value = rs;
}

function actualizarBadgesContextoPistoleo() {
  if (!sesionPistoleo) return;
  sesionPistoleo.sucursal = normSuc(sesionPistoleo.sucursal);
  const bTienda = document.getElementById('badgeTiendaPistoleo');
  const bRs = document.getElementById('badgeRazonSocialPistoleo');
  if (bTienda) bTienda.innerText = '🏪 TIENDA: ' + sesionPistoleo.sucursal;
  if (bRs) bRs.innerText = '🏢 RAZÓN SOCIAL: ' + (normCat(sesionPistoleo.razonSocial || document.getElementById('selRazonSocialPistoleo')?.value) || 'SIN DEFINIR');
}

function guardarEstadoDeshacerLocal() {
  localStorage.setItem('htc_seriales_deshechos', JSON.stringify([...serialesDeshechosLocal]));
  localStorage.setItem('htc_ajustes_deshacer_plu', JSON.stringify(ajustesDeshacerPorPlu));
  localStorage.setItem('htc_sobrantes_eliminados', JSON.stringify([...sobrantesEliminadosLocal]));
}

function guardarSesionPistoleoLocal() {
  if (sesionPistoleo) localStorage.setItem('htc_sesion_pistoleo', JSON.stringify(sesionPistoleo));
}

function marcarPluFotoPedida(cod) {
  const c = normalizarClavePistoleo(cod);
  if (!c) return;
  plusConFotoPedida.add(c);
  localStorage.setItem('htc_plus_foto_pedida', JSON.stringify([...plusConFotoPedida]));
}

function quitarMarcaPluFotoPedida(cod) {
  const c = normalizarClavePistoleo(cod);
  if (!c) return;
  plusConFotoPedida.delete(c);
  localStorage.setItem('htc_plus_foto_pedida', JSON.stringify([...plusConFotoPedida]));
}

function obtenerCampoFilaLike(cleanObj, posiblesClaves) {
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const keys = Object.keys(cleanObj);
  for (const buscada of posiblesClaves) {
    const target = norm(buscada);
    const k = keys.find(key => norm(key) === target);
    if (k !== undefined && String(cleanObj[k] ?? '').trim() !== '') return cleanObj[k];
  }
  return '';
}

function recalcularFisicoItem(item) {
  item.fisicoPorAuditor = item.fisicoPorAuditor || {};
  const serUnicos = (item.serialesEscaneados || []).length;
  if (item.serialesTeoricos && item.serialesTeoricos.length > 0) {
    item.cantTeorica = item.serialesTeoricos.length;
    item.cantFisica = Math.min(item.cantTeorica, serUnicos);
    return;
  }
  const sumaAud = Object.values(item.fisicoPorAuditor).reduce((a, b) => a + (Number(b) || 0), 0);
  item.cantFisica = Math.min(Number(item.cantTeorica || 0), Math.max(sumaAud, serUnicos, Number(item.cantFisica || 0)));
}

function consolidarSesionesInventarioTotal(base, entrante) {
  if (!base) {
    if (entrante) entrante.sucursal = normSuc(entrante.sucursal);
    return entrante;
  }
  if (!entrante) {
    base.sucursal = normSuc(base.sucursal);
    return base;
  }

  const mapa = new Map();
  const unir = (it) => {
    const cod = normalizarClavePistoleo(String(it.codigo || '').split('(')[0]);
    if (!cod) return;

    const serTeo = [...new Set((it.serialesTeoricos || []).map(normalizarClavePistoleo).filter(Boolean))];
    const serEsc = [...new Set((it.serialesEscaneados || []).map(normalizarClavePistoleo).filter(Boolean))]
      .filter(s => !serialesDeshechosLocal.has(`${cod}|${s}`));
    const serBaja = [...new Set((it.serialesBaja || []).map(normalizarClavePistoleo).filter(Boolean))];
    const f1Limpia = (it.foto1 && it.foto1 !== 'OK') ? it.foto1 : '';
    const f2Limpia = (it.foto2 && it.foto2 !== 'OK') ? it.foto2 : '';
    const yaPedida = Boolean(it.fotoSolicitadaPLU || f1Limpia || f2Limpia || String(it.estado || '').toUpperCase() === 'BAJA' || plusConFotoPedida.has(cod));

    if (!mapa.has(cod)) {
      const nuevo = {
        ...it,
        codigo: cod,
        familia: normCat(it.familia, 'SIN FAMILIA'),
        categoria: normCat(it.categoria, 'SIN CATEGORIA'),
        cantTeorica: serTeo.length || Number(it.cantTeorica || 0),
        cantFisica: Number(it.cantFisica || 0),
        fisicoPorAuditor: { ...(it.fisicoPorAuditor || {}) },
        serialesTeoricos: serTeo,
        serialesEscaneados: serEsc,
        serialesBaja: serBaja,
        foto1: f1Limpia,
        foto2: f2Limpia,
        fotoSolicitadaPLU: yaPedida
      };
      recalcularFisicoItem(nuevo);
      mapa.set(cod, nuevo);
      return;
    }

    const act = mapa.get(cod);
    if (act.familia === 'SIN FAMILIA' && it.familia) act.familia = normCat(it.familia, 'SIN FAMILIA');
    if (act.categoria === 'SIN CATEGORIA' && it.categoria) act.categoria = normCat(it.categoria, 'SIN CATEGORIA');
    act.serialesTeoricos = [...new Set([...(act.serialesTeoricos || []), ...serTeo])];
    act.cantTeorica = act.serialesTeoricos.length || Math.max(act.cantTeorica, Number(it.cantTeorica || 0));
    act.serialesEscaneados = [...new Set([...(act.serialesEscaneados || []), ...serEsc])]
      .filter(s => !serialesDeshechosLocal.has(`${cod}|${s}`));
    act.serialesBaja = [...new Set([...(act.serialesBaja || []), ...serBaja])]
      .filter(s => act.serialesEscaneados.includes(s));

    act.fisicoPorAuditor = act.fisicoPorAuditor || {};
    Object.entries(it.fisicoPorAuditor || {}).forEach(([aud, c]) => {
      act.fisicoPorAuditor[aud] = Math.max(Number(act.fisicoPorAuditor[aud] || 0), Number(c || 0));
    });

    if (act.serialesTeoricos.length > 0) {
      act.cantFisica = Math.min(act.cantTeorica, act.serialesEscaneados.length);
    } else {
      const sumaAud = Object.values(act.fisicoPorAuditor).reduce((a, b) => a + (Number(b) || 0), 0);
      const calc = Math.max(Number(act.cantFisica || 0), Number(it.cantFisica || 0), act.serialesEscaneados.length, sumaAud);
      act.cantFisica = Math.max(0, Math.min(act.cantTeorica, calc - Number(ajustesDeshacerPorPlu[cod] || 0)));
    }

    act.dias = Math.max(Number(act.dias || 0), Number(it.dias || 0));
    if (Number(it.costoUnit || 0) > 0 && !act.costoUnit) act.costoUnit = Number(it.costoUnit);
    if (!act.foto1 && f1Limpia) act.foto1 = f1Limpia;
    if (!act.foto2 && f2Limpia) act.foto2 = f2Limpia;
    if (yaPedida || act.foto1 || act.foto2) act.fotoSolicitadaPLU = true;
    if (it.estado && it.estado !== 'Bueno / funcional') act.estado = it.estado;
    if (it.observacion && it.observacion !== 'Caja deteriorada y con polvo.') act.observacion = it.observacion;
  };

  (base.items || []).forEach(unir);
  (entrante.items || []).forEach(unir);

  const itemsCons = [...mapa.values()];
  const codsOk = new Set(itemsCons.map(i => normalizarClavePistoleo(i.codigo)));
  const sersOk = new Set();
  itemsCons.forEach(i => {
    (i.serialesTeoricos || []).forEach(s => sersOk.add(normalizarClavePistoleo(s)));
    (i.serialesEscaneados || []).forEach(s => sersOk.add(normalizarClavePistoleo(s)));
  });

  const sobMapa = new Map();
  [...(base.sobrantes || []), ...(entrante.sobrantes || [])].forEach(s => {
    const cSob = normalizarClavePistoleo(s.codigo);
    const sSob = normalizarClavePistoleo(s.serial);
    const key = `${cSob}|${sSob}`;
    if (sobrantesEliminadosLocal.has(key) || codsOk.has(cSob) || sersOk.has(sSob) || sersOk.has(cSob)) return;
    if (!sobMapa.has(key)) {
      sobMapa.set(key, { ...s, codigo: cSob, serial: sSob });
    } else {
      const prev = sobMapa.get(key);
      prev.sobrante = Math.max(Number(prev.sobrante || 0), Number(s.sobrante || 0));
      prev.costoUnit = Number(s.costoUnit || prev.costoUnit || 0);
      prev.valorSobrante = prev.sobrante * prev.costoUnit;
    }
  });

  const crucesMap = new Map();
  [...(base.cruces || []), ...(entrante.cruces || [])].forEach(c => {
    crucesMap.set(`${c.codigoSobrante}|${c.serialSobrante}|${c.codigoFaltante}`, c);
  });

  return {
    ...base,
    ...entrante,
    sucursal: normSuc(entrante.sucursal || base.sucursal),
    razonSocial: normCat(entrante.razonSocial || base.razonSocial || localStorage.getItem('htc_razon_social_activa') || ''),
    mitadesCargadas: [...new Set([...(base.mitadesCargadas || []), ...(entrante.mitadesCargadas || []), base.auditor, entrante.auditor].filter(Boolean))],
    items: itemsCons,
    sobrantes: [...sobMapa.values()],
    cruces: [...crucesMap.values()]
  };
}

function inicializarModuloPistoleo() {
  restaurarAuditorActivoUI();
  aplicarEtiquetasMinDiasPistoleo();
  if (sesionPistoleo && sesionPistoleo.items?.length) {
    sesionPistoleo.sucursal = normSuc(sesionPistoleo.sucursal);
    restaurarUIPistoleo();
  }
  if (!intervaloSyncPistoleo) {
    intervaloSyncPistoleo = setInterval(async () => {
      if (vistaActual === 'pistoleo' && sesionPistoleo && !syncVivoEnCurso && !document.hidden) {
        syncVivoEnCurso = true;
        try {
          const d = await (await fetch(API_URL)).json();
          if (d.sesionVivo) {
            fusionarProgresoEnVivo(d.sesionVivo);
            const bdg = document.getElementById('badgeSyncVivoPistoleo');
            if (bdg) bdg.innerText = `🟢 Sinc. ${new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
          }
        } catch (e) {
          const bdg = document.getElementById('badgeSyncVivoPistoleo');
          if (bdg) bdg.innerText = '🟡 Offline local';
        } finally {
          syncVivoEnCurso = false;
        }
      }
    }, 4500);
  }
  setTimeout(() => enfocarPistola(), 120);
}

function enfocarPistola() {
  const inp = document.getElementById('inputPistolaBarcode');
  if (inp && vistaActual === 'pistoleo') inp.focus();
}

function actualizarBotonFotosUI() {
  const btn = document.getElementById('btnToggleFotos120');
  if (!btn) return;
  btn.className = pedirFotosActivo ? 'btn-toggle-fotos-estado modo-on' : 'btn-toggle-fotos-estado modo-off';
  btn.innerHTML = pedirFotosActivo ? `📸 Fotos &ge;${MIN_DIAS_COMITE}d: ON` : `🚫 Fotos &ge;${MIN_DIAS_COMITE}d: OFF`;
}

function alternarPedirFotos120() {
  pedirFotosActivo = !pedirFotosActivo;
  localStorage.setItem('htc_pedir_fotos_120', pedirFotosActivo ? '1' : '0');
  actualizarBotonFotosUI();
  enfocarPistola();
}

function aplicarEtiquetasMinDiasPistoleo() {
  const inp = document.getElementById('inputMinDiasComite');
  if (inp) inp.value = MIN_DIAS_COMITE;
  actualizarBotonFotosUI();
  const badgeAlerta = document.getElementById('badgeAlertaObsDias');
  if (badgeAlerta) badgeAlerta.innerHTML = `⚠️ OBSOLESCENCIA &ge; ${MIN_DIAS_COMITE} DÍAS — TOMA FÍSICA OBLIGATORIA`;
  const lblBtnSub = document.getElementById('lblBtnSubDias');
  if (lblBtnSub) lblBtnSub.innerText = MIN_DIAS_COMITE;
}

function aprobarMinDiasComite() {
  MIN_DIAS_COMITE = Math.max(1, parseInt(document.getElementById('inputMinDiasComite')?.value, 10) || 120);
  localStorage.setItem('htc_min_dias_comite', String(MIN_DIAS_COMITE));
  aplicarEtiquetasMinDiasPistoleo();
  const caja = document.getElementById('cajaControlDias');
  const btn = document.getElementById('btnAprobarDias');
  if (caja && btn) {
    caja.classList.add('aprobado-flash');
    btn.classList.add('confirmado');
    btn.innerText = '✓ Listo';
    setTimeout(() => { caja.classList.remove('aprobado-flash'); btn.classList.remove('confirmado'); btn.innerText = '✓ Aplicar'; }, 1200);
  }
  if (sesionPistoleo) actualizarKPIsPistoleo();
  cargarDatos();
  enfocarPistola();
}

async function sincronizarYRefrescarLider() {
  await unirseASesionVivo();
}

function subirYUnirMitadLike() {
  const file = document.getElementById('inputExcelLike')?.files[0];
  const auditorMitad = obtenerAuditorActivoPistoleo();
  const razonSocialSel = normCat(document.getElementById('selRazonSocialPistoleo')?.value || '');
  let tiendaNombre = normSuc(document.getElementById('txtTiendaPistoleo')?.value || '');
  const msg = document.getElementById('msgCargaLike');

  if (!file) {
    msg.innerText = '📡 Unificando avances actuales desde Google Sheets...';
    unirseASesionVivo();
    return;
  }

  msg.innerText = `Leyendo base total de ${auditorMitad} y cruzando avances...`;
  const reader = new FileReader();
  reader.onload = async function(e) {
    const wb = XLSX.read(e.target.result, { type: 'array', raw: true });
    const hoja = wb.SheetNames.includes('Toma(pistoleo)') ? 'Toma(pistoleo)' : wb.SheetNames[0];
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[hoja], { defval: '', raw: true });

    const mapa = {};
    const vistos = new Set();
    let rsDetectada = razonSocialSel;

    rows.forEach((r) => {
      const clean = Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim(), v]));
      const codigo = normalizarClavePistoleo(String(obtenerCampoFilaLike(clean, ['Codigo', 'Codigo Producto']) || '').split('(')[0]);
      const serial = normalizarClavePistoleo(obtenerCampoFilaLike(clean, ['Serial 1', 'Serial', 'Serial1', 'IMEI']));
      const desc = String(obtenerCampoFilaLike(clean, ['Descripcion', 'Producto']) || '').trim();
      const sucFila = normSuc(obtenerCampoFilaLike(clean, ['Sucursal']));
      const rsFila = normCat(obtenerCampoFilaLike(clean, ['Razon Social', 'Empresa']));
      const categoria = normCat(obtenerCampoFilaLike(clean, ['Categoria', 'Subcategoria']), 'SIN CATEGORIA');
      const familia = normCat(obtenerCampoFilaLike(clean, ['Familia']), 'SIN FAMILIA');

      if (!rsDetectada && rsFila) rsDetectada = rsFila;
      if (!tiendaNombre && sucFila && !sucFila.includes('REGISTROS')) {
        tiendaNombre = sucFila;
        document.getElementById('txtTiendaPistoleo').value = tiendaNombre;
      }
      if (!codigo || codigo === '0' || !desc || desc === '0' || sucFila.includes('REGISTROS')) return;
      if (serial && serial !== 'NAN' && serial !== 'NONE') {
        if (vistos.has(`${codigo}|${serial}`)) return;
        vistos.add(`${codigo}|${serial}`);
      }

      const dias = parsearNumeroLikeSeguro(obtenerCampoFilaLike(clean, ['Antiguedad', 'Dias en inventario']) || 0);
      const costo = parsearNumeroLikeSeguro(obtenerCampoFilaLike(clean, ['Costo de compra']) || 0);
      const estadoExcel = String(obtenerCampoFilaLike(clean, ['Novedades(estado)', 'Estado']) || '').trim();
      const obsExcel = String(obtenerCampoFilaLike(clean, ['Observacion']) || '').trim();
      const cantFila = parsearNumeroLikeSeguro(obtenerCampoFilaLike(clean, ['Existencias', 'Existencia', 'Cantidad']) || 1) || 1;

      if (!mapa[codigo]) {
        mapa[codigo] = {
          codigo, descripcion: desc, categoria, familia,
          cantTeorica: 0, cantFisica: 0, fisicoPorAuditor: {},
          serialesTeoricos: [], serialesEscaneados: [], serialesBaja: [],
          dias, costoUnit: costo,
          estado: estadoExcel || 'Bueno / funcional',
          observacion: obsExcel || 'Caja deteriorada y con polvo.',
          obsAdicional: '', esEstadoOtro: false,
          fotoSolicitadaPLU: estadoExcel.toUpperCase() === 'BAJA' || plusConFotoPedida.has(codigo),
          foto1: '', foto2: ''
        };
      }
      if (dias > mapa[codigo].dias) mapa[codigo].dias = dias;
      if (costo > 0 && !mapa[codigo].costoUnit) mapa[codigo].costoUnit = costo;
      if (serial && serial !== 'NAN' && serial !== 'NONE') {
        if (!mapa[codigo].serialesTeoricos.includes(serial)) mapa[codigo].serialesTeoricos.push(serial);
        mapa[codigo].cantTeorica = mapa[codigo].serialesTeoricos.length;
      } else {
        mapa[codigo].cantTeorica += cantFila;
      }
    });

    const items = Object.values(mapa);
    if (!items.length) {
      msg.innerText = 'No se encontraron productos válidos en ese archivo Excel.';
      return;
    }

    const sucursalFinal = normSuc(tiendaNombre || 'TIENDA');
    if (rsDetectada) localStorage.setItem('htc_razon_social_activa', rsDetectada);

    let sesionNueva = {
      sucursal: sucursalFinal,
      razonSocial: rsDetectada,
      auditor: auditorMitad,
      mitadesCargadas: [auditorMitad],
      items, sobrantes: [], cruces: []
    };

    if (sesionPistoleo && normSuc(sesionPistoleo.sucursal) === sucursalFinal) {
      sesionNueva = consolidarSesionesInventarioTotal(sesionPistoleo, sesionNueva);
    }
    try {
      const dRem = await (await fetch(API_URL)).json();
      if (dRem.sesionVivo && normSuc(dRem.sesionVivo.sucursal) === sucursalFinal) {
        sesionNueva = consolidarSesionesInventarioTotal(dRem.sesionVivo, sesionNueva);
      }
    } catch (err) {}

    fetch(API_URL, { method: 'POST', body: JSON.stringify({ accion: 'iniciar_sesion_vivo', sesion: sesionNueva }) })
      .then(r => r.json())
      .then(res => {
        sesionPistoleo = res.ok && res.sesion ? consolidarSesionesInventarioTotal(sesionNueva, res.sesion) : sesionNueva;
        guardarSesionPistoleoLocal();
        restaurarUIPistoleo();
        if (typeof poblarSucursales === 'function') poblarSucursales();
        const und = items.reduce((a, b) => a + Number(b.cantTeorica || 0), 0);
        msg.innerText = `✅ Base cargada (${(sesionPistoleo.mitadesCargadas || [auditorMitad]).join(' + ')}): ${items.length} refs (${und} und.) en ${sesionPistoleo.sucursal}.`;
      })
      .catch(() => {
        sesionPistoleo = sesionNueva;
        guardarSesionPistoleoLocal();
        restaurarUIPistoleo();
        msg.innerText = '⚠️ Guardado local sin conexión a la nube.';
      });
    enfocarPistola();
  };
  reader.readAsArrayBuffer(file);
}

async function unirseASesionVivo() {
  const msg = document.getElementById('msgCargaLike');
  msg.innerText = '📡 Conectando y cruzando avances desde Google Sheets...';
  try {
    const data = await (await fetch(API_URL)).json();
    if (!data.sesionVivo?.items?.length) {
      msg.innerText = '⚠️ Aún no hay inventario cargado en la nube.';
      return;
    }
    const sucRem = normSuc(data.sesionVivo.sucursal);
    sesionPistoleo = (sesionPistoleo && normSuc(sesionPistoleo.sucursal) === sucRem)
      ? consolidarSesionesInventarioTotal(sesionPistoleo, data.sesionVivo)
      : consolidarSesionesInventarioTotal(null, data.sesionVivo);
    guardarSesionPistoleoLocal();
    restaurarUIPistoleo();
    if (typeof poblarSucursales === 'function') poblarSucursales();
    msg.innerText = `✅ Conectado y cruzado en ${sesionPistoleo.sucursal} (${sesionPistoleo.items.length} refs).`;
    enfocarPistola();
  } catch (e) {
    msg.innerText = '⚠️ Error de conexión al sincronizar en vivo.';
  }
}

function enviarDisparoEnVivo(payload) {
  fetch(API_URL, {
    method: 'POST',
    body: JSON.stringify({ accion: 'sync_disparo_vivo', auditor: obtenerAuditorActivoPistoleo(), ...payload })
  })
    .then(r => r.json())
    .then(res => { if (res.ok && res.sesion && sesionPistoleo) fusionarProgresoEnVivo(res.sesion); })
    .catch(() => {});
}

function fusionarProgresoEnVivo(remoto) {
  if (!sesionPistoleo || !remoto || normSuc(remoto.sucursal) !== normSuc(sesionPistoleo.sucursal)) return;
  const firma = (s) => JSON.stringify({
    items: s.items.map(i => [i.codigo, i.cantTeorica, i.cantFisica, i.serialesTeoricos, i.serialesEscaneados, i.serialesBaja, i.foto1, i.foto2, i.fotoSolicitadaPLU, i.estado]),
    sobrantes: s.sobrantes, cruces: s.cruces
  });
  const antes = firma(sesionPistoleo);
  sesionPistoleo = consolidarSesionesInventarioTotal(sesionPistoleo, remoto);
  if (antes !== firma(sesionPistoleo)) {
    guardarSesionPistoleoLocal();
    actualizarKPIsPistoleo();
  }
}

function reiniciarSesionPistoleo() {
  if (!confirm('¿Seguro que deseas borrar el conteo actual en memoria para iniciar una tienda nueva?')) return;
  ['htc_sesion_pistoleo', 'htc_plus_foto_pedida', 'htc_seriales_deshechos', 'htc_ajustes_deshacer_plu', 'htc_sobrantes_eliminados']
    .forEach(k => localStorage.removeItem(k));
  plusConFotoPedida.clear();
  serialesDeshechosLocal.clear();
  sobrantesEliminadosLocal.clear();
  ajustesDeshacerPorPlu = {};
  filtroFamiliaPistoleo = null;
  filtroCategoriaPistoleo = null;
  sesionPistoleo = null;
  document.getElementById('zonaTrabajoPistoleo').classList.add('d-none');
  document.getElementById('panelFotoInmediataPistoleo').classList.add('d-none');
  document.getElementById('msgCargaLike').innerText = '';
}

function restaurarUIPistoleo() {
  if (!sesionPistoleo) return;
  restaurarAuditorActivoUI();
  document.getElementById('zonaTrabajoPistoleo').classList.remove('d-none');
  actualizarBadgesContextoPistoleo();
  actualizarKPIsPistoleo();
}

function reproducirBeep(tipo) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = tipo === 'OK' ? 880 : (tipo === 'FOTO' ? 620 : 260);
    gain.gain.value = tipo === 'OK' ? 0.12 : 0.18;
    osc.start();
    setTimeout(() => { osc.stop(); ctx.close(); }, tipo === 'OK' ? 90 : 240);
  } catch (e) {}
}

function procesarDisparoPistola(valorRaw) {
  const lecturaNorm = normalizarClavePistoleo(valorRaw);
  const lecturaSinPar = normalizarClavePistoleo(String(valorRaw || '').split('(')[0]);
  if (!lecturaNorm || !sesionPistoleo) return;

  const auditorActual = obtenerAuditorActivoPistoleo();
  const alerta = document.getElementById('alertaUltimoPistoleo');

  const yaEscaneado = sesionPistoleo.items.find(x => (x.serialesEscaneados || []).some(s => normalizarClavePistoleo(s) === lecturaNorm));
  if (yaEscaneado) {
    reproducirBeep('ALERTA');
    alerta.className = 'alert alert-danger small fw-bold mb-0 py-2 rounded-3 d-flex justify-content-between align-items-center gap-2';
    alerta.innerHTML = `<span>⚠️ <strong>SERIAL YA REGISTRADO:</strong> <code>${lecturaNorm}</code> (${yaEscaneado.descripcion}).</span>
      <button type="button" class="btn btn-outline-danger btn-sm fw-bold flex-shrink-0" onclick="forzarSobranteManual('${lecturaNorm}', '${yaEscaneado.codigo}')">+1 Sobrante</button>`;
    return;
  }

  const item = sesionPistoleo.items.find(x => (x.serialesTeoricos || []).some(s => normalizarClavePistoleo(s) === lecturaNorm))
    || sesionPistoleo.items.find(x => {
      const c = normalizarClavePistoleo(x.codigo);
      return c === lecturaNorm || (lecturaSinPar && c === lecturaSinPar);
    });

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
      alerta.innerHTML = `➕ <strong>SOBRANTE NUEVO:</strong> <code>${lecturaNorm}</code> no figura en LIKE. Usa <strong>🔄 Cruzar</strong> si aplica.`;
      guardarSesionPistoleoLocal();
      actualizarKPIsPistoleo();
    }
    return;
  }

  if (item.cantFisica >= item.cantTeorica) {
    reproducirBeep('ALERTA');
    alerta.className = 'alert alert-danger small fw-bold mb-0 py-2 rounded-3 d-flex justify-content-between align-items-center gap-2';
    alerta.innerHTML = `<span>⚠️ <strong>CÓDIGO YA COMPLETO (${item.cantFisica}/${item.cantTeorica}):</strong> <code>${item.codigo}</code> - ${item.descripcion}.</span>
      <button type="button" class="btn btn-outline-danger btn-sm fw-bold flex-shrink-0" onclick="forzarSobranteManual('${lecturaNorm}', '${item.codigo}')">+1 Sobrante</button>`;
    return;
  }

  const codNorm = normalizarClavePistoleo(item.codigo);
  const serialDisparado = (lecturaNorm !== codNorm && lecturaSinPar !== codNorm) ? lecturaNorm : '';
  if (serialDisparado) serialesDeshechosLocal.delete(`${codNorm}|${serialDisparado}`);
  if (ajustesDeshacerPorPlu[codNorm] > 0) ajustesDeshacerPorPlu[codNorm] = Math.max(0, ajustesDeshacerPorPlu[codNorm] - 1);
  guardarEstadoDeshacerLocal();

  item.fisicoPorAuditor = item.fisicoPorAuditor || {};
  item.fisicoPorAuditor[auditorActual] = Number(item.fisicoPorAuditor[auditorActual] || 0) + 1;
  if (serialDisparado && !item.serialesEscaneados.includes(serialDisparado)) item.serialesEscaneados.push(serialDisparado);
  recalcularFisicoItem(item);

  const esBaja = String(item.estado || '').trim().toUpperCase() === 'BAJA';
  const tieneFoto = Boolean((item.foto1 && item.foto1 !== 'OK') || (item.foto2 && item.foto2 !== 'OK'));
  const yaPedida = Boolean(tieneFoto || item.fotoSolicitadaPLU || plusConFotoPedida.has(codNorm));

  if (item.dias >= MIN_DIAS_COMITE && pedirFotosActivo && !yaPedida && !esBaja) {
    item.fotoSolicitadaPLU = true;
    marcarPluFotoPedida(codNorm);
    reproducirBeep('FOTO');
    alerta.className = 'alert alert-warning small fw-bold mb-0 py-2 rounded-3';
    alerta.innerHTML = `📸 <strong>PLU ${item.codigo}</strong> (${item.dias} días) — Toma foto (${item.cantFisica}/${item.cantTeorica} und.)`;
    abrirPanelFotoInmediata(item);
  } else {
    reproducirBeep('OK');
    alerta.className = 'alert alert-success small fw-bold mb-0 py-2 rounded-3';
    alerta.innerHTML = `✅ <strong>${item.codigo}</strong> - ${item.descripcion} (${item.cantFisica}/${item.cantTeorica} und. · ${item.dias}d)`;
  }

  guardarSesionPistoleoLocal();
  actualizarKPIsPistoleo();
  enviarDisparoEnVivo({
    tipo: 'ITEM_OK',
    codigo: item.codigo,
    serial: serialDisparado,
    estado: item.estado,
    observacion: item.observacion,
    foto1: item.foto1 || '',
    foto2: item.foto2 || ''
  });
}

function pistolearUnidadDesdeFaltante(codigo, serialPendiente = '') {
  const objetivo = serialPendiente || codigo;
  if (!objetivo) return;
  procesarDisparoPistola(objetivo);
  enfocarPistola();
}

function marcarBajaDesdeBuscador(codigo, serialSeleccionado = '') {
  if (!sesionPistoleo) return;
  const item = sesionPistoleo.items.find(x => normalizarClavePistoleo(x.codigo) === normalizarClavePistoleo(codigo));
  if (!item) return;

  item.serialesBaja = item.serialesBaja || [];
  const serNorm = normalizarClavePistoleo(serialSeleccionado);

  if (serNorm) {
    const idx = item.serialesBaja.findIndex(s => normalizarClavePistoleo(s) === serNorm);
    if (idx >= 0) item.serialesBaja.splice(idx, 1);
    else item.serialesBaja.push(serNorm);
  } else {
    item.esEstadoOtro = false;
    item.estado = 'Baja';
    item.fotoSolicitadaPLU = true;
    marcarPluFotoPedida(item.codigo);
  }

  guardarSesionPistoleoLocal();
  actualizarKPIsPistoleo();
  buscarProductoPistoleado(document.getElementById('inputBuscarPistoleado')?.value || '');
  enfocarPistola();
}

function deshacerPistoleoCodigo(codigo, serialOpcional = '') {
  if (!sesionPistoleo) return;
  const codNorm = normalizarClavePistoleo(codigo);
  const item = sesionPistoleo.items.find(x => normalizarClavePistoleo(x.codigo) === codNorm);
  if (!item || Number(item.cantFisica || 0) <= 0) return;

  let serialQuitado = '';
  if (item.serialesEscaneados?.length) {
    const idx = serialOpcional
      ? item.serialesEscaneados.findIndex(s => normalizarClavePistoleo(s) === normalizarClavePistoleo(serialOpcional))
      : item.serialesEscaneados.length - 1;
    if (idx >= 0) serialQuitado = item.serialesEscaneados.splice(idx, 1)[0];
  }

  if (serialQuitado) {
    const sNorm = normalizarClavePistoleo(serialQuitado);
    serialesDeshechosLocal.add(`${codNorm}|${sNorm}`);
    item.serialesBaja = (item.serialesBaja || []).filter(s => normalizarClavePistoleo(s) !== sNorm);
  }
  ajustesDeshacerPorPlu[codNorm] = Number(ajustesDeshacerPorPlu[codNorm] || 0) + 1;
  guardarEstadoDeshacerLocal();

  item.cantFisica = Math.max(0, Number(item.cantFisica || 0) - 1);
  if (item.cantFisica === 0) {
    item.fotoSolicitadaPLU = false;
    item.serialesBaja = [];
    quitarMarcaPluFotoPedida(codNorm);
  }

  guardarSesionPistoleoLocal();
  actualizarKPIsPistoleo();
  enviarDisparoEnVivo({ tipo: 'DESHACER_ITEM', codigo: item.codigo, serial: serialQuitado, cantFisica: item.cantFisica });
  enfocarPistola();
}

function buscarProductoPistoleado(textoFiltro = '') {
  const cont = document.getElementById('contenedorBuscadorPistoleados');
  if (!cont || !sesionPistoleo) return;
  const qTexto = String(textoFiltro || '').trim().toUpperCase();
  const q = normalizarClavePistoleo(textoFiltro);
  if (!qTexto) { cont.innerHTML = ''; return; }

  const encontrados = sesionPistoleo.items.filter(it =>
    Number(it.cantFisica || 0) > 0 && (
      normalizarClavePistoleo(it.codigo).includes(qTexto) ||
      String(it.descripcion || '').toUpperCase().includes(qTexto) ||
      (it.serialesEscaneados || []).some(s => normalizarClavePistoleo(s).includes(q)) ||
      (it.serialesTeoricos || []).some(s => normalizarClavePistoleo(s).includes(q))
    )
  );

  if (!encontrados.length) {
    cont.innerHTML = `<div class="text-muted small py-2">Sin resultados para "<strong>${textoFiltro}</strong>".</div>`;
    return;
  }

  cont.innerHTML = encontrados.slice(0, 15).map(it => {
    const bajaSet = new Set((it.serialesBaja || []).map(normalizarClavePistoleo));
    return `
      <div class="d-flex justify-content-between align-items-center py-2 px-2 border bg-white rounded-2 mb-1 small gap-2">
        <div>
          <span class="badge bg-success">${it.codigo}</span>
          <strong class="ms-1">${it.descripcion}</strong>
          <div class="text-muted" style="font-size:0.7rem;">Físico: <strong>${it.cantFisica}</strong> / ${it.cantTeorica} · ${it.dias}d</div>
          ${(it.serialesEscaneados || []).length ? `<div class="d-flex flex-wrap gap-1 mt-1">${it.serialesEscaneados.map(s => `<span class="badge ${bajaSet.has(normalizarClavePistoleo(s)) ? 'bg-danger' : 'bg-light text-dark border'} font-monospace">${s}</span>`).join('')}</div>` : ''}
        </div>
        <button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2 fw-bold" style="font-size:0.7rem;"
          onclick="deshacerPistoleoCodigo('${it.codigo}'); buscarProductoPistoleado(document.getElementById('inputBuscarPistoleado')?.value || '');">↩ Quitar 1</button>
      </div>
    `;
  }).join('');
}

function forzarSobranteManual(lectura, codigoRef) {
  if (!sesionPistoleo) return;
  const item = codigoRef ? sesionPistoleo.items.find(x => x.codigo === codigoRef) : null;
  registrarSobrante(item ? item.codigo : lectura, item ? item.descripcion : 'Producto no registrado en teórico LIKE', item && lectura !== item.codigo ? lectura : lectura, item ? item.costoUnit : 0);
  guardarSesionPistoleoLocal();
  actualizarKPIsPistoleo();
  enfocarPistola();
}

function registrarSobrante(codigo, descripcion, serial, costoUnit) {
  const cSob = normalizarClavePistoleo(codigo);
  const sSob = normalizarClavePistoleo(serial);
  sobrantesEliminadosLocal.delete(`${cSob}|${sSob}`);
  guardarEstadoDeshacerLocal();
  const ex = sesionPistoleo.sobrantes.find(s => normalizarClavePistoleo(s.codigo) === cSob && normalizarClavePistoleo(s.serial) === sSob);
  if (ex) { ex.sobrante += 1; ex.valorSobrante = ex.sobrante * ex.costoUnit; }
  else sesionPistoleo.sobrantes.push({ codigo: cSob, descripcion, serial: sSob, sobrante: 1, costoUnit: Number(costoUnit || 0), valorSobrante: Number(costoUnit || 0) });
  enviarDisparoEnVivo({ tipo: 'SOBRANTE', codigo: cSob, descripcion, serial: sSob, costoUnit });
}

function eliminarSobranteIdx(idx) {
  const item = sesionPistoleo?.sobrantes[idx];
  if (!item) return;
  const cSob = normalizarClavePistoleo(item.codigo);
  const sSob = normalizarClavePistoleo(item.serial);
  if (item.sobrante > 1) { item.sobrante -= 1; item.valorSobrante = item.sobrante * item.costoUnit; }
  else { sobrantesEliminadosLocal.add(`${cSob}|${sSob}`); guardarEstadoDeshacerLocal(); sesionPistoleo.sobrantes.splice(idx, 1); }
  guardarSesionPistoleoLocal();
  actualizarKPIsPistoleo();
  enviarDisparoEnVivo({ tipo: 'ELIMINAR_SOB', idxSob: idx, codigo: cSob, serial: sSob });
  enfocarPistola();
}

function abrirPanelFotoInmediata(item) {
  if (!item) return;
  itemPistoleoFotoActual = item;
  item.fotoSolicitadaPLU = true;
  marcarPluFotoPedida(item.codigo);
  document.getElementById('panelFotoInmediataPistoleo').classList.remove('d-none');
  document.getElementById('pFotoTitulo').innerText = `PLU ${item.codigo} - ${item.descripcion} (${item.dias} días · ${item.cantFisica}/${item.cantTeorica} und.)`;
  document.getElementById('pImg1').src = (item.foto1 && item.foto1 !== 'OK') ? item.foto1 : 'https://via.placeholder.com/250x180?text=Foto+1';
  document.getElementById('pImg2').src = (item.foto2 && item.foto2 !== 'OK') ? item.foto2 : 'https://via.placeholder.com/250x180?text=Foto+2';
  document.getElementById('txtObsAdicional').value = item.obsAdicional || '';
  document.getElementById('msgFotoPistoleo').innerText = '';
  seleccionarEstadoToma(['Bueno / funcional', 'Funcional con novedad', 'Baja'].includes(item.estado) ? item.estado : 'Bueno / funcional', item.observacion, false);
}

function seleccionarEstadoToma(estadoNombre, obsPrevia = '', cerrarSiEsBaja = true) {
  if (!itemPistoleoFotoActual) return;
  const map = {
    'Bueno / funcional': ['btnEst_Bueno', 'activo-bueno'],
    'Funcional con novedad': ['btnEst_Novedad', 'activo-novedad'],
    'Baja': ['btnEst_Baja', 'activo-baja'],
    'Otro': ['btnEst_Otro', 'activo-pendiente']
  };
  Object.entries(map).forEach(([est, [id, cls]]) => {
    const b = document.getElementById(id);
    if (b) b.className = 'btn-estado-toma' + (est === estadoNombre ? ' ' + cls : '');
  });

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
  if (estadoNombre === 'Baja' && cerrarSiEsBaja) cerrarPanelEvaluacionPistoleo();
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

function cerrarPanelEvaluacionPistoleo() {
  document.getElementById('panelFotoInmediataPistoleo').classList.add('d-none');
  enfocarPistola();
}

async function aplicarFotoCamaraPistoleo(numFoto, base64) {
  if (!itemPistoleoFotoActual) return;
  const itemObjetivo = itemPistoleoFotoActual;
  itemObjetivo.fotoSolicitadaPLU = true;
  marcarPluFotoPedida(itemObjetivo.codigo);

  if (numFoto === 1) {
    itemObjetivo.foto1 = base64;
    document.getElementById('pImg1').src = base64;
  } else {
    itemObjetivo.foto2 = base64;
    document.getElementById('pImg2').src = base64;
  }
  guardarSesionPistoleoLocal();
  actualizarKPIsPistoleo();

  const msgEl = document.getElementById('msgFotoPistoleo');
  if (msgEl) msgEl.innerText = `☁️ Subiendo Foto ${numFoto} del PLU ${itemObjetivo.codigo} a Drive...`;

  try {
    const res = await (await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({
        accion: 'subir_foto_directa',
        sucursal: normSuc(sesionPistoleo?.sucursal || 'HTC'),
        codigo: itemObjetivo.codigo,
        numFoto: numFoto,
        base64Data: base64
      })
    })).json();

    if (res && res.ok && res.fotoUrl) {
      const urlFinal = normalizarUrlFotoDrive(res.fotoUrl);
      if (numFoto === 1) itemObjetivo.foto1 = urlFinal;
      else itemObjetivo.foto2 = urlFinal;
      guardarSesionPistoleoLocal();
      actualizarKPIsPistoleo();
      enviarDisparoEnVivo({
        tipo: 'FOTO_ITEM',
        codigo: itemObjetivo.codigo,
        foto1: itemObjetivo.foto1 || '',
        foto2: itemObjetivo.foto2 || ''
      });
      if (msgEl) msgEl.innerText = `✅ Foto ${numFoto} del PLU ${itemObjetivo.codigo} guardada en Drive.`;
    } else if (msgEl) {
      msgEl.innerText = `⚠️ Foto ${numFoto} guardada localmente (reintenta al cerrar).`;
    }
  } catch (e) {
    if (msgEl) msgEl.innerText = `⚠️ Sin red: Foto ${numFoto} guardada localmente.`;
  }
}

async function capturarFotoPistoleoLocal(numFoto, inputEl) {
  const file = inputEl.files[0];
  if (!file || !itemPistoleoFotoActual) return;
  const base64 = await comprimirImagenRapida(file, 640, 0.58);
  inputEl.value = '';
  await aplicarFotoCamaraPistoleo(numFoto, base64);
}

// Semáforo unificado para Familia y Categoría
function renderGrupoSemaforo(items, campo, filtroActivo, fnToggle) {
  const valores = [...new Set(items.map(i => normCat(i[campo], 'SIN DATO')))].sort();
  if (!valores.length) return `<span class="text-muted small">Sin datos.</span>`;
  return valores.map(val => {
    const faltan = items
      .filter(i => normCat(i[campo], 'SIN DATO') === val)
      .reduce((acc, it) => acc + Math.max(0, Number(it.cantTeorica || 0) - Number(it.cantFisica || 0)), 0);
    const ok = faltan === 0;
    const act = filtroActivo === val ? 'btn-semaforo-activo' : '';
    return `<button type="button" class="btn-semaforo ${ok ? 'btn-semaforo-ok' : 'btn-semaforo-faltan'} ${act}"
      onclick="${fnToggle}('${val.replace(/'/g, "\\'")}')">
      <span>${ok ? '🟢' : '🔴'} ${val}</span>
      <span>(${ok ? 'OK' : `Faltan ${faltan}`})</span>
    </button>`;
  }).join('');
}

function toggleFiltroFamiliaPistoleo(fam) {
  filtroFamiliaPistoleo = filtroFamiliaPistoleo === fam ? null : fam;
  mostrarSublistaPistoleo('FALTANTES');
  renderSemaforoPistoleo();
}

function toggleFiltroCategoriaPistoleo(cat) {
  filtroCategoriaPistoleo = filtroCategoriaPistoleo === cat ? null : cat;
  mostrarSublistaPistoleo('FALTANTES');
  renderSemaforoPistoleo();
}

function seleccionarFiltroFamiliaSelect(val) {
  filtroFamiliaPistoleo = val || null;
  mostrarSublistaPistoleo('FALTANTES');
  renderSemaforoPistoleo();
}

function seleccionarFiltroCategoriaSelect(val) {
  filtroCategoriaPistoleo = val || null;
  mostrarSublistaPistoleo('FALTANTES');
  renderSemaforoPistoleo();
}

function limpiarFiltrosSemaforoPistoleo() {
  filtroFamiliaPistoleo = null;
  filtroCategoriaPistoleo = null;
  renderSemaforoPistoleo();
  mostrarSublistaPistoleo(sublistaPistoleoVista);
}

function renderSemaforoPistoleo() {
  if (!sesionPistoleo?.items) return;
  const cFam = document.getElementById('semaforoFamiliasPistoleo');
  const cCat = document.getElementById('semaforoCategoriasPistoleo');
  if (cFam) cFam.innerHTML = renderGrupoSemaforo(sesionPistoleo.items, 'familia', filtroFamiliaPistoleo, 'toggleFiltroFamiliaPistoleo');
  if (cCat) cCat.innerHTML = renderGrupoSemaforo(sesionPistoleo.items, 'categoria', filtroCategoriaPistoleo, 'toggleFiltroCategoriaPistoleo');
}

function filtrarPorSemaforo(lista) {
  return lista.filter(it =>
    (!filtroFamiliaPistoleo || normCat(it.familia, 'SIN DATO') === filtroFamiliaPistoleo) &&
    (!filtroCategoriaPistoleo || normCat(it.categoria, 'SIN DATO') === filtroCategoriaPistoleo)
  );
}

function actualizarKPIsPistoleo() {
  if (!sesionPistoleo) return;
  let teo = 0, fis = 0, faltUnd = 0, faltVal = 0;
  sesionPistoleo.items.forEach(it => {
    teo += it.cantTeorica;
    fis += it.cantFisica;
    const diff = Math.max(0, it.cantTeorica - it.cantFisica);
    if (diff > 0) { faltUnd += diff; faltVal += diff * it.costoUnit; }
  });

  const sobUnd = sesionPistoleo.sobrantes.reduce((a, s) => a + s.sobrante, 0);
  const sobVal = sesionPistoleo.sobrantes.reduce((a, s) => a + s.valorSobrante, 0);
  const obsItems = sesionPistoleo.items.filter(it => it.cantFisica > 0 && (it.dias >= MIN_DIAS_COMITE || String(it.estado || '').toUpperCase() === 'BAJA' || it.serialesBaja?.length));

  document.getElementById('progresoPistoleoTxt').innerText = `${fis} / ${teo} unidades pistoleadas`;
  document.getElementById('kpiPistOk').innerText = fis;
  document.getElementById('kpiPistFaltValor').innerText = '$' + faltVal.toLocaleString('es-CO');
  document.getElementById('kpiPistFaltCant').innerText = `${faltUnd} und.`;
  document.getElementById('kpiPistSobCant').innerText = sobUnd;
  document.getElementById('kpiPistSobValor').innerText = '$' + sobVal.toLocaleString('es-CO');
  document.getElementById('badgeSubFalt').innerText = sesionPistoleo.items.filter(it => it.cantTeorica > it.cantFisica).length;
  document.getElementById('badgeSubSob').innerText = sesionPistoleo.sobrantes.length;
  document.getElementById('badgeSubObs120').innerText = obsItems.length;

  renderSemaforoPistoleo();
  mostrarSublistaPistoleo(sublistaPistoleoVista);
}

function toggleDetalleFaltantePistoleo(codigo) {
  const codNorm = normalizarClavePistoleo(codigo);
  const panel = document.getElementById(`detalle-faltante-seriales-${codNorm}`);
  const item = sesionPistoleo?.items.find(x => normalizarClavePistoleo(x.codigo) === codNorm);
  if (!panel || !item) return;
  if (!panel.classList.contains('d-none')) { panel.classList.add('d-none'); return; }

  const escSet = new Set((item.serialesEscaneados || []).map(normalizarClavePistoleo));
  const bajaSet = new Set((item.serialesBaja || []).map(normalizarClavePistoleo));
  const teo = item.serialesTeoricos || [];

  panel.innerHTML = teo.length
    ? `<div class="fw-bold mb-1" style="font-size:0.72rem;">Seriales del PLU ${item.codigo} (${teo.length}) — toca un serial pendiente para pistolearlo:</div>
       <div class="d-flex flex-wrap gap-1">${teo.map(s => {
         const sn = normalizarClavePistoleo(s);
         const esOk = escSet.has(sn);
         const esBaja = bajaSet.has(sn);
         const cls = esBaja ? 'bg-warning text-dark' : (esOk ? 'serial-chip-ok' : 'serial-chip-falta');
         const tag = esBaja ? ' · BAJA' : (esOk ? ' · ✓ Pistoleado' : ' · 🎯 Pistolear');
         const clickAttr = (!esOk && !esBaja) ? `style="font-size:0.72rem; cursor:pointer;" onclick="pistolearUnidadDesdeFaltante('${item.codigo}', '${sn}')"` : `style="font-size:0.72rem;"`;
         return `<span class="${cls}" ${clickAttr}>${s}${tag}</span>`;
       }).join(' ')}</div>`
    : `<div class="d-flex justify-content-between align-items-center">
         <span class="text-muted" style="font-size:0.72rem;">Producto por cantidad sin serial individual.</span>
         <button type="button" class="btn btn-success btn-sm py-0 px-2 fw-bold" style="font-size:0.7rem;" onclick="pistolearUnidadDesdeFaltante('${item.codigo}', '')">🎯 Pistolear +1 unidad</button>
       </div>`;
  panel.classList.remove('d-none');
}

function mostrarSublistaPistoleo(tipo) {
  sublistaPistoleoVista = tipo;
  const cont = document.getElementById('contenedorSublistaPistoleo');
  const desgloseCont = document.getElementById('contenedorDesglosePluSeriales');
  if (desgloseCont) desgloseCont.innerHTML = '';

  document.getElementById('btnSubFaltantes').className = tipo === 'FALTANTES' ? 'btn btn-danger btn-sm flex-fill fw-bold rounded-3' : 'btn btn-outline-danger btn-sm flex-fill fw-bold rounded-3';
  document.getElementById('btnSubSobrantes').className = tipo === 'SOBRANTES' ? 'btn btn-primary btn-sm flex-fill fw-bold rounded-3' : 'btn btn-outline-primary btn-sm flex-fill fw-bold rounded-3';
  document.getElementById('btnSubObs120').className = tipo === 'OBS120' ? 'btn btn-warning text-dark btn-sm flex-fill fw-bold rounded-3' : 'btn btn-outline-warning text-dark btn-sm flex-fill fw-bold rounded-3';

  if (tipo === 'FALTANTES') {
    const todosFaltantes = sesionPistoleo.items.filter(it => it.cantTeorica > it.cantFisica);
    const familiasUnicas = [...new Set(todosFaltantes.map(i => normCat(i.familia, 'SIN DATO')))].sort();
    const categoriasUnicas = [...new Set(
      todosFaltantes
        .filter(i => !filtroFamiliaPistoleo || normCat(i.familia, 'SIN DATO') === filtroFamiliaPistoleo)
        .map(i => normCat(i.categoria, 'SIN DATO'))
    )].sort();

    const barraSelectores = `
      <div class="row g-1 mb-2">
        <div class="col-5">
          <select class="form-select form-select-sm fw-bold" style="font-size:0.72rem;" onchange="seleccionarFiltroFamiliaSelect(this.value)">
            <option value="">Todas las Familias (${familiasUnicas.length})</option>
            ${familiasUnicas.map(f => `<option value="${f}" ${filtroFamiliaPistoleo === f ? 'selected' : ''}>${f}</option>`).join('')}
          </select>
        </div>
        <div class="col-5">
          <select class="form-select form-select-sm fw-bold" style="font-size:0.72rem;" onchange="seleccionarFiltroCategoriaSelect(this.value)">
            <option value="">Todas las Categorías (${categoriasUnicas.length})</option>
            ${categoriasUnicas.map(c => `<option value="${c}" ${filtroCategoriaPistoleo === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="col-2">
          <button type="button" class="btn btn-outline-secondary btn-sm w-100 fw-bold" style="font-size:0.7rem;" onclick="limpiarFiltrosSemaforoPistoleo()">Todo</button>
        </div>
      </div>
    `;

    const faltantes = filtrarPorSemaforo(todosFaltantes);
    const filtroLbl = [filtroFamiliaPistoleo, filtroCategoriaPistoleo].filter(Boolean).join(' · ');
    if (!faltantes.length) {
      cont.innerHTML = barraSelectores + `<div class="text-success small fw-bold text-center py-3">${filtroLbl ? `🟢 100% OK en ${filtroLbl}.` : '🎉 ¡Cero faltantes!'}</div>`;
      return;
    }

    const totalUndFaltFiltro = faltantes.reduce((acc, f) => acc + (f.cantTeorica - f.cantFisica), 0);
    const banner = filtroLbl
      ? `<div class="alert alert-danger py-1 px-2 mb-2 small fw-bold d-flex justify-content-between align-items-center">
           <span>🔴 Faltantes en ${filtroLbl}: ${faltantes.length} PLU (${totalUndFaltFiltro} und.)</span>
           <button type="button" class="btn btn-sm btn-outline-danger py-0 px-2" style="font-size:0.68rem;" onclick="limpiarFiltrosSemaforoPistoleo()">Limpiar</button>
         </div>` : '';

    cont.innerHTML = barraSelectores + banner + faltantes.map(f => {
      const diff = f.cantTeorica - f.cantFisica;
      const escSet = new Set((f.serialesEscaneados || []).map(normalizarClavePistoleo));
      const pend = (f.serialesTeoricos || []).filter(s => !escSet.has(normalizarClavePistoleo(s)));
      const codNorm = normalizarClavePistoleo(f.codigo);
      const primerSerialPend = pend.length ? normalizarClavePistoleo(pend[0]) : '';

      return `
        <div class="py-2 px-2 border-bottom bg-white rounded-2 mb-1 small" style="cursor:pointer;" onclick="toggleDetalleFaltantePistoleo('${f.codigo}')">
          <div class="d-flex justify-content-between align-items-center gap-2">
            <div>
              <span class="badge bg-dark">${f.codigo}</span>
              <span class="badge bg-light text-dark border" style="font-size:0.64rem;">${f.familia || ''} · ${f.categoria || ''}</span>
              <strong class="ms-1">${f.descripcion}</strong>
              <div class="text-muted" style="font-size:0.7rem;">
                Teórico: ${f.cantTeorica} · Físico: ${f.cantFisica} · <span class="text-danger fw-bold">Faltan: ${diff}</span>
                ${pend.length ? ` · <span class="text-primary fw-semibold">📋 Ver ${pend.length} Serial/IMEI</span>` : ''}
              </div>
            </div>
            <div class="text-end flex-shrink-0">
              <div class="fw-bold text-danger">$${(diff * f.costoUnit).toLocaleString('es-CO')}</div>
              <div class="d-flex justify-content-end gap-1 mt-1">
                <button type="button" class="btn btn-success btn-sm py-0 px-2 fw-bold" style="font-size:0.66rem;"
                  onclick="event.stopPropagation(); pistolearUnidadDesdeFaltante('${f.codigo}', '${primerSerialPend}')">🎯 +1</button>
                ${f.cantFisica > 0 ? `<button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2" style="font-size:0.65rem;" onclick="event.stopPropagation(); deshacerPistoleoCodigo('${f.codigo}')">↩ -1</button>` : ''}
              </div>
            </div>
          </div>
          <div id="detalle-faltante-seriales-${codNorm}" class="d-none mt-2 pt-2 border-top" onclick="event.stopPropagation()"></div>
        </div>`;
    }).join('');
  } else if (tipo === 'SOBRANTES') {
    if (!sesionPistoleo.sobrantes.length && !sesionPistoleo.cruces?.length) {
      cont.innerHTML = '<div class="text-muted small text-center py-3">Sin sobrantes registrados.</div>';
      return;
    }
    cont.innerHTML = sesionPistoleo.sobrantes.map((s, idx) => `
      <div class="d-flex justify-content-between align-items-center py-2 px-2 border-bottom bg-white rounded-2 mb-1 small gap-2">
        <div><span class="badge bg-primary">${s.codigo}</span> <strong class="ms-1">${s.descripcion}</strong>${s.serial ? `<div class="text-muted font-monospace" style="font-size:0.7rem;">Serial: ${s.serial}</div>` : ''}</div>
        <div class="d-flex align-items-center gap-1 flex-shrink-0">
          <span class="badge bg-info text-dark">+${s.sobrante}</span>
          <button type="button" class="btn btn-warning text-dark btn-sm py-0 px-2 fw-bold" style="font-size:0.68rem;" onclick="abrirCruceSobrante(${idx})">🔄 Cruzar</button>
          <button type="button" class="btn btn-outline-danger btn-sm py-0 px-2" style="font-size:0.68rem;" onclick="eliminarSobranteIdx(${idx})">✕</button>
        </div>
      </div>`).join('');
  } else {
    const obsItems = filtrarPorSemaforo(sesionPistoleo.items.filter(it => it.cantFisica > 0 && (it.dias >= MIN_DIAS_COMITE || String(it.estado || '').toUpperCase() === 'BAJA' || it.serialesBaja?.length)));
    cont.innerHTML = obsItems.length ? obsItems.map(it => {
      const tieneF = Boolean((it.foto1 && it.foto1 !== 'OK') || (it.foto2 && it.foto2 !== 'OK'));
      return `
      <div class="d-flex justify-content-between align-items-center py-2 px-2 border-bottom bg-white rounded-2 mb-1 small gap-2">
        <div style="cursor:pointer;" onclick="abrirPanelFotoInmediata(sesionPistoleo.items.find(x => x.codigo === '${it.codigo}'))">
          <span class="badge bg-dark">${it.codigo}</span> <span class="badge bg-warning text-dark">${it.estado}</span> <strong class="ms-1">${it.descripcion}</strong>
          <div class="text-muted" style="font-size:0.7rem;">${it.dias}d · Físico: ${it.cantFisica}/${it.cantTeorica} · ${it.observacion}</div>
        </div>
        <span class="badge ${tieneF ? 'bg-success' : 'bg-danger'}" style="cursor:pointer;" onclick="abrirPanelFotoInmediata(sesionPistoleo.items.find(x => x.codigo === '${it.codigo}'))">${tieneF ? 'Foto PLU OK' : '📸 Subir foto'}</span>
      </div>`;
    }).join('') : `<div class="text-muted small text-center py-3">Sin ítems &ge; ${MIN_DIAS_COMITE} días o en Baja.</div>`;
  }
}

function abrirCruceSobrante(idxSob) {
  const sob = sesionPistoleo?.sobrantes[idxSob];
  const faltantes = sesionPistoleo?.items.filter(it => it.cantTeorica > it.cantFisica) || [];
  if (!sob || !faltantes.length) return alert('No hay faltantes pendientes para cruzar.');

  document.getElementById('contenedorSublistaPistoleo').innerHTML = `
    <div class="p-2 bg-warning-subtle border border-warning rounded-3 mb-2">
      <div class="d-flex justify-content-between align-items-center mb-1">
        <strong class="text-dark small">🔄 Cruzar sobrante: <code>${sob.codigo}</code> (${sob.descripcion})</strong>
        <button type="button" class="btn-close btn-sm" onclick="mostrarSublistaPistoleo('SOBRANTES')"></button>
      </div>
      <input type="text" id="inputFiltroCruce" class="form-control form-control-sm mb-2" placeholder="Filtrar por serial, código o nombre..." oninput="filtrarOpcionesCruce(this.value)">
      <div class="d-flex flex-column gap-1" style="max-height: 210px; overflow-y: auto;">
        ${faltantes.map(f => `<button type="button" class="btn btn-light border text-start btn-sm opcion-cruce-item" data-texto="${f.codigo} ${f.descripcion}".toLowerCase() onclick="ejecutarCruceInventario(${idxSob}, '${f.codigo}')">
          <strong>${f.codigo}</strong> · ${f.descripcion} <small class="text-danger">(Faltan: ${f.cantTeorica - f.cantFisica})</small>
        </button>`).join('')}
      </div>
    </div>`;
}

function filtrarOpcionesCruce(txt) {
  const q = txt.trim().toLowerCase();
  document.querySelectorAll('.opcion-cruce-item').forEach(b => b.classList.toggle('d-none', q && !b.dataset.texto.includes(q)));
}

function ejecutarCruceInventario(idxSob, codigoFaltante) {
  const sob = sesionPistoleo?.sobrantes[idxSob];
  const itemFalt = sesionPistoleo?.items.find(x => x.codigo === codigoFaltante);
  if (!sob || !itemFalt || itemFalt.cantFisica >= itemFalt.cantTeorica) return;

  itemFalt.cantFisica += 1;
  itemFalt.observacion = `${itemFalt.observacion || ''} | Cruce vs sobrante ${sob.codigo}`.trim();
  sesionPistoleo.cruces = sesionPistoleo.cruces || [];
  sesionPistoleo.cruces.push({ sucursal: normSuc(sesionPistoleo.sucursal), codigoSobrante: sob.codigo, serialSobrante: sob.serial, codigoFaltante: itemFalt.codigo, descripcionFaltante: itemFalt.descripcion, costoUnit: itemFalt.costoUnit });

  if (sob.sobrante > 1) { sob.sobrante -= 1; sob.valorSobrante = sob.sobrante * sob.costoUnit; }
  else sesionPistoleo.sobrantes.splice(idxSob, 1);

  guardarSesionPistoleoLocal();
  actualizarKPIsPistoleo();
  mostrarSublistaPistoleo('SOBRANTES');
  enviarDisparoEnVivo({ tipo: 'CRUCE', idxSob, codigoFaltante });
  enfocarPistola();
}

function toggleEscanerCamara() {
  const box = document.getElementById('contenedorCamaraQR');
  if (!box.classList.contains('d-none')) { detenerEscanerCamara(); return; }
  box.classList.remove('d-none');
  html5QrScanner = new Html5Qrcode('readerQR');
  html5QrScanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 250, height: 140 } },
    (txt) => { procesarDisparoPistola(txt); detenerEscanerCamara(); }, () => {}
  ).catch(() => { alert('No se pudo acceder a la cámara.'); box.classList.add('d-none'); });
}

function detenerEscanerCamara() {
  document.getElementById('contenedorCamaraQR')?.classList.add('d-none');
  if (html5QrScanner) { html5QrScanner.stop().then(() => html5QrScanner.clear()).catch(() => {}); html5QrScanner = null; }
}

function dividirLotesComitePorSerialBaja(it) {
  const serEsc = it.serialesEscaneados?.length ? it.serialesEscaneados : it.serialesTeoricos;
  const bajaSet = new Set((it.serialesBaja || []).map(normalizarClavePistoleo));
  const suc = normSuc(sesionPistoleo.sucursal);
  const base = { sucursal: suc, razonSocial: sesionPistoleo.razonSocial || '', familia: it.familia || '', categoria: it.categoria || '', codigo: it.codigo, descripcion: it.descripcion, dias: it.dias, costoUnit: it.costoUnit };

  if (bajaSet.size && serEsc.length) {
    const enBaja = serEsc.filter(s => bajaSet.has(normalizarClavePistoleo(s)));
    const buenos = serEsc.filter(s => !bajaSet.has(normalizarClavePistoleo(s)));
    const cantBaja = enBaja.length;
    const cantBuena = Math.max(0, it.cantFisica - cantBaja);
    const lotes = [];
    if (cantBuena > 0) lotes.push({ ...base, cantidad: cantBuena, seriales: buenos.join(', '), costoTotal: it.costoUnit * cantBuena, estado: it.estado === 'Baja' ? 'Bueno / funcional' : (it.estado || 'Bueno / funcional'), observacion: it.observacion || 'Caja deteriorada y con polvo.', foto1: it.foto1 !== 'OK' ? it.foto1 : '', foto2: it.foto2 !== 'OK' ? it.foto2 : '' });
    if (cantBaja > 0) lotes.push({ ...base, cantidad: cantBaja, seriales: enBaja.join(', '), costoTotal: it.costoUnit * cantBaja, estado: 'Baja', observacion: `Baja en toma física (Serial: ${enBaja.join(', ')})`, foto1: '', foto2: '' });
    return lotes;
  }

  return [{ ...base, cantidad: it.cantFisica, seriales: serEsc.join(', '), costoTotal: it.costoUnit * it.cantFisica, estado: it.estado || 'Bueno / funcional', observacion: it.observacion || 'Caja deteriorada y con polvo.', foto1: it.foto1 !== 'OK' ? it.foto1 : '', foto2: it.foto2 !== 'OK' ? it.foto2 : '' }];
}

function exportarActaPistoleoCSV() {
  if (!sesionPistoleo) return;
  const suc = normSuc(sesionPistoleo.sucursal);
  let csv = 'Tipo;Sucursal;Razon_Social;Familia;Categoria;Codigo;Descripcion;Seriales;Teorico;Fisico;Diferencia;Costo_Unit;Valor_Total;Estado_Toma;Observacion\n';
  sesionPistoleo.items.forEach(it => {
    const diff = it.cantTeorica - it.cantFisica;
    if (diff > 0) {
      const ser = it.serialesTeoricos.filter(s => !it.serialesEscaneados.includes(s)).join(', ');
      csv += `"FALTANTE COBRO";"${suc}";"${sesionPistoleo.razonSocial || ''}";"${it.familia || ''}";"${it.categoria || ''}";"${it.codigo}";"${it.descripcion}";"${ser}";${it.cantTeorica};${it.cantFisica};${diff};${it.costoUnit};${diff * it.costoUnit};"No encontrado";"Faltante en auditoria fisica"\n`;
    }
    if (it.cantFisica > 0 && (it.dias >= MIN_DIAS_COMITE || String(it.estado || '').toUpperCase() === 'BAJA' || it.serialesBaja?.length)) {
      dividirLotesComitePorSerialBaja(it).forEach(l => {
        csv += `"OBSOLESCENCIA >=${MIN_DIAS_COMITE}D";"${l.sucursal}";"${l.razonSocial}";"${l.familia}";"${l.categoria}";"${l.codigo}";"${l.descripcion}";"${l.seriales}";${it.cantTeorica};${l.cantidad};0;${l.costoUnit};${l.costoTotal};"${l.estado}";"${l.observacion}"\n`;
      });
    }
  });
  sesionPistoleo.sobrantes.forEach(s => {
    csv += `"SOBRANTE";"${suc}";"${sesionPistoleo.razonSocial || ''}";"";"";"${s.codigo}";"${s.descripcion}";"${s.serial}";0;${s.sobrante};${s.sobrante};${s.costoUnit};${s.valorSobrante};"Sobrante";"Sobrante en tienda"\n`;
  });
  const blob = new Blob(["\uFEFF" + csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `Acta_Auditoria_${suc.replace(/\s+/g, '_')}.csv`;
  a.click();
}

async function cerrarYEnviarAuditoriaTienda() {
  if (!sesionPistoleo) return;
  const btn = document.getElementById('btnCerrarTiendaSync');
  const msg = document.getElementById('msgCierrePistoleo');
  btn.disabled = true;
  msg.innerText = 'Sincronizando y guardando cierre en Sheets...';

  try {
    const dPre = await (await fetch(API_URL)).json();
    if (dPre.sesionVivo) fusionarProgresoEnVivo(dPre.sesionVivo);
  } catch (e) {}

  const suc = normSuc(sesionPistoleo.sucursal);
  const faltantes = sesionPistoleo.items.filter(it => it.cantTeorica > it.cantFisica).map(it => ({
    codigo: it.codigo, descripcion: it.descripcion, familia: it.familia || '', categoria: it.categoria || '',
    seriales: it.serialesTeoricos.filter(s => !it.serialesEscaneados.includes(s)).join(', '),
    cantTeorica: it.cantTeorica, cantFisica: it.cantFisica, faltante: it.cantTeorica - it.cantFisica,
    costoUnit: it.costoUnit, valorCobro: (it.cantTeorica - it.cantFisica) * it.costoUnit
  }));

  const lotesComite = sesionPistoleo.items
    .filter(it => it.cantFisica > 0 && (it.dias >= MIN_DIAS_COMITE || String(it.estado || '').toUpperCase() === 'BAJA' || it.serialesBaja?.length))
    .flatMap(it => dividirLotesComitePorSerialBaja(it));

  try {
    const res = await (await fetch(API_URL, {
      method: 'POST',
      body: JSON.stringify({ accion: 'guardar_auditoria_pistoleo', sucursal: suc, razonSocial: sesionPistoleo.razonSocial || '', auditor: obtenerAuditorActivoPistoleo(), faltantes, sobrantes: sesionPistoleo.sobrantes, lotesComite })
    })).json();
    msg.innerText = res.ok
      ? `✅ ¡Cierre guardado! Faltantes: ${res.faltantesGuardados} · Sobrantes: ${res.sobrantesGuardados} · Nuevos Comité: ${res.insertadosComite}`
      : '⚠️ Error al guardar: ' + (res.error || 'Intenta nuevamente');
    if (res.ok) cargarDatos();
  } catch (e) {
    msg.innerText = '⚠️ Error de red al enviar el cierre.';
  } finally {
    btn.disabled = false;
  }
}