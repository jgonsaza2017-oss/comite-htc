(function(root){
  'use strict';
  function leerMaestro(texto){
    const lineas=texto.trim().split(/\r?\n/).filter(l=>l.trim());
    if(!lineas.length || lineas.shift().replace(/^\uFEFF/,'').trim().toLowerCase()!=='codigo,cantsistema') throw Error('Encabezado requerido: codigo,cantSistema');
    return lineas.map((l)=>{
      const p=l.split(',').map(v=>v.trim());
      if(p.length!==2 || !p[0] || !/^\d+$/.test(p[1]) || !Number.isSafeInteger(Number(p[1]))) throw Error('Fila inválida: '+l);
      return {codigo:p[0],cantSistema:Number(p[1])};
    });
  }
  function leerCantidad(v){
    if(v==='')return null;
    if(!/^\d+$/.test(v)||!Number.isSafeInteger(Number(v)))throw Error('Cantidad física inválida');
    return Number(v);
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={leerMaestro,leerCantidad};return;}
  let carga;
  let contexto=null;
  function cargarReglas(){
    if(root.HTEInventarioAlcance92)return Promise.resolve(root.HTEInventarioAlcance92);
    if(!carga)carga=new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.src='pestanas/regional/inventario-alcance.js';
      s.onload=()=>root.HTEInventarioAlcance92?resolve(root.HTEInventarioAlcance92):reject(Error('Reglas no disponibles'));
      s.onerror=()=>reject(Error('No se pudieron cargar las reglas'));document.head.appendChild(s);
    }).catch(e=>{carga=null;throw e;});
    return carga;
  }
  function perfil(){return root.HTC?.Auth?.getUsuarioActual();}
  function clave(){const p=perfil();const u=root.HTC?.GoogleAuth?.usuario();return p?.tipo==='REGIONAL'&&p.tiendaRegional&&u?JSON.stringify([p.tiendaRegional,p.carril,p.ingresoEn,u.email||u.sub||u.nombre]):null;}
  root.inicializarModuloRegional=function(){
    const $=id=>document.getElementById('reg92-'+id);
    const form=$('form');if(!form)return;
    const actual=clave();
    if(contexto?.clave===actual && actual)return;
    contexto=null;form.reset();$('tabla').replaceChildren();$('seleccion').disabled=true;
    $('sede').textContent=actual?perfil().tiendaRegional:'Sin autorización';
    $('estado').textContent=actual?'Prepare un maestro para comenzar.':'Perfil regional requerido.';
    for(const el of form.elements)el.disabled=!actual || el===$('seleccion');
    if(!actual)return;
    const vigente=()=>clave()===actual;
    contexto={clave:actual};
    $('tipo').onchange=()=>{$('seleccion').disabled=$('tipo').value!=='CICLICO';};
    form.onsubmit=async e=>{
      e.preventDefault();if(!vigente())return;
      if($('tabla').childElementCount&&!root.confirm('¿Descartar el conteo temporal actual y preparar otro?'))return;
      const boton=form.querySelector('button');boton.disabled=true;
      try{
        const api=await cargarReglas();if(!vigente())return;
        const tipo=$('tipo').value;
        const alcance=api.prepararAlcance(tipo,leerMaestro($('maestro').value),tipo==='CICLICO'?$('seleccion').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean):null);
        const conteos=new Map();const tabla=$('tabla');tabla.replaceChildren();
        const resumen=()=>{const r=api.resumirAlcance(alcance,[...conteos].map(([codigo,cantFisica])=>({codigo,cantFisica})));$('estado').textContent=`${conteos.size}/${r.resultados.length} PLU contados · ${r.completo?'Conteo completo':'Pendiente'} · Sin guardar`;};
        for(const item of alcance.items){
          const tr=document.createElement('tr');
          for(const v of [item.codigo,item.cantSistema]){const td=document.createElement('td');td.textContent=v;tr.append(td);}
          const td=document.createElement('td'),input=document.createElement('input'),dif=document.createElement('td');
          input.type='text';input.inputMode='numeric';input.className='form-control form-control-sm';input.setAttribute('aria-label','Cantidad física '+item.codigo);dif.textContent='—';
          input.oninput=()=>{if(!vigente()){input.disabled=true;return;}try{const n=leerCantidad(input.value);if(n===null)conteos.delete(item.codigo);else conteos.set(item.codigo,n);dif.textContent=n===null?'—':String(n-item.cantSistema);input.setCustomValidity('');resumen();}catch(err){conteos.delete(item.codigo);dif.textContent='—';input.setCustomValidity(err.message);resumen();}};
          td.append(input);tr.append(td,dif);tabla.append(tr);
        }resumen();
      }catch(err){if(vigente())$('estado').textContent=err.message;}finally{if(vigente())boton.disabled=false;}
    };
  };
})(typeof globalThis!=='undefined'?globalThis:this);
