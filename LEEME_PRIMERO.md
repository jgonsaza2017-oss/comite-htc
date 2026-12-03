# HTE AuditPro V92 — candidato de pruebas

Esta entrega es una primera intervención técnica sobre el ZIP V91 recibido. No es una versión certificada para producción. No se modificó el proyecto V91, Google Sheets, Drive ni el despliegue publicado.

## Instalación de prueba (no reemplazar producción todavía)
1. Descomprime en una carpeta distinta de V91. Conserva el ZIP original. Haz copia de seguridad de la hoja real y de su Apps Script; evita trabajar sobre una auditoría activa. Para las pruebas usa una copia con datos ficticios y sin fotografías confidenciales. 
2. En la hoja de prueba, Extensiones > Apps Script. Pega `backend/Codigo.gs` en el archivo correspondiente de esa copia. No borres otros archivos del proyecto. No ejecutes la función de recuperación de fotos huérfanas: conserva una referencia a una carpeta antigua de Drive. Configura una carpeta exclusiva de prueba para las fotos si se usan.
3. Crea una implementación de prueba como aplicación web con acceso restringido al entorno autorizado; las credenciales y permisos finales deben definirse con la organización. Copia la URL /exec. En `js/core.js` sustituye únicamente `REEMPLAZAR_CON_URL_DE_PRUEBAS_APPS_SCRIPT` por esa URL. El valor se dejó deliberadamente vacío de una URL real para evitar operaciones accidentales sobre producción.
4. Sirve la carpeta por HTTP/HTTPS (por ejemplo, en PowerShell, si tienes Python: `python -m http.server 8080`; visita http://localhost:8080). No abras index.html directamente con file://. Las librerías externas requieren conexión inicial. No publiques ni subas los archivos de backend a un repositorio público.
5. Comprueba GET del nuevo backend: `version: 92`. No mezcles clientes V91 con el backend V92. Prueba con las dos cuentas/perfiles, lector real y dos dispositivos. Los perfiles actuales son selección de rol, no autenticación real.
6. Antes de cualquier despliegue, revisa la lista de pruebas y los pendientes. No migrar producción si no se han resuelto los bloqueantes.

## Cambios realizados
- Versión de recursos 92, tres archivos auxiliares antes vacíos: persistencia IndexedDB, cola de acciones con identificadores y reporte imprimible de comité; `operacion-pistoleo.js` es un adaptador mínimo porque el escaneo está en el módulo existente.
- Consultas de sesión por sede; el backend conserva una fila por sede y evita truncamiento silencioso en los nuevos guardados. Las 12 columnas de sesión se identifican correctamente. La fila 2 antigua se conserva como primera sesión. No sobrescribe una sesión existente al reimportar una base en el mismo carril.
- Reintentos de movimientos de pistoleo deduplicados dentro de la sesión del carril; bitácora y cruces con ID_Evento (columna K). El nuevo backend rechaza los eventos sin ID. Los errores de cola se muestran y las acciones no confirmadas permanecen pendientes. 
- Correcciones iniciales de seriales, reversión, cruces, selección de sede en Excel, recuperación sin imponer Johan, y orden de comité filtrada por aprobación. La orden utiliza la impresión del navegador (Guardar como PDF).
- Menú y las 35 sedes originales conservados. Módulo regional no desarrollado.

## Bloqueantes / límites
- No se ha probado la interfaz completa en un navegador ni con dispositivos reales, IndexedDB real, Apps Script o Google Drive. Los ensayos incluidos son simulaciones de backend y comprobación de sintaxis.
- Falta autenticación de servidor y autorización por sede; la configuración actual permite seleccionar perfiles. El acceso público y los enlaces de Drive compartidos de la versión original NO se han resuelto. No publicar datos reales con acceso abierto.
- Falta identificador histórico de auditoría independiente, cierre idempotente y migración de las decisiones históricas. Una auditoría posterior de la misma sede aún puede reutilizar la sesión, y los cierres siguen usando el esquema histórico por tienda/PLU; no repetir cierres si la respuesta se pierde. No realizar nuevas auditorías en la misma sede hasta definir el reinicio central y la migración.
- La consolidación de los carriles del frontend conserva gran parte del algoritmo anterior; aún deben verificarse conteos parciales, seriales, bajas, cruces, reversiones y cambios de perfil/sede, incluyendo dos dispositivos offline. La decisión de consolidar el teórico no serializado por máximo asume bases completas o solapadas, como el frontend original; si se dividen cantidades del mismo PLU hay que definir otra regla. La cola local es ordenada, pero snapshot/acción/bitácora no forman una única transacción; no garantiza recuperación ante todo tipo de interrupción. Los cruces conservan registros independientes y requieren validación integral.
- El límite de 225000 caracteres por carril sigue existiendo; ahora se rechaza un guardado demasiado grande en vez de truncarlo. No hay garantía de almacenamiento indefinido del navegador.
- El cierre consulta la cola y sesión remota, pero no acredita que todas las fotos, carriles y resultados se hayan conciliado; las fotos no se reintentan todas automáticamente. PDF y Excel necesitan verificación visual y de totales. Panel y diseño original se mantienen sin rediseño integral.
- El módulo regional y la PWA quedan fuera del alcance. No se ha desarrollado una solución de seguridad completa ni se ha realizado una validación de producción.

## Pruebas incluidas
Ejecutar `node tests/backend.test.cjs` desde la carpeta raíz. Comprueba con simulación de Sheets: sedes independientes, reenvío idéntico, dos carriles con teórico compartido, reversión, rechazo de sede inexistente y límite de longitud. Todas pasaron en el entorno de desarrollo. Sintaxis comprobada con `node --check` para los JS y el código GS.

## Pruebas de aceptación antes de publicar
- [ ] Nueva base de una sede y segunda sede en paralelo; ambos carriles y cambio de perfil.
- [ ] Desconectar red, escanear, cerrar navegador, recuperar, reconectar y comprobar registros exactos.
- [ ] Reenviar evento, serial duplicado, reversión, cruce con cantidades y dos dispositivos.
- [ ] Foto fallida, recuperación, acceso restringido a evidencias.
- [ ] Votaciones 4/4, orden PDF solo aprobados, comparar Excel con conteo real.
- [ ] Cierre sin duplicados y auditorías históricas; autenticar y autorizar usuarios.
