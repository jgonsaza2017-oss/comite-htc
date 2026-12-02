async function aplicarFotoCamaraPistoleo(numFoto, base64) {
  if (!itemPistoleoFotoActual || !base64) return;
  const itemObjetivo = itemPistoleoFotoActual;
  itemObjetivo.fotoSolicitadaPLU = true;
  marcarPluFotoPedida(itemObjetivo.codigo);

  if (numFoto === 1) {
    itemObjetivo.foto1 = base64;
    document.getElementById('pImg1').src = base64;
    irASlideFotoPistoleo(1);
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
        numFoto,
        base64Data: base64
      })
    })).json();
    if (res?.ok && res.fotoUrl) {
      const urlFinal = normalizarUrlFotoDrive(res.fotoUrl);
      if (numFoto === 1) itemObjetivo.foto1 = urlFinal;
      else itemObjetivo.foto2 = urlFinal;
      guardarSesionPistoleoLocal();
      actualizarKPIsPistoleo();
      enviarDisparoEnVivo({ tipo: 'FOTO_ITEM', codigo: itemObjetivo.codigo, foto1: itemObjetivo.foto1 || '', foto2: itemObjetivo.foto2 || '' });
      if (msgEl) msgEl.innerText = `✅ Foto ${numFoto} guardada en Drive.`;
    }
  } catch (e) {
    if (msgEl) msgEl.innerText = `⚠️ Sin red: Foto ${numFoto} guardada localmente.`;
  }
}