/* V92: reglas puras de alcance. No escribe sesiones ni modifica Bogotá. */
(function(root){
  'use strict';
  const TIPOS = Object.freeze(['TOTAL','CICLICO','OBSOLESCENCIA']);
  function codigo(v){
    if(typeof v !== 'string' || !v.trim()) throw Error('PLU inválido: importar como texto');
    return v.trim().toUpperCase();
  }
  function prepararAlcance(tipo, maestro, seleccion){
    if(!TIPOS.includes(tipo)) throw Error('Tipo de inventario inválido');
    if(!Array.isArray(maestro)||!maestro.length) throw Error('Maestro vacío');
    const porCodigo = new Map();
    for(const fila of maestro){
      const c=codigo(fila.codigo);
      if(porCodigo.has(c)) throw Error('PLU duplicado en maestro: '+c);
      if(!Number.isSafeInteger(fila.cantSistema)||fila.cantSistema<0) throw Error('Cantidad inválida: '+c);
      porCodigo.set(c,{...fila,codigo:c});
    }
    if(tipo!=='CICLICO' && seleccion!=null) throw Error('Selección manual reservada al cíclico');
    let codigos=[...porCodigo.keys()];
    if(tipo==='CICLICO'){
      if(!Array.isArray(seleccion)||!seleccion.length) throw Error('Seleccione los PLU del ciclo');
      codigos=seleccion.map(codigo);
      if(new Set(codigos).size!==codigos.length) throw Error('PLU repetido en selección');
      if(codigos.some(c=>!porCodigo.has(c))) throw Error('PLU seleccionado fuera del maestro');
    }
    return {tipo,codigos:[...codigos],items:codigos.map(c=>({...porCodigo.get(c)}))};
  }
  function resumirAlcance(alcance,conteos){
    if(!Array.isArray(conteos)) throw Error('Conteos inválidos');
    const items=new Map(alcance.items.map(i=>[i.codigo,i]));
    const vistos=new Map();
    for(const fila of conteos){
      const c=codigo(fila.codigo);
      if(!items.has(c)||vistos.has(c)) throw Error('Conteo fuera de alcance o duplicado');
      if(!Number.isSafeInteger(fila.cantFisica)||fila.cantFisica<0) throw Error('Conteo inválido');
      vistos.set(c,fila.cantFisica);
    }
    // Ausencia de registro significa pendiente; nunca equivale automáticamente a cero.
    const resultados=alcance.items.map(i=>({codigo:i.codigo,cantSistema:i.cantSistema,cantFisica:vistos.has(i.codigo)?vistos.get(i.codigo):null,diferencia:vistos.has(i.codigo)?vistos.get(i.codigo)-i.cantSistema:null}));
    return {tipo:alcance.tipo,completo:resultados.every(i=>i.cantFisica!==null),resultados};
  }
  const api=Object.freeze({TIPOS,prepararAlcance,resumirAlcance});
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  else root.HTEInventarioAlcance92=api;
})(typeof globalThis!=='undefined'?globalThis:this);
