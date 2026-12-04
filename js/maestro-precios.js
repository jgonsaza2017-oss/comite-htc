/* Maestro comercial AUTH: no guarda credenciales ni inventarios. */
window.HTC=window.HTC||{};
HTC.Precios=(()=>{
  const norm=x=>String(x??'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  const plu=x=>String(x??'').trim().toUpperCase();
  const iva=x=>{const raw=String(x??'').trim();if(['0.19','0,19'].includes(raw))return 'IVA19';if(/[.,]/.test(raw))return 'PENDIENTE';const t=norm(x);if(['19','19PORCIENTO','CONIVA19','CONIVA','SI','GRAVADO','IVA19'].includes(t)||x===0.19)return 'IVA19';if(['0','SINIVA','NO','EXENTO','EXCLUIDO'].includes(t))return 'SINIVA';return 'PENDIENTE';};
  function parse(rows){
    if(!rows.length)throw Error('Archivo vacío');
    const headers=Object.keys(rows[0]);const find=keys=>headers.find(h=>keys.includes(norm(h)));
    const c=find(['PLU','CODIGO','CODIGOPRODUCTO','CODPRODUCTO']);const p=find(['PRECIOVENTA','PRECIODEVENTA','PVP','PRECIO','VALORVENTA']);const v=find(['IVA','TIENEIVA','TIPOIVA','CLASIFICACIONIVA','TARIFAIVA']);
    if(!c||!p)throw Error('Se requieren columnas PLU y Precio venta');
    const out=[],errors=[],seen=new Set();let pending=0;
    rows.forEach((r,i)=>{if(Object.values(r).every(x=>x===''||x==null))return;const code=plu(r[c]);const raw=r[p];const price=typeof raw==='number'?raw:/^\d+(?:[.,]\d{1,2})?$/.test(String(raw).trim())?Number(String(raw).trim().replace(',','.')):NaN;
      if(!/^[A-Z0-9][A-Z0-9_-]{0,39}$/.test(code)||!Number.isFinite(price)||price<=0||price>1e12||seen.has(code)){errors.push(`Fila ${i+2}: PLU, precio inválido o duplicado`);return;}
      seen.add(code);const tax=v?iva(r[v]):'PENDIENTE';if(tax==='PENDIENTE')pending++;out.push({plu:code,precio:price,iva:tax});});
    if(out.length>15000)errors.push('Máximo 15.000 PLU por versión');if(!out.length)errors.push('No hay precios válidos');return {rows:out,errors,pending};
  }
  let catalog=null, map=new Map();
  function accept(data){catalog=data.version||null;map=new Map((data.rows||[]).map(r=>[r.plu,r]));}
  async function call(body){const d=await (await HTC.GoogleAuth.request(body)).json();if(!d.ok)throw Error(d.error||'No se confirmó la operación');return d;}
  async function refresh(){const d=await call({accion:'precios_leer'});accept(d);return d;}
  const get=code=>map.get(plu(code));
  // A snapshot belongs to the audit, not to the live commercial display.
  function aplicarInventario(items){
    let matched=0;
    for(const i of items){
      const r=get(i.codigo), original=Number(i.precioVenta||0);
      i.precioLike=Number.isFinite(original)&&original>0?original:0;
      i.precioVenta=r?r.precio:i.precioLike;
      i.ivaMaestro=r?.iva||'PENDIENTE';
      i.versionPrecio=catalog?.id||'';
      i.fuentePrecio=r?'MAESTRO':i.precioLike>0?'LIKE':'PENDIENTE';
      if(r)matched++;
    }
    return {matched,total:items.length,version:catalog?.id||''};
  }
  const dateCO=(d=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d).filter(x=>['year','month','day'].includes(x.type)).reduce((a,x)=>(a[x.type]=x.value,a),{});
  function fecha(d){const p=dateCO(d);return `${p.year}-${p.month}-${p.day}`;}
  async function abrir(){if(!HTC.GoogleAuth.usuario()?.admin)return;const dlg=document.getElementById('dialogPrecios');dlg.showModal();const status=document.getElementById('estadoPrecios'),file=document.getElementById('archivoPrecios'),btn=document.getElementById('publicarPrecios');let staged=null;btn.disabled=true;file.value='';status.textContent='Consultando maestro…';
    try{const d=await refresh();status.textContent=d.version?`Vigente: ${d.version.fecha} | ${d.rows.length} PLU | ${d.version.id}`:'Sin tabla vigente';const h=await call({accion:'precios_historial'});document.getElementById('historialPrecios').textContent=h.versions.map(x=>`${x.fecha} · ${x.count} PLU · ${x.id}`).join('\n')||'Sin historial';}catch(e){status.textContent='No se pudo consultar: '+e.message;return;}
    file.onchange=async()=>{btn.disabled=true;staged=null;try{const f=file.files[0];if(!f)return;const wb=XLSX.read(await f.arrayBuffer(),{type:'array',raw:true});const result=parse(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:'',raw:true}));if(result.errors.length){status.textContent=result.errors.slice(0,15).join('\n')+'\nNo se publicará la tabla.';return;}const incoming=new Set(result.rows.map(r=>r.plu));const added=result.rows.filter(r=>!get(r.plu)).length;const changed=result.rows.filter(r=>get(r.plu)&&(get(r.plu).precio!==r.precio||get(r.plu).iva!==r.iva)).length;const removed=[...map.keys()].filter(k=>!incoming.has(k)).length;staged={rows:result.rows,base:catalog?.id||''};status.textContent=`${result.rows.length} PLU válidos | ${added} nuevos | ${changed} modificados | ${removed} ausentes en nueva tabla | ${result.pending} IVA por definir. La nueva tabla sustituye la vigente, sin borrar el historial.`;btn.disabled=false;}catch(e){status.textContent=e.message;}};
    btn.onclick=async()=>{if(!staged||!confirm('¿Publicar esta tabla completa como nueva versión vigente?'))return;btn.disabled=true;file.disabled=true;try{const d=await call({accion:'precios_publicar',...staged});await refresh();status.textContent=`Versión confirmada: ${d.version.id} (${d.version.count} PLU)`;staged=null;const h=await call({accion:'precios_historial'});document.getElementById('historialPrecios').textContent=h.versions.map(x=>`${x.fecha} · ${x.count} PLU · ${x.id}`).join('\n');if(typeof renderComite==='function')renderComite();}catch(e){status.textContent='No se confirmó la publicación: '+e.message+'; vuelve a abrir el módulo antes de reintentar.';}finally{file.disabled=false;}};
  }
  return {parse,refresh,get,fecha,abrir,aplicarInventario,clear:()=>accept({}),version:()=>catalog};
})();
