/* HTE AuditPro V92 AUTH — entorno de pruebas, NO producción.
 * tokeninfo es un verificador de desarrollo. No se persisten ID tokens.
 * Configurar propiedad HTE_TEST_SPREADSHEET_ID con una hoja NUEVA sin datos reales.
 */
const HTE_OAUTH_CLIENT_ID = '162399622305-s6bhse7rpaosg45bto00278v58o4n5rh.apps.googleusercontent.com';
const HTE_ADMIN_EMAIL = 'johanrcminvent@gmail.com';
const HTE_ROLES = ['AUDITOR_1','AUDITOR_2','OSMEL','ANGELICA','ORLANDO','ANDRES','CONSULTA','ADMINISTRADOR_TIENDA','VENDEDOR'];
function esOperario312_(role){return ['ADMINISTRADOR_TIENDA','VENDEDOR'].includes(role);}
function perfilMultiple312_(role){return role==='CONSULTA'||esOperario312_(role);}
const HTE_BOG = ['SANTA LIBRADA','YOMASA','DIANA TURBAY','UNISUR 1','UNISUR 2','ALTAVISTA','CENTRO PORVENIR','SUBA RINCÓN','LUCERO','CC ATALAYAS','ATALAYAS 2','CENTRO MAYOR','CC PLAZA DE LAS AMÉRICAS','CC TINTAL','RESTREPO 2','RESTREPO 3','JUAN REY','LTE LA VICTORIA','BOSA JARDÍN','EL ENSUEÑO','LTE BOSA HOLANDA'];
// Catálogo nacional: la habilitación operativa regional se realiza por separado.
const HTE_REG92 = ['SANTO DOMINGO','ARMENIA 2','ZIPAQUIRA','SIMIJACA','UBATE','LA GRAN VIA','RIOHACHA','BELLO','BUGA','ANAPOIMA','CIRCASIA','GIRARDOT','TOCAIMA','LA MESA 2'];
// Regional pilot is disabled unless explicitly enabled in the fictitious test project.
function regionalOperativa92_(){
  try{return PropertiesService.getScriptProperties().getProperty('HTE_NACIONAL_PRUEBAS92')==='SI';}catch(e){return false;}
}
function sedeOperativaNacional92_(s){return HTE_BOG.includes(s)||(regionalOperativa92_()&&HTE_REG92.includes(s));}
function catalogoEjecucion92_(u){
  if(!u || u.status!=='APROBADO' || !['AUDITOR_1','AUDITOR_2'].includes(u.role))throw Error('Ejecución no autorizada');
  const admin=u.role==='AUDITOR_1' && u.email===HTE_ADMIN_EMAIL;
  // Sin asignación explícita, conservar únicamente el alcance histórico de Bogotá.
  const asignadas=admin?[...HTE_BOG,...HTE_REG92]:u.sedesEjecucion92===undefined?[...HTE_BOG]:u.sedesEjecucion92;
  const permitidas=Array.isArray(asignadas)?asignadas:[];
  return {ok:true,zonas:[{zona:'BOGOTA',sedes:HTE_BOG.filter(s=>permitidas.includes(s)),operativa:true},{zona:'REGIONAL',sedes:HTE_REG92.filter(s=>permitidas.includes(s)),operativa:regionalOperativa92_()}].filter(z=>z.sedes.length)};
}
function sedesOperativas92_(u){return catalogoEjecucion92_(u).zonas.filter(z=>z.operativa).flatMap(z=>z.sedes);}
function filtrarSedes92_(rows,u){const permitidas=sedesOperativas92_(u);return rows.filter(r=>permitidas.includes(String(r.sucursal||'').trim().toUpperCase()));}
function validarAsignacionSedes92_(v){if(!Array.isArray(v)||v.some(s=>typeof s!=='string'||![...HTE_BOG,...HTE_REG92].includes(s))||new Set(v).size!==v.length)throw Error('Asignación de sedes inválida');return [...v];}
function doGet(e) { return responderJSON_({ok:false,version:92,auth:'required',message:'Use POST autenticado'}); }
function hteTestSS_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const id = PropertiesService.getScriptProperties().getProperty('HTE_TEST_SPREADSHEET_ID');
  if (!id || !ss || ss.getId() !== id || ss.getName() !== 'HTE_AUTH_DATOS_FICTICIOS') throw Error('Entorno de prueba no habilitado');
  return ss;
}
function hteIdentity_(token) {
  if (typeof token !== 'string' || token.length < 100 || token.length > 10000) throw Error('AUTH_CREDENTIAL');
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token='+encodeURIComponent(token), {muteHttpExceptions:true,followRedirects:false});
  if ([400,401].includes(r.getResponseCode())) throw Error('AUTH_CREDENTIAL');
  if (r.getResponseCode() !== 200) throw Error('Verificador no disponible');
  const c = JSON.parse(r.getContentText());
  if (c.aud !== HTE_OAUTH_CLIENT_ID || !['accounts.google.com','https://accounts.google.com'].includes(c.iss) || !(Number(c.exp)>Date.now()/1000) || String(c.email_verified)!=='true' || !/^\d{1,40}$/.test(String(c.sub||'')) || !c.email || (c.azp && c.azp !== HTE_OAUTH_CLIENT_ID)) throw Error('AUTH_CREDENTIAL');
  return {sub:String(c.sub),email:String(c.email).toLowerCase()};
}
function hteUser_(ss,identity,create) {
  const lock=LockService.getScriptLock(); lock.waitLock(10000);
  try {
    let sh=ss.getSheetByName('USUARIOS_AUTH');
    if(!sh && create){sh=ss.insertSheet('USUARIOS_AUTH');sh.appendRow(['Google_Sub','Correo','Rol','Estado','Registro','Configuracion_JSON']);}
    if(!sh)return null;
    const rows=sh.getLastRow()>1?sh.getRange(2,1,sh.getLastRow()-1,6).getDisplayValues():[];
    const row=rows.find(r=>r[0]===identity.sub);
    if(row){const unique=rows.filter(r=>r[0]===identity.sub).length===1 && (perfilMultiple312_(row[2])||rows.filter(r=>r[2]===row[2]&&r[3]==='APROBADO').length===1);return {sub:identity.sub,email:identity.email,role:row[2],status:row[3]==='APROBADO'&&!unique?'BLOQUEADO':row[3],...configUsuario92_(row[2],row[5])};}
    if(!create)return null;
    const bootstrap=identity.email===HTE_ADMIN_EMAIL && !rows.some(r=>r[2]==='AUDITOR_1' || r[1]===HTE_ADMIN_EMAIL);
    const user={sub:identity.sub,email:identity.email,role:bootstrap?'AUDITOR_1':'',status:bootstrap?'APROBADO':'PENDIENTE'};
    const n=sh.getLastRow()+1;sh.getRange(n,1,1,4).setNumberFormat('@');
    sh.getRange(n,1,1,5).setValues([[user.sub,user.email,user.role,user.status,new Date()]]);
    if(user.status==='PENDIENTE'){
      SpreadsheetApp.flush();
      try{avisarSolicitud92_(user);}catch(e){console.warn('Aviso de acceso no enviado; consultar campana administrativa');}
    }
    return user;
  }finally{lock.releaseLock();}
}
function accionCarrilAuth_(d){return String(d.sesion?.auditor || d.registro?.carril || d.auditor || '').toUpperCase().replace(/_/g,' ').replace(/^JOHAN$/,'AUDITOR 1').replace(/^OSCAR$/,'AUDITOR 2');}
function hteAuthorized_(ss,u,d) {
  if(!u || u.status!=='APROBADO' || !HTE_ROLES.includes(u.role))throw Error('Acceso pendiente o denegado');
  if(esOperario312_(u.role)){autorizarOperario312_(u,d);return;}
  const aud=u.role.startsWith('AUDITOR_');
  const admin=u.role==='AUDITOR_1' && u.email===HTE_ADMIN_EMAIL;
  const rawLane=accionCarrilAuth_(d);
  const carril=admin && ['AUDITOR 1','AUDITOR 2'].includes(rawLane) ? rawLane : u.role.replace('_',' ');
  const sede=(s)=>{const codigo=String(s||'').trim().toUpperCase();if(!(aud?sedesOperativas92_(u).includes(codigo):sedeOperativaNacional92_(codigo)))throw Error('Sede no autorizada');};
  const accion=d.accion;
  if(accion==='catalogo_ejecucion92'){catalogoEjecucion92_(u);return;}
  if(['usuarios_listar','usuarios_actualizar','usuarios_pendientes','salud_leer92','salud_alertar92'].includes(accion)){if(!admin)throw Error('Solo administrador');return;}
  if(['precios_leer','precios_historial'].includes(accion))return;
  if(accion==='precios_publicar'){if(!admin)throw Error('Solo administrador');return;}
  if(accion==='diagnostico_conteo92'){if(!admin)throw Error('Solo administrador');sede(d.sucursal);return;}
  if(['preparar_reinicio92','confirmar_reinicio92'].includes(accion)){if(!admin)throw Error('Solo administrador');sede(d.sucursal);return;}
  if(accion==='recuperar_atalayas2_prueba92'){if(!admin || d.sucursal!=='ATALAYAS 2' || rawLane!=='AUDITOR 1')throw Error('Recuperacion no autorizada');return;}
  if(accion==='leer_datos') {if(d.sucursal){if(!aud)throw Error('Sesión operativa no autorizada');sede(d.sucursal);}return;}
  if(accion==='decision_definitiva'){if(!admin && !(u.role==='CONSULTA' && u.definitiva===true))throw Error('Sin permiso de decisión definitiva');return;}
  if(accion==='votar') {if((admin ? d.evaluador!=='ADMINMAESTRO' : (aud || u.role==='CONSULTA' || u.voto===false || d.evaluador!==u.role)) || !['Descuento','Obsequio / Merch','Traslado','Reempaque','Baja','Otra opción'].includes(d.decision))throw Error('Voto no autorizado');return;}
  if(accion==='consultar_foto_comite92'){sede(d.sucursal);if(!Number.isInteger(d.fila)||d.fila<2||![1,2].includes(Number(d.numFoto)))throw Error('Foto inválida');return;}
  if(!aud)throw Error('Acción no autorizada');
  if(accion==='configurar_dias_vivo'){sede(d.sucursal);if(!admin)throw Error('Configuración no autorizada');validarDias92_(d.minDias);return;}
  if(accion==='completar_foto_vivo'){sede(d.sucursal);if(![1,2].includes(Number(d.numFoto))||! /^[a-zA-Z0-9_-]{1,80}$/.test(String(d.codigo||'')))throw Error('Foto inválida');return;}
  if(accion==='listar_fotos_vivo')return;
  if(accion==='consultar_foto_vivo'){sede(d.sucursal);if(![1,2].includes(Number(d.numFoto)))throw Error('Foto inválida');return;}
  if(accion==='subir_foto_directa'){sede(d.sucursal);if(![1,2].includes(Number(d.numFoto)) || !/^[a-zA-Z0-9_-]{1,80}$/.test(String(d.codigo||'')))throw Error('Foto inválida');return;}
  if(accion==='preparar_apertura92'){sede(d.sucursal);return;}
  if(accion==='iniciar_sesion_vivo'){sede(d.sesion?.sucursal);if(String(d.sesion?.auditor).replace('_',' ')!==carril)throw Error('Carril no autorizado');return;}
  if(accion==='registrar_bitacora_pistoleo'){sede(d.registro?.sucursal);if(String(d.registro?.carril).replace('_',' ')!==carril)throw Error('Carril no autorizado');d.registro.auditor=admin?'JOHAN (ADMIN)':u.role==='AUDITOR_1'?'JOHAN':'OSCAR';return;}
  if(['sync_disparo_vivo','guardar_auditoria_pistoleo','guardar_cruces_tienda'].includes(accion)){
    sede(d.sucursal);
    if(accion==='guardar_cruces_tienda'){const expected=carril==='AUDITOR 1'?'JOHAN':'OSCAR';if(![expected,carril].includes(String(d.auditor||'').toUpperCase().replace('_',' ')))throw Error('Auditor no autorizado');d.auditor=expected;}
    else if(String(d.auditor||'').replace('_',' ')!==carril)throw Error('Carril no autorizado');
    // Las evidencias del cierre se verifican bajo el bloqueo antes de escribir inventario.
    return;
  }
  throw Error('Acción no habilitada en entorno AUTH de prueba');
}
function doPost(e) {
  let etapaDiag92="ENTORNO", adminDiag92=false;
  try {
    const ss=hteTestSS_();
    const d=JSON.parse(e.postData.contents);
    etapaDiag92="IDENTIDAD";
    const identity=hteIdentity_(d.idToken);delete d.idToken;
    const u=hteUser_(ss,identity,d.accion==='auth_info');
    adminDiag92=d.accion==='diagnostico_conteo92' && u?.status==='APROBADO' && u.role==='AUDITOR_1' && u.email===HTE_ADMIN_EMAIL;
    etapaDiag92='AUTORIZACION';
    if(d.accion==='auth_info'||d.accion==='auth_renew')return responderJSON_({ok:true,version:92,user:u?{...u,admin:u.status==='APROBADO'&&u.role==='AUDITOR_1'&&u.email===HTE_ADMIN_EMAIL}:null});
    if(!u || u.status!=='APROBADO')return responderJSON_({ok:false,version:92,code:u?.status==='BLOQUEADO'?'AUTH_BLOCKED':'AUTH_PENDING',error:u?.status==='BLOQUEADO'?'Acceso bloqueado por el administrador.':'Acceso pendiente de autorizacion.'});
    hteAuthorized_(ss,u,d);
    if(d.accion==='operario_leer312')return responderJSON_(leerOperario312_(ss,u));
    if(d.accion==='operario_pistolear312'){try{return responderJSON_(pistolearOperario312_(ss,u,d));}catch(e){return responderJSON_(e.code==='LECTURA_RECHAZADA_312'?{ok:false,code:e.code,error:e.message}:{ok:false,error:'Lectura no confirmada. Verifica el serial, el cupo y la vigencia de la auditoría con el auditor.'});}}
    if(d.accion==='catalogo_ejecucion92')return responderJSON_(catalogoEjecucion92_(u));
    if(d.accion==='salud_leer92')return responderJSON_(saludMedir92_(ss));
    if(d.accion==='salud_alertar92'){const m=saludMedir92_(ss);try{return responderJSON_({...m,aviso:saludAvisar92_(ss,m)});}catch(e){return responderJSON_({...m,aviso:{enviado:false,motivo:'ERROR_ENVIO'}});}}
    if(d.accion==='usuarios_pendientes')return responderJSON_({ok:true,total:usuariosListar92_(ss).filter(x=>x.status==='PENDIENTE').length});
    if(d.accion==='usuarios_listar')return responderJSON_({ok:true,usuarios:usuariosListar92_(ss)});
    if(d.accion==='usuarios_actualizar')return responderJSON_(usuariosActualizar92_(ss,d,u.email));
    if(d.accion==='precios_leer')return responderJSON_(preciosLeer92_(ss));
    if(d.accion==='precios_historial')return responderJSON_({ok:true,versions:preciosHistorial92_(ss)});
    if(d.accion==='precios_publicar')return responderJSON_(preciosPublicar92_(ss,d,u.email));
    if(d.accion==='decision_definitiva')return responderJSON_(registrarDefinitiva92_(ss,d,u.email));
    if(d.accion==='votar')return responderJSON_(registrarVotoComite_(ss,d,u.email));
    if(d.accion==='preparar_reinicio92')return responderJSON_(reinicioAuditoria92_(ss,d,u.email,false));
    if(d.accion==='confirmar_reinicio92')return responderJSON_(reinicioAuditoria92_(ss,d,u.email,true));
    if(d.accion==='diagnostico_conteo92'){etapaDiag92='LECTURA_CARRILES';return responderJSON_(diagnosticoConteo92_(ss,d));}
    if(d.accion==='recuperar_atalayas2_prueba92')return responderJSON_(recuperarAtalayas2Prueba92_(ss,d,u.email));
    if(d.accion==='consultar_foto_comite92')return responderJSON_(consultarFotoComite92_(ss,d));
    if(d.accion==='leer_datos')return leerDatosAuth_({parameter:{sucursal:d.sucursal||''}},u);
    if(u.role==='AUDITOR_1'&&u.email===HTE_ADMIN_EMAIL){
      const lock=LockService.getScriptLock();lock.waitLock(10000);try{let sh=ss.getSheetByName('BITACORA_ADMIN_AUTH');if(!sh){sh=ss.insertSheet('BITACORA_ADMIN_AUTH');sh.appendRow(['Fecha','Actor','Accion','Sede','Carril','Evento','Estado']);}sh.appendRow([new Date(),HTE_ADMIN_EMAIL,d.accion,String(d.sucursal||d.sesion?.sucursal||d.registro?.sucursal||''),accionCarrilAuth_(d),String(d.eventId||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100),'SOLICITUD_AUTORIZADA']);}finally{lock.releaseLock();}
    }
    if(d.accion==='listar_fotos_vivo')return responderJSON_({ok:true,lotes:filtrarSedes92_(listarFotosVivo92_(ss),u)});
    return ejecutarOperacionAuth_({postData:{contents:JSON.stringify(d)}});
  }catch(err){if(err.message==='AUTH_CREDENTIAL')return responderJSON_({ok:false,version:92,code:'AUTH_CREDENTIAL',error:'Renovación de credencial requerida.'});if(adminDiag92)return responderJSON_({ok:false,version:92,code:'DIAG_'+etapaDiag92,error:'No se pudo completar el diagnóstico de solo lectura.'});return responderJSON_({ok:false,version:92,error:'Acceso rechazado, operación no autorizada o entorno no habilitado.'});}
}
// Sin carpeta alternativa: las fotos de prueba nunca usan producción.
const NOMBRE_HOJA_COMITE = 'Comite_Decisiones';

function leerDatosAuth_(e,u) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const comite = leerComite_(ss);
  const consulta=u?.role==='CONSULTA';
  const faltantes = consulta?[]:leerFaltantes_(ss);
  const sobrantes = consulta?[]:leerSobrantes_(ss);
  const sesionVivo = consulta?null:obtenerSesionPistoleoVivo_(ss, e && e.parameter && e.parameter.sucursal);
  const cruces = consulta?[]:leerCruces_(ss);

  return responderJSON_({
    ok: true,
    version: 92,
    comite: u?.role?.startsWith('AUDITOR_')?filtrarSedes92_(comite,u):comite,
    faltantes: u?.role?.startsWith('AUDITOR_')?filtrarSedes92_(faltantes,u):faltantes,
    sobrantes: u?.role?.startsWith('AUDITOR_')?filtrarSedes92_(sobrantes,u):sobrantes,
    sesionVivo: sesionVivo,
    cruces: u?.role?.startsWith('AUDITOR_')?filtrarSedes92_(cruces,u):cruces
  });
}

function ejecutarOperacionAuth_(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const accion = data.accion;
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (accion === 'preparar_apertura92') return responderJSON_(prepararApertura92_(ss,data));
    if (accion === 'configurar_dias_vivo') return responderJSON_(configurarDias92_(ss,data));
    if (accion === 'completar_foto_vivo') return responderJSON_(completarFotoVivo92_(ss,data));
    if (accion === 'listar_fotos_vivo') return responderJSON_({ok:true,lotes:listarFotosVivo92_(ss)});
    if (accion === 'consultar_foto_vivo') return responderJSON_(consultarFotoVivo92_(ss,data));
    if (accion === 'votar') {
      return responderJSON_(registrarVotoComite_(ss, data));
    } else if (accion === 'importar_novedades') {
      return responderJSON_(importarLotesComite_(ss, data.lotes || []));
    } else if (accion === 'foto') {
      return responderJSON_(guardarFotoDriveYHoja_(ss, data));
    } else if (accion === 'subir_foto_directa') {
      const lock = LockService.getScriptLock(); lock.waitLock(10000);
      try {
        verificarEventoSede92_(ss,data);
        const sesion = obtenerSesionPistoleoVivo_(ss, data.sucursal);
        if(sesion&&String(sesion.auditoriaId92||'')!==String(data.auditoriaId92||''))throw Error('AUDITORIA_NO_VIGENTE');
        const item = sesion?.items.find(i => String(i.codigo) === String(data.codigo) && Number(i.cantFisica) > 0);
        if (!item) throw Error('Producto no contado en esta sede');
        const url = subirBase64ADrive_(data.base64Data,
          `${String(data.sucursal).trim().toUpperCase()}_${String(data.codigo).trim()}_F${Number(data.numFoto)}_${Date.now()}.jpg`,
          trazabilidadFoto92_(sesion,item,Number(data.numFoto)), data.capturaId92);
        return responderJSON_({ ok: true, fotoUrl: url });
      } finally { lock.releaseLock(); }
    } else if (accion === 'guardar_auditoria_pistoleo') {
      return responderJSON_(guardarCierrePistoleo_(ss, data));
    } else if (accion === 'iniciar_sesion_vivo') {
      return responderJSON_(guardarSesionPistoleoVivo_(ss, data.sesion, data.eventId, data.baseApertura92 || "INVALIDA"));
    } else if (accion === 'sync_disparo_vivo') {
      return responderJSON_(aplicarDisparoEnVivo_(ss, data));
    } else if (accion === 'registrar_bitacora_pistoleo') {
      return responderJSON_(registrarBitacoraPistoleo_(ss, {...(data.registro || {}), eventId: data.eventId}, true));
    } else if (accion === 'guardar_cruces_tienda') {
      return responderJSON_(guardarCrucesTienda_(ss, data, true));
    }

    return responderJSON_({ ok: false, error: 'Acción no reconocida: ' + accion });
  } catch (err) {
  const mensaje = String(err && err.message || '');
  let diagnostico = diagnosticoSync92_(mensaje);

  if (mensaje==='CIERRE_FOTO_NO_VERIFICADA') {
    diagnostico = 'CIERRE_FOTO_NO_VERIFICADA';
  } else if (/Producto no contado/i.test(mensaje)) {
    diagnostico = 'PRODUCTO_NO_SINCRONIZADO';
  } else if (/permission|permiso|authorization|autoriza|scope/i.test(mensaje)) {
    diagnostico = 'ERROR_PERMISOS';
  } else if (/carpeta|folder/i.test(mensaje)) {
    diagnostico = 'ERROR_CARPETA_DRIVE';
  } else if (/JPEG|base64|imagen/i.test(mensaje)) {
    diagnostico = 'ERROR_FORMATO_IMAGEN';
  }

  console.error('HTE AUTH - ' + diagnostico);

  return responderJSON_({
    ok: false,
    error: 'Operación rechazada o no completada.',
    diagnostico: diagnostico
  });
}
}

function diagnosticoSync92_(mensaje) {
  const m=String(mensaje||'');
  if(m==='AUDITORIA_NO_VIGENTE')return m;
  const reglas=[[/No hay sesión de esta sede/i,'SIN_SESION_REMOTA'],[/Serial no pertenece al carril/i,'SERIAL_NO_PERTENECE'],[/PLU no existe/i,'PLU_NO_EXISTE'],[/Serial obligatorio/i,'SERIAL_OBLIGATORIO'],[/Serial fuera del teorico/i,'SERIAL_FUERA_TEORICO'],[/Conteo completo/i,'CONTEO_COMPLETO'],[/Conteo serializado inconsistente/i,'CONTEO_INCONSISTENTE'],[/No hay unidad para deshacer/i,'SIN_UNIDAD_DESHACER'],[/Tipo de evento no reconocido/i,'TIPO_EVENTO_INVALIDO'],[/lock|bloqueo|timeout/i,'BLOQUEO_TEMPORAL'],[/cuota|quota|too many|limit exceeded/i,'CUOTA_SERVICIO']];
  return reglas.find(r=>r[0].test(m))?.[1]||'ERROR_INTERNO';
}

function responderJSON_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ==================== BITÁCORA INCREMENTAL Y CRUCES BLINDADOS ====================

function registrarBitacoraPistoleo_(ss, r, verificarAuditoria=false) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if(verificarAuditoria) verificarEventoSede92_(ss,r);
    const anulacion=confirmarBitacoraAnuladaPrueba92_(ss,r);
    if(anulacion)return anulacion;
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

function guardarCrucesTienda_(ss, data, verificarAuditoria=false) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if(verificarAuditoria) {
      const sesiones=verificarEventoSede92_(ss,data);
      verificarBitacoraCruceCiclico92_(sesiones,data.cruces);
    }
    for(const c of data.cruces||[])verificarMismoPLUCruce92_(c.pluFaltante,c.pluSobrante);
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

// 11-D1: metadata de consulta; no agrupa ni modifica lotes históricos.
function fechaComite92_(v){
  if(v instanceof Date)return Number.isFinite(v.getTime())?v.toISOString():'';
  return String(v??'').trim();
}
function coincideAuditoriaComite92_(actual,solicitada){return String(actual||'').trim()===String(solicitada||'').trim();}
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
      ...(mapa.AUDITORIAID92?{auditoriaId92:String(val(r,'AUDITORIAID92','')||'')}:{}),
      fechaAuditoria: fechaComite92_(val(r,'FECHAAUDITORIA','')),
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
        ANDRES: String(val(r, 'ANDRES', '') || '').trim(),
        ...(mapa.ADMINMAESTRO?{ADMINMAESTRO:String(val(r,'ADMINMAESTRO','')||'').trim()}:{})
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

// ==================== VOTOS DEL COMITÉ 2/2 ====================

function consensoComite92_(votos) {
  const obligatorios=['ORLANDO','ANDRES'].map(k=>String(votos[k]||'').trim()).filter(Boolean);
  if(obligatorios.length<2)return 'En votación ('+obligatorios.length+'/2)';
  const todos=['ORLANDO','ANDRES','OSMEL','ANGELICA','ADMINMAESTRO'].map(k=>String(votos[k]||'').trim()).filter(Boolean);
  return new Set(todos).size===1?(obligatorios[0].includes(' — ')?'REVISAR APROBACIÓN DEFINITIVA':'APROBADO: '+obligatorios[0]):'REVISAR DIFERENCIAS';
}

function detalleVoto92_(data) {
  const d=String(data.decision||''); const m=String(data.motivo||'').trim();
  if(!['Descuento','Obsequio / Merch','Traslado','Reempaque','Baja','Otra opción'].includes(d)||!m||m.length>500||/[\x00-\x1f]/.test(m))throw Error('Instrucción requerida o inválida');
  if(d==='Descuento' && !/^(Descuento: (100(?:\.0{1,2})?|[0-9]{1,2}(?:\.[0-9]{1,2})?)%|Precio final COP: [0-9]{1,12})$/.test(m))throw Error('Descuento inválido');
  return d+' — '+m;
}
function registrarVotoComite_(ss, data, actor) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = obtenerHojaComite_(ss);
    const mapa = asegurarColumnasComite_(sh);
    const fila = Number(data.fila);
    let col = mapa[data.evaluador];
    const esMaestro=data.evaluador==='ADMINMAESTRO' && actor===HTE_ADMIN_EMAIL;
    if ((!['OSMEL','ANGELICA','ORLANDO','ANDRES'].includes(data.evaluador) && !esMaestro) || (!col && !esMaestro) || !Number.isInteger(fila) || fila < 2 || fila > sh.getLastRow() || !String(data.decision||'').trim()) return { ok: false, error: 'Fila, evaluador o decisión inválidos' };

    if (String(sh.getRange(fila,mapa.SUCURSAL).getValue()).trim()!==String(data.sucursal||'').trim() || String(sh.getRange(fila,mapa.CODIGO).getValue()).trim()!==String(data.codigo||'').trim() || String(sh.getRange(fila,mapa.SERIALES).getValue()||'').trim()!==String(data.seriales||'').trim()) return {ok:false,error:'El lote cambió. Refresca antes de votar.'};
    if(!coincideAuditoriaComite92_(mapa.AUDITORIAID92?sh.getRange(fila,mapa.AUDITORIAID92).getValue():'',data.auditoriaId92))return {ok:false,error:'Auditoría del lote cambió. Refresca antes de votar.'};
    if(/^APROBADO DEFINITIVO:/.test(String(sh.getRange(fila,mapa.CONSENSO).getValue())))return {ok:false,error:"Decisión definitiva registrada; requiere revisión administrativa."};
    let textoVoto;try{textoVoto=detalleVoto92_(data);}catch(e){return {ok:false,error:e.message};}
    if(!actor)return {ok:false,error:'Actor autenticado requerido'};
    if(esMaestro&&!col){col=sh.getLastColumn()+1;sh.getRange(1,col).setValue('ADMINMAESTRO');mapa.ADMINMAESTRO=col;}
    let log=ss.getSheetByName('HISTORIAL_VOTOS_AUTH');
    if(!log){log=ss.insertSheet('HISTORIAL_VOTOS_AUTH');log.appendRow(['Fecha','Actor','Rol','Sucursal','PLU','Seriales','Voto anterior','Propuesta','Estado']);}
    const anterior=String(sh.getRange(fila,col).getValue()||'');
    const safe=v=>String(v||'').replace(/^[=+@-]/,"'$&");
    log.appendRow([new Date(),safe(actor),data.evaluador,safe(data.sucursal),safe(data.codigo),safe(data.seriales),safe(anterior),safe(textoVoto),'SOLICITUD']);
    const logRow=log.getLastRow();
    sh.getRange(fila, col).setValue(textoVoto);

    const votos = Object.fromEntries(['OSMEL','ANGELICA','ORLANDO','ANDRES',...(mapa.ADMINMAESTRO?['ADMINMAESTRO']:[])].map(k=>[k,String(sh.getRange(fila,mapa[k]).getValue()||'').trim()]));
    const consenso = consensoComite92_(votos);
    sh.getRange(fila, mapa['CONSENSO']).setValue(consenso);

    log.getRange(logRow,9).setValue('REGISTRADO');
    return { ok: true, consenso: consenso, votos: votos };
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
        row[mapa['CONSENSO'] - 1] = 'Pendiente (0/2)';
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

function subirBase64ADrive_(base64Data, nombreArchivo, trazabilidad, capturaId) {
  if (!base64Data) return '';
  hteTestSS_();
  const id = PropertiesService.getScriptProperties().getProperty('HTE_TEST_PHOTOS_FOLDER_ID');
  if (id !== '17wfppk_zKqD6yPTAJfRAQzIwnBCwIjA-') throw Error('Carpeta de prueba no autorizada');
  const folder = DriveApp.getFolderById(id);
  if (folder.getName() !== 'HTE_AUTH_FOTOS_PRUEBAS' || folder.getSharingAccess() !== DriveApp.Access.PRIVATE) throw Error('Carpeta de prueba no privada o nombre incorrecto');
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(base64Data));
  if (!m || m[1].length > 1400000) throw Error('JPEG inválido o demasiado grande');
  const bytes = Utilities.base64Decode(m[1]);
  if (bytes.length < 4 || (bytes[0]&255)!==255 || (bytes[1]&255)!==216 || (bytes[bytes.length-2]&255)!==255 || (bytes[bytes.length-1]&255)!==217) throw Error('JPEG inválido');
  let nombre=String(nombreArchivo).replace(/[^a-zA-Z0-9_.-]/g,'_');
  if(trazabilidad?.auditoriaId92){
    const idAud=String(trazabilidad.auditoriaId92);
    if(!/^[a-zA-Z0-9_-]{1,100}$/.test(idAud))throw Error('Identidad de evidencia inválida');
    nombre=nombre.replace(/_(\d+)\.jpg$/,'_AUD_'+idAud+'_$1.jpg');
  }
  if(capturaId!=null){
    if(!/^[a-zA-Z0-9_-]{16,80}$/.test(String(capturaId)))throw Error('Identificador de captura inválido');
    nombre=nombre.replace(/_\d+\.jpg$/,'_CAP_'+capturaId+'.jpg');
    const existentes=folder.getFilesByName(nombre);
    if(existentes.hasNext()){
      const previo=existentes.next();
      if(existentes.hasNext()||previo.isTrashed()||previo.getSharingAccess()!==DriveApp.Access.PRIVATE||previo.getMimeType()!=='image/jpeg'||previo.getSize()!==bytes.length||Utilities.base64Encode(previo.getBlob().getBytes())!==m[1])throw Error('Conflicto de captura');
      // Recupera también un archivo creado antes de una interrupción al escribir metadatos.
      if(trazabilidad&&!previo.getDescription())previo.setDescription(JSON.stringify(trazabilidad));
      if(trazabilidad?.auditoriaId92) verificarPropiedadFoto92_(previo,trazabilidad.auditoriaId92,trazabilidad.sucursal,trazabilidad.codigo,trazabilidad.numFoto);
      return 'https://lh3.googleusercontent.com/d/'+previo.getId()+'=w1000';
    }
  }
  const blob = Utilities.newBlob(bytes,'image/jpeg',nombre);
  const file = folder.createFile(blob);
  if(file.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('Imagen no privada');
  if (trazabilidad) file.setDescription(JSON.stringify(trazabilidad));
  return 'https://lh3.googleusercontent.com/d/'+file.getId()+'=w1000';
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

function firmaConteoCierre92_(s) {
  const norm=x=>String(x??'').trim().toUpperCase();
  const seriales=a=>(a||[]).map(norm).sort();
  const orden=a=>a.map(x=>JSON.stringify(x)).sort();
  return JSON.stringify([orden((s.items||[]).map(i=>[norm(i.codigo),Number(i.cantTeorica||0),Number(i.cantFisica||0),seriales(i.serialesTeoricos),seriales(i.serialesEscaneados),seriales(i.conciliacion92?.serialesFinales),Number(i.conciliacion92?.cantidadFinal||0)])),orden((s.sobrantes||[]).map(i=>[norm(i.codigo),norm(i.serial),Number(i.sobrante||0)]))]);
}
function huellaCierre92_(raw) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,raw,Utilities.Charset.UTF_8).map(b=>('0'+((b+256)%256).toString(16)).slice(-2)).join('');
}
// Validar evidencia existente; nunca subir fotos nuevas durante el cierre.
function validarFotosCierre92_(ss,data,sucursal,vivo) {
  const error=()=>{throw Error('CIERRE_FOTO_NO_VERIFICADA');};
  const locales=data.respaldoCompleto92.items||[], remotos=vivo.items||[];
  const referencias=[];
  for(const i of locales){
    const r=remotos.find(x=>String(x.codigo)===String(i.codigo));
    for(const n of [1,2]){
      const campo='foto'+n, a=String(i[campo]||''), b=String(r?.[campo]||'');
      if(a!==b)error();
      if(a){const id=idFotoVivo92_(a);if(!id)error();referencias.push({id,codigo:String(i.codigo),n});}
    }
  }
  for(const l of data.lotesComite){
    const i=locales.find(x=>String(x.codigo)===String(l.codigo));
    for(const n of [1,2]){const a=String(l['foto'+n]||'');if(a&&(!i||a!==String(i['foto'+n]||'')||!idFotoVivo92_(a)))error();}
  }
  if(!referencias.length)return;
  try{
    if(hteTestSS_().getId()!==ss.getId())error();
    const folderId=PropertiesService.getScriptProperties().getProperty('HTE_TEST_PHOTOS_FOLDER_ID');
    if(folderId!=='17wfppk_zKqD6yPTAJfRAQzIwnBCwIjA-')error();
    const folder=DriveApp.getFolderById(folderId);
    if(folder.getName()!=='HTE_AUTH_FOTOS_PRUEBAS'||folder.getSharingAccess()!==DriveApp.Access.PRIVATE)error();
    for(const {id,codigo,n} of referencias){
      const f=DriveApp.getFileById(id), padres=f.getParents();let pertenece=false;
      while(padres.hasNext())if(padres.next().getId()===folderId)pertenece=true;
      const prefijo=(sucursal+'_'+codigo+'_F'+n+'_').replace(/[^a-zA-Z0-9_.-]/g,'_');
      if(!pertenece||!f.getName().startsWith(prefijo)||f.isTrashed()||f.getMimeType()!=='image/jpeg'||f.getSize()>1050000||f.getSharingAccess()!==DriveApp.Access.PRIVATE)error();
      verificarPropiedadFoto92_(f,vivo.auditoriaId92,sucursal,codigo,n);
    }
  }catch(e){error();}
}
// 11-C1: identity stored in the existing result JSON, without rewriting legacy rows.
function identidadRegistroCierre92_(r){
  const meta=JSON.parse(String(r[6]||'{}'));
  return String(meta.auditoriaId92||'');
}
// 311: a recorded closure freezes the active identity even if release failed.
// An incomplete closure freezes only its own site; a new identity after a confirmed closure is allowed.
function exigirSesionSinCierre311_(ss,sucursal,mitades){
  const sh=ss.getSheetByName('CIERRES_SEGUROS_92');
  if(!sh||sh.getLastRow()<2)return;
  const activa=mitades.some(Boolean),id=identidadSesion92_(mitades);
  const rows=sh.getRange(2,1,sh.getLastRow()-1,7).getValues();
  for(const r of rows){
    if(String(r[0]).trim().toUpperCase()!==sucursal)continue;
    if(r[3]!=='CONFIRMADO')throw Error('CIERRE_PENDIENTE_311: cierre incompleto; revisión requerida');
    if(activa&&identidadRegistroCierre92_(r)===id)throw Error('AUDITORIA_CERRADA_311: no se permiten modificaciones');
  }
}
function buscarCierreAuditoria92_(rows,sucursal,id){
  const sede=rows.filter(r=>String(r[0]).trim().toUpperCase()===sucursal);
  const iguales=sede.filter(r=>identidadRegistroCierre92_(r)===id);
  if(iguales.length>1||sede.some(r=>r[3]!=='CONFIRMADO'&&identidadRegistroCierre92_(r)!==id))throw Error('Cierre incompleto o duplicado; revisión administrativa');
  return iguales[0];
}
function loteMismaAuditoria92_(l,sucursal,id,codigo){
  return String(l.sucursal).trim().toUpperCase()===sucursal&&String(l.codigo).trim()===codigo&&(!id||String(l.auditoriaId92||'')===id);
}
// 12-A9: validar los resultados cíclicos contra el respaldo, antes de escribir hojas.
// No habilita por sí solo el cierre ni certifica el conteo físico.
function validarResultadoCiclico92_(data){
  const snap=data.respaldoCompleto92,a=alcanceSesion92_(snap);
  if(a.tipo!=='CICLICO')return;
  if(data.modoCierre92!=='CICLICO')throw Error('Modo de cierre incompatible con el alcance');
  const norm=v=>String(v??'').trim().toUpperCase();
  if(!Array.isArray(data.faltantes)||!Array.isArray(data.sobrantes)||!Array.isArray(data.lotesComite))throw Error('Resultados cíclicos incompletos');
  const esperados=new Map();
  for(const i of snap.items){
    const t=Number(i.cantTeorica),f=Number(i.cantFisica);
    if(i.cantTeorica==null||i.cantFisica==null||!Number.isSafeInteger(t)||!Number.isSafeInteger(f)||t<0||f<0||f>t)throw Error('Cantidad cíclica inválida');
    if(t>f)esperados.set(norm(i.codigo),[t,f,t-f]);
  }
  for(const r of data.faltantes){
    const c=norm(r.codigo),v=esperados.get(c);
    if(!v||JSON.stringify([Number(r.cantTeorica),Number(r.cantFisica),Number(r.faltante)])!==JSON.stringify(v))throw Error('Faltante cíclico inconsistente');
    esperados.delete(c);
  }
  if(esperados.size)throw Error('Faltantes cíclicos incompletos');
  for(const r of [...data.sobrantes,...data.lotesComite])if(!a.codigos.includes(norm(r.codigo)))throw Error('Resultado fuera del alcance cíclico');
  const firmaSob=rows=>JSON.stringify(rows.map(r=>JSON.stringify([norm(r.codigo),norm(r.serial),Number(r.sobrante)])).sort());
  if(firmaSob(data.sobrantes)!==firmaSob(snap.sobrantes||[]))throw Error('Sobrantes cíclicos inconsistentes');
  if((snap.cruces||[]).length)throw Error('Cruces cíclicos aún no habilitados');
}
// Confirmación explícita de diferencias, vinculada al conteo exacto del cierre.
function validarConfirmacionCiclica92_(data){
  const s=data.respaldoCompleto92;
  if(alcanceSesion92_(s).tipo!=='CICLICO')return;
  const norm=v=>String(v??'').trim().toUpperCase();
  const confirm=data.confirmacionCiclica92;
  if(!s.auditoriaId92||!confirm||confirm.auditoriaId92!==s.auditoriaId92||!Array.isArray(confirm.diferencias))throw Error('Confirmación explícita del ciclo requerida');
  const firma=rows=>JSON.stringify(rows.map(r=>JSON.stringify([norm(r.codigo),r.teorica,r.fisica])).sort());
  const pendientes=s.items.filter(i=>Number(i.cantFisica)<Number(i.cantTeorica)||Number(i.cantFisica)===0).map(i=>({codigo:i.codigo,teorica:Number(i.cantTeorica),fisica:Number(i.cantFisica)}));
  if(firma(confirm.diferencias)!==firma(pendientes))throw Error('Confirmación de conteo incompleta o desactualizada');
}
function prepararCierreSeguro92_(ss,data,sucursal,auditor) {
  const snap=data.respaldoCompleto92;
  if(snap?.alcance92?.tipo==='CICLICO')validarResultadoCiclico92_(data);
  exigirInventarioOperativo92_(snap);
  validarConfirmacionCiclica92_(data);
  if(data.modoCierre92==='CICLICO'&&alcanceSesion92_(snap).tipo!=='CICLICO')throw Error('Modo de cierre incompatible con el alcance');
  if(!snap || String(snap.sucursal||'').trim().toUpperCase()!==sucursal || !Array.isArray(snap.items) || !snap.items.length || carril92_(snap.auditor)!==carril92_(auditor))throw Error('Respaldo completo y carril requeridos');
  if(!Array.isArray(data.faltantes)||!Array.isArray(data.sobrantes)||!Array.isArray(data.lotesComite))throw Error('Cierre incompleto');
  const raw=JSON.stringify({sucursal,auditor,razonSocial:data.razonSocial||'',modo:data.modoCierre92||'',...(snap.alcance92?.tipo==='CICLICO'?{confirmacionCiclica92:data.confirmacionCiclica92}:{}),respaldo:snap,faltantes:data.faltantes,sobrantes:data.sobrantes,lotesComite:data.lotesComite});
  if(raw.length>4000000)throw Error('Respaldo demasiado grande; cierre detenido');
  const digest=huellaCierre92_(raw);
  let sh=ss.getSheetByName('CIERRES_SEGUROS_92');
  if(!sh){sh=ss.insertSheet('CIERRES_SEGUROS_92');sh.appendRow(['Sucursal','Carril','Huella','Estado','Fecha','Partes','Resultado']);}
  const n=sh.getLastRow();
  const rows=n>1?sh.getRange(2,1,n-1,7).getValues():[];
  const auditoriaId92=String(snap.auditoriaId92||'');
  const prev=buscarCierreAuditoria92_(rows,sucursal,auditoriaId92);
  let arch=ss.getSheetByName('RESPALDOS_CIERRE_92');
  if(prev){
    if(prev[2]!==digest||prev[3]!=='CONFIRMADO')throw Error('Existe cierre previo o incompleto para esta sede; requiere revisión administrativa');
    const registro=JSON.parse(String(prev[6]||'{}'));
    if(!arch||!verificarArchivoCierre92_(arch,Number(registro.archivoFila),Number(prev[5]),digest,raw))throw Error('Respaldo remoto previo no verificable');
    return {previo:registro};
  }
  const vivo=obtenerSesionPistoleoVivo_(ss,sucursal);
  if(!vivo||!vivo.mitadesCargadas?.includes(auditor)||firmaConteoCierre92_(vivo)!==firmaConteoCierre92_(snap))throw Error('Conteo o conciliación local y remota no coinciden; conciliar antes del cierre');
  if(String(vivo.auditoriaId92||'')!==String(snap.auditoriaId92||''))throw Error('AUDITORIA_NO_VIGENTE');
  verificarAlcances92_([vivo,snap]);
  validarFotosCierre92_(ss,data,sucursal,vivo);
  // Existing historical lots are never overwritten.
  const existentes=leerComite_(ss);
  const cods=data.lotesComite.map(x=>String(x.codigo||'').trim());
  if(new Set(cods).size!==cods.length||existentes.some(x=>cods.some(c=>loteMismaAuditoria92_(x,sucursal,auditoriaId92,c))))throw Error('Lotes duplicados o históricos: cierre detenido para no sobrescribir decisiones');
  if(!arch){arch=ss.insertSheet('RESPALDOS_CIERRE_92');arch.appendRow(['Huella','Parte','Contenido JSON']);}
  const partes=[];for(let i=0;i<raw.length;i+=40000)partes.push([digest,partes.length+1,'J:'+raw.slice(i,i+40000)]);
  const fila=n+1, archivoFila=arch.getLastRow()+1;
  // Registrar intención antes de escribir: un fallo parcial nunca se reintenta a ciegas.
  sh.getRange(fila,1,1,7).setValues([[sucursal,auditor,digest,'PENDIENTE',new Date(),partes.length,JSON.stringify({archivoFila,...(auditoriaId92?{auditoriaId92}:{})})]]);
  SpreadsheetApp.flush();
  arch.getRange(archivoFila,1,partes.length,3).setValues(partes);
  SpreadsheetApp.flush();
  if(!verificarArchivoCierre92_(arch,archivoFila,partes.length,digest,raw))throw Error('No se verificó el respaldo remoto');
  return {sh,fila,digest,archivoFila,auditoriaId92};
}
function verificarArchivoCierre92_(arch,fila,n,digest,raw) {
  if(!Number.isInteger(fila)||fila<2||!Number.isInteger(n)||n<1||n>100)return false;
  const rows=arch.getRange(fila,1,n,3).getValues();
  return rows.every((r,i)=>r[0]===digest&&Number(r[1])===i+1&&String(r[2]).startsWith('J:'))&&rows.map(r=>String(r[2]).slice(2)).join('')===raw;
}
function confirmarCierreSeguro92_(c,result) {
  const receipt={...result,cierreConfirmado92:true,huellaCierre92:c.digest,archivoFila:c.archivoFila,...(c.auditoriaId92?{auditoriaId92:c.auditoriaId92}:{})};
  SpreadsheetApp.flush();
  const original=c.sh.getRange(c.fila,1,1,7).getValues()[0];
  original[3]='CONFIRMADO'; original[6]=JSON.stringify(receipt);
  c.sh.getRange(c.fila,1,1,7).setValues([original]);
  SpreadsheetApp.flush();
  const row=c.sh.getRange(c.fila,1,1,7).getValues()[0];
  if(row[3]!=='CONFIRMADO'||row[6]!==JSON.stringify(receipt))throw Error('Comprobante no confirmado');
  return receipt;
}

// 11-C2: release only the exact identified session after a verified receipt.
// Called under the same script lock as the close. Retrying never clears a newer session.
function liberarCierre92_(ss,sucursal,recibo){
  const id=String(recibo?.auditoriaId92||'');
  if(!id||recibo.cierreConfirmado92!==true)return;
  const sh=ss.getSheetByName('Sesion_Pistoleo_Vivo');
  const fila=sh?filaSesion92_(sh,sucursal,false):0;
  if(!fila)return;
  const m=leerSesion92_(sh,fila);
  if(identidadSesion92_(m)!==id)return;
  escribirSesion92_(sh,fila,sucursal,null,null);
  if(leerSesion92_(sh,fila).some(Boolean))throw Error('Liberación del cierre no verificada');
}
function guardarCierrePistoleo_(ss, data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const fecha = new Date();
    const sucursal = String(data.sucursal || 'TIENDA').trim().toUpperCase();
    const auditor = String(data.auditor || 'AUDITOR 1').trim().toUpperCase();
    const razonSocial = String(data.razonSocial || '').trim().toUpperCase();
    const cierre=prepararCierreSeguro92_(ss,data,sucursal,auditor);
    if(cierre.previo){liberarCierre92_(ss,sucursal,cierre.previo);return cierre.previo;}

    const shFalt = obtenerHojaFaltantes_(ss);
    const verificarFilas=[];
    const faltantes = data.faltantes || [];
    if (faltantes.length > 0) {
      const filasFalt = faltantes.map(f => [
        fecha, sucursal, auditor,
        String(f.codigo || ''), String(f.descripcion || ''), String(f.seriales || ''),
        Number(f.cantTeorica || 0), Number(f.cantFisica || 0), Number(f.faltante || 0),
        Number(f.costoUnit || 0), Number(f.valorCobro || 0),
        String(f.familia || ''), String(f.categoria || '')
      ]);
      const rango=shFalt.getRange(shFalt.getLastRow() + 1, 1, filasFalt.length, 13);
      rango.setValues(filasFalt); verificarFilas.push([rango,filasFalt]);
    }

    const shSob = obtenerHojaSobrantes_(ss);
    const sobrantes = data.sobrantes || [];
    if (sobrantes.length > 0) {
      const filasSob = sobrantes.map(s => [
        fecha, sucursal, auditor,
        String(s.codigo || ''), String(s.descripcion || ''), String(s.serial || ''),
        Number(s.sobrante || 1), Number(s.costoUnit || 0), Number(s.valorSobrante || 0)
      ]);
      const rango=shSob.getRange(shSob.getLastRow() + 1, 1, filasSob.length, 9);
      rango.setValues(filasSob); verificarFilas.push([rango,filasSob]);
    }

    const shCom = obtenerHojaComite_(ss);
    const mapa = asegurarColumnasComite_(shCom);
    if(cierre.auditoriaId92&&!mapa.AUDITORIAID92){
      const col=shCom.getLastColumn()+1;
      shCom.getRange(1,col).setValue('Auditoria_ID92'); mapa.AUDITORIAID92=col;
    }
    const maxCol = shCom.getLastColumn();
    const lotesComite = data.lotesComite || [];
    let insertadosComite = 0;
    const nuevasFilasComite = [];

    lotesComite.forEach(l => {
      const urlF1 = convertirLinkFoto_(l.foto1 || '');
      const urlF2 = convertirLinkFoto_(l.foto2 || '');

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
        row[mapa['CONSENSO'] - 1] = 'Pendiente (0/2)';
        row[mapa['FOTO1PRODUCTO'] - 1] = urlF1;
        row[mapa['FOTO2CAJAESTADO'] - 1] = urlF2;
        row[mapa['FECHAAUDITORIA'] - 1] = fecha;
        if(mapa.AUDITORIAID92)row[mapa.AUDITORIAID92-1]=cierre.auditoriaId92||'';
        nuevasFilasComite.push(row);
        insertadosComite += 1;
    });

    if (nuevasFilasComite.length > 0) {
      const rango=shCom.getRange(shCom.getLastRow() + 1, 1, nuevasFilasComite.length, maxCol);
      rango.setValues(nuevasFilasComite); verificarFilas.push([rango,nuevasFilasComite]);
    }

    SpreadsheetApp.flush();
    const comparable=v=>v instanceof Date?String(v.getTime()):String(v??'');
    for(const [rango,esperadas] of verificarFilas){const leidas=rango.getValues();if(leidas.length!==esperadas.length||esperadas.some((r,i)=>r.some((v,j)=>comparable(v)!==comparable(leidas[i][j]))))throw Error('No se verificaron las filas del cierre');}
    const recibo=confirmarCierreSeguro92_(cierre,{
      ok: true,
      faltantesGuardados: faltantes.length,
      sobrantesGuardados: sobrantes.length,
      insertadosComite: insertadosComite
    });
    liberarCierre92_(ss,sucursal,recibo);
    return recibo;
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
function costosSerial92_(it) {
  const out = Object.create(null);
  const seriales = new Set((it.serialesTeoricos || []).map(String));
  for (const [serial, costo] of Object.entries(it.costosPorSerial || {})) {
    if (seriales.has(serial) && typeof costo === 'number' && Number.isFinite(costo) && costo >= 0) out[serial] = costo;
  }
  return out;
}

// Completa únicamente costos ausentes, con la misma referencia y serial.
// Nunca copia cantidades, lecturas, estados ni eventos desde una nueva importación.
function completarCostos92_(existente, original) {
  const fuentes = new Map((original.items || []).map(i => [String(i.codigo), i]));
  let cambios = 0;
  for (const it of existente.items || []) {
    const fuente = fuentes.get(String(it.codigo));
    if (!fuente) continue;
    const a = [...new Set((it.serialesTeoricos || []).map(String))].sort();
    const b = [...new Set((fuente.serialesTeoricos || []).map(String))].sort();
    if (Number(it.cantTeorica) !== Number(fuente.cantTeorica) || JSON.stringify(a) !== JSON.stringify(b) || Number(it.costoUnit) !== Number(fuente.costoUnit)) continue;
    const costos = costosSerial92_(it);
    for (const [serial, costo] of Object.entries(costosSerial92_(fuente))) {
      if (!Object.prototype.hasOwnProperty.call(costos, serial)) { costos[serial] = costo; cambios++; }
    }
    it.costosPorSerial = costos;
  }
  return cambios;
}

function camposPrecio92_(it){
  return {precioVenta:Number(it.precioVenta||0),precioLike:Number(it.precioLike||0),ivaMaestro:['IVA19','SINIVA'].includes(it.ivaMaestro)?it.ivaMaestro:'PENDIENTE',versionPrecio:String(it.versionPrecio||''),fuentePrecio:String(it.fuentePrecio||'HISTORICO')};
}
function fijarPreciosImportacion92_(ss,sesion,otra){
  const prev=new Map((otra?.items||[]).map(i=>[String(i.codigo),i]));
  const versions=new Map();
  for(const i of sesion.items||[]){
    const prior=prev.get(String(i.codigo));
    if(prior){Object.assign(i,camposPrecio92_(prior));continue;}
    const id=String(i.versionPrecio||'');
    if(id&&!versions.has(id)){
      const v=preciosHistorial92_(ss).find(x=>x.id===id);
      if(!v)throw Error('Versión comercial no encontrada');
      const sh=ss.getSheetByName(v.sheet);
      if(!sh||sh.getLastRow()!==v.count+1)throw Error('Versión comercial inconsistente');
      versions.set(id,new Map(sh.getRange(2,1,v.count,3).getValues().map(r=>[String(r[0]),{precio:Number(r[1]),iva:String(r[2])}])));
    }
    const r=id?versions.get(id).get(String(i.codigo)):null;
    const like=Number((i.precioLike??(id?0:i.precioVenta))||0);
    const p=Number.isFinite(like)&&like>0?like:0;
    Object.assign(i,{precioVenta:r?r.precio:p,precioLike:p,ivaMaestro:r?.iva||'PENDIENTE',versionPrecio:id,fuentePrecio:r?'MAESTRO':p?'LIKE':'PENDIENTE'});
  }
}
// 12-A7: contrato de alcance persistible. Activación cíclica aún bloqueada.
function alcanceSesion92_(s){
  const a=s?.alcance92;
  if(a==null)return {tipo:'TOTAL',codigos:[]};
  if(a.tipo==='TOTAL'&&Array.isArray(a.codigos)&&!a.codigos.length)return {tipo:'TOTAL',codigos:[]};
  if(a.tipo!=='CICLICO'||!Array.isArray(a.codigos)||!a.codigos.length)throw Error('Alcance inválido');
  const norm=v=>String(v??'').trim().toUpperCase();
  const codigos=a.codigos.map(norm).sort();
  if(codigos.some(c=>!c)||new Set(codigos).size!==codigos.length)throw Error('Alcance duplicado o vacío');
  const items=(s.items||[]).map(i=>norm(i.codigo)).sort();
  if(JSON.stringify(items)!==JSON.stringify(codigos))throw Error('Items fuera del alcance o incompletos');
  return {tipo:'CICLICO',codigos};
}
function verificarAlcances92_(sesiones){
  const firmas=sesiones.filter(Boolean).map(s=>JSON.stringify(alcanceSesion92_(s)));
  if(firmas.some(f=>f!==firmas[0]))throw Error('Alcances de inventario incompatibles');
}
function exigirInventarioOperativo92_(s){
  alcanceSesion92_(s);
}
// 12-A13: la bitácora independiente no puede eludir la barrera de movimientos.
function verificarBitacoraCruceCiclico92_(sesiones,cruces){
  if(!sesiones.some(s=>s&&alcanceSesion92_(s).tipo==='CICLICO'))return;
  if(!Array.isArray(cruces)||cruces.length)throw Error('Cruces cíclicos aún no habilitados');
}
function verificarMismoPLUCruce92_(faltante,sobrante){
  const norm=x=>String(x??'').trim().toUpperCase();
  if(!norm(faltante)||norm(faltante)!==norm(sobrante))throw Error('No se permite compensar diferencias de PLU distintos');
}
function verificarMovimientoCiclico92_(s,p){
  const a=alcanceSesion92_(s);
  if(a.tipo!=='CICLICO')return;
  if(p.tipo==='CRUCE')throw Error('Cruce cíclico aún no habilitado');
  const codigo=String(p.codigo||p.codigoFaltante||'').trim().toUpperCase();
  if(!a.codigos.includes(codigo))throw Error('PLU fuera del alcance cíclico');
}
function comprimirSesionLigera_(sesion) {
  return {
    ...(sesion.alcance92 ? {alcance92:alcanceSesion92_(sesion)} : {}),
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
      costosPorSerial: costosSerial92_(it),
      ...camposPrecio92_(it),
      estado: it.estado || 'Bueno / funcional',
      observacion: it.observacion || '',
      fotoRequerida: it.fotoRequerida === true,
      foto1: convertirLinkFoto_(it.foto1 || ''),
      foto2: convertirLinkFoto_(it.foto2 || '')
    })),
    sobrantes: sesion.sobrantes || [],
    cruces: sesion.cruces || []
  };
}

// 12-A14: comprobar el conjunto completo antes de persistir un movimiento cíclico.
function verificarCarrilesCiclicos92_(m1,m2){
  const mitades=[m1,m2].filter(Boolean);
  verificarAlcances92_(mitades);
  if(!mitades.length||alcanceSesion92_(mitades[0]).tipo!=='CICLICO')return;
  const norm=v=>String(v??'').trim().toUpperCase();
  const base=new Map(),teoricos=new Map(),escaneados=new Set(),sobrantes=new Set();
  for(const m of mitades){
    for(const i of m.items){
      const c=norm(i.codigo),t=Number(i.cantTeorica),f=Number(i.cantFisica);
      if(i.cantTeorica==null||i.cantFisica==null||!Number.isSafeInteger(t)||!Number.isSafeInteger(f)||t<0||f<0||f>t)throw Error('Cantidad cíclica inválida');
      validarConteoSerial92_(i);
      const lista=(i.serialesTeoricos||[]).map(norm).sort();
      const firma=JSON.stringify([t,lista]);
      const prev=base.get(c);
      if(prev&&prev.firma!==firma)throw Error('Maestros cíclicos distintos entre carriles');
      const suma=(prev?.suma||0)+f;
      if(suma>t)throw Error('Conteo conjunto excede el teórico; registrar sobrante');
      base.set(c,{firma,suma});
      for(const ser of lista){if(teoricos.has(ser)&&teoricos.get(ser)!==c)throw Error('Serial teórico asociado a varios PLU');teoricos.set(ser,c);}
      for(const ser of (i.serialesEscaneados||[]).map(norm)){
        if(!ser||escaneados.has(ser))throw Error('Serial repetido entre carriles');
        escaneados.add(ser);
      }
    }
    for(const r of m.sobrantes||[]){
      const c=norm(r.codigo),ser=norm(r.serial),n=Number(r.sobrante);
      if(!alcanceSesion92_(m).codigos.includes(c)||!Number.isSafeInteger(n)||n<=0)throw Error('Sobrante cíclico inválido');
      if(ser){if(n!==1||sobrantes.has(ser))throw Error('Serial sobrante repetido');sobrantes.add(ser);}
    }
  }
  for(const ser of sobrantes)if(escaneados.has(ser)||teoricos.has(ser))throw Error('Serial sobrante coincide con el maestro o conteo');
}
// 309-C3B1: clasificación compartida, independiente de los aportes físicos.
function marcaCompartida309_(mitades,codigo){
  const norm=v=>String(v??'').trim().toUpperCase();
  const items=mitades.filter(Boolean).flatMap(m=>m.items.filter(i=>norm(i.codigo)===norm(codigo)));
  const marca=items.find(i=>i.conciliacion92)?.conciliacion92;
  return {items,marca};
}
function cambiarMarcaRemota309_(mitades,p){
  const norm=v=>String(v??'').trim().toUpperCase();
  const {items,marca}=marcaCompartida309_(mitades,p.codigo);
  if(!items.length||![1,-1].includes(p.delta))throw Error('Marca de conciliación inválida');
  const teoricos=[...new Set(items.flatMap(i=>(i.serialesTeoricos||[]).map(norm)))];
  const esc=new Set(items.flatMap(i=>(i.serialesEscaneados||[]).map(norm)));
  const teorico=Number(items[0].cantTeorica),fisico=teoricos.length?esc.size:items.reduce((n,i)=>n+Number(i.cantFisica),0);
  if(items.some(i=>Number(i.cantTeorica)!==teorico))throw Error('Maestro incompatible');
  let nueva;
  if(teoricos.length){
    const serial=norm(p.serial);
    if(!teoricos.includes(serial))throw Error('Serial fuera del teórico');
    if(esc.has(serial))return false; // El hallazgo físico prevalece sobre una marca tardía.
    const finales=new Set((marca?.serialesFinales||[]).map(norm).filter(x=>teoricos.includes(x)&&!esc.has(x)));
    if(p.delta===1)finales.add(serial);else finales.delete(serial);
    nueva={serialesFinales:[...finales].sort()};
  }else{
    if(p.serial||p.fisicoEsperado!==fisico||p.teoricoEsperado!==teorico)return false;
    const anterior=marca?.fisico===fisico&&marca?.teorico===teorico?Number(marca.cantidadFinal||0):0;
    const cantidadFinal=anterior+p.delta;
    if(cantidadFinal<0||cantidadFinal>teorico-fisico)return false;
    nueva={cantidadFinal,teorico,fisico};
  }
  for(const i of items)i.conciliacion92=JSON.parse(JSON.stringify(nueva));
  return true;
}
function limpiarMarcaRemota309_(mitades,codigo,serial){
  const {items}=marcaCompartida309_(mitades,codigo);
  const norm=v=>String(v??'').trim().toUpperCase();
  for(const i of items){
    if(!i.conciliacion92)continue;
    if(i.serialesTeoricos?.length)i.conciliacion92.serialesFinales=(i.conciliacion92.serialesFinales||[]).filter(x=>norm(x)!==norm(serial));
    else delete i.conciliacion92;
  }
}
function unificarDosMitades_(m1, m2) {
  const base = m1 || m2;
  if (!base) return null;
  verificarCarrilesCiclicos92_(m1,m2);
  const ciclico92=alcanceSesion92_(base).tipo==='CICLICO';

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
        costosPorSerial: costosSerial92_(it),
        ...camposPrecio92_(it),
        estado: it.estado || 'Bueno / funcional',
        observacion: it.observacion || '',
        fotoRequerida: it.fotoRequerida === true,
      foto1: convertirLinkFoto_(it.foto1 || ''),
        foto2: convertirLinkFoto_(it.foto2 || '')
      };
    } else {
      // Precedencia determinista: carril 1, luego completar seriales exclusivos del 2.
      const costos = mapaItems[it.codigo].costosPorSerial;
      for (const [serial, costo] of Object.entries(costosSerial92_(it))) {
        if (!Object.prototype.hasOwnProperty.call(costos, serial)) costos[serial] = costo;
      }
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
      // Los precios del PLU compartido ya se fijaron al abrir el primer carril.
      const f1 = convertirLinkFoto_(it.foto1 || '');
      const f2 = convertirLinkFoto_(it.foto2 || '');
      if (it.fotoRequerida) mapaItems[it.codigo].fotoRequerida = true;
      if (f1) mapaItems[it.codigo].foto1 = f1;
      if (f2) mapaItems[it.codigo].foto2 = f2;
    }
  };

  (m1?.items || []).forEach(incorporarItem);
  (m2?.items || []).forEach(incorporarItem);

  for(const [n,m] of [m1,m2].entries())if(m)for(const i of m.items){
    const it=mapaItems[i.codigo];it.fisicoPorAuditor=it.fisicoPorAuditor||{};it.fisicoPorAuditor['AUDITOR '+(n+1)]=Number(i.cantFisica);
  }
  Object.values(mapaItems).forEach(it=>{if(it.serialesTeoricos.length){it.cantTeorica=it.serialesTeoricos.length;it.cantFisica=it.serialesEscaneados.length;} });
  for(const it of Object.values(mapaItems)){const {marca}=marcaCompartida309_([m1,m2],it.codigo);if(marca)it.conciliacion92=JSON.parse(JSON.stringify(marca));}
  return {
    sucursal: base.sucursal,
    ...(base.alcance92 ? {alcance92:alcanceSesion92_(base)} : {}),
    ...(identidadSesion92_([m1,m2]) ? {auditoriaId92:identidadSesion92_([m1,m2])} : {}),
    razonSocial: base.razonSocial || m1?.razonSocial || m2?.razonSocial || '',
    mitadesCargadas: [m1 ? 'AUDITOR 1' : null, m2 ? 'AUDITOR 2' : null].filter(Boolean),
    minDias: diasSesion92_(base),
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

// 11-A: identidad de una nueva sesión, compartida por ambos carriles.
// Las sesiones anteriores sin ID se conservan sin migración automática.
function identidadSesion92_(m) {
  const activas=m.filter(Boolean);
  const ids=activas.map(x=>String(x.auditoriaId92||''));
  if(ids.some(x=>x!==ids[0]))throw Error('Identidades de auditoría incompatibles');
  return ids[0]||'';
}
// Debe llamarse dentro del bloqueo que protege la escritura.
function verificarIdentidadEvento92_(m,id){
  if(!m.some(Boolean))throw Error('No hay sesión de esta sede');
  if(identidadSesion92_(m)!==String(id||''))throw Error('AUDITORIA_NO_VIGENTE');
}
function verificarEventoSede92_(ss,d){
  const sh=ss.getSheetByName('Sesion_Pistoleo_Vivo');
  const fila=sh?filaSesion92_(sh,String(d.sucursal||'').trim().toUpperCase(),false):0;
  const sesiones=leerSesion92_(sh,fila);
  verificarIdentidadEvento92_(sesiones,d.auditoriaId92);
  exigirSesionSinCierre311_(ss,String(d.sucursal||'').trim().toUpperCase(),sesiones);
  return sesiones;
}
function idNuevaAuditoria92_(m,eventId){
  const existente=identidadSesion92_(m);
  if(m.some(Boolean))return existente;
  if(!eventId)return ''; // Compatibilidad con funciones internas y pruebas anteriores.
  if(!/^[a-zA-Z0-9_-]{16,100}$/.test(String(eventId)))throw Error('Identificador de apertura inválido');
  return Utilities.getUuid();
}
// 11-B2C: una apertura requiere observar previamente el estado exacto del servidor.
function baseApertura92_(sh,fila,m){
  const marca=fila&&fila<=sh.getLastRow()?String(sh.getRange(fila,12).getValue()||''):'';
  return huellaCierre92_(JSON.stringify([marca,m]));
}
function prepararApertura92_(ss,d){
  if(!sedeOperativaNacional92_(String(d.sucursal||'').trim().toUpperCase()))throw Error('Sede no operativa');
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const sh=obtenerHojaSesionVivo_(ss),suc=String(d.sucursal).trim().toUpperCase(),fila=filaSesion92_(sh,suc,false),m=leerSesion92_(sh,fila);
    exigirSesionSinCierre311_(ss,suc,m);
    return {ok:true,sucursal:suc,baseApertura92:baseApertura92_(sh,fila,m),auditoriaId92:identidadSesion92_(m),activa:m.some(Boolean)};
  }finally{lock.releaseLock();}
}
function verificarApertura92_(sh,fila,m,sesion,eventId,base){
  if(!/^[a-zA-Z0-9_-]{16,100}$/.test(String(eventId||''))||base!==baseApertura92_(sh,fila,m))throw Error('AUDITORIA_NO_VIGENTE');
  if(String(sesion.auditoriaId92||'')!==identidadSesion92_(m))throw Error('AUDITORIA_NO_VIGENTE');
  if(!m.some(Boolean)&&((sesion.items||[]).some(i=>Number(i.cantFisica||0)!==0||(i.serialesEscaneados||[]).length||i.foto1||i.foto2)||(sesion.sobrantes||[]).length||(sesion.cruces||[]).length))throw Error('Apertura debe comenzar en cero');
}
function guardarSesionPistoleoVivo_(ss,sesion,eventId,baseApertura) {
  if(!sesion?.sucursal)return {ok:false,error:'Sesión inválida'};
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try {
    const sh=obtenerHojaSesionVivo_(ss), suc=String(sesion.sucursal).trim().toUpperCase(), fila=filaSesion92_(sh,suc,true), lane=carril92_(sesion.auditor), m=leerSesion92_(sh,fila);
    exigirSesionSinCierre311_(ss,suc,m);
    exigirInventarioOperativo92_(sesion);
    verificarAlcances92_([...m,sesion]);
    if(alcanceSesion92_(sesion).tipo==='CICLICO'&&baseApertura===undefined)throw Error('Apertura cíclica requiere ticket');
    if(baseApertura!==undefined)verificarApertura92_(sh,fila,m,sesion,eventId,baseApertura);
    const auditoriaId92=idNuevaAuditoria92_(m,eventId);
    if(sesion.auditoriaId92 && sesion.auditoriaId92!==auditoriaId92)throw Error('La auditoría cambió; recupera la sesión vigente');
    let cambio = false;
    if(!m[lane]) {for(const i of sesion.items||[])validarConteoSerial92_(i);fijarPreciosImportacion92_(ss,sesion,m[1-lane]);m[lane]=comprimirSesionLigera_(sesion);if(auditoriaId92)m[lane].auditoriaId92=auditoriaId92;m[lane].eventos92=[];m[lane].minDias=diasSesion92_(m[1-lane]);cambio=true;}
    for (const mitad of m) {
      if (mitad && String(mitad.razonSocial || '').trim().toUpperCase() === String(sesion.razonSocial || '').trim().toUpperCase()) {
        if (completarCostos92_(mitad, sesion)) cambio=true;
      }
    }
    verificarCarrilesCiclicos92_(...m);
    if(cambio) escribirSesion92_(sh,fila,suc,...m);
    return {ok:true,sesion:unificarDosMitades_(...m)};
  } finally {lock.releaseLock();}
}
// 11-B1: preparación y descarte remoto con respaldo verificable.
// No desplegar hasta completar las barreras de eventos y el cliente (11-B2).
function reinicioAuditoria92_(ss,d,actor,confirmar){
  if(actor!==HTE_ADMIN_EMAIL)throw Error('Solo administrador');
  const sede=String(d.sucursal||'').trim().toUpperCase();
  if(!sedeOperativaNacional92_(sede))throw Error('Sede inválida');
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const sh=ss.getSheetByName('Sesion_Pistoleo_Vivo');
    const fila=sh?filaSesion92_(sh,sede,false):0;
    const m=leerSesion92_(sh,fila);
    const id=identidadSesion92_(m);
    const cierres=ss.getSheetByName('CIERRES_SEGUROS_92');
    if(cierres&&cierres.getLastRow()>1&&cierres.getRange(2,1,cierres.getLastRow()-1,7).getValues().some(r=>String(r[0]).trim().toUpperCase()===sede&&(r[3]!=='CONFIRMADO'||identidadRegistroCierre92_(r)===id)))throw Error('Sede con cierre previo o pendiente; revisión requerida');
    if(!id||!fila)throw Error('No hay auditoría identificada; revisión requerida');
    const raw=JSON.stringify(m), huella=huellaCierre92_(raw);
    if(!confirmar)return {ok:true,sucursal:sede,auditoriaId92:id,huella,carriles:m.filter(Boolean).length};
    if(d.auditoriaId92!==id||d.huella!==huella)throw Error('La auditoría cambió; vuelva a consultar');
    let arch=ss.getSheetByName('DESCARTES_AUDITORIA_92');
    if(!arch){arch=ss.insertSheet('DESCARTES_AUDITORIA_92');arch.appendRow(['Huella','Parte','Contenido JSON']);}
    const partes=[];for(let i=0;i<raw.length;i+=40000)partes.push([huella,partes.length+1,'J:'+raw.slice(i,i+40000)]);
    const inicio=arch.getLastRow()+1;
    arch.getRange(inicio,1,partes.length,3).setValues(partes);SpreadsheetApp.flush();
    if(!verificarArchivoCierre92_(arch,inicio,partes.length,huella,raw))throw Error('Respaldo de descarte no verificado');
    escribirSesion92_(sh,fila,sede,null,null);
    if(leerSesion92_(sh,fila).some(Boolean))throw Error('Descarte no verificado');
    return {ok:true,sucursal:sede,auditoriaId92:id,huella,archivoFila:inicio,partes:partes.length};
  }finally{lock.releaseLock();}
}

function obtenerSesionPistoleoVivo_(ss,sucursal) {
  if(!sucursal)return null;
  const sh=obtenerHojaSesionVivo_(ss),fila=filaSesion92_(sh,String(sucursal).trim().toUpperCase(),false);
  return unificarDosMitades_(...leerSesion92_(sh,fila));
}
// Recovery of the confirmed fictitious incident only. Remove this endpoint before production.
const HTE_REC_ATA_IDS92 = ["b9facce4-cbdd-41ef-9ba9-c2d90338de93", "fa3ac5bb-68f2-4d1d-b74d-331fe3862eed", "45133dd2-283c-475a-a608-1b2b8c7d603b", "d9a6391f-6641-4f22-9079-e00d4105d39d"];
function validarConteoSerial92_(i){
  const norm=v=>String(v||'').trim().toUpperCase();
  const teo=(i.serialesTeoricos||[]).map(norm), esc=(i.serialesEscaneados||[]).map(norm);
  if(!teo.length)return;
  if(new Set(teo).size!==teo.length || teo.some(v=>!v) || new Set(esc).size!==esc.length || esc.some(v=>!teo.includes(v)) || Number(i.cantTeorica)!==teo.length || Number(i.cantFisica)!==esc.length)throw Error('Conteo serializado inconsistente');
}
function recuperarAtalayas2Prueba92_(ss,d,actor){
  const fail=code=>({ok:false,code,error:'Recuperacion de prueba detenida: '+code});
  const ids=HTE_REC_ATA_IDS92, sede='ATALAYAS 2';
  if(ss.getName()!=='HTE_AUTH_DATOS_FICTICIOS'||actor!==HTE_ADMIN_EMAIL||d.sucursal!==sede||d.auditor!=='AUDITOR 1')return fail('ALCANCE');
  const local=d.sesion;
  const objetivos=[{codigo:'100329',descripcion:'PRUEBA V92 ADAPTADOR',teo:['V92TEST003'],esc:['V92TEST003']},{codigo:'101092',descripcion:'PRUEBA V92 CARGADOR',teo:['V92TEST001','V92TEST002'],esc:['V92TEST001']}];
  const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const same=(a,b)=>Array.isArray(a)&&eq([...a].sort(),[...b].sort());
  const item=(s,c)=>s.items.find(i=>String(i.codigo)===c);
  const baseOK=s=>s&&s.sucursal===sede&&s.auditor==='AUDITOR 1'&&s.razonSocial==='HOGAR Y CREDITO'&&Array.isArray(s.items)&&s.items.length===2&&!(s.sobrantes||[]).length&&!(s.cruces||[]).length&&objetivos.every(o=>{const i=item(s,o.codigo);return i&&i.descripcion===o.descripcion&&Number(i.cantTeorica)===o.teo.length&&same(i.serialesTeoricos,o.teo);});
  if(!baseOK(local)||!same(local.mitadesCargadas,['AUDITOR 1'])||!objetivos.every(o=>{const i=item(local,o.codigo);return Number(i.cantFisica)===o.esc.length&&same(i.serialesEscaneados,o.esc)&&!(i.serialesBaja||[]).length;}))return fail('RESPALDO_LOCAL_DISTINTO');
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const sh=ss.getSheetByName('Sesion_Pistoleo_Vivo'),fila=sh?filaSesion92_(sh,sede,false):0;
    if(!fila)return fail('SIN_SESION');
    const m=leerSesion92_(sh,fila), remoto=m[0];
    exigirSesionSinCierre311_(ss,sede,m);
    if(!baseOK(remoto)||m[1])return fail('CARRILES_O_LIKE_DISTINTOS');
    if(!objetivos.every(o=>{const a=item(local,o.codigo),b=item(remoto,o.codigo);return convertirLinkFoto_(a.foto1||'')===convertirLinkFoto_(b.foto1||'')&&convertirLinkFoto_(a.foto2||'')===convertirLinkFoto_(b.foto2||'');}))return fail('FOTOS_DISTINTAS');
    if(!item(remoto,'101092').foto1||!item(remoto,'101092').foto2)return fail('FOTOS_NO_CONFIRMADAS');
    const recibo=()=>({ok:true,recuperacion:'ATA2_INCIDENTE_20261204',eventos:remoto.reconciliacionPrueba92.eventos.map(e=>({id:e.body.eventId,resultado:e.resultado})),items:objetivos.map(o=>{const i=item(remoto,o.codigo);return {codigo:o.codigo,fisico:i.cantFisica,seriales:i.serialesEscaneados,foto1:!!i.foto1,foto2:!!i.foto2};})});
    if(remoto.reconciliacionPrueba92){if(!objetivos.every(o=>{const i=item(remoto,o.codigo);return Number(i.cantFisica)===o.esc.length&&same(i.serialesEscaneados,o.esc);}))return fail('SESION_CAMBIO_TRAS_RECUPERACION');return recibo();}
    const a=item(remoto,'101092'), b=item(remoto,'100329');
    if(Number(a.cantFisica)!==2||!same(a.serialesEscaneados,[])||![0,1].includes(Number(b.cantFisica))||!(same(b.serialesEscaneados,[])||same(b.serialesEscaneados,['V92TEST003'])))return fail('ESTADO_REMOTO_CAMBIO');
    const eventos=d.eventos;
    if(!Array.isArray(eventos)||eventos.length!==4)return fail('COLA_DISTINTA');
    const match=(r,n)=>{
      const v=r?.body, esc=n===0||n===2, serial=n===0?'':'V92TEST001';
      if(!v||v.eventId!==ids[n]||r.seq!==66+n)return false;
      return esc?v.accion==='sync_disparo_vivo'&&v.sucursal===sede&&v.auditor==='AUDITOR 1'&&v.tipo==='ITEM_OK'&&v.codigo==='101092'&&v.serial===serial&&convertirLinkFoto_(v.foto1||'')===convertirLinkFoto_(a.foto1)&&convertirLinkFoto_(v.foto2||'')===convertirLinkFoto_(a.foto2):v.accion==='registrar_bitacora_pistoleo'&&v.registro?.sucursal===sede&&v.registro.carril==='AUDITOR_1'&&v.registro.codigo==='101092'&&v.registro.delta===1;
    };
    if(!eventos.every(match))return fail('EVENTOS_DISTINTOS');
    if(ids.some(id=>(remoto.eventos92||[]).includes(id)))return fail('EVENTO_YA_APLICADO');
    const bit=ss.getSheetByName('BITACORA_PISTOLEO');
    if(bit&&[ids[1],ids[3]].some(id=>eventoExiste92_(bit,11,id)))return fail('BITACORA_YA_APLICADA');
    // One write under lock: preserve original remote items, exact queued events and their dispositions.
    remoto.reconciliacionPrueba92={id:'ATA2_INCIDENTE_20261204',fecha:new Date().toISOString(),actor,antes:JSON.parse(JSON.stringify(remoto.items)),eventos:eventos.map((e,n)=>({...e,resultado:['ANULADO_SIN_SERIAL','ANULADO_BITACORA_ASOCIADA','APLICADO_POR_RECUPERACION','PENDIENTE_BITACORA_NORMAL'][n]}))};
    for(const o of objetivos){const i=item(remoto,o.codigo);i.cantFisica=o.esc.length;i.serialesEscaneados=[...o.esc];validarConteoSerial92_(i);}
    remoto.eventos92=[...(remoto.eventos92||[]),ids[2]];
    escribirSesion92_(sh,fila,sede,remoto,null);
    const guardado=leerSesion92_(sh,fila);
    if(!eq(guardado[0],remoto)||guardado[1])return fail('ESCRITURA_NO_VERIFICADA');
    return recibo();
  }finally{lock.releaseLock();}
}
function confirmarBitacoraAnuladaPrueba92_(ss,r){
  if(r.eventId!==HTE_REC_ATA_IDS92[1])return null;
  if(r.sucursal!=='ATALAYAS 2'||r.carril!=='AUDITOR_1'||String(r.codigo)!=='101092'||Number(r.delta)!==1)throw Error('Evento de prueba distinto');
  const sh=ss.getSheetByName('Sesion_Pistoleo_Vivo'),fila=sh?filaSesion92_(sh,'ATALAYAS 2',false):0;
  const registro=fila&&leerSesion92_(sh,fila)[0]?.reconciliacionPrueba92;
  if(!registro||!registro.eventos.some(e=>e.body.eventId===r.eventId&&e.resultado==='ANULADO_BITACORA_ASOCIADA'))throw Error('Bitacora pendiente de recuperacion');
  return {ok:true,reconciliado:true,resultado:'ANULADO_BITACORA_ASOCIADA'};
}
function diagnosticoConteo92_(ss,d) {
  const suc=String(d.sucursal||'').trim().toUpperCase(),codigo=String(d.codigo||'');
  if(!/^[a-zA-Z0-9_-]{1,80}$/.test(codigo))return {ok:false,error:'PLU invalido'};
  const ids=Array.isArray(d.eventIds)?d.eventIds.slice(0,30).map(String):[];
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try {
    const hoja=ss.getSheetByName('Sesion_Pistoleo_Vivo');
    const fila=hoja?filaSesion92_(hoja,suc,false):0;
    if(!fila)return {ok:true,sucursal:suc,codigo,carriles:[]};
    return {ok:true,sucursal:suc,codigo,carriles:leerSesion92_(hoja,fila).map((m,n)=>{
      const it=m?.items?.find(i=>String(i.codigo)===codigo);
      return {carril:n+1,existe:!!it,teorico:it?.cantTeorica??null,fisico:it?.cantFisica??null,serialesTeoricos:it?.serialesTeoricos||[],serialesEscaneados:it?.serialesEscaneados||[],foto1:!!it?.foto1,foto2:!!it?.foto2,eventos:ids.map(id=>{const e=m?.reconciliacionPrueba92?.eventos.find(x=>x.body.eventId===id);const bit=e?.resultado==='PENDIENTE_BITACORA_NORMAL'&&ss.getSheetByName('BITACORA_PISTOLEO');const bitOK=!!(bit&&eventoExiste92_(bit,11,id));return {id,aplicado:(m?.eventos92||[]).includes(id)||bitOK,...(e?{resultado:bitOK?'BITACORA_REGISTRADA':e.resultado}:{})};})};
    })};
  }finally{lock.releaseLock();}
}
// 309-C3A: prevent combined non-serialized counts from silently exceeding the base.
function verificarCupoConjunto309_(mitades,item){
  const codigo=String(item.codigo).trim().toUpperCase();
  const teorico=Number(item.cantTeorica);
  let total=0;
  for(const m of mitades.filter(Boolean)){
    const i=m.items.find(x=>String(x.codigo).trim().toUpperCase()===codigo);
    if(!i)continue;
    const f=Number(i.cantFisica);
    if(Number(i.cantTeorica)!==teorico||!Number.isSafeInteger(f)||f<0)throw Error('Conteo o maestro incompatible entre auditores');
    total+=f;
  }
  if(!Number.isSafeInteger(teorico)||teorico<0||total>=teorico)throw Error('Conteo conjunto completo; revisar posible sobrante');
}
function aplicarDisparoEnVivo_(ss,p,operario312) {
  if(!p.sucursal||!p.eventId)return {ok:false,error:'Falta sede o ID de evento; actualice a V92'};
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try {
    const sh=obtenerHojaSesionVivo_(ss),suc=String(p.sucursal).trim().toUpperCase(),fila=filaSesion92_(sh,suc,false),lane=carril92_(p.auditor),m=leerSesion92_(sh,fila);
    if(!fila||(!m[0]&&!m[1]))throw Error('No hay sesión de esta sede');
    verificarIdentidadEvento92_(m,p.auditoriaId92);
    exigirSesionSinCierre311_(ss,suc,m);
    if(operario312){
      if(!m[lane])throw Error('El auditor debe habilitar primero el carril asignado');
      if((m[lane].eventos92||[]).includes(p.eventId))return {ok:true,duplicado:true};
      p={...p,...resolverLecturaOperario312_(m,p.lectura312)};
    }
    m.filter(Boolean).forEach(s=>{verificarMovimientoCiclico92_(s,p);exigirInventarioOperativo92_(s);});
    if(p.tipo==='CRUCE'){
      verificarMismoPLUCruce92_(p.codigo||p.codigoFaltante,p.cruceInfo?.pluSobrante||p.cruceInfo?.codigoSobrante);
      verificarMismoPLUCruce92_(p.codigo||p.codigoFaltante,p.cruceInfo?.pluFaltante||p.cruceInfo?.codigoFaltante);
    }
    if(!m[lane]) {const otro=m[1-lane];m[lane]=JSON.parse(JSON.stringify(otro));m[lane].auditor='AUDITOR '+(lane+1);m[lane].eventos92=[];m[lane].sobrantes=[];m[lane].cruces=[];m[lane].items.forEach(i=>{i.cantFisica=0;i.serialesEscaneados=[];i.foto1='';i.foto2='';});}
    const obj=m[lane],otro=m[1-lane];obj.eventos92=obj.eventos92||[];
    const rec=obj.reconciliacionPrueba92?.eventos.find(e=>e.body.eventId===p.eventId);
    if(rec){const b=rec.body;if(b.accion!=='sync_disparo_vivo'||b.sucursal!==p.sucursal||b.auditor!==p.auditor||b.tipo!==p.tipo||b.codigo!==p.codigo||b.serial!==p.serial)throw Error('Evento de prueba distinto');return {ok:true,reconciliado:true,resultado:rec.resultado};}
    if(obj.eventos92.includes(p.eventId))return {ok:true,duplicado:true,sesion:unificarDosMitades_(...m)};
    const it=obj.items.find(i=>String(i.codigo)===String(p.codigo||p.codigoFaltante));
    const err=msg=>{throw Error(msg);};
    const serial=String(p.serial||'').trim().toUpperCase();
    const foto=i=>{for(const n of [1,2]){const campo='foto'+n;if(!p[campo])continue;const url=convertirLinkFoto_(p[campo]);if(obj.auditoriaId92){const id=idFotoVivo92_(url);if(!id)throw Error('Evidencia no confirmada');archivoFotoPrivada92_(id,suc,String(i.codigo),n,obj.auditoriaId92);}i[campo]=url;}};
    if(p.tipo==='ITEM_OK'){
      if(!it)err('PLU no existe en el carril');
      const teoricos=(it.serialesTeoricos||[]).map(v=>String(v).trim().toUpperCase());
      if(teoricos.length&&!serial)err('Serial obligatorio');
      if(teoricos.length&&!teoricos.includes(serial))err('Serial fuera del teorico');
      validarConteoSerial92_(it);
      const duplicado=serial&&m.some(z=>z?.items.some(i=>(i.serialesEscaneados||[]).some(v=>String(v).toUpperCase()===serial)));
      if(!duplicado){verificarCupoConjunto309_(m,it);if(it.cantFisica>=it.cantTeorica)err('Conteo completo');it.cantFisica++;if(serial)it.serialesEscaneados.push(serial);limpiarMarcaRemota309_(m,it.codigo,serial);}
      if(Number(it.dias)>=diasSesion92_(obj))it.fotoRequerida=true;
       if(p.estado)it.estado=p.estado;if(p.observacion)it.observacion=p.observacion;foto(it);
    } else if(p.tipo==='DESHACER_ITEM'){
      if(!it)err('PLU no existe');validarConteoSerial92_(it);if((it.serialesTeoricos||[]).length&&!serial)err('Serial obligatorio');if(serial){const idx=it.serialesEscaneados.indexOf(serial);if(idx<0)err('Serial no pertenece al carril');it.serialesEscaneados.splice(idx,1);}else if(it.cantFisica<=0)err('No hay unidad para deshacer');it.cantFisica=Math.max(0,it.cantFisica-1);limpiarMarcaRemota309_(m,it.codigo,serial);
    } else if(p.tipo==='MARCA_FALTANTE309'){cambiarMarcaRemota309_(m,p);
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
    verificarCarrilesCiclicos92_(...m);
    obj.eventos92.push(p.eventId);escribirSesion92_(sh,fila,suc,...m);
    return operario312?{ok:true}:{ok:true,sesion:unificarDosMitades_(...m)};
  }finally{lock.releaseLock();}
}
function autorizarDrivePruebas() {
  const id = PropertiesService.getScriptProperties()
    .getProperty('HTE_TEST_PHOTOS_FOLDER_ID');

  const carpeta = DriveApp.getFolderById(id);

  if (carpeta.getName() !== 'HTE_AUTH_FOTOS_PRUEBAS') {
    throw new Error('Carpeta incorrecta');
  }

  if (carpeta.getSharingAccess() !== DriveApp.Access.PRIVATE) {
    throw new Error('La carpeta debe ser privada');
  }

  const archivo = carpeta.createFile(
    'HTE_PRUEBA_ESCRITURA.txt',
    'Prueba de almacenamiento HTE AuditPro V92'
  );

  console.log('Carpeta: ' + carpeta.getName());
  console.log('Privacidad: ' + carpeta.getSharingAccess());
  console.log('Archivo creado: ' + archivo.getName());
  console.log('ESCRITURA EXITOSA');
}
// Solo subida a carpeta privada de pruebas. Consulta autenticada de imágenes pendiente.

// Consulta autenticada de evidencias en sesiones de pruebas. Sin alterar conteos.
function listarFotosVivo92_(ss) {
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = ss.getSheetByName('Sesion_Pistoleo_Vivo');
    if (!sh || sh.getLastRow() < 2) return [];
    const sedes = sh.getRange(2,1,sh.getLastRow()-1,1).getValues();
    const lotes = [];
    sedes.forEach((r,n) => {
      const sede = String(r[0] || '').trim().toUpperCase();
      if (!sedeOperativaNacional92_(sede)) return;
      const sesion = unificarDosMitades_(...leerSesion92_(sh,n+2));
      if (!sesion || String(sesion.sucursal).trim().toUpperCase() !== sede) return;
      for (const i of sesion.items) {
        if (!loteFotoElegible92_(i,sesion)) continue;
        lotes.push({sucursal:sede,auditoriaId92:sesion.auditoriaId92||'',codigo:String(i.codigo),descripcion:String(i.descripcion||''),dias:i.dias,minDias:sesion.minDias,cantidad:i.cantFisica,seriales:i.serialesEscaneados||[],estado:i.estado,observacion:i.observacion,foto1:Boolean(idFotoVivo92_(i.foto1)),foto2:Boolean(idFotoVivo92_(i.foto2))});
      }
    });
    return lotes;
  } finally {lock.releaseLock();}
}
function idFotoVivo92_(url) {
  const m = /^https:\/\/lh3\.googleusercontent\.com\/d\/([A-Za-z0-9_-]{15,})(?:=w1000)?$/.exec(String(url||''));
  return m ? m[1] : '';
}
function consultarFotoVivo92_(ss,d) {
  const sede=String(d.sucursal||'').trim().toUpperCase();
  const num=Number(d.numFoto);
  if(!sedeOperativaNacional92_(sede)||![1,2].includes(num))throw Error('Foto inválida');
  const sh=ss.getSheetByName('Sesion_Pistoleo_Vivo');
  if(!sh)throw Error('No hay sesión');
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  let id;
  try {
    const m=leerSesion92_(sh,filaSesion92_(sh,sede,false));
    verificarIdentidadEvento92_(m,d.auditoriaId92);
    const sesion=unificarDosMitades_(...m);
    const item=sesion?.items.find(i=>String(i.codigo)===String(d.codigo)&&loteFotoElegible92_(i,sesion));
    const ref=String(item?.['foto'+num]||'');
    if(d.referencia!==undefined&&String(d.referencia)!==ref)return {ok:false,error:'Evidencia modificada'};
    id=idFotoVivo92_(ref);
  } finally {lock.releaseLock();}
  if(!id) return {ok:false,error:'No hay evidencia vinculada'};
  return leerFotoPrivada92_(id,sede,String(d.codigo),num,d.auditoriaId92);
}

function consultarFotoComite92_(ss,d){
  const sede=String(d.sucursal||'').trim().toUpperCase(),codigo=String(d.codigo||''),num=Number(d.numFoto);
  if(!sedeOperativaNacional92_(sede)||!Number.isInteger(d.fila)||d.fila<2||![1,2].includes(num))throw Error('Foto inválida');
  const lote=leerComite_(ss).find(x=>x.fila===d.fila&&String(x.sucursal).trim().toUpperCase()===sede&&String(x.codigo)===codigo);
  if(!lote||!coincideAuditoriaComite92_(lote.auditoriaId92,d.auditoriaId92))return {ok:false,error:'Auditoría de evidencia distinta'};
  const id=idFotoVivo92_(lote?.['foto'+num]);
  if(!id||String(lote['foto'+num])!==String(d.referencia||''))return {ok:false,error:'Evidencia no vinculada o modificada'};
  return leerFotoPrivada92_(id,sede,codigo,num,lote.auditoriaId92);
}

function archivoFotoPrivada92_(id,sede,codigo,num,auditoriaId){
  const folderId=PropertiesService.getScriptProperties().getProperty('HTE_TEST_PHOTOS_FOLDER_ID');
  if(folderId!=='17wfppk_zKqD6yPTAJfRAQzIwnBCwIjA-')throw Error('Carpeta no autorizada');
  const folder=DriveApp.getFolderById(folderId);
  if(folder.getName()!=='HTE_AUTH_FOTOS_PRUEBAS'||folder.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('Carpeta no privada');
  const file=DriveApp.getFileById(id), parents=file.getParents();
  let pertenece=false;
  while(parents.hasNext())if(parents.next().getId()===folderId)pertenece=true;
  const prefijo=(sede+'_'+codigo+'_F'+num+'_').replace(/[^a-zA-Z0-9_.-]/g,'_');
  if(!pertenece||!file.getName().startsWith(prefijo)||file.isTrashed()||file.getMimeType()!=='image/jpeg'||file.getSize()>1050000||file.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('Imagen no autorizada');
  verificarPropiedadFoto92_(file,auditoriaId,sede,codigo,num);
  return file;
}
function leerFotoPrivada92_(id,sede,codigo,num,auditoriaId){
  const file=archivoFotoPrivada92_(id,sede,codigo,num,auditoriaId);
  return {ok:true,imagen:'data:image/jpeg;base64,'+Utilities.base64Encode(file.getBlob().getBytes()),trazabilidad:leerTrazabilidadFoto92_(file.getDescription())};
}

// Umbral compartido de la sesión activa; no modifica conteos ni URLs.
function validarDias92_(v){if(typeof v!=='number'||!Number.isInteger(v)||v<1||v>36500)throw Error('Días inválidos');return v;}
function diasSesion92_(s){const v=s?.minDias;return Number.isInteger(v)&&v>=1&&v<=36500?v:120;}
function loteFotoElegible92_(i,s){return Boolean(i && (idFotoVivo92_(i.foto1)||idFotoVivo92_(i.foto2)||(Number(i.cantFisica)>0&&(i.fotoRequerida||Number(i.dias)>=diasSesion92_(s)||String(i.estado||'').toUpperCase()==='BAJA'))));}
function configurarDias92_(ss,d){
 const dias=validarDias92_(d.minDias),suc=String(d.sucursal).trim().toUpperCase();
 const lock=LockService.getScriptLock();lock.waitLock(10000);
 try{const sh=ss.getSheetByName('Sesion_Pistoleo_Vivo');if(!sh)throw Error('No hay sesión');
 const fila=filaSesion92_(sh,suc,false),m=leerSesion92_(sh,fila);if(!fila||!m.some(Boolean))throw Error('No hay sesión');
 verificarIdentidadEvento92_(m,d.auditoriaId92);
 exigirSesionSinCierre311_(ss,suc,m);
 for(const mitad of m){if(!mitad)continue;const anterior=diasSesion92_(mitad);for(const i of mitad.items){if(Number(i.cantFisica)>0&&Number(i.dias)>=Math.min(anterior,dias))i.fotoRequerida=true;}mitad.minDias=dias;}
 escribirSesion92_(sh,fila,suc,...m);return {ok:true,minDias:dias};
 }finally{lock.releaseLock();}
}

// Completar solo una evidencia ausente; no cambia cantidades ni eventos.
function completarFotoVivo92_(ss,d){
 const sede=String(d.sucursal||'').trim().toUpperCase(), codigo=String(d.codigo||''), num=Number(d.numFoto), campo='foto'+num;
 if(!sedeOperativaNacional92_(sede)||![1,2].includes(num)||! /^[a-zA-Z0-9_-]{1,80}$/.test(codigo)||!d.base64Data)throw Error('Foto inválida');
 const lock=LockService.getScriptLock();lock.waitLock(10000);
 try{
  const sh=ss.getSheetByName('Sesion_Pistoleo_Vivo');if(!sh)throw Error('No hay sesión');
  const fila=filaSesion92_(sh,sede,false);if(!fila)throw Error('No hay sesión');
  const m=leerSesion92_(sh,fila);
  verificarIdentidadEvento92_(m,d.auditoriaId92);
  exigirSesionSinCierre311_(ss,sede,m);
  const sesion=unificarDosMitades_(...m);
  const it=sesion?.items.find(i=>String(i.codigo)===codigo);
  if(!it||Number(it.cantFisica)<=0||!loteFotoElegible92_(it,sesion))throw Error('Producto no contado o no elegible');
  const coincidencias=m.flatMap(z=>(z?.items||[]).filter(i=>String(i.codigo)===codigo));
  const existentes=[...new Set(coincidencias.map(i=>String(i[campo]||'')).filter(Boolean))];
  if(existentes.length){
    if(existentes.length===1){
      const previo=confirmarReintentoFotoVivo92_(existentes[0],d,sesion,sede,codigo,num);
      if(previo)return previo;
    }
    return {ok:false,error:'Ya existe evidencia. Actualiza la lista.'};
  }
  const url=subirBase64ADrive_(d.base64Data,`${sede}_${codigo}_F${num}_${Date.now()}.jpg`,trazabilidadFoto92_(sesion,it,num),d.capturaId92);
  if(!idFotoVivo92_(url))throw Error('Imagen no guardada');
  const objetivo=coincidencias.find(i=>Number(i.cantFisica)>0);if(!objetivo)throw Error('Producto no contado');
  objetivo[campo]=url;objetivo.fotoRequerida=true;
  escribirSesion92_(sh,fila,sede,...m);
  return {ok:true,numFoto:num,trazabilidad:trazabilidadFoto92_(sesion,it,num)};
 }finally{lock.releaseLock();}
}

// Repetir la misma captura confirma la evidencia existente sin crear otra ni reemplazarla.
function confirmarReintentoFotoVivo92_(url,d,sesion,sede,codigo,num){
  const captura=String(d.capturaId92||'');
  if(!/^[a-zA-Z0-9_-]{16,80}$/.test(captura))return null;
  const id=idFotoVivo92_(url);if(!id)return null;
  const f=archivoFotoPrivada92_(id,sede,codigo,num,sesion.auditoriaId92);
  if(!f.getName().endsWith('_CAP_'+captura+'.jpg'))return null;
  const b='data:image/jpeg;base64,'+Utilities.base64Encode(f.getBlob().getBytes());
  if(b!==String(d.base64Data||''))throw Error('Conflicto de captura');
  return {ok:true,numFoto:num,duplicado:true,trazabilidad:leerTrazabilidadFoto92_(f.getDescription())};
}

// Metadatos del servidor por archivo, nunca inferidos para fotos anteriores.
function trazabilidadFoto92_(sesion,item,num){return {tipo:'HTE_FOTO_V92',minDias:diasSesion92_(sesion),dias:Number(item.dias||0),...(sesion.auditoriaId92?{auditoriaId92:String(sesion.auditoriaId92),sucursal:String(sesion.sucursal).trim().toUpperCase(),codigo:String(item.codigo),numFoto:Number(num)}:{})};}
// Una evidencia nueva no puede vincularse a otra auditoría; no se infiere propiedad histórica.
function verificarPropiedadFoto92_(file,auditoriaId,sede,codigo,num){
  if(!auditoriaId)return; // Los registros legados conservan sus verificaciones previas.
  let t;try{t=JSON.parse(file.getDescription()||'{}');}catch(e){throw Error('Propiedad de evidencia no verificable');}
  if(t.tipo!=='HTE_FOTO_V92'||t.auditoriaId92!==String(auditoriaId)||t.sucursal!==String(sede).trim().toUpperCase()||t.codigo!==String(codigo)||t.numFoto!==Number(num))throw Error('Propiedad de evidencia no verificable');
}
function leerTrazabilidadFoto92_(raw){try{const t=JSON.parse(raw);if(t.tipo==='HTE_FOTO_V92'&&Number.isInteger(t.minDias)&&t.minDias>=1&&t.minDias<=36500&&Number.isFinite(t.dias))return {minDias:t.minDias,dias:t.dias};}catch(e){}return null;}

// Maestro de precios: versiones completas, independientes del inventario.
function preciosHistorial92_(ss){
  const sh=ss.getSheetByName('PRECIOS_HISTORIAL_AUTH');
  if(!sh||sh.getLastRow()<2)return [];
  return sh.getRange(2,1,sh.getLastRow()-1,5).getValues().map(r=>({id:String(r[0]),fecha:String(r[1]),count:Number(r[2]),actor:String(r[3]),sheet:String(r[4])})).reverse();
}
function preciosLeer92_(ss){
  const version=preciosHistorial92_(ss)[0]||null;
  if(!version)return {ok:true,version:null,rows:[]};
  const sh=ss.getSheetByName(version.sheet);
  if(!sh||sh.getLastRow()!==version.count+1)throw Error('Versión inconsistente');
  const rows=sh.getRange(2,1,version.count,3).getValues().map(r=>({plu:String(r[0]),precio:Number(r[1]),iva:String(r[2])}));
  return {ok:true,version,rows};
}
function preciosPublicar92_(ss,d,actor){
  if(!Array.isArray(d.rows)||!d.rows.length||d.rows.length>15000)throw Error('Tabla inválida');
  const seen=new Set();const rows=d.rows.map(r=>{if(typeof r.plu!=='string'||!/^[A-Z0-9][A-Z0-9_-]{0,39}$/.test(r.plu)||seen.has(r.plu)||typeof r.precio!=='number'||!Number.isFinite(r.precio)||r.precio<=0||r.precio>1e12||!['IVA19','SINIVA','PENDIENTE'].includes(r.iva))throw Error('Registro inválido o duplicado');seen.add(r.plu);return [r.plu,r.precio,r.iva];});
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const current=preciosHistorial92_(ss)[0];if((current?.id||'')!==d.base)throw Error('La versión vigente cambió');
    const id=Utilities.getUuid().replace(/-/g,'');const name='PRECIOS_'+id;
    let history=ss.getSheetByName('PRECIOS_HISTORIAL_AUTH');if(!history){history=ss.insertSheet('PRECIOS_HISTORIAL_AUTH');history.appendRow(['Version','Fecha Colombia','Cantidad','Actor','Hoja']);}
    const sh=ss.insertSheet(name);if(sh.getMaxRows()<rows.length+1)sh.insertRowsAfter(sh.getMaxRows(),rows.length+1-sh.getMaxRows());
    sh.getRange(1,1,1,3).setValues([['PLU','Precio venta','IVA']]);sh.getRange(2,1,rows.length,1).setNumberFormat('@');sh.getRange(2,1,rows.length,3).setValues(rows);SpreadsheetApp.flush();
    const fecha=Utilities.formatDate(new Date(),'America/Bogota','yyyy-MM-dd HH:mm:ss');
    history.appendRow([id,fecha,rows.length,actor,name]);SpreadsheetApp.flush();return {ok:true,version:{id,fecha,count:rows.length}};
  }finally{lock.releaseLock();}
}

// Aprobación explícita, separada de los votos individuales.
function textoDefinitiva92_(d,actor){
  const responsable=String(d.responsable||'').trim(), justificacion=String(d.justificacion||'').trim();
  if(!actor||!responsable||responsable.length>120||!justificacion||justificacion.length>500||/[\x00-\x1f]/.test(responsable+justificacion))throw Error('Responsable y justificación requeridos');
  return 'APROBADO DEFINITIVO: '+detalleVoto92_(d)+' | Decidió: '+responsable+' | Registró: '+actor+' | Fecha: '+Utilities.formatDate(new Date(),'America/Bogota','yyyy-MM-dd HH:mm:ss')+' | Justificación: '+justificacion;
}
function registrarDefinitiva92_(ss,d,actor){
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const sh=obtenerHojaComite_(ss),m=asegurarColumnasComite_(sh),f=Number(d.fila);
    if(!Number.isInteger(f)||f<2||f>sh.getLastRow())return {ok:false,error:'Lote inválido'};
    const get=k=>String(sh.getRange(f,m[k]).getValue()??'').trim();
    if(['SUCURSAL','CODIGO','SERIALES','CANTIDAD','COSTOUNIT'].some(k=>get(k)!==String(d[{SUCURSAL:'sucursal',CODIGO:'codigo',SERIALES:'seriales',CANTIDAD:'cantidad',COSTOUNIT:'costoUnit'}[k]]??'').trim()))return {ok:false,error:'Lote cambió; refresca'};
    if(!coincideAuditoriaComite92_(m.AUDITORIAID92?get('AUDITORIAID92'):'',d.auditoriaId92))return {ok:false,error:'Auditoría del lote cambió; refresca'};
    if(!get('ORLANDO')||!get('ANDRES'))return {ok:false,error:'Faltan votos obligatorios'};
    if(get('CONSENSO')!==String(d.base||'').trim())return {ok:false,error:'La decisión cambió; refresca'};
    if(['ORLANDO','ANDRES','OSMEL','ANGELICA',...(m.ADMINMAESTRO?['ADMINMAESTRO']:[])].some(k=>get(k)!==String(d.votos?.[k]||'').trim()))return {ok:false,error:'Los votos cambiaron; refresca'};
    let texto;try{texto=textoDefinitiva92_(d,actor);}catch(e){return {ok:false,error:e.message};}
    let log=ss.getSheetByName('HISTORIAL_DEFINITIVAS_AUTH');if(!log){log=ss.insertSheet('HISTORIAL_DEFINITIVAS_AUTH');log.appendRow(['Fecha','Actor','Sucursal','PLU','Seriales','Anterior','Definitiva','Estado']);}
    const safe=v=>String(v||'').replace(/^[=+@-]/,"'$&");
    log.appendRow([new Date(),safe(actor),safe(d.sucursal),safe(d.codigo),safe(d.seriales),safe(get('CONSENSO')),safe(texto),'SOLICITUD']);const r=log.getLastRow();
    sh.getRange(f,m.CONSENSO).setValue(texto);SpreadsheetApp.flush();log.getRange(r,8).setValue('REGISTRADO');
    return {ok:true,consenso:texto};
  }finally{lock.releaseLock();}
}

// Configuración individual: los roles históricos conservan sus permisos por defecto.
function configUsuario92_(role,raw){
  let c={};try{c=JSON.parse(raw||'{}')||{};}catch(e){c={voto:false};}
  const obligatorio=['ORLANDO','ANDRES'].includes(role);
  let alcance={};if(role.startsWith('AUDITOR_')&&Object.prototype.hasOwnProperty.call(c,'sedesEjecucion92')){try{alcance={sedesEjecucion92:validarAsignacionSedes92_(c.sedesEjecucion92)};}catch(e){alcance={sedesEjecucion92:[]};}}
  if(esOperario312_(role)){try{alcance={asignacionOperario312:validarAsignacionOperario312_(c.asignacionOperario312)};}catch(e){alcance={asignacionOperario312:null};}}
  return {...alcance,nombre:typeof c.nombre==='string'?c.nombre:'',voto:obligatorio||(['OSMEL','ANGELICA'].includes(role)&&c.voto!==false),definitiva:role==='CONSULTA'&&c.definitiva===true};
}
// Administración de solicitudes autenticadas; no se crean identidades manualmente.
function usuariosListar92_(ss){
  const sh=ss.getSheetByName('USUARIOS_AUTH');
  return !sh||sh.getLastRow()<2?[]:sh.getRange(2,1,sh.getLastRow()-1,6).getDisplayValues().map(r=>({sub:r[0],email:r[1],role:r[2],status:r[3],...configUsuario92_(r[2],r[5])}));
}
function usuariosActualizar92_(ss,d,actor){
  if(actor!==HTE_ADMIN_EMAIL)throw Error('Solo administrador');
  if(!/^\d{1,40}$/.test(String(d.sub||''))||!['APROBADO','BLOQUEADO'].includes(d.status)||(!HTE_ROLES.includes(d.role)&&!(d.role===''&&d.status==='BLOQUEADO'))||d.role==='AUDITOR_1')return {ok:false,error:'Perfil o estado inválido'};
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const sh=ss.getSheetByName('USUARIOS_AUTH'),rows=usuariosListar92_(ss);
    const i=rows.findIndex(r=>r.sub===d.sub),prev=rows[i];
    if(!prev||rows.filter(r=>r.sub===d.sub).length!==1||prev.email===HTE_ADMIN_EMAIL||prev.role==='AUDITOR_1')return {ok:false,error:'Cuenta protegida o inexistente'};
    if(prev.role!==d.baseRole||prev.status!==d.baseStatus)return {ok:false,error:'La cuenta cambió; actualiza el listado'};
    if(!d.role&&(prev.role||prev.status!=='PENDIENTE'))return {ok:false,error:'Rechazo sin perfil solo para solicitudes nuevas'};
    if(prev.role&&prev.role!==d.role)return {ok:false,error:'No se puede reasignar un perfil vinculado al historial'};
    if(d.role&&!perfilMultiple312_(d.role)&&rows.some(r=>r.sub!==d.sub&&r.role===d.role))return {ok:false,error:'Perfil ya vinculado a otra identidad'};
    const nombre=d.nombre===undefined?prev.nombre:String(d.nombre).trim();
    if(nombre.length>120||/[\x00-\x1f]/.test(nombre)|| (d.role==='CONSULTA'&&!nombre))return {ok:false,error:'Nombre válido requerido para consulta'};
    if((d.nombre!==undefined||d.voto!==undefined||d.definitiva!==undefined||d.baseConfig!==undefined)&&d.baseConfig!==JSON.stringify({nombre:prev.nombre,voto:prev.voto,definitiva:prev.definitiva}))return {ok:false,error:'Permisos cambiaron; actualiza el listado'};
    let alcance={};if(d.role.startsWith('AUDITOR_')){if(d.sedesEjecucion92!==undefined){if(d.baseSedes92!==JSON.stringify(prev.sedesEjecucion92??null))return {ok:false,error:'Asignación cambió; actualiza el listado'};try{alcance={sedesEjecucion92:validarAsignacionSedes92_(d.sedesEjecucion92)};}catch(e){return {ok:false,error:e.message};}}else if(prev.sedesEjecucion92!==undefined)alcance={sedesEjecucion92:prev.sedesEjecucion92};}
    if(esOperario312_(d.role)){
      if(d.asignacionOperario312!==undefined){
        if(d.baseOperario312!==JSON.stringify(prev.asignacionOperario312??null))return {ok:false,error:'Asignación cambió; actualiza el listado'};
        try{alcance={asignacionOperario312:validarAsignacionOperario312_(d.asignacionOperario312)};}catch(e){return {ok:false,error:e.message};}
      }else alcance={asignacionOperario312:prev.asignacionOperario312??null};
      if(d.status==='APROBADO'&&!alcance.asignacionOperario312)return {ok:false,error:'Asigna una sucursal y un carril'};
    }
    const conf=configUsuario92_(d.role,JSON.stringify({...alcance,nombre,voto:d.voto===undefined?(prev.role?prev.voto:true):d.voto===true,definitiva:d.definitiva===undefined?prev.definitiva:d.definitiva===true}));
    let log=ss.getSheetByName('HISTORIAL_USUARIOS_AUTH');if(!log){log=ss.insertSheet('HISTORIAL_USUARIOS_AUTH');log.appendRow(['Fecha','Actor','Google_Sub','Rol anterior','Estado anterior','Rol nuevo','Estado nuevo','Configuracion anterior','Configuracion nueva']);}
    log.appendRow([new Date(),actor,"'"+prev.sub,prev.role,prev.status,d.role,d.status,JSON.stringify({nombre:prev.nombre,voto:prev.voto,definitiva:prev.definitiva,...(prev.sedesEjecucion92!==undefined?{sedesEjecucion92:prev.sedesEjecucion92}:{}),...(esOperario312_(prev.role)?{asignacionOperario312:prev.asignacionOperario312}: {})}),JSON.stringify(conf)]);
    const registro=sh.getRange(i+2,5).getValue();
    sh.getRange(i+2,3,1,4).setValues([[d.role,d.status,registro,JSON.stringify(conf)]]);SpreadsheetApp.flush();
    return {ok:true};
  }finally{lock.releaseLock();}
}

// Aviso de mejor esfuerzo: solo al crear una identidad pendiente, nunca al reintentar auth_info.
function avisarSolicitud92_(user){
  const url=String(PropertiesService.getScriptProperties().getProperty('HTE_ADMIN_APP_URL')||'').trim();
  const enlace=/^https:\/\/[a-z0-9.-]+(?::443)?(?:\/[a-zA-Z0-9_./-]*)?$/i.test(url)?url:'';
  if(MailApp.getRemainingDailyQuota()<1)return false;
  MailApp.sendEmail({to:HTE_ADMIN_EMAIL,subject:'[HTE V92 PRUEBAS] Nueva solicitud de acceso',body:'Cuenta Google verificada: '+user.email+'\nEstado: PENDIENTE\nIngresa con tu cuenta de administrador y revisa Administrar usuarios y accesos. No se autoriza desde el correo.'+(enlace?'\nAplicacion: '+enlace:'\nAbre la aplicacion de pruebas desde tu acceso habitual.')});
  return true;
}

// 09-C: mediciones de prueba. No modifica inventarios ni lee contenido de fotografías.
function nivelSalud92_(p){return !Number.isFinite(p)?'NO_DISPONIBLE':p>=95?'CRITICO':p>=85?'ALTO':p>=70?'PREVENTIVO':'NORMAL';}
// Medición acotada: nunca confundir una muestra con el total de la carpeta.
function medirFotosCarpeta92_(){
 const id=PropertiesService.getScriptProperties().getProperty('HTE_TEST_PHOTOS_FOLDER_ID');
 if(id!=='17wfppk_zKqD6yPTAJfRAQzIwnBCwIjA-')throw Error('Carpeta no autorizada');
 const folder=DriveApp.getFolderById(id);
 if(folder.getName()!=='HTE_AUTH_FOTOS_PRUEBAS'||folder.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('Carpeta no privada');
 const it=folder.getFiles(), inicio=Date.now();let revisados=0,archivos=0,bytes=0;
 while(revisados<500&&Date.now()-inicio<1500&&it.hasNext()){
  const f=it.next();revisados++;
  if(!f.isTrashed()&&f.getMimeType()==='image/jpeg'){archivos++;bytes+=f.getSize();}
 }
 return {archivos,bytes,revisados,completo:!it.hasNext()};
}
function saludMedir92_(ss){
  const medir=fn=>{try{return {disponible:true,...fn()};}catch(e){return {disponible:false};}};
  const capacidad=(usado,limite)=>{const porcentaje=limite>0?100*usado/limite:null;return {usado,limite,porcentaje,nivel:nivelSalud92_(porcentaje)};};
  const hojas=medir(()=>{const lista=ss.getSheets().map(h=>({nombre:h.getName(),celdas:h.getMaxRows()*h.getMaxColumns(),filas:h.getLastRow()}));return {...capacidad(lista.reduce((a,h)=>a+h.celdas,0),10000000),hojas:lista};});
  const correo=medir(()=>({restantes:MailApp.getRemainingDailyQuota()}));
  const drive=medir(()=>{const id=PropertiesService.getScriptProperties().getProperty('HTE_TEST_PHOTOS_FOLDER_ID');if(!id)throw Error('Sin carpeta');const folder=DriveApp.getFolderById(id);if(folder.getName()!=='HTE_AUTH_FOTOS_PRUEBAS'||folder.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('Carpeta no válida');const total=DriveApp.getStorageLimit(),uso=DriveApp.getStorageUsed();return {...capacidad(uso,total),carpetaPrivada:true};});
  const registros=medir(()=>{const sh=ss.getSheetByName('CIERRES_SEGUROS_92'), arch=ss.getSheetByName('RESPALDOS_CIERRE_92'), vivo=ss.getSheetByName('Sesion_Pistoleo_Vivo');const estados=sh&&sh.getLastRow()>1?sh.getRange(2,4,sh.getLastRow()-1,1).getDisplayValues().flat():[];return {cierresConfirmados:estados.filter(x=>x==='CONFIRMADO').length,cierresSinConfirmar:estados.filter(x=>x!=='CONFIRMADO').length,partesRespaldo:arch?Math.max(0,arch.getLastRow()-1):0,filasSesiones:vivo?Math.max(0,vivo.getLastRow()-1):0};});
  const fotos=medir(medirFotosCarpeta92_);
  return {ok:true,fecha:new Date().toISOString(),hojas,correo,drive,registros,fotos};
}
// Solo se invoca por administrador autenticado o por disparador instalado por el dueño.
function saludAvisar92_(ss,m){
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const props=PropertiesService.getScriptProperties();let prev={};try{prev=JSON.parse(props.getProperty('HTE_SALUD_NIVELES92')||'{}');}catch(e){}
    const avisos=[];const actual={...prev};const rangos={NORMAL:0,PREVENTIVO:1,ALTO:2,CRITICO:3};
    for(const k of ['hojas','drive']){const v=m[k];if(!v?.disponible||!(v.nivel in rangos))continue;actual[k]=v.nivel;if(rangos[v.nivel]>(rangos[prev[k]]||0))avisos.push(k+': '+v.nivel+' ('+v.porcentaje.toFixed(1)+'%)');}
    if(m.registros?.disponible){const n=m.registros.cierresSinConfirmar;actual.cierres=n>0;if(n>0&&!prev.cierres)avisos.push('Cierres sin confirmar: '+n);}
    if(avisos.length){if(MailApp.getRemainingDailyQuota()<1)return {enviado:false,motivo:'CUOTA_AGOTADA'};MailApp.sendEmail(HTE_ADMIN_EMAIL,'[HTE V92 PRUEBAS] Alerta de salud',avisos.join('\n')+'\nConsulta el panel de salud. No se modificaron inventarios.');}
    props.setProperty('HTE_SALUD_NIVELES92',JSON.stringify(actual));return {enviado:avisos.length>0,motivo:avisos.length?'ENVIADO':'SIN_ESCALADA'};
  }finally{lock.releaseLock();}
}
function saludMonitoreoProgramado92(){const ss=hteTestSS_();return saludAvisar92_(ss,saludMedir92_(ss));}

// 312: apoyo de tienda con cuenta individual y una sola sede/carril explícito.
// Nunca se entrega la sesión completa ni se permite enviar eventos administrativos.
function validarAsignacionOperario312_(a){
  if(!a||![...HTE_BOG,...HTE_REG92].includes(a.sucursal)||!['AUDITOR 1','AUDITOR 2'].includes(a.carril))throw Error('Asignación operativa inválida');
  return {sucursal:a.sucursal,carril:a.carril};
}
function autorizarOperario312_(u,d){
  if(!u||u.status!=='APROBADO'||!esOperario312_(u.role)||!/^\d{1,40}$/.test(String(u.sub||'')))throw Error('Acción no autorizada');
  const a=validarAsignacionOperario312_(u.asignacionOperario312);
  if(!sedeOperativaNacional92_(a.sucursal)||d.sucursal!==a.sucursal)throw Error('Sede no autorizada');
  if(d.accion==='operario_leer312')return a;
  if(d.accion!=='operario_pistolear312')throw Error('Acción no autorizada para apoyo de tienda');
  if(!/^[A-Za-z0-9_-]{1,100}$/.test(String(d.auditoriaId92||''))||! /^[a-zA-Z0-9_-]{10,80}$/.test(String(d.eventId||''))||typeof d.lectura!=='string'||! /^[A-Za-z0-9_.() /-]{1,120}$/.test(d.lectura))throw Error('Lectura inválida');
  return a;
}
function claveOperario312_(v){return String(v??'').trim().replace(/\.0+$/,'').replace(/\s+/g,'').toUpperCase();}
function rechazarLecturaOperario312_(mensaje){const e=Error(mensaje);e.code='LECTURA_RECHAZADA_312';throw e;}
function resolverLecturaOperario312_(m,lectura){
  const sesion=unificarDosMitades_(...m),clave=claveOperario312_(lectura),corta=claveOperario312_(String(lectura).split('(')[0]);
  if(!clave)rechazarLecturaOperario312_('Lectura vacía');
  if(sesion.items.some(i=>(i.serialesEscaneados||[]).some(s=>claveOperario312_(s)===clave)))rechazarLecturaOperario312_('Serial ya registrado');
  const porSerial=sesion.items.filter(i=>(i.serialesTeoricos||[]).some(s=>claveOperario312_(s)===clave));
  const porCodigo=sesion.items.filter(i=>[clave,corta].includes(claveOperario312_(i.codigo)));
  if(porSerial.length>1||(!porSerial.length&&porCodigo.length>1))rechazarLecturaOperario312_('Lectura ambigua; informar al auditor');
  const i=porSerial[0]||porCodigo[0];
  if(!i)rechazarLecturaOperario312_('Referencia no reconocida; informar al auditor para registrar sobrante');
  if(i.serialesTeoricos.length&&!porSerial.length)rechazarLecturaOperario312_('Se requiere el serial individual');
  if(i.cantFisica>=i.cantTeorica)rechazarLecturaOperario312_('Conteo completo; informar al auditor para revisar sobrante');
  const serial=porSerial.length?String(i.serialesTeoricos.find(s=>claveOperario312_(s)===clave)).trim().toUpperCase():'';
  return {tipo:'ITEM_OK',codigo:i.codigo,serial};
}
function vistaOperario312_(sesion){
  if(!sesion)return null;
  return {sucursal:sesion.sucursal,auditoriaId92:sesion.auditoriaId92,items:sesion.items.map(i=>({codigo:i.codigo,descripcion:i.descripcion,cantTeorica:i.cantTeorica,cantFisica:i.cantFisica,serialesPendientes:(i.serialesTeoricos||[]).filter(s=>!(i.serialesEscaneados||[]).includes(s))}))};
}
function leerOperario312_(ss,u){
  const a=autorizarOperario312_(u,{accion:'operario_leer312',sucursal:u.asignacionOperario312?.sucursal});
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{
    const sh=ss.getSheetByName('Sesion_Pistoleo_Vivo');
    if(!sh)return {ok:true,sesion:null};
    const m=leerSesion92_(sh,filaSesion92_(sh,a.sucursal,false));
    if(!m.some(Boolean))return {ok:true,sesion:null};
    exigirSesionSinCierre311_(ss,a.sucursal,m);
    if(!m[carril92_(a.carril)]||!identidadSesion92_(m))return {ok:true,sesion:null};
    return {ok:true,sesion:vistaOperario312_(unificarDosMitades_(...m))};
  }finally{lock.releaseLock();}
}
function pistolearOperario312_(ss,u,d){
  const a=autorizarOperario312_(u,d);
  // No se usa ningún tipo, delta, estado, precio, carril o PLU enviado por el cliente.
  // El identificador conserva al actor real, incluso cuando apoya el carril de un auditor.
  return aplicarDisparoEnVivo_(ss,{sucursal:a.sucursal,auditor:a.carril,auditoriaId92:d.auditoriaId92,eventId:'OP312-'+u.sub+'-'+d.eventId,lectura312:d.lectura},true);
}
