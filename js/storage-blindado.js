/* V92: durable local snapshots and ordered outbox. No data is removed on failure. */
window.HTC = window.HTC || {};
HTC.Storage = (() => {
  let dbPromise, dbName, running, lastError = '', lastAck = '', writes = 0;
  const reintentos = new Map();
  const norm = x => String(x || '').trim().toUpperCase();
  const id = () => crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), x=>x.toString(16).padStart(2,'0')).join('');
  function scope() {
    if(!HTC.GoogleAuth?.approved())throw Error("Sin sesión autorizada");
    return 'HTE_AuditPro_AUTH92_'+HTC.GoogleAuth.usuario().sub+(HTC.GoogleAuth.usuario().admin&&HTC.Auth?.getUsuarioActual()?.carril==='AUDITOR_2'?'_apoyo2':'');
  }
  function db(name=scope()) {
    if(dbName!==name){dbPromise=null;dbName=name;}
    if (!dbPromise) dbPromise = new Promise((resolve,reject) => {
      const r = indexedDB.open(name,1);
      r.onupgradeneeded = () => { r.result.createObjectStore('sessions',{keyPath:'sucursal'}); r.result.createObjectStore('outbox',{keyPath:'seq',autoIncrement:true}); };
      r.onsuccess=()=>resolve(r.result); r.onerror=()=>reject(r.error); r.onblocked=()=>reject(Error('IndexedDB bloqueada'));
    }).catch(e=>{ if(dbName===name)dbPromise=null; throw e; });
    return dbPromise;
  }
  async function tx(store,mode,fn,name=scope()) {
    const d=await db(name); return new Promise((resolve,reject)=>{ const t=d.transaction(store,mode); const r=fn(t.objectStore(store)); t.oncomplete=()=>resolve(r.result); t.onerror=t.onabort=()=>reject(t.error || r.error); });
  }
  function fail(e){lastError=String(e?.message || e); console.error('HTE Storage',e); actualizarIndicadorRed();}
  function guardarSesion(s) {
    if(!s?.sucursal) return Promise.resolve(false);
    const snapshot=JSON.parse(JSON.stringify(s)); writes++;
    return tx('sessions','readwrite',o=>o.put({sucursal:norm(s.sucursal),sesion:snapshot,totalItems:snapshot.items?.length||0,updatedAt:new Date().toISOString()})).then(()=>true).catch(e=>{fail(e);return false;}).finally(()=>{writes--; actualizarIndicadorRed();});
  }
  async function listarSesionesLocales(estricto=false){try{return await tx('sessions','readonly',o=>o.getAll());}catch(e){fail(e);if(estricto)throw e;return [];}}
  async function recuperarSesion(s,estricto=false){try{return (await tx('sessions','readonly',o=>o.get(norm(s))))?.sesion||null;}catch(e){fail(e);if(estricto)throw e;return null;}}
  async function pendientes(name=scope()){return await tx('outbox','readonly',o=>o.getAll(),name);}
  async function actualizarIndicadorRed(){
    if(!HTC.GoogleAuth?.approved())return;
    let n; try{n=(await pendientes()).length;}catch(e){lastError='Almacenamiento local no disponible';}
    const txt=lastError?'⚠️ '+(n===undefined?'Sin respaldo local':`${n} pendientes · revisar`):!navigator.onLine?`🟡 Sin red · ${n} pendientes`:n||writes?`🟡 ${n} pendientes` : lastAck?'🟢 Confirmado '+lastAck:'⚪ Sin envíos pendientes';
    for(const k of ['estadoSincInicio','estadoSincGlobal','badgeSyncVivoPistoleo']) {const el=document.getElementById(k);if(el){el.textContent=txt;el.title=lastError||'Estado de la cola local, no certifica el cierre';if(k!=='badgeSyncVivoPistoleo'){el.classList.remove('bg-success','bg-warning','bg-danger','bg-secondary');el.classList.add(lastError?'bg-danger':n||!navigator.onLine?'bg-warning':'bg-secondary');}}}
  }
  async function encolar(body){writes++; try{await tx('outbox','readwrite',o=>o.add({body:{...body,eventId:body.eventId||id()},createdAt:new Date().toISOString()}));}catch(e){fail(e);throw e;}finally{writes--;actualizarIndicadorRed();} procesarCola();}
  function encolarLectura(registro){return encolar({accion:'registrar_bitacora_pistoleo',registro});}
  function guardarCruces(sucursal,auditor,cruces,auditoriaId92=''){return encolar({accion:'guardar_cruces_tienda',sucursal,auditor,cruces,auditoriaId92}).catch(fail);}
  function procesarCola(){
    if(running)return running;
    running=(async()=>{if(!HTC.GoogleAuth?.approved()||!navigator.onLine||typeof API_URL==='undefined')return false;let name;try{name=scope();const pausa=reintentos.get(name);if(pausa&&Date.now()<pausa.hasta)return false;const rows=await pendientes(name); if(scope()!==name)throw Error("Cambió el carril"); if(rows.length){const check=await (await apiFetch(API_URL)).json();if(check.version!==92)throw Error('Backend V92 requerido');} for(const row of rows){
      if(scope()!==name)throw Error("Cambió el carril");
      const res=await apiFetch(API_URL,{method:'POST',body:JSON.stringify(row.body)}); if(!res.ok)throw Error('HTTP '+res.status);const data=await res.json();if(!data.ok){const e=Error((data.error||'Servidor no confirmó')+(data.diagnostico?' ['+data.diagnostico+']':''));throw e;}
      await tx('outbox','readwrite',o=>o.delete(row.seq),name);lastAck=new Date().toLocaleTimeString('es-CO');lastError='';reintentos.delete(name);
      if(HTC.GoogleAuth?.approved()&&scope()===name&&data.sesion&&typeof fusionarProgresoEnVivo==='function')fusionarProgresoEnVivo(data.sesion);
    }return true;}catch(e){try{if(!name)throw Error("Sin carril");const n=(reintentos.get(name)?.n||0)+1;reintentos.set(name,{n,hasta:Date.now()+Math.min(300000,10000*2**Math.min(n,5))});}catch(_){}fail(e);return false;}})().finally(()=>{running=null;actualizarIndicadorRed();});return running;
  }
  async function marcarCierreConfirmado(s,snapshot,huella){
    if(!/^[a-f0-9]{64}$/.test(huella||''))return false;
    const name=scope();
    if((await pendientes(name)).some(x=>norm(x.body.sucursal||x.body.registro?.sucursal)===norm(s)))return false;
    if(scope()!==name)return false;
    const d=await db(name);
    if(scope()!==name)return false;
    return new Promise((resolve,reject)=>{
      const t=d.transaction('sessions','readwrite'),o=t.objectStore('sessions'),r=o.get(norm(s));let marcado=false;
      r.onsuccess=()=>{const v=r.result;if(v&&JSON.stringify(v.sesion)===JSON.stringify(snapshot)){if(snapshot.auditoriaId92){o.put({...v,sucursal:'CIERRE:'+huella,cierreConfirmado92:huella});o.delete(norm(s));}else{o.put({...v,cierreConfirmado92:huella});}marcado=true;}};
      t.oncomplete=()=>resolve(marcado);t.onerror=t.onabort=()=>reject(t.error||Error('No se confirmó marca local'));
    });
  }
  async function eliminarSesionDescartada92(s,snapshot){
    const name=scope(), sede=norm(s), d=await db(name);
    if(scope()!==name||writes)return false;
    return new Promise((resolve,reject)=>{
      const t=d.transaction(['sessions','outbox'],'readwrite'), o=t.objectStore('sessions'), q=t.objectStore('outbox').getAll(), r=o.get(sede);let eliminado=false;
      q.onsuccess=r.onsuccess=()=>{
        if(q.readyState!=='done'||r.readyState!=='done')return;
        const v=r.result;
        if(scope()!==name||writes||!v||v.cierreConfirmado92||JSON.stringify(v.sesion)!==snapshot||q.result.some(x=>norm(x.body.sucursal||x.body.registro?.sucursal||x.body.sesion?.sucursal)===sede))return;
        o.delete(sede);eliminado=true;
      };
      t.oncomplete=()=>resolve(eliminado);t.onerror=t.onabort=()=>reject(t.error||Error('No se confirmó descarte local'));
    });
  }
  async function eliminarSesion(s){const name=scope();if((await pendientes(name)).some(x=>norm(x.body.sucursal||x.body.registro?.sucursal)===norm(s)))throw Error('Hay movimientos pendientes');return tx('sessions','readwrite',o=>o.delete(norm(s)),name);}
  window.addEventListener('online',procesarCola);window.addEventListener('offline',actualizarIndicadorRed);setInterval(procesarCola,10000);
  return {guardarSesion,listarSesionesLocales,recuperarSesion,encolarLectura,guardarCruces,procesarCola,actualizarIndicadorRed,encolar,pendientes,eliminarSesion,eliminarSesionDescartada92,marcarCierreConfirmado,id,fail};
})();
