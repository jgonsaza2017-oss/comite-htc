/* Reporte local, sin red ni cambios en la sesión. OOXML sin dependencias. */
window.HTC = window.HTC || {};
HTC.ReporteAuditoria = (() => {
  const n = x => Number.isFinite(Number(x)) ? Number(x) : 0;
  const key = x => String(x ?? '').trim().replace(/\.0+$/, '').replace(/\s+/g,'').toUpperCase();
  const uniq = xs => [...new Set((xs || []).map(key).filter(Boolean))];
  const sum = (xs, f) => xs.reduce((a,x)=>a+f(x),0);
  const f = (formula,style=3) => ({formula,style});
  const val = (value,style=3) => ({value,style});
  const cost = (i,s) => n(i.costosPorSerial?.[s] ?? i.costoUnit);
  const price = i => n(i.precioVenta)>0 ? n(i.precioVenta) : null;
  const meta = i => [String(i.codigo??''),i.descripcion||'',i.familia||'',i.categoria||'',n(i.dias),n(i.cantTeorica),n(i.cantFisica)];
  const names=['Resumen ejecutivo','Faltantes obsolescencia','Fisico obsolescencia','Faltantes generales','Inventario fisico general','Sobrantes','Bajas','Cruces realizados','Conciliacion faltantes'];
  const missH=['PLU','Descripcion','Familia','Categoria','Dias','Teorico','Fisico','Faltante','Costo_Unitario','Costo_Faltante','Valor real','Serial_Faltante','Observacion','Tipo de cobro','Factor','Unidades detalle','Conciliacion','Pendiente (1/0)','IVA maestro','Version precio','Precio venta unitario','Estado conciliacion'];
  const physH=['PLU','Descripcion','Familia','Categoria','Dias','Teorico','Fisico','Unidades detalle','Costo_Unitario','Costo_Fisico','Precio_Venta_Unitario','Valor_Total_Venta','Serial_Encontrado','Estado','Observacion','Conciliacion','IVA maestro','Version precio','Fuente precio'];
  // La clasificación administrativa no modifica el conteo ni la valoración.
  function clasificarFaltantes(i){
    const cantidad=Math.max(0,n(i.cantTeorica)-n(i.cantFisica));
    const teo=uniq(i.serialesTeoricos), esc=new Set(uniq(i.serialesEscaneados));
    const pendientes=teo.filter(x=>!esc.has(x));
    const marca=i.conciliacion92||{};
    if(teo.length){
      const ambiguo=pendientes.length!==cantidad;
      const confirmados=new Set(uniq(Array.isArray(marca.serialesFinales)?marca.serialesFinales:[]));
      return {cantidad,finales:ambiguo?0:pendientes.filter(x=>confirmados.has(x)).length,
        estadoSerial:s=>!ambiguo&&pendientes.includes(key(s))&&confirmados.has(key(s))?'FALTANTE_FINAL':'PENDIENTE_CONCILIACION'};
    }
    // Para unidades indistinguibles, la confirmación se vincula al conteo exacto.
    const v=marca.cantidadFinal;
    const finales=marca.teorico===n(i.cantTeorica)&&marca.fisico===n(i.cantFisica)&&Number.isSafeInteger(v)&&v>=0&&v<=cantidad?v:0;
    return {cantidad,finales,estadoSerial:()=> 'PENDIENTE_CONCILIACION'};
  }
  const estadoCelda=x=>x==='FALTANTE_FINAL'?val('FALTANTE FINAL',9):val('PENDIENTE CONCILIACION',8);
  // 313: detalle filtrable, sin subtotales duplicados ni compensación entre PLU.
  // Un costo ausente, cero o inválido no acredita una valoración para cobro.
  function detalleConciliacion313(items){
    const costoValido=(i,serial)=>{
      const raw=i.costosPorSerial?.[serial] ?? i.costoUnit;
      const c=Number(raw);return Number.isFinite(c)&&c>0?c:null;
    };
    const rows=[];
    for(const i of items){
      const clas=clasificarFaltantes(i);if(!clas.cantidad)continue;
      const teo=uniq(i.serialesTeoricos),esc=new Set(uniq(i.serialesEscaneados));
      const pending=teo.filter(x=>!esc.has(x));
      const add=(estado,cantidad,serial,costo,nota='')=>{
        if(cantidad<=0)return;
        rows.push({i,estado,cantidad,serial,costo,total:costo===null?null:Math.round(cantidad*costo*100)/100,nota});
      };
      if(teo.length&&pending.length!==clas.cantidad){
        const costs=pending.map(x=>costoValido(i,x));
        const costo=costs.length&&costs.every(c=>c!==null&&c===costs[0])?costs[0]:null;
        add('PENDIENTE_CONCILIACION',clas.cantidad,'SIN SERIAL CONFIRMADO',costo,'Identidad sin confirmar; consultar seriales candidatos en Faltantes generales.');
      }else if(teo.length){
        for(const serial of pending)add(clas.estadoSerial(serial),1,serial,costoValido(i,serial));
      }else{
        const costo=costoValido(i,'');
        add('PENDIENTE_CONCILIACION',clas.cantidad-clas.finales,'SIN SERIAL',costo);
        add('FALTANTE_FINAL',clas.finales,'SIN SERIAL',costo);
      }
    }
    return rows;
  }
  function resumenConciliacion313(rows,estado){
    const grupo=rows.filter(x=>x.estado===estado);
    return {unidades:sum(grupo,x=>x.cantidad),costo:Math.round(sum(grupo,x=>x.total??0)*100)/100,sinCosto:sum(grupo,x=>x.total===null?x.cantidad:0)};
  }

  const q = name => "'"+name.replace(/'/g,"''")+"'!";
  function build(s,dias){
    if(!s || !Array.isArray(s.items) || !Number.isFinite(dias)||dias<0) throw Error('Sesion o antiguedad invalida');
    const items=s.items, obs=items.filter(i=>n(i.dias)>=dias), missing=i=>Math.max(0,n(i.cantTeorica)-n(i.cantFisica));
    const sheets=names.map(name=>({name,rows:[],validation:[]}));
    const title=[`HTE AUDITPRO | ${s.sucursal||''} | ${s.razonSocial||''}`,`Auditor: ${s.auditor||''} | Exportado: ${new Date().toLocaleDateString('es-CO',{timeZone:'America/Bogota'})} | Obsolescencia >= ${dias} dias`];
    function init(sh,h){sh.rows=[[val(title[0],1)],[val(title[1],2)],h.map(x=>val(x,1))];sh.width=h.map((x,j)=>j===1?43:/Observacion|Conciliacion|motivo/i.test(x)?42:/Serial/i.test(x)?24:Math.max(13,Math.min(25,x.length+3)));sh.header=3;}
    const canonical=new Map();
    function falt(sh,list,isObs){init(sh,missH);const subt=[];
      for(const i of list.filter(i=>missing(i)>0)){
        const count=missing(i), teo=uniq(i.serialesTeoricos), esc=new Set(uniq(i.serialesEscaneados)), pending=teo.filter(x=>!esc.has(x));
        const ambiguous=teo.length>0&&pending.length!==count;
        const candidateCosts=pending.map(x=>cost(i,x));
        const sameCost=candidateCosts.length===0||candidateCosts.every(x=>x===candidateCosts[0]);
        const start=sh.rows.length+1;
        const clas=clasificarFaltantes(i);
        const detail=ambiguous?pending.map(x=>({s:x,c:cost(i,x),qty:null})):pending.length?pending.map(x=>({s:x,c:cost(i,x),qty:1})):[{s:'SIN SERIAL',c:cost(i,''),qty:count-clas.finales,estado:'PENDIENTE_CONCILIACION'},{s:'SIN SERIAL',c:cost(i,''),qty:clas.finales,estado:'FALTANTE_FINAL'}].filter(x=>x.qty>0);
        if(!detail.length) detail.push({s:'SIN SERIAL IDENTIFICADO',c:cost(i,''),qty:null});
        detail.forEach((x,j)=>sh.rows.push([...(j===0?meta(i):Array(7).fill(null)),j===0?count:null,val(x.c),x.qty==null?null:f(`I${sh.rows.length+1}*P${sh.rows.length+1}`),null,x.s,i.observacion||'',null,null,x.qty,ambiguous?'Serial candidato: no confirmado por conteo/cruce':'',null,i.ivaMaestro||'PENDIENTE',i.versionPrecio||'',price(i)==null?null:val(price(i)),estadoCelda(x.estado||clas.estadoSerial(x.s))]));
        const end=sh.rows.length, r=end+1, k=key(i.codigo), link=!isObs&&canonical.has(k)?canonical.get(k):null;
        let total=ambiguous?(sameCost?f(`H${start}*I${start}`,4):null):f(`SUM(J${start}:J${end})`,4);
        const selector=link?f(`${q(names[1])}N${link}`,2):val('Por definir',5);
        const factor=f(`IF(N${r}="Con IVA 19%",1.19,IF(N${r}="Sin IVA factor 1.6",1.6,IF(N${r}="Solo costo",1,"")))`,6);
        sh.rows.push([val(`TOTAL ${i.codigo}`,4),null,null,null,null,null,null,null,null,total,f(`IF(OR(O${r}="",J${r}="",Q${r}<>""),"",ROUND(J${r}*O${r},2))`,4),null,null,selector,factor,null,ambiguous?(sameCost?'Conciliar seriales; costo provisional':'Conciliar seriales y costos; sin valor de cobro'):'',f(`IF(OR(N${r}="Por definir",O${r}="",J${r}="",Q${r}<>""),1,0)`,0)]);
        if(!link)sh.validation.push(`N${r}`);if(isObs)canonical.set(k,r);subt.push(r);
      }
      const r=sh.rows.length+1;const add=col=>subt.length?`SUMIF(A4:A${r-1},"TOTAL *",${col}4:${col}${r-1})`:'0';
      sh.rows.push([val('TOTAL GENERAL',4),null,null,null,null,null,null,val(sum(list,missing),5),null,f(add('J'),4),f(add('K'),4),null,val('Total de valores calculados; revisar pendientes',4),null,null,null,null,f(add('R'),0)]);
      sh.total=r;
    }
    function physical(sh,list,bajas=false){init(sh,physH);const subt=[];
      for(const i of list){const fis=n(i.cantFisica), bset=new Set(uniq(i.serialesBaja)); const count=bajas?(bset.size|| (String(i.estado).toUpperCase()==='BAJA'?fis:0)):fis;if(count<=0)continue;
        const serials=bajas?[...bset]:uniq(i.serialesEscaneados);const extra=serials.length>count;const rows=serials.map(x=>({s:x,c:cost(i,x),qty:extra?null:1,state:bset.has(x)||bajas?'Baja':String(i.estado||'').toUpperCase()==='BAJA'&&bset.size?'Bueno / funcional':i.estado||'Bueno / funcional'}));
        if(serials.length<count)rows.push({s:'SIN SERIAL CONFIRMADO',c:cost(i,''),qty:count-serials.length,state:bajas?'Baja':i.estado||''});
        const start=sh.rows.length+1;rows.forEach((x,j)=>{const r=sh.rows.length+1;sh.rows.push([...(j===0?meta(i):Array(7).fill(null)),x.qty,val(x.c),x.qty==null?null:f(`H${r}*I${r}`),price(i)==null?null:val(price(i)),x.qty==null||price(i)==null?null:f(`H${r}*K${r}`),x.s,x.state,i.observacion||'',extra?'Seriales superan cantidad fisica':x.s==='SIN SERIAL CONFIRMADO'&&uniq(i.serialesTeoricos).length?'Cantidad sin serial confirmado (posible cruce)':'',i.ivaMaestro||'PENDIENTE',i.versionPrecio||'',i.fuentePrecio||'HISTORICO']);});
        const end=sh.rows.length,r=end+1;sh.rows.push([val(`TOTAL ${i.codigo}`,4),null,null,null,null,null,null,val(count,5),null,extra?null:f(`SUM(J${start}:J${end})`,4),null,price(i)==null||extra?null:f(`SUM(L${start}:L${end})`,4),null,null,null,extra?'Costo pendiente de conciliacion':'']);subt.push(r);
      }
      const add=c=>subt.length?`SUMIF(A4:A${sh.rows.length},"TOTAL *",${c}4:${c}${sh.rows.length})`:'0';sh.rows.push([val('TOTAL GENERAL',4),null,null,null,null,null,null,f(add('H'),5),null,f(add('J'),4),null,f(add('L'),4)]);sh.total=sh.rows.length;
    }
    falt(sheets[1],obs,true);physical(sheets[2],obs);falt(sheets[3],items,false);physical(sheets[4],items);physical(sheets[6],items,true);
    init(sheets[5],['PLU','Descripcion','Serial','Cantidad','Costo unitario','Costo total','Observacion']);
    for(const x of s.sobrantes||[]) {const r=sheets[5].rows.length+1;sheets[5].rows.push([String(x.codigo||''),x.descripcion||'',String(x.serial||''),n(x.sobrante),val(n(x.costoUnit)),f(`D${r}*E${r}`),x.observacion||'']);}
    init(sheets[7],['PLU faltante','Descripcion faltante','PLU sobrante','Descripcion sobrante','Serial sobrante','Cantidad','Diferencial costo','Motivo']);
    for(const x of s.cruces||[])sheets[7].rows.push([String(x.pluFaltante||''),x.descFaltante||'',String(x.pluSobrante||''),x.descSobrante||'',String(x.serialSobrante||''),n(x.cantidad),val(n(x.diferencialCosto)),x.motivo||'']);
    const sh=sheets[0];init(sh,['Indicador','General','Obsolescencia']);sh.width=[58,25,25];
    const ref=(idx,col)=>f(`${q(names[idx])}${col}${sheets[idx].total}`,3);
    const pending=(idx)=>f(`${q(names[idx])}R${sheets[idx].total}`,0);
    sh.rows.push(['Unidades teoricas',sum(items,i=>n(i.cantTeorica)),sum(obs,i=>n(i.cantTeorica))],['Unidades fisicas',sum(items,i=>n(i.cantFisica)),sum(obs,i=>n(i.cantFisica))],['Unidades faltantes',sum(items,missing),sum(obs,missing)],['Costo faltantes calculado',ref(3,'J'),ref(1,'J')],['Valor real calculado (parcial)',ref(3,'K'),ref(1,'K')],['PLU pendientes de valoracion o conciliacion',pending(3),pending(1)],['Costo fisico calculado',ref(4,'J'),ref(2,'J')],['Valor venta fisica calculado',ref(4,'L'),ref(2,'L')],['Registros sobrantes',(s.sobrantes||[]).length,'No clasificados por dias'],['Cruces registrados',(s.cruces||[]).length,'Ver detalle'],['Instrucciones','Editar tipo de cobro en subtotales de Faltantes obsolescencia y en Faltantes generales para los demas PLU. Los PLU comunes se vinculan automaticamente.'],['Aviso','Los importes parciales no son cobro definitivo. Revisar seriales candidatos, precios ausentes y reglas IVA antes de cobrar.'],['Alcance','Fisico incluye bajas. Sobrantes separados. Los dos alcances se superponen: no sumar ambos.']);
    const detalle=detalleConciliacion313(items),detalleObs=detalle.filter(x=>n(x.i.dias)>=dias);
    const gestion=sheets[8];
    init(gestion,['PLU','Descripcion','Familia','Categoria','Dias','Estado conciliacion','Unidades faltantes','Serial','Costo unitario','Costo faltante','Valoracion','Observacion']);
    gestion.width=[16,43,22,22,13,32,20,28,20,20,24,55];
    for(const x of detalle)gestion.rows.push([String(x.i.codigo??''),x.i.descripcion||'',x.i.familia||'',x.i.categoria||'',n(x.i.dias),estadoCelda(x.estado),x.cantidad,x.serial,x.costo===null?null:val(x.costo),x.total===null?null:val(x.total),x.total===null?'COSTO POR VERIFICAR':'COSTO INFORMADO',[x.i.observacion||'',x.nota].filter(Boolean).join(' | ')]);
    // Estos totales son cantidades y costos de inventario, no órdenes de cobro.
    for(const [estado,label] of [['PENDIENTE_CONCILIACION','Pendientes de conciliacion'],['FALTANTE_FINAL','Faltantes definitivos']]){
      const a=resumenConciliacion313(detalle,estado),b=resumenConciliacion313(detalleObs,estado);
      sh.rows.push([label+' - unidades',a.unidades,b.unidades],[label+' - costo conocido',val(a.costo),val(b.costo)],[label+' - unidades sin costo verificado',a.sinCosto,b.sinCosto]);
    }
    sh.rows.push(['Gestion posterior','Filtrar la hoja Conciliacion faltantes por estado. Costos conocidos no equivalen al cobro autorizado.']);
    return sheets;
  }
  const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const col=i=>{let s='';for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;};
  const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  function sheetXML(sh){const width=sh.width.length,last=sh.rows.length;const rows=sh.rows.map((row,i)=>`<row r="${i+1}"${sh.name===names[0]&&(i>=13&&i<=15||i===22)?' ht="72" customHeight="1"':''}>${row.map((raw,j)=>{if(raw==null)return '';const obj=typeof raw==='object'?raw:{value:raw,style:sh.name===names[0]&&(i>=13&&i<=15||i===22)?7:0};const a=`r="${col(j)}${i+1}" s="${obj.style||0}"`;return obj.formula!=null?`<c ${a}><f>${xml(obj.formula)}</f></c>`:typeof obj.value==='number'?`<c ${a}><v>${obj.value}</v></c>`:`<c ${a} t="inlineStr"><is><t xml:space="preserve">${xml(obj.value)}</t></is></c>`;}).join('')}</row>`).join('');
    const dvs=sh.validation.length?`<dataValidations count="1"><dataValidation type="list" allowBlank="0" showErrorMessage="1" errorStyle="stop" sqref="${sh.validation.join(' ')}"><formula1>"Por definir,Con IVA 19%,Sin IVA factor 1.6,Solo costo"</formula1></dataValidation></dataValidations>`:'';
    return decl+`<worksheet xmlns="${ns}"><dimension ref="A1:${col(width-1)}${last}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${sh.width.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData>${[names[5],names[7],names[8]].includes(sh.name)?`<autoFilter ref="A3:${col(width-1)}${Math.max(3,last)}"/>`:""}<mergeCells count="2"><mergeCell ref="A1:${col(width-1)}1"/><mergeCell ref="A2:${col(width-1)}2"/></mergeCells>${dvs}</worksheet>`;
  }
  const styles=decl+`<styleSheet xmlns="${ns}"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot; #,##0.00;[Red](&quot;$&quot; #,##0.00)"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FF334155"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF4338CA"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE0E7FF"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFD9B3"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFC7CE"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10">${[[0,0,0],[0,1,2],[0,2,0],[164,0,0],[164,2,3],[0,2,3],[2,0,0]].map(([num,font,fill])=>`<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>`).join('')}<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="0" fontId="2" fillId="4" borderId="0" xfId="0" applyFill="1"/><xf numFmtId="0" fontId="2" fillId="5" borderId="0" xfId="0" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  // ZIP STORE, CRC32; no external library and no network required.
  function zip(files){const enc=new TextEncoder(),chunks=[],central=[];let offset=0;const table=Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i&1)?0xedb88320^(i>>>1):i>>>1;return i>>>0;});const crc=b=>{let c=0xffffffff;for(const x of b)c=table[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;};const hdr=(len,fields)=>{const b=new Uint8Array(len),v=new DataView(b.buffer);for(const [p,x,size] of fields)size===2?v.setUint16(p,x,true):v.setUint32(p,x,true);return b;};for(const [name,str] of Object.entries(files)){const a=enc.encode(name),b=enc.encode(str),c=crc(b);const h=hdr(30,[[0,0x04034b50],[4,20,2],[14,c],[18,b.length],[22,b.length],[26,a.length,2]]);chunks.push(h,a,b);central.push(hdr(46,[[0,0x02014b50],[4,20,2],[6,20,2],[16,c],[20,b.length],[24,b.length],[28,a.length,2],[42,offset]]),a);offset+=h.length+a.length+b.length;}const size=sum(central,x=>x.length),count=Object.keys(files).length;chunks.push(...central,hdr(22,[[0,0x06054b50],[8,count,2],[10,count,2],[12,size],[16,offset]]));const out=new Uint8Array(sum(chunks,x=>x.length));let p=0;for(const b of chunks){out.set(b,p);p+=b.length;}return out;}
  function bytes(s,dias){const sheets=build(s,dias),rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships',pkg='http://schemas.openxmlformats.org/package/2006/relationships';const files={};files['[Content_Types].xml']=decl+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`;files['_rels/.rels']=decl+`<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`;files['xl/workbook.xml']=decl+`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${sheets.map((sh,i)=>`<sheet name="${xml(sh.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>`;files['xl/_rels/workbook.xml.rels']=decl+`<Relationships xmlns="${pkg}">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${rel}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`;files['xl/styles.xml']=styles;sheets.forEach((sh,i)=>files[`xl/worksheets/sheet${i+1}.xml`]=sheetXML(sh));return zip(files);}
  function descargar(s,dias){const b=bytes(s,dias),u=URL.createObjectURL(new Blob([b],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),a=document.createElement('a');a.href=u;a.download=`REPORTE_AUDITORIA_${String(s.sucursal||'SEDE').replace(/[^a-z0-9]+/gi,'_')}_${(HTC.Precios?.fecha()||new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()))}.xlsx`;a.click();setTimeout(()=>URL.revokeObjectURL(u),10000);}
  return {build,bytes,descargar,clasificarFaltantes};
})();
