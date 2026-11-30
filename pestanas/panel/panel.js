let vistaPanelActiva = 'resumen';
let filtroTiendaPanel = 'TODAS';
let filtroCategoriaPanel = 'TODAS';
let visitasSedesHTC = JSON.parse(localStorage.getItem('htc_visitas_sedes_2026') || '{}');

const SEDES_OFICIALES_PANEL = [
  'ALTAVISTA', 'ANAPOIMA', 'ARMENIA 2', 'ATALAYAS 2', 'BELLO', 'BUGA',
  'CC ATALAYAS', 'CC PLAZA DE LAS AMERICAS', 'CC TINTAL', 'CENTRO MAYOR',
  'CENTRO PORVENIR', 'CIRCASIA', 'DIANA TURBAY', 'EL ENSUEÑO', 'GIRARDOT',
  'JUAN REY', 'LA GRAN VIA', 'LA MESA 2', 'LTE BOSA HOLANDA', 'LTE LA VICTORIA',
  'LUCERO', 'RESTREPO 2', 'RESTREPO 3', 'RIOHACHA', 'SANTA LIBRADA',
  'SANTO DOMINGO', 'SIMIJACA', 'SUBA RINCON', 'TOCAIMA', 'UBATE',
  'UNISUR 2', 'YOMASA', 'ZIPAQUIRA'
];

function toggleRailPanel(forzar) {
  const rail = document.getElementById('railLateralPanel');
  const backdrop = document.getElementById('backdropRailPanel');
  if (!rail) return;
  const abrir = typeof forzar === 'boolean' ? forzar : !rail.classList.contains('abierto');
  rail.classList.toggle('abierto', abrir);
  if (backdrop) backdrop.classList.toggle('d-none', !abrir);
}

function normSucPanel(n) {
  const base = typeof normalizarSucursalHTC === 'function'
    ? normalizarSucursalHTC(n)
    : String(n || '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (!base) return '';
  if (/^(LTE VICTORIA|LA VICTORIA)$/.test(base)) return 'LTE LA VICTORIA';
  if (/^(BOSA HOLANDA)$/.test(base)) return 'LTE BOSA HOLANDA';
  if (/^(PLAZA DE LAS AMERICAS|CC PLAZA AMERICAS)$/.test(base)) return 'CC PLAZA DE LAS AMERICAS';
  return base;
}

function normCatPanel(v) {
  return String(v || '').trim().toUpperCase().replace(/\s+/g, ' ') || 'SIN CATEGORIA';
}

function guardarFechaVisitaSede(sede, fecha) {
  const s = normSucPanel(sede);
  if (!s) return;
  if (fecha) visitasSedesHTC[s] = fecha;
  else delete visitasSedesHTC[s];
  localStorage.setItem('htc_visitas_sedes_2026', JSON.stringify(visitasSedesHTC));
  renderDashboard();
}

function seleccionarVistaPanel(vista) {
  vistaPanelActiva = vista;
  toggleRailPanel(false);
  renderDashboard();
}

function seleccionarTiendaPanel(tienda) {
  filtroTiendaPanel = tienda || 'TODAS';
  toggleRailPanel(false);
  renderDashboard();
}

function seleccionarCategoriaPanel(cat) {
  filtroCategoriaPanel = cat || 'TODAS';
  toggleRailPanel(false);
  renderDashboard();
}

function limpiarFiltrosPanel() {
  filtroTiendaPanel = 'TODAS';
  filtroCategoriaPanel = 'TODAS';
  const inp = document.getElementById('inputBuscarPanel');
  if (inp) inp.value = '';
  renderDashboard();
}

function obtenerRegistrosUnificadosPanel() {
  let sesionLocal = null;
  try {
    sesionLocal = JSON.parse(localStorage.getItem('htc_sesion_pistoleo') || 'null');
  } catch (e) {}

  const sucSesion = sesionLocal?.sucursal ? normSucPanel(sesionLocal.sucursal) : '';
  const haySesionLocal = Boolean(sucSesion && Array.isArray(sesionLocal?.items) && sesionLocal.items.length > 0);

  const faltantes = [];
  if (haySesionLocal) {
    sesionLocal.items.forEach(it => {
      const diff = Math.max(0, Number(it.cantTeorica || 0) - Number(it.cantFisica || 0));
      if (diff > 0) {
        const escSet = new Set((it.serialesEscaneados || []).map(s => String(s).trim().toUpperCase()));
        const pend = (it.serialesTeoricos || []).filter(s => !escSet.has(String(s).trim().toUpperCase()));
        const val = typeof calcularCostoFaltanteItem === 'function'
          ? calcularCostoFaltanteItem(it)
          : diff * Number(it.costoUnit || 0);
        faltantes.push({
          tipo: 'FALTANTE',
          sucursal: sucSesion,
          categoria: normCatPanel(it.categoria || it.familia),
          codigo: it.codigo || '-',
          seriales: pend.join(', '),
          producto: it.descripcion || '-',
          cant: diff,
          valor: val,
          estado: `Faltan ${diff}/${it.cantTeorica}`
        });
      }
    });
  }

  (listaFaltantesGlobal || []).forEach(x => {
    const s = normSucPanel(x.sucursal);
    if (haySesionLocal && s === sucSesion) return;
    faltantes.push({
      tipo: 'FALTANTE',
      sucursal: s || 'SIN SEDE',
      categoria: normCatPanel(x.categoria || x.familia),
      codigo: x.codigo || '-',
      seriales: x.seriales || '',
      producto: x.descripcion || '-',
      cant: limpiarNumeroLike(x.faltante || x.cantidad || 1),
      valor: limpiarNumeroLike(x.valorCobro || x.valorTotal || 0),
      estado: 'Faltante cobro'
    });
  });

  const bajas = [];
  const obsolescencia = [];
  const codigosVistosComite = new Set();

  (listaComite || []).forEach(x => {
    const s = normSucPanel(x.sucursal);
    const cod = String(x.codigo || '-').trim().toUpperCase();
    codigosVistosComite.add(`${s}|${cod}`);
    const estRaw = String(x.estado || x.decisionFinal || x.decision || '').trim();
    const esBaja = estRaw.toUpperCase().includes('BAJA');
    const reg = {
      tipo: esBaja ? 'BAJA' : 'OBSOLESCENCIA',
      sucursal: s || 'SIN SEDE',
      categoria: normCatPanel(x.categoria || x.familia),
      codigo: cod,
      seriales: x.seriales || '',
      producto: x.descripcion || '-',
      cant: limpiarNumeroLike(x.cantidad || 1),
      valor: limpiarNumeroLike(x.costoTotal || x.costoUnit || 0),
      estado: estRaw || 'En revisión'
    };
    if (esBaja) bajas.push(reg);
    else obsolescencia.push(reg);
  });

  if (haySesionLocal) {
    sesionLocal.items.forEach(it => {
      if (Number(it.cantFisica || 0) <= 0) return;
      const cod = String(it.codigo || '-').trim().toUpperCase();
      if (codigosVistosComite.has(`${sucSesion}|${cod}`)) return;
      const estRaw = String(it.estado || '').trim();
      const esBaja = estRaw.toUpperCase().includes('BAJA') || (it.serialesBaja?.length > 0);
      const esObs = Number(it.dias || 0) >= (typeof MIN_DIAS_COMITE !== 'undefined' ? MIN_DIAS_COMITE : 120);
      if (!esBaja && !esObs) return;

      const reg = {
        tipo: esBaja ? 'BAJA' : 'OBSOLESCENCIA',
        sucursal: sucSesion,
        categoria: normCatPanel(it.categoria || it.familia),
        codigo: cod,
        seriales: (it.serialesEscaneados || []).join(', '),
        producto: it.descripcion || '-',
        cant: Number(it.cantFisica || 1),
        valor: Number(it.cantFisica || 1) * Number(it.costoUnit || 0),
        estado: `${estRaw || 'Bueno / funcional'} (${it.dias || 0}d)`
      };
      if (esBaja) bajas.push(reg);
      else obsolescencia.push(reg);
    });
  }

  const sobrantes = [];
  if (haySesionLocal && Array.isArray(sesionLocal.sobrantes)) {
    sesionLocal.sobrantes.forEach(s => {
      sobrantes.push({
        tipo: 'SOBRANTE',
        sucursal: sucSesion,
        categoria: 'SOBRANTES',
        codigo: s.codigo || '-',
        seriales: s.serial || '',
        producto: s.descripcion || 'Sobrante en tienda',
        cant: Number(s.sobrante || 1),
        valor: Number(s.valorSobrante || 0),
        estado: 'Sobrante'
      });
    });
  }
  (listaSobrantesGlobal || []).forEach(x => {
    const s = normSucPanel(x.sucursal);
    if (haySesionLocal && s === sucSesion) return;
    sobrantes.push({
      tipo: 'SOBRANTE',
      sucursal: s || 'SIN SEDE',
      categoria: 'SOBRANTES',
      codigo: x.codigo || '-',
      seriales: x.serial || '',
      producto: x.descripcion || 'Sobrante',
      cant: limpiarNumeroLike(x.sobrante || x.cantidad || 1),
      valor: limpiarNumeroLike(x.valorSobrante || x.valorTotal || 0),
      estado: 'Sobrante'
    });
  });

  const costoTeoPorSede = {};
  if (haySesionLocal) {
    let teoVal = 0;
    sesionLocal.items.forEach(it => {
      if (it.costosPorSerial && Object.keys(it.costosPorSerial).length > 0 && Array.isArray(it.serialesTeoricos) && it.serialesTeoricos.length > 0) {
        teoVal += it.serialesTeoricos.reduce((acc, s) => {
          const sn = String(s).trim().toUpperCase();
          return acc + Number(it.costosPorSerial[sn] !== undefined ? it.costosPorSerial[sn] : (it.costoUnit || 0));
        }, 0);
      } else {
        teoVal += Number(it.cantTeorica || 0) * Number(it.costoUnit || 0);
      }
    });
    costoTeoPorSede[sucSesion] = teoVal;
  }

  return { faltantes, bajas, obsolescencia, sobrantes, costoTeoPorSede, sucSesion, haySesionLocal };
}

function renderDashboard() {
  const data = obtenerRegistrosUnificadosPanel();
  const qBuscar = String(document.getElementById('inputBuscarPanel')?.value || '').trim().toUpperCase();

  const sedesSet = new Set([...SEDES_OFICIALES_PANEL]);
  [...data.faltantes, ...data.bajas, ...data.obsolescencia, ...data.sobrantes].forEach(r => {
    if (r.sucursal && r.sucursal !== 'SIN SEDE') sedesSet.add(r.sucursal);
  });
  const sedesOrdenadas = ['TODAS', ...Array.from(sedesSet).sort()];
  const selTienda = document.getElementById('selTiendaPanelDock');
  if (selTienda) {
    selTienda.innerHTML = sedesOrdenadas.map(s => {
      const visitada = Boolean(visitasSedesHTC[s] || data.costoTeoPorSede[s] || data.faltantes.some(f => f.sucursal === s) || data.bajas.some(b => b.sucursal === s) || data.obsolescencia.some(o => o.sucursal === s));
      const lbl = s === 'TODAS' ? '🌐 Todas las Sedes (33)' : `${visitada ? '✅' : '⏳'} ${s}`;
      return `<option value="${s}" ${filtroTiendaPanel === s ? 'selected' : ''}>${lbl}</option>`;
    }).join('');
  }

  const porTienda = (arr) => filtroTiendaPanel === 'TODAS' ? arr : arr.filter(r => r.sucursal === filtroTiendaPanel);
  const faltTienda = porTienda(data.faltantes);
  const bajasTienda = porTienda(data.bajas);
  const obsTienda = porTienda(data.obsolescencia);
  const sobTienda = porTienda(data.sobrantes);

  const catsSet = new Set([...faltTienda, ...bajasTienda, ...obsTienda].map(r => r.categoria).filter(Boolean));
  const catsOrdenadas = ['TODAS', ...Array.from(catsSet).sort()];
  if (!catsOrdenadas.includes(filtroCategoriaPanel)) filtroCategoriaPanel = 'TODAS';
  const selCat = document.getElementById('selCategoriaPanelDock');
  if (selCat) {
    selCat.innerHTML = catsOrdenadas.map(c =>
      `<option value="${c}" ${filtroCategoriaPanel === c ? 'selected' : ''}>${c === 'TODAS' ? 'Todas las Categorías' : c}</option>`
    ).join('');
  }

  const aplicarFiltroCompleto = (arr) => arr.filter(r => {
    if (filtroCategoriaPanel !== 'TODAS' && r.categoria !== filtroCategoriaPanel) return false;
    if (!qBuscar) return true;
    return `${r.codigo} ${r.seriales} ${r.producto} ${r.sucursal} ${r.estado}`.toUpperCase().includes(qBuscar);
  });

  const faltFilt = aplicarFiltroCompleto(faltTienda);
  const bajasFilt = aplicarFiltroCompleto(bajasTienda);
  const obsFilt = aplicarFiltroCompleto(obsTienda);
  const sobFilt = aplicarFiltroCompleto(sobTienda);

  const valFaltTotal = faltFilt.reduce((a, b) => a + b.valor, 0);
  const undFaltTotal = faltFilt.reduce((a, b) => a + b.cant, 0);

  const valBajas = bajasFilt.reduce((a, b) => a + b.valor, 0);
  const undBajas = bajasFilt.reduce((a, b) => a + b.cant, 0);

  const valObs = obsFilt.reduce((a, b) => a + b.valor, 0);
  const undObs = obsFilt.reduce((a, b) => a + b.cant, 0);

  let costoTeorico = 0;
  if (filtroTiendaPanel === 'TODAS') {
    costoTeorico = Object.values(data.costoTeoPorSede).reduce((a, b) => a + b, 0);
  } else {
    costoTeorico = data.costoTeoPorSede[filtroTiendaPanel] || 0;
  }
  if (costoTeorico === 0 && (valFaltTotal > 0 || valBajas > 0 || valObs > 0)) {
    costoTeorico = valFaltTotal + valBajas + valObs;
  }
  const costoFisico = Math.max(0, costoTeorico - valFaltTotal);
  const pctCuadrado = costoTeorico > 0 ? Math.round((costoFisico / costoTeorico) * 100) : 0;

  const sedesVisitadasSet = new Set([
    ...Object.keys(visitasSedesHTC).filter(k => visitasSedesHTC[k]),
    ...Object.keys(data.costoTeoPorSede),
    ...data.faltantes.map(x => x.sucursal),
    ...data.bajas.map(x => x.sucursal),
    ...data.obsolescencia.map(x => x.sucursal)
  ].filter(s => SEDES_OFICIALES_PANEL.includes(s)));

  const cantVisitadas = sedesVisitadasSet.size;
  const pctVisitas = Math.round((cantVisitadas / SEDES_OFICIALES_PANEL.length) * 100);

  document.getElementById('dashCostoTeoricoTotal').innerText = '$' + Math.round(costoTeorico).toLocaleString('es-CO');
  document.getElementById('dashCostoFisicoSub').innerText = `Físico: $${Math.round(costoFisico).toLocaleString('es-CO')} (${pctCuadrado}%)`;
  document.getElementById('dashFaltantesValor').innerText = '$' + Math.round(valFaltTotal).toLocaleString('es-CO');
  document.getElementById('dashFaltantesCant').innerText = `${undFaltTotal} und. pendientes`;

  document.getElementById('dashBajasValor').innerText = '$' + Math.round(valBajas).toLocaleString('es-CO');
  document.getElementById('dashBajasSub').innerText = `${bajasFilt.length} lotes · ${undBajas} und.`;

  document.getElementById('dashObsValor').innerText = '$' + Math.round(valObs).toLocaleString('es-CO');
  document.getElementById('dashObsSub').innerText = `${obsFilt.length} lotes · ${undObs} und.`;

  document.getElementById('dashCumplimientoVisitas').innerText = `${cantVisitadas} / ${SEDES_OFICIALES_PANEL.length}`;
  document.getElementById('dashCumplimientoPct').innerText = `${pctVisitas}%`;

  document.getElementById('dockCount_faltantes').innerText = faltFilt.length;
  document.getElementById('dockCount_bajas').innerText = bajasFilt.length;
  document.getElementById('dockCount_obsolescencia').innerText = obsFilt.length;
  document.getElementById('dockCount_sobrantes').innerText = sobFilt.length;
  document.getElementById('dockCount_visitas').innerText = `${cantVisitadas}/33`;

  ['resumen', 'faltantes', 'bajas', 'obsolescencia', 'sobrantes', 'visitas'].forEach(v => {
    document.getElementById(`dockBtn_${v}`)?.classList.toggle('activo', vistaPanelActiva === v);
    document.getElementById(`kpiCard_${v}`)?.classList.toggle('activo', vistaPanelActiva === v);
  });

  const titulosVista = {
    resumen: '📊 RESUMEN',
    faltantes: '🚨 FALTANTES COBRO',
    bajas: '🗑️ BAJAS',
    obsolescencia: '📦 OBS. ≥ 120D',
    sobrantes: '➕ SOBRANTES',
    visitas: '📅 VISITAS (33 SEDES)'
  };
  document.getElementById('lblVistaPanelActiva').innerText = titulosVista[vistaPanelActiva] || '📊 PANEL';
  document.getElementById('lblFiltroContextoPanel').innerText = `${filtroTiendaPanel === 'TODAS' ? 'Todas las Sedes' : filtroTiendaPanel} · ${filtroCategoriaPanel === 'TODAS' ? 'Todas las Categorías' : filtroCategoriaPanel}`;

  document.getElementById('bloqueTopCategoriasPanel').classList.toggle('d-none', !['resumen', 'faltantes'].includes(vistaPanelActiva));
  document.getElementById('bloqueVisitasSedesPanel').classList.toggle('d-none', !['resumen', 'visitas'].includes(vistaPanelActiva));
  document.getElementById('bloqueTablaDetallePanel').classList.toggle('d-none', vistaPanelActiva === 'visitas');

  renderBarrasTopCategorias(faltTienda);
  renderTablaVisitas33(sedesVisitadasSet, data);

  let filasDetalle = [];
  if (vistaPanelActiva === 'faltantes') filasDetalle = faltFilt;
  else if (vistaPanelActiva === 'bajas') filasDetalle = bajasFilt;
  else if (vistaPanelActiva === 'obsolescencia') filasDetalle = obsFilt;
  else if (vistaPanelActiva === 'sobrantes') filasDetalle = sobFilt;
  else filasDetalle = [...faltFilt, ...bajasFilt, ...obsFilt, ...sobFilt];

  renderTablaDetallePanel(filasDetalle);
}

function renderBarrasTopCategorias(faltArr) {
  const cont = document.getElementById('contenedorBarrasCategoriasPanel');
  if (!cont) return;

  const mapa = new Map();
  faltArr.forEach(f => {
    const prev = mapa.get(f.categoria) || { val: 0, und: 0 };
    mapa.set(f.categoria, { val: prev.val + f.valor, und: prev.und + f.cant });
  });

  const top = [...mapa.entries()].sort((a, b) => b[1].val - a[1].val).slice(0, 6);
  if (!top.length) {
    cont.innerHTML = '<div class="text-muted small py-1">Sin faltantes registrados para esta selección.</div>';
    return;
  }

  const maxVal = top[0][1].val || 1;
  cont.innerHTML = top.map(([cat, info]) => {
    const pct = Math.max(6, Math.round((info.val / maxVal) * 100));
    const activa = filtroCategoriaPanel === cat;
    return `
      <div class="mb-2" style="cursor:pointer;" onclick="seleccionarCategoriaPanel('${activa ? 'TODAS' : cat.replace(/'/g, "\\'")}')">
        <div class="d-flex justify-content-between fw-semibold mb-1" style="font-size:11.5px;">
          <span>${activa ? '🔵 ' : ''}${cat} <span class="text-muted">(${info.und} und.)</span></span>
          <span class="text-danger fw-bold">$${Math.round(info.val).toLocaleString('es-CO')}</span>
        </div>
        <div class="progress" style="height: 6px; background: #eef2ff;">
          <div class="progress-bar ${activa ? 'bg-primary' : 'bg-danger'}" style="width: ${pct}%;"></div>
        </div>
      </div>`;
  }).join('');
}

function renderTablaVisitas33(sedesVisitadasSet, data) {
  const tbody = document.getElementById('cuerpoTablaVisitas33');
  const badge = document.getElementById('badgeResumenVisitas');
  if (!tbody) return;

  const visitadas = sedesVisitadasSet.size;
  if (badge) badge.innerText = `${visitadas} visitadas · ${SEDES_OFICIALES_PANEL.length - visitadas} pendientes`;

  const sedesMostrar = filtroTiendaPanel === 'TODAS'
    ? SEDES_OFICIALES_PANEL
    : SEDES_OFICIALES_PANEL.filter(s => s === filtroTiendaPanel);

  tbody.innerHTML = sedesMostrar.map(sede => {
    const fecha = visitasSedesHTC[sede] || (data.sucSesion === sede && data.haySesionLocal ? new Date().toISOString().slice(0, 10) : '');
    const visitada = sedesVisitadasSet.has(sede);
    const costoLike = data.costoTeoPorSede[sede] || 0;
    const faltSede = data.faltantes.filter(f => f.sucursal === sede).reduce((a, b) => a + b.valor, 0);

    return `
      <tr>
        <td class="fw-bold">${sede}</td>
        <td>
          <span class="badge ${visitada ? 'bg-success-subtle text-success border border-success-subtle' : 'bg-warning-subtle text-dark border border-warning-subtle'}" style="font-size:10.5px;">
            ${visitada ? '✅ Visitada' : '⏳ Pendiente'}
          </span>
        </td>
        <td>
          <input type="date" class="form-control form-control-sm py-0" style="max-width: 140px; font-size: 11px;"
            value="${fecha}" onchange="guardarFechaVisitaSede('${sede}', this.value)">
        </td>
        <td class="text-end font-monospace">${costoLike > 0 ? '$' + Math.round(costoLike).toLocaleString('es-CO') : '-'}</td>
        <td class="text-end fw-bold ${faltSede > 0 ? 'text-danger' : 'text-muted'}">${faltSede > 0 ? '$' + Math.round(faltSede).toLocaleString('es-CO') : '$0'}</td>
      </tr>`;
  }).join('');
}

function renderTablaDetallePanel(filas) {
  const tbody = document.getElementById('cuerpoTablaPanel');
  if (!tbody) return;

  if (!filas.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted py-3">Sin registros para los filtros seleccionados.</td></tr>';
    return;
  }

  const badgeTipo = (t) => {
    if (t === 'FALTANTE') return '<span class="badge bg-danger-subtle text-danger border border-danger-subtle" style="font-size:10px;">Faltante</span>';
    if (t === 'BAJA') return '<span class="badge bg-dark-subtle text-dark border" style="font-size:10px;">Baja</span>';
    if (t === 'SOBRANTE') return '<span class="badge bg-primary-subtle text-primary border border-primary-subtle" style="font-size:10px;">Sobrante</span>';
    return '<span class="badge bg-warning-subtle text-dark border border-warning-subtle" style="font-size:10px;">Obs. ≥120d</span>';
  };

  tbody.innerHTML = filas.slice(0, 200).map(f => `
    <tr>
      <td style="white-space:nowrap;">${badgeTipo(f.tipo)}</td>
      <td class="fw-semibold" style="white-space:nowrap;">${f.sucursal}</td>
      <td style="white-space:nowrap;"><span class="badge bg-light text-dark border" style="font-size:10px;">${f.categoria}</span></td>
      <td class="font-monospace">
        <strong>${f.codigo}</strong>
        ${f.seriales ? `<div class="text-muted" style="font-size:10px;max-width:165px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${f.seriales}">${f.seriales}</div>` : ''}
      </td>
      <td>${f.producto}</td>
      <td class="text-end fw-bold">${f.cant}</td>
      <td class="text-end fw-bold text-danger" style="white-space:nowrap;">$${Math.round(f.valor || 0).toLocaleString('es-CO')}</td>
      <td class="text-muted" style="font-size:11px;">${f.estado}</td>
    </tr>
  `).join('');
}

function exportarPanelCSV() {
  const rows = [...document.querySelectorAll('#tablaPanelDetalle tr')];
  if (rows.length <= 1) return;
  const csv = rows.map(tr =>
    [...tr.children].map(td => `"${td.innerText.replace(/\n/g, ' ').replace(/"/g, '""')}"`).join(';')
  ).join('\n');
  const blob = new Blob(["\uFEFF" + csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `AuditPro_Panel_${vistaPanelActiva}_${filtroTiendaPanel}.csv`;
  a.click();
}