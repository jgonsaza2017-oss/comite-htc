window.HTC=window.HTC||{};
HTC.Reportes=(()=>{
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=v=>Number(v||0).toLocaleString('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0});
 function generarOrdenPDFComite(sede,empresa,items){
  const aprobados=items.filter(x=>/^APROBADO(?: DEFINITIVO)?\s*:/i.test(x.decisionComite||''));if(!aprobados.length)return alert('No hay decisiones aprobadas 2/2.');
  const w=window.open('','_blank');if(!w)return alert('Permite ventanas emergentes para imprimir.');
  const foto=u=>/^https:\/\//i.test(u||'')||/^data:image\/(jpeg|png|webp);base64,/i.test(u||'')?`<img src="${esc(u)}" alt="Evidencia">`:'<div class="sin">Sin evidencia disponible</div>';
  w.document.write(`<!doctype html><html lang="es"><meta charset="utf-8"><title>Orden Comité - ${esc(sede)}</title><style>body{font:14px Arial;color:#182235;margin:24px}header{border-bottom:3px solid #6854c9;padding-bottom:12px}h1{margin:0;font-size:24px}article{display:grid;grid-template-columns:35% 1fr;gap:18px;border:1px solid #bbc2d0;border-radius:8px;padding:15px;margin:15px 0;break-inside:avoid}img{width:100%;max-height:240px;object-fit:contain}.sin{padding:30px;background:#eee}p{margin:6px 0}.firma{margin-top:28px;border-top:1px solid #444;padding-top:8px}button{padding:10px}@media print{button{display:none}body{margin:0}}@page{size:A4;margin:14mm}</style><header><h1>HTE AuditPro · Orden de comité</h1><p>${esc(empresa)} | ${esc(sede)} | ${esc(new Date().toLocaleString('es-CO'))}</p><p>Decisiones aprobadas · ${aprobados.length} referencias</p></header><button id="print">Imprimir / Guardar PDF</button>${aprobados.map(x=>`<article><div>${foto(x.foto1)}</div><div><h2>${esc(x.codigo)} · ${esc(x.descripcion)}</h2><p>Cantidad: ${esc(x.cantidad)} | Días: ${esc(x.dias)}</p><p>Costo total: ${esc(money(x.costoTotal))} | PVP unitario: ${esc(money(x.precioVenta))}</p><p>${esc(x.observacion)}</p><p><strong>${esc(x.decisionComite)}</strong></p><p>${esc(x.votantes)}</p><div class="firma">Firma administrador PDV / Fecha de cumplimiento</div></div></article>`).join('')}</html>`);w.document.close();w.document.getElementById('print').onclick=()=>w.print();
 }
 return {generarOrdenPDFComite};
})();
