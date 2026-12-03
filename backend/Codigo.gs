const FOLDER_ID_FOTOS = ''; // Dejar vacío para usar la carpeta Fotos_Comite_HTC
const NOMBRE_HOJA_COMITE = 'Comite_Decisiones';

function doGet(e) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const comite = leerComite_(ss);
  const faltantes = leerFaltantes_(ss);
  const sobrantes = leerSobrantes_(ss);
  const sesionVivo = obtenerSesionPistoleoVivo_(ss, e && e.parameter && e.parameter.sucursal);
  const cruces = leerCruces_(ss);

  return responderJSON_({
    ok: true,
    version: 92,
    comite: comite,
    faltantes: faltantes,
    sobrantes: sobrantes,
    sesionVivo: sesionVivo,
    cruces: cruces
  });
}

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const accion = data.accion;
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (accion === 'votar') {
      return responderJSON_(registrarVotoComite_(ss, data));
    } else if (accion === 'importar_novedades') {
      return responderJSON_(importarLotesComite_(ss, data.lotes || []));
    } else if (accion === 'foto') {
      return responderJSON_(guardarFotoDriveYHoja_(ss, data));
    } else if (accion === 'subir_foto_directa') {
      const url = subirBase64ADrive_(
        data.base64Data,
        `${String(data.sucursal || 'HTC').trim()}_${String(data.codigo || 'SKU').trim()}_F${Number(data.numFoto || 1)}_${Date.now()}.jpg`
      );
      return responderJSON_({ ok: true, fotoUrl: url });
    } else if (accion === 'guardar_auditoria_pistoleo') {
      return responderJSON_(guardarCierrePistoleo_(ss, data));
    } else if (accion === 'iniciar_sesion_vivo') {
      return responderJSON_(guardarSesionPistoleoVivo_(ss, data.sesion));
    } else if (accion === 'sync_disparo_vivo') {
      return responderJSON_(aplicarDisparoEnVivo_(ss, data));
    } else if (accion === 'registrar_bitacora_pistoleo') {
      return responderJSON_(registrarBitacoraPistoleo_(ss, {...(data.registro || {}), eventId: data.eventId}));
    } else if (accion === 'guardar_cruces_tienda') {
      return responderJSON_(guardarCrucesTienda_(ss, data));
    }

    return responderJSON_({ ok: false, error: 'Acción no reconocida: ' + accion });
  } catch (err) {
    return responderJSON_({ ok: false, error: err.toString() });
  }
}

function responderJSON_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ==================== BITÁCORA INCREMENTAL Y CRUCES BLINDADOS ====================

function registrarBitacoraPistoleo_(ss, r) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    let sh = ss.getSheetByName('BITACORA_PISTOLEO');
    if (!sh) {
      sh = ss.insertSheet('BITACORA_PISTOLEO');
      sh.getRange('A1:J1').setValues([[
        'Timestamp', 'Sucursal', 'Carril_Auditor', 'Nombre_Auditor',
        'Codigo_PLU', 'Descripcion', 'Delta', 'Modo_Ingreso', 'Estado', 'Observacion'
      ]]);
    }
    sh.getRange(1,11).setValue("ID_Evento");
    if (eventoExiste92_(sh,11,r.eventId)) return {ok:true,duplicado:true};
    sh.appendRow([
      r.timestamp || new Date().toISOString(),
      String(r.sucursal || '').trim().toUpperCase(),
      String(r.carril || 'AUDITOR_1').trim().toUpperCase(),
      String(r.auditor || '').trim().toUpperCase(),
      String(r.codigo || '').trim(),
      String(r.descripcion || '').trim(),
      Number(r.delta || 1),
      String(r.modo || 'PISTOLA').trim().toUpperCase(),
      String(r.estado || 'Bueno / funcional').trim(),
      String(r.observacion || '').trim(), String(r.eventId || '')
    ]);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function guardarCrucesTienda_(ss, data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    let sh = ss.getSheetByName('CRUCES_INVENTARIO');
    if (!sh) {
      sh = ss.insertSheet('CRUCES_INVENTARIO');
      sh.getRange('A1:J1').setValues([[
        'Timestamp', 'Sucursal', 'Auditor', 'PLU_Faltante', 'Desc_Faltante',
        'PLU_Sobrante', 'Desc_Sobrante', 'Cantidad', 'Motivo', 'Diferencial_Costo'
      ]]);
    }
    const sucursal = String(data.sucursal || '').trim().toUpperCase();
    const auditor = String(data.auditor || '').trim().toUpperCase();
    const cruces = data.cruces || [];
    sh.getRange(1,11).setValue("ID_Evento");
    if (eventoExiste92_(sh,11,data.eventId)) return {ok:true,duplicado:true};
    if (cruces.length > 0) {
      const filas = cruces.map(c => [
        new Date().toISOString(),
        sucursal,
        auditor,
        String(c.pluFaltante || '').trim(),
        String(c.descFaltante || '').trim(),
        String(c.pluSobrante || '').trim(),
        String(c.descSobrante || '').trim(),
        Number(c.cantidad || 0),
        String(c.motivo || '').trim(),
        Number(c.diferencialCosto || 0), String(data.eventId || "")
      ]);
      sh.getRange(sh.getLastRow() + 1, 1, filas.length, 11).setValues(filas);
    }
    return { ok: true, total: cruces.length };
  } finally {
    lock.releaseLock();
  }
}

function leerCruces_(ss) {
  const sh = ss.getSheetByName('CRUCES_INVENTARIO');
  if (!sh) return [];
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  const values = sh.getRange(2, 1, lastRow - 1, 10).getValues();
  return values.map(r => ({
    timestamp: r[0],
    sucursal: String(r[1] || '').trim(),
    auditor: String(r[2] || '').trim(),
    pluFaltante: String(r[3] || '').trim(),
    descFaltante: String(r[4] || '').trim(),
    pluSobrante: String(r[5] || '').trim(),
    descSobrante: String(r[6] || '').trim(),
    cantidad: Number(r[7] || 0),
    motivo: String(r[8] || '').trim(),
    diferencialCosto: Number(r[9] || 0)
  })).filter(x => x.pluFaltante !== '');
}

// ==================== NORMALIZACIÓN DE ENLACES Y HOJAS ====================

function convertirLinkFoto_(url) {
  const limpia = String(url || '').trim();
  if (!limpia || limpia === 'OK' || limpia === 'undefined' || limpia === 'null') return '';
  if (limpia.startsWith('data:image')) return limpia;

  const matchId = limpia.match(/(?:\/d\/|id=)([a-zA-Z0-9_-]{15,})/);
  if (matchId && matchId[1]) {
    return 'https://lh3.googleusercontent.com/d/' + matchId[1] + '=w1000';
  }
  if (limpia.startsWith('http://') || limpia.startsWith('https://')) {
    return limpia;
  }
  return '';
}

function normalizarHeader_(txt) {
  return String(txt || '')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]/g, '');
}

function obtenerHojaComite_(ss) {
  let sh = ss.getSheetByName(NOMBRE_HOJA_COMITE);
  if (!sh) {
    sh = ss.getSheetByName('Comite_Obsolescencia');
  }
  if (!sh) {
    sh = ss.insertSheet(NOMBRE_HOJA_COMITE);
    sh.getRange('A1:V1').setValues([[
      'Sucursal', 'Codigo', 'Descripcion', 'Cantidad', 'Seriales',
      'Dias', 'Costo_Unit', 'Costo_Total', 'Estado', 'Observacion',
      'OSMEL', 'ANGELICA', 'ORLANDO', 'ANDRES', 'Consenso',
      'Foto1_Producto', 'Foto2_CajaEstado',
      'Razon_Social', 'Familia', 'Categoria', 'Fecha_Auditoria', 'Precio_Venta'
    ]]);
  }
  return sh;
}

function asegurarColumnasComite_(sh) {
  const lastCol = Math.max(sh.getLastColumn(), 1);
  const headers = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  const mapa = {};
  headers.forEach((h, i) => {
    const key = normalizarHeader_(h);
    if (key && !mapa[key]) mapa[key] = i + 1;
  });

  const requeridas = [
    { key: 'SUCURSAL', nombre: 'Sucursal' },
    { key: 'CODIGO', nombre: 'Codigo' },
    { key: 'DESCRIPCION', nombre: 'Descripcion' },
    { key: 'CANTIDAD', nombre: 'Cantidad' },
    { key: 'SERIALES', nombre: 'Seriales' },
    { key: 'DIAS', nombre: 'Dias' },
    { key: 'COSTOUNIT', nombre: 'Costo_Unit' },
    { key: 'COSTOTOTAL', nombre: 'Costo_Total' },
    { key: 'ESTADO', nombre: 'Estado' },
    { key: 'OBSERVACION', nombre: 'Observacion' },
    { key: 'OSMEL', nombre: 'OSMEL' },
    { key: 'ANGELICA', nombre: 'ANGELICA' },
    { key: 'ORLANDO', nombre: 'ORLANDO' },
    { key: 'ANDRES', nombre: 'ANDRES' },
    { key: 'CONSENSO', nombre: 'Consenso' },
    { key: 'FOTO1PRODUCTO', nombre: 'Foto1_Producto' },
    { key: 'FOTO2CAJAESTADO', nombre: 'Foto2_CajaEstado' },
    { key: 'RAZONSOCIAL', nombre: 'Razon_Social' },
    { key: 'FAMILIA', nombre: 'Familia' },
    { key: 'CATEGORIA', nombre: 'Categoria' },
    { key: 'FECHAAUDITORIA', nombre: 'Fecha_Auditoria' },
    { key: 'PRECIOVENTA', nombre: 'Precio_Venta' }
  ];

  let nextCol = lastCol + 1;
  requeridas.forEach(req => {
    let col = mapa[req.key];
    if (!col && req.key === 'OSMEL') col = mapa['OSWAL'];
    if (!col && req.key === 'FOTO1PRODUCTO') col = mapa['FOTO1'];
    if (!col && req.key === 'FOTO2CAJAESTADO') col = mapa['FOTO2CAJA'] || mapa['FOTO2'];
    if (!col && req.key === 'COSTOUNIT') col = mapa['COSTOUNITARIO'] || mapa['COSTO'];
    if (!col && req.key === 'COSTOTOTAL') col = mapa['VALORTOTAL'] || mapa['TOTAL'];
    if (!col && req.key === 'DIAS') col = mapa['ANTIGUEDAD'] || mapa['DIASOBSOLESCENCIA'];
    if (!col && req.key === 'RAZONSOCIAL') col = mapa['EMPRESA'];
    if (!col && req.key === 'PRECIOVENTA') col = mapa['PVP'] || mapa['PRECIO'];

    if (!col) {
      sh.getRange(1, nextCol).setValue(req.nombre);
      col = nextCol;
      nextCol += 1;
    }
    mapa[req.key] = col;
  });

  if (!mapa['FOTO2CAJA'] && mapa['FOTO2CAJAESTADO']) {
    mapa['FOTO2CAJA'] = mapa['FOTO2CAJAESTADO'];
  }

  return mapa;
}

function obtenerHojaFaltantes_(ss) {
  let sh = ss.getSheetByName('Faltantes_Pistoleo');
  if (!sh) {
    sh = ss.insertSheet('Faltantes_Pistoleo');
    sh.getRange('A1:M1').setValues([[
      'Fecha', 'Sucursal', 'Auditor', 'Codigo', 'Descripcion',
      'Seriales', 'Cant_Teorica', 'Cant_Fisica', 'Faltante',
      'Costo_Unit', 'Valor_Cobro', 'Familia', 'Categoria'
    ]]);
  }
  return sh;
}

function obtenerHojaSobrantes_(ss) {
  let sh = ss.getSheetByName('Sobrantes_Pistoleo');
  if (!sh) {
    sh = ss.insertSheet('Sobrantes_Pistoleo');
    sh.getRange('A1:I1').setValues([[
      'Fecha', 'Sucursal', 'Auditor', 'Codigo', 'Descripcion',
      'Serial', 'Sobrante', 'Costo_Unit', 'Valor_Sobrante'
    ]]);
  }
  return sh;
}

function leerComite_(ss) {
  const sh = obtenerHojaComite_(ss);
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];

  const mapa = asegurarColumnasComite_(sh);
  const maxCol = sh.getLastColumn();
  const values = sh.getRange(2, 1, lastRow - 1, maxCol).getValues();

  const val = (r, key, def = '') => {
    const col = mapa[key];
    return col ? r[col - 1] : def;
  };

  return values.map((r, idx) => {
    const diasRaw = Number(val(r, 'DIAS', 0) || 0);
    return {
      fila: idx + 2,
      sucursal: String(val(r, 'SUCURSAL', '') || '').trim(),
      razonSocial: String(val(r, 'RAZONSOCIAL', '') || '').trim(),
      familia: String(val(r, 'FAMILIA', '') || '').trim(),
      categoria: String(val(r, 'CATEGORIA', '') || '').trim(),
      codigo: String(val(r, 'CODIGO', '') || '').trim(),
      descripcion: String(val(r, 'DESCRIPCION', '') || '').trim(),
      cantidad: Number(val(r, 'CANTIDAD', 0) || 0),
      seriales: String(val(r, 'SERIALES', '') || '').trim(),
      dias: Number.isFinite(diasRaw) ? diasRaw : 0,
      costoUnit: Number(val(r, 'COSTOUNIT', 0) || 0),
      costoTotal: Number(val(r, 'COSTOTOTAL', 0) || 0),
      precioVenta: Number(val(r, 'PRECIOVENTA', 0) || 0),
      estado: String(val(r, 'ESTADO', '') || 'Bueno / funcional').trim(),
      observacion: String(val(r, 'OBSERVACION', '') || '').trim(),
      votos: {
        OSMEL: String(val(r, 'OSMEL', '') || '').trim(),
        ANGELICA: String(val(r, 'ANGELICA', '') || '').trim(),
        ORLANDO: String(val(r, 'ORLANDO', '') || '').trim(),
        ANDRES: String(val(r, 'ANDRES', '') || '').trim()
      },
      consenso: String(val(r, 'CONSENSO', '') || '').trim(),
      foto1: convertirLinkFoto_(val(r, 'FOTO1PRODUCTO', '')),
      foto2: convertirLinkFoto_(val(r, 'FOTO2CAJAESTADO', '') || val(r, 'FOTO2CAJA', ''))
    };
  }).filter(x => x.codigo !== '');
}

function leerFaltantes_(ss) {
  const sh = obtenerHojaFaltantes_(ss);
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];

  const maxCol = Math.max(sh.getLastColumn(), 11);
  const values = sh.getRange(2, 1, lastRow - 1, maxCol).getValues();
  return values.map(r => ({
    fecha: r[0],
    sucursal: String(r[1] || '').trim(),
    auditor: String(r[2] || '').trim(),
    codigo: String(r[3] || '').trim(),
    descripcion: String(r[4] || '').trim(),
    seriales: String(r[5] || '').trim(),
    cantTeorica: Number(r[6] || 0),
    cantFisica: Number(r[7] || 0),
    faltante: Number(r[8] || 0),
    costoUnit: Number(r[9] || 0),
    valorCobro: Number(r[10] || 0),
    familia: String(r[11] || '').trim(),
    categoria: String(r[12] || '').trim()
  })).filter(x => x.codigo !== '');
}

function leerSobrantes_(ss) {
  const sh = obtenerHojaSobrantes_(ss);
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];

  const values = sh.getRange(2, 1, lastRow - 1, 9).getValues();
  return values.map(r => ({
    fecha: r[0],
    sucursal: String(r[1] || '').trim(),
    auditor: String(r[2] || '').trim(),
    codigo: String(r[3] || '').trim(),
    descripcion: String(r[4] || '').trim(),
    serial: String(r[5] || '').trim(),
    sobrante: Number(r[6] || 0),
    costoUnit: Number(r[7] || 0),
    valorSobrante: Number(r[8] || 0)
  })).filter(x => x.codigo !== '');
}

// ==================== VOTOS DEL COMITÉ 4/4 ====================

function registrarVotoComite_(ss, data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = obtenerHojaComite_(ss);
    const mapa = asegurarColumnasComite_(sh);
    const fila = Number(data.fila);
    const col = mapa[data.evaluador];
    if (!['OSMEL','ANGELICA','ORLANDO','ANDRES'].includes(data.evaluador) || !col || !Number.isInteger(fila) || fila < 2 || fila > sh.getLastRow() || !String(data.decision||'').trim()) return { ok: false, error: 'Fila, evaluador o decisión inválidos' };

    const textoVoto = data.motivo ? `${data.decision} (${data.motivo})` : data.decision;
    sh.getRange(fila, col).setValue(textoVoto);

    const votosFila = ['OSMEL', 'ANGELICA', 'ORLANDO', 'ANDRES']
      .map(k => String(sh.getRange(fila, mapa[k]).getValue() || '').trim())
      .filter(Boolean);

    let consenso = 'En votación (' + votosFila.length + '/4)';
    if (votosFila.length === 4) {
      const bases = votosFila.map(v => v.split('(')[0].trim());
      const unicos = [...new Set(bases)];
      consenso = unicos.length === 1 ? 'APROBADO: ' + votosFila[0] : 'REVISAR DIFERENCIAS';
    }
    sh.getRange(fila, mapa['CONSENSO']).setValue(consenso);

    return { ok: true, consenso: consenso };
  } finally {
    lock.releaseLock();
  }
}

// ==================== IMPORTAR NOVEDADES DESDE EXCEL ====================

function importarLotesComite_(ss, lotes) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = obtenerHojaComite_(ss);
    const mapa = asegurarColumnasComite_(sh);
    const maxCol = sh.getLastColumn();
    const existentes = leerComite_(ss);
    const clavesExistentes = new Set(existentes.map(x => `${x.sucursal}||${x.codigo}`));

    const nuevasFilas = [];
    lotes.forEach(l => {
      const clave = `${String(l.sucursal).trim().toUpperCase()}||${String(l.codigo).trim()}`;
      if (!clavesExistentes.has(clave)) {
        clavesExistentes.add(clave);
        const row = new Array(maxCol).fill('');
        row[mapa['SUCURSAL'] - 1] = String(l.sucursal || '').trim().toUpperCase();
        row[mapa['RAZONSOCIAL'] - 1] = String(l.razonSocial || '').trim().toUpperCase();
        row[mapa['FAMILIA'] - 1] = String(l.familia || '').trim().toUpperCase();
        row[mapa['CATEGORIA'] - 1] = String(l.categoria || '').trim().toUpperCase();
        row[mapa['CODIGO'] - 1] = String(l.codigo || '').trim();
        row[mapa['DESCRIPCION'] - 1] = String(l.descripcion || '').trim();
        row[mapa['CANTIDAD'] - 1] = Number(l.cantidad || 1);
        row[mapa['SERIALES'] - 1] = String(l.seriales || '').trim();
        row[mapa['DIAS'] - 1] = Number(l.dias || 0);
        row[mapa['COSTOUNIT'] - 1] = Number(l.costoUnit || 0);
        row[mapa['COSTOTOTAL'] - 1] = Number(l.costoTotal || 0);
        row[mapa['PRECIOVENTA'] - 1] = Number(l.precioVenta || 0);
        row[mapa['ESTADO'] - 1] = String(l.estado || 'Bueno / funcional').trim();
        row[mapa['OBSERVACION'] - 1] = String(l.observacion || '').trim();
        row[mapa['CONSENSO'] - 1] = 'Pendiente (0/4)';
        nuevasFilas.push(row);
      }
    });

    if (nuevasFilas.length > 0) {
      sh.getRange(sh.getLastRow() + 1, 1, nuevasFilas.length, maxCol).setValues(nuevasFilas);
    }

    return { ok: true, lotesInsertados: nuevasFilas.length };
  } finally {
    lock.releaseLock();
  }
}

// ==================== SUBIDA DE FOTOS A GOOGLE DRIVE ====================

function obtenerCarpetaFotosDrive_() {
  try {
    if (FOLDER_ID_FOTOS && FOLDER_ID_FOTOS.trim() !== '') {
      return DriveApp.getFolderById(FOLDER_ID_FOTOS.trim());
    }
  } catch (e) {}

  const folders = DriveApp.getFoldersByName('Fotos_Comite_HTC');
  if (folders.hasNext()) return folders.next();
  const nueva = DriveApp.createFolder('Fotos_Comite_HTC');
  nueva.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return nueva;
}

function subirBase64ADrive_(base64Data, nombreArchivo) {
  if (!base64Data) return '';
  if (!base64Data.startsWith('data:image')) return convertirLinkFoto_(base64Data);
  const partes = base64Data.split(',');
  const mime = partes[0].match(/:(.*?);/)[1] || 'image/jpeg';
  const bytes = Utilities.base64Decode(partes[1]);
  const blob = Utilities.newBlob(bytes, mime, nombreArchivo);

  const folder = obtenerCarpetaFotosDrive_();
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  return 'https://lh3.googleusercontent.com/d/' + file.getId() + '=w1000';
}

function guardarFotoDriveYHoja_(ss, data) {
  const fila = Number(data.fila);
  const numFoto = Number(data.numFoto);
  const codigo = String(data.codigo || 'SKU').trim();
  const sucursal = String(data.sucursal || 'HTC').trim().toUpperCase();
  const nombre = `${sucursal}_${codigo}_F${numFoto}_${new Date().getTime()}.jpg`;

  const fotoUrl = subirBase64ADrive_(data.base64Data, nombre);

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = obtenerHojaComite_(ss);
    const mapa = asegurarColumnasComite_(sh);
    const col = numFoto === 1 ? mapa['FOTO1PRODUCTO'] : mapa['FOTO2CAJAESTADO'];
    if (fila >= 2 && col && fotoUrl) {
      sh.getRange(fila, col).setValue(fotoUrl);
    }
    return { ok: true, fotoUrl: fotoUrl };
  } finally {
    lock.releaseLock();
  }
}

// ==================== CIERRE DE AUDITORÍA DE PISTOLEO ====================

function guardarCierrePistoleo_(ss, data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const fecha = new Date();
    const sucursal = String(data.sucursal || 'TIENDA').trim().toUpperCase();
    const auditor = String(data.auditor || 'AUDITOR 1').trim().toUpperCase();
    const razonSocial = String(data.razonSocial || '').trim().toUpperCase();

    const shFalt = obtenerHojaFaltantes_(ss);
    const faltantes = data.faltantes || [];
    if (faltantes.length > 0) {
      const filasFalt = faltantes.map(f => [
        fecha, sucursal, auditor,
        String(f.codigo || ''), String(f.descripcion || ''), String(f.seriales || ''),
        Number(f.cantTeorica || 0), Number(f.cantFisica || 0), Number(f.faltante || 0),
        Number(f.costoUnit || 0), Number(f.valorCobro || 0),
        String(f.familia || ''), String(f.categoria || '')
      ]);
      shFalt.getRange(shFalt.getLastRow() + 1, 1, filasFalt.length, 13).setValues(filasFalt);
    }

    const shSob = obtenerHojaSobrantes_(ss);
    const sobrantes = data.sobrantes || [];
    if (sobrantes.length > 0) {
      const filasSob = sobrantes.map(s => [
        fecha, sucursal, auditor,
        String(s.codigo || ''), String(s.descripcion || ''), String(s.serial || ''),
        Number(s.sobrante || 1), Number(s.costoUnit || 0), Number(s.valorSobrante || 0)
      ]);
      shSob.getRange(shSob.getLastRow() + 1, 1, filasSob.length, 9).setValues(filasSob);
    }

    const shCom = obtenerHojaComite_(ss);
    const mapa = asegurarColumnasComite_(shCom);
    const maxCol = shCom.getLastColumn();
    const existentes = leerComite_(ss);
    const lotesComite = data.lotesComite || [];
    let insertadosComite = 0;
    const nuevasFilasComite = [];

    lotesComite.forEach(l => {
      const urlF1 = l.foto1 && l.foto1.startsWith('data:image')
        ? subirBase64ADrive_(l.foto1, `${sucursal}_${l.codigo}_F1_${Date.now()}.jpg`)
        : convertirLinkFoto_(l.foto1 || '');
      const urlF2 = l.foto2 && l.foto2.startsWith('data:image')
        ? subirBase64ADrive_(l.foto2, `${sucursal}_${l.codigo}_F2_${Date.now()}.jpg`)
        : convertirLinkFoto_(l.foto2 || '');

      const previo = existentes.find(x => x.sucursal === sucursal && x.codigo === String(l.codigo).trim());
      if (previo) {
        shCom.getRange(previo.fila, mapa['CANTIDAD']).setValue(Number(l.cantidad || previo.cantidad));
        shCom.getRange(previo.fila, mapa['ESTADO']).setValue(l.estado);
        shCom.getRange(previo.fila, mapa['OBSERVACION']).setValue(l.observacion);
        if (l.precioVenta) shCom.getRange(previo.fila, mapa['PRECIOVENTA']).setValue(Number(l.precioVenta));
        if (l.familia) shCom.getRange(previo.fila, mapa['FAMILIA']).setValue(String(l.familia).trim().toUpperCase());
        if (l.categoria) shCom.getRange(previo.fila, mapa['CATEGORIA']).setValue(String(l.categoria).trim().toUpperCase());
        if (razonSocial) shCom.getRange(previo.fila, mapa['RAZONSOCIAL']).setValue(razonSocial);
        if (urlF1) shCom.getRange(previo.fila, mapa['FOTO1PRODUCTO']).setValue(urlF1);
        if (urlF2) shCom.getRange(previo.fila, mapa['FOTO2CAJAESTADO']).setValue(urlF2);
      } else {
        const row = new Array(maxCol).fill('');
        row[mapa['SUCURSAL'] - 1] = sucursal;
        row[mapa['RAZONSOCIAL'] - 1] = razonSocial || String(l.razonSocial || '').trim().toUpperCase();
        row[mapa['FAMILIA'] - 1] = String(l.familia || '').trim().toUpperCase();
        row[mapa['CATEGORIA'] - 1] = String(l.categoria || '').trim().toUpperCase();
        row[mapa['CODIGO'] - 1] = String(l.codigo || '').trim();
        row[mapa['DESCRIPCION'] - 1] = String(l.descripcion || '').trim();
        row[mapa['CANTIDAD'] - 1] = Number(l.cantidad || 1);
        row[mapa['SERIALES'] - 1] = String(l.seriales || '').trim();
        row[mapa['DIAS'] - 1] = Number(l.dias || 0);
        row[mapa['COSTOUNIT'] - 1] = Number(l.costoUnit || 0);
        row[mapa['COSTOTOTAL'] - 1] = Number(l.costoTotal || 0);
        row[mapa['PRECIOVENTA'] - 1] = Number(l.precioVenta || 0);
        row[mapa['ESTADO'] - 1] = String(l.estado || 'Bueno / funcional').trim();
        row[mapa['OBSERVACION'] - 1] = String(l.observacion || '').trim();
        row[mapa['CONSENSO'] - 1] = 'Pendiente (0/4)';
        row[mapa['FOTO1PRODUCTO'] - 1] = urlF1;
        row[mapa['FOTO2CAJAESTADO'] - 1] = urlF2;
        row[mapa['FECHAAUDITORIA'] - 1] = fecha;
        nuevasFilasComite.push(row);
        insertadosComite += 1;
      }
    });

    if (nuevasFilasComite.length > 0) {
      shCom.getRange(shCom.getLastRow() + 1, 1, nuevasFilasComite.length, maxCol).setValues(nuevasFilasComite);
    }

    return {
      ok: true,
      faltantesGuardados: faltantes.length,
      sobrantesGuardados: sobrantes.length,
      insertadosComite: insertadosComite
    };
  } finally {
    lock.releaseLock();
  }
}

// ==================== MODO OPERACIÓN (AUDITOR 1 / AUDITOR 2) ====================

function eventoExiste92_(sh,col,id) {
  return Boolean(id && sh.getLastRow()>1 && sh.getRange(2,col,sh.getLastRow()-1,1).createTextFinder(String(id)).matchEntireCell(true).findNext());
}
function obtenerHojaSesionVivo_(ss) {
  let sh=ss.getSheetByName('Sesion_Pistoleo_Vivo');
  if(!sh) sh=ss.insertSheet('Sesion_Pistoleo_Vivo');
  sh.getRange(1,1,1,12).setValues([['Sucursal','AUDITOR_1_1','AUDITOR_1_2','AUDITOR_1_3','AUDITOR_1_4','AUDITOR_1_5','AUDITOR_2_1','AUDITOR_2_2','AUDITOR_2_3','AUDITOR_2_4','AUDITOR_2_5','UltimaActualizacion']]);
  return sh;
}
function filaSesion92_(sh,suc,crear) {
  const n=sh.getLastRow();
  if(n>1) {const a=sh.getRange(2,1,n-1,1).getValues(); const i=a.findIndex(r=>String(r[0]).trim().toUpperCase()===suc); if(i>=0)return i+2;}
  return crear?Math.max(2,n+1):0;
}
function leerSesion92_(sh,fila) {
  if(!fila)return [null,null];
  return [2,7].map(c=>{const raw=leerPartesDesdeColumnas_(sh,fila,c,5);return raw?JSON.parse(raw):null;});
}
function escribirSesion92_(sh,fila,suc,m1,m2) {
  const partes=m=>{const raw=m?JSON.stringify(m):'';if(raw.length>225000)throw Error('Sesión supera el límite de 225000 caracteres por carril. No se sobrescribió.');return Array.from({length:5},(_,i)=>raw.slice(i*45000,(i+1)*45000));};
  const values=[suc,...partes(m1),...partes(m2),new Date().toISOString()];
  sh.getRange(fila,1,1,12).setValues([values]); SpreadsheetApp.flush();
}
function carril92_(aud){const a=String(aud||'').toUpperCase().replace(/_/g,' '); if(!['AUDITOR 1','AUDITOR 2'].includes(a))throw Error('Carril inválido'); return a==='AUDITOR 2'?1:0;}
function comprimirSesionLigera_(sesion) {
  return {
    sucursal: String(sesion.sucursal || 'TIENDA').trim().toUpperCase(),
    razonSocial: String(sesion.razonSocial || '').trim().toUpperCase(),
    auditor: String(sesion.auditor || 'AUDITOR 1').trim().toUpperCase(),
    items: (sesion.items || []).map(it => ({
      codigo: it.codigo,
      descripcion: it.descripcion,
      familia: String(it.familia || '').trim().toUpperCase(),
      categoria: String(it.categoria || '').trim().toUpperCase(),
      cantTeorica: Number(it.cantTeorica || 0),
      cantFisica: Number(it.cantFisica || 0),
      serialesTeoricos: it.serialesTeoricos || [],
      serialesEscaneados: it.serialesEscaneados || [],
      dias: Number(it.dias || 0),
      costoUnit: Number(it.costoUnit || 0),
      precioVenta: Number(it.precioVenta || 0),
      estado: it.estado || 'Bueno / funcional',
      observacion: it.observacion || '',
      foto1: convertirLinkFoto_(it.foto1 || ''),
      foto2: convertirLinkFoto_(it.foto2 || '')
    })),
    sobrantes: sesion.sobrantes || [],
    cruces: sesion.cruces || []
  };
}

function unificarDosMitades_(m1, m2) {
  const base = m1 || m2;
  if (!base) return null;

  const mapaItems = {};
  const incorporarItem = (it) => {
    if (!mapaItems[it.codigo]) {
      mapaItems[it.codigo] = {
        codigo: it.codigo,
        descripcion: it.descripcion,
        familia: String(it.familia || '').trim().toUpperCase(),
        categoria: String(it.categoria || '').trim().toUpperCase(),
        cantTeorica: Number(it.cantTeorica || 0),
        cantFisica: Number(it.cantFisica || 0),
        serialesTeoricos: [...(it.serialesTeoricos || [])],
        serialesEscaneados: [...(it.serialesEscaneados || [])],
        dias: Number(it.dias || 0),
        costoUnit: Number(it.costoUnit || 0),
        precioVenta: Number(it.precioVenta || 0),
        estado: it.estado || 'Bueno / funcional',
        observacion: it.observacion || '',
        foto1: convertirLinkFoto_(it.foto1 || ''),
        foto2: convertirLinkFoto_(it.foto2 || '')
      };
    } else {
      mapaItems[it.codigo].cantTeorica = Math.max(mapaItems[it.codigo].cantTeorica, Number(it.cantTeorica || 0));
      mapaItems[it.codigo].cantFisica += Number(it.cantFisica || 0);
      (it.serialesTeoricos || []).forEach(s => {
        if (!mapaItems[it.codigo].serialesTeoricos.includes(s)) mapaItems[it.codigo].serialesTeoricos.push(s);
      });
      (it.serialesEscaneados || []).forEach(s => {
        if (!mapaItems[it.codigo].serialesEscaneados.includes(s)) mapaItems[it.codigo].serialesEscaneados.push(s);
      });
      if (Number(it.dias || 0) > mapaItems[it.codigo].dias) mapaItems[it.codigo].dias = Number(it.dias || 0);
      if (!mapaItems[it.codigo].familia && it.familia) mapaItems[it.codigo].familia = String(it.familia).trim().toUpperCase();
      if (!mapaItems[it.codigo].categoria && it.categoria) mapaItems[it.codigo].categoria = String(it.categoria).trim().toUpperCase();
      if (!mapaItems[it.codigo].precioVenta && it.precioVenta) mapaItems[it.codigo].precioVenta = Number(it.precioVenta);
      const f1 = convertirLinkFoto_(it.foto1 || '');
      const f2 = convertirLinkFoto_(it.foto2 || '');
      if (f1) mapaItems[it.codigo].foto1 = f1;
      if (f2) mapaItems[it.codigo].foto2 = f2;
    }
  };

  (m1?.items || []).forEach(incorporarItem);
  (m2?.items || []).forEach(incorporarItem);

  Object.values(mapaItems).forEach(it=>{if(it.serialesTeoricos.length){it.cantTeorica=it.serialesTeoricos.length;it.cantFisica=it.serialesEscaneados.length;} });
  return {
    sucursal: base.sucursal,
    razonSocial: base.razonSocial || m1?.razonSocial || m2?.razonSocial || '',
    mitadesCargadas: [m1 ? 'AUDITOR 1' : null, m2 ? 'AUDITOR 2' : null].filter(Boolean),
    items: Object.values(mapaItems),
    sobrantes: [...(m1?.sobrantes || []), ...(m2?.sobrantes || [])],
    cruces: [...(m1?.cruces || []), ...(m2?.cruces || [])]
  };
}

function guardarPartesEnColumnas_(sh, fila, colInicio, jsonStr, maxPartes) {
  const tamanoTrozo = 45000;
  const partes = [];
  for (let i = 0; i < jsonStr.length; i += tamanoTrozo) {
    partes.push(jsonStr.slice(i, i + tamanoTrozo));
  }
  if(partes.length>maxPartes) throw Error("Sesión demasiado grande");
  const filaValores = new Array(maxPartes).fill('');
  for (let i = 0; i < Math.min(partes.length, maxPartes); i++) {
    filaValores[i] = partes[i];
  }
  sh.getRange(fila, colInicio, 1, maxPartes).setValues([filaValores]);
}

function leerPartesDesdeColumnas_(sh, fila, colInicio, maxPartes) {
  const vals = sh.getRange(fila, colInicio, 1, maxPartes).getValues()[0];
  return vals.map(v => String(v || '')).join('').trim();
}

function guardarSesionPistoleoVivo_(ss,sesion) {
  if(!sesion?.sucursal)return {ok:false,error:'Sesión inválida'};
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try {
    const sh=obtenerHojaSesionVivo_(ss), suc=String(sesion.sucursal).trim().toUpperCase(), fila=filaSesion92_(sh,suc,true), lane=carril92_(sesion.auditor), m=leerSesion92_(sh,fila);
    if(!m[lane]) {m[lane]=comprimirSesionLigera_(sesion);m[lane].eventos92=[];escribirSesion92_(sh,fila,suc,...m);}
    return {ok:true,sesion:unificarDosMitades_(...m)};
  } finally {lock.releaseLock();}
}
function obtenerSesionPistoleoVivo_(ss,sucursal) {
  if(!sucursal)return null;
  const sh=obtenerHojaSesionVivo_(ss),fila=filaSesion92_(sh,String(sucursal).trim().toUpperCase(),false);
  return unificarDosMitades_(...leerSesion92_(sh,fila));
}
function aplicarDisparoEnVivo_(ss,p) {
  if(!p.sucursal||!p.eventId)return {ok:false,error:'Falta sede o ID de evento; actualice a V92'};
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try {
    const sh=obtenerHojaSesionVivo_(ss),suc=String(p.sucursal).trim().toUpperCase(),fila=filaSesion92_(sh,suc,false),lane=carril92_(p.auditor),m=leerSesion92_(sh,fila);
    if(!fila||(!m[0]&&!m[1]))throw Error('No hay sesión de esta sede');
    if(!m[lane]) {const otro=m[1-lane];m[lane]=JSON.parse(JSON.stringify(otro));m[lane].auditor='AUDITOR '+(lane+1);m[lane].eventos92=[];m[lane].sobrantes=[];m[lane].cruces=[];m[lane].items.forEach(i=>{i.cantFisica=0;i.serialesEscaneados=[];i.foto1='';i.foto2='';});}
    const obj=m[lane],otro=m[1-lane];obj.eventos92=obj.eventos92||[];
    if(obj.eventos92.includes(p.eventId))return {ok:true,duplicado:true,sesion:unificarDosMitades_(...m)};
    const it=obj.items.find(i=>String(i.codigo)===String(p.codigo||p.codigoFaltante));
    const err=msg=>{throw Error(msg);};
    const serial=String(p.serial||'').trim().toUpperCase();
    const foto=i=>{if(p.foto1)i.foto1=convertirLinkFoto_(p.foto1);if(p.foto2)i.foto2=convertirLinkFoto_(p.foto2);};
    if(p.tipo==='ITEM_OK'){
      if(!it)err('PLU no existe en el carril');
      const duplicado=serial&&m.some(z=>z?.items.some(i=>(i.serialesEscaneados||[]).some(v=>String(v).toUpperCase()===serial)));
      if(!duplicado){if(it.cantFisica>=it.cantTeorica)err('Conteo completo');it.cantFisica++;if(serial)it.serialesEscaneados.push(serial);}
      if(p.estado)it.estado=p.estado;if(p.observacion)it.observacion=p.observacion;foto(it);
    } else if(p.tipo==='DESHACER_ITEM'){
      if(!it)err('PLU no existe');if(serial){const idx=it.serialesEscaneados.indexOf(serial);if(idx<0)err('Serial no pertenece al carril');it.serialesEscaneados.splice(idx,1);}else if(it.cantFisica<=0)err('No hay unidad para deshacer');it.cantFisica=Math.max(0,it.cantFisica-1);
    } else if(p.tipo==='FOTO_ITEM'){if(!it)err('PLU no existe');foto(it);}
    else if(p.tipo==='SOBRANTE'){
      const ex=obj.sobrantes.find(i=>i.codigo===p.codigo&&String(i.serial||'')===String(p.serial||''));
      if(ex){if(!serial)ex.sobrante++;ex.valorSobrante=ex.sobrante*ex.costoUnit;}
      else obj.sobrantes.push({codigo:p.codigo,descripcion:p.descripcion||'PRODUCTO NO REGISTRADO EN TEÓRICO LIKE',serial:p.serial||'',sobrante:1,costoUnit:Number(p.costoUnit||0),valorSobrante:Number(p.costoUnit||0)});
    }else if(p.tipo==='ELIMINAR_SOB'||p.tipo==='CRUCE'){
      const codigo=p.tipo==='CRUCE'?(p.cruceInfo?.pluSobrante||p.cruceInfo?.codigoSobrante):p.codigo;
      const ser=p.tipo==='CRUCE'?(p.cruceInfo?.serialSobrante||''):p.serial;
      const idx=obj.sobrantes.findIndex(i=>String(i.codigo)===String(codigo)&&String(i.serial||'')===String(ser||''));
      if(idx<0)err('Sobrante no pertenece al carril o ya fue retirado');
      if(p.tipo==='CRUCE'){if(!it||it.cantFisica>=it.cantTeorica)err('No existe faltante disponible');it.cantFisica++;obj.cruces.push(p.cruceInfo);}
      const ex=obj.sobrantes[idx];ex.sobrante--;if(ex.sobrante<=0)obj.sobrantes.splice(idx,1);else ex.valorSobrante=ex.sobrante*ex.costoUnit;
    }else err('Tipo de evento no reconocido');
    obj.eventos92.push(p.eventId);escribirSesion92_(sh,fila,suc,...m);
    return {ok:true,sesion:unificarDosMitades_(...m)};
  }finally{lock.releaseLock();}
}

function vincularFotosHuerfanasDrive() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = obtenerHojaComite_(ss);
  const mapa = asegurarColumnasComite_(sh);
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return;

  const folder = DriveApp.getFolderById('1u_aYkkYJw1F27Cp1uf6nga-7FvEZ9Buh');
  const files = folder.getFiles();

  const indiceFotos = {};
  while (files.hasNext()) {
    const file = files.next();
    const nombre = file.getName();
    const match = nombre.match(/^(.+?)_([A-Za-z0-9-]+)_F([12])_/i);
    if (match) {
      const suc = match[1].trim().toUpperCase();
      const cod = match[2].trim().toUpperCase();
      const numFoto = match[3];
      const clave = `${suc}||${cod}`;
      if (!indiceFotos[clave]) indiceFotos[clave] = {};

      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      indiceFotos[clave][`f${numFoto}`] = 'https://lh3.googleusercontent.com/d/' + file.getId() + '=w1000';
    }
  }

  const maxCol = sh.getLastColumn();
  const datos = sh.getRange(2, 1, lastRow - 1, maxCol).getValues();
  let actualizadas = 0;

  datos.forEach((fila, idx) => {
    const suc = String(fila[mapa['SUCURSAL'] - 1] || '').trim().toUpperCase();
    const cod = String(fila[mapa['CODIGO'] - 1] || '').trim().toUpperCase();
    const clave = `${suc}||${cod}`;
    const encontradas = indiceFotos[clave];

    if (encontradas) {
      const f1Actual = convertirLinkFoto_(fila[mapa['FOTO1PRODUCTO'] - 1]);
      const f2Actual = convertirLinkFoto_(fila[mapa['FOTO2CAJAESTADO'] - 1]);

      if (!f1Actual && encontradas.f1) {
        sh.getRange(idx + 2, mapa['FOTO1PRODUCTO']).setValue(encontradas.f1);
        actualizadas++;
      }
      if (!f2Actual && encontradas.f2) {
        sh.getRange(idx + 2, mapa['FOTO2CAJAESTADO']).setValue(encontradas.f2);
        actualizadas++;
      }
    }
  });

  Logger.log('Celdas de fotos recuperadas y enlazadas: ' + actualizadas);
}