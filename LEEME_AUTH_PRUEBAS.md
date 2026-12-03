# HTE AuditPro V92 AUTH — prueba de integración, NO PRODUCCIÓN

Base: commit 10b9abc del ZIP del usuario. Mantener main y backend V91 intactos. Mantener privada la implementación V92 anterior que contiene una copia de datos empresariales. No utilizarla con este paquete.

## 1. Preparación segura de la base
- Crear una hoja de cálculo NUEVA y vacía llamada exactamente `HTE_AUTH_DATOS_FICTICIOS`. No copiar ni importar inventarios reales, seriales, fotos, precios, votos ni enlaces privados.
- Abrir Extensiones > Apps Script desde esa hoja nueva. Pegar `backend/Codigo.gs` de este paquete en Código.gs. Guardar. No ejecutar ninguna función antigua ni usar otro proyecto.
- En Configuración del proyecto (engranaje), Propiedades de la secuencia de comandos, agregar `HTE_TEST_SPREADSHEET_ID` con el ID de esa hoja nueva (entre `/d/` y `/edit` de su URL). Esta comprobación, junto con el nombre exacto, impide que el código atienda en la base anterior si no fue configurado expresamente.
- Crear nueva implementación Aplicación web; ejecutar como propietario. Para la prueba de CORS desde Live Server únicamente en esta base ficticia, seleccionar acceso Cualquier usuario (incluido anónimo). El endpoint rechaza las solicitudes sin ID token y el GET no devuelve datos. No habilitar este acceso en ningún proyecto con datos reales. Autorizar los permisos solicitados de forma consciente; no se necesita secreto OAuth.
- Copiar la URL /exec de esa nueva implementación. Si la configuración de acceso no está disponible, detener la prueba. No desactivar CORS en el navegador.

## 2. Instalar frontend
- En Git Bash verificar `git branch --show-current` = desarrollo-v92 y `git status` limpio. Respaldo anterior: commit 10b9abc.
- Extraer el ZIP en D:\AUDITPRO_AUTH_PRUEBAS. Copiar contenido de la carpeta HTE_AuditPro_V92_AUTH_PRUEBAS al repositorio únicamente en desarrollo-v92. El ZIP no contiene .git.
- En js/core.js sustituir únicamente `CONFIGURAR_URL_AUTH_FICTICIOS` por la nueva URL /exec. No utilizar el endpoint de producción ni el de la copia de datos reales.
- Abrir index.html con Live Server en 127.0.0.1:5500 y recargar. Los orígenes locales ya autorizados son los que usa este cliente OAuth. El botón usa el ID público, no el secreto.
- Antes de iniciar sesión no debe aparecer ningún módulo. Seleccionar la cuenta de prueba registrada. Si la comunicación es exitosa, se crea USUARIOS_AUTH y la cuenta inicial de administración (Johan) queda con AUDITOR_1. Confirmar que el correo y rol coinciden. No registrar una auditoría hasta confirmar que se usa la base ficticia.

## 3. Registro y aprobación
- Al ingresar una cuenta Google nueva el servidor registra su identificador estable `Google_Sub` y el correo en USUARIOS_AUTH, estado PENDIENTE. No obtiene ningún dato de inventario hasta aprobarla.
- El administrador revisa la identidad y asigna manualmente el rol en la hoja privada, columna Rol: AUDITOR_1, AUDITOR_2, OSMEL, ANGELICA, ORLANDO o ANDRES. En Estado escribir APROBADO. Un rol aprobado por una sola cuenta. Para revocar cambiar Estado a BLOQUEADO. Cerrar sesión y volver a entrar tras aprobar.
- En OAuth modo prueba pueden existir restricciones de acceso según alcance y cuenta; para probar otras cuentas comprobar configuración de Google y, si corresponde, agregarlas como usuarios de prueba. No publicar la app OAuth ni agregar permisos adicionales de Drive/Gmail para el inicio de sesión.
- La aprobación manual se hace en Sheets, no se ha desarrollado un panel de administración. Para cuentas no Gmail ni Workspace, verificar identidad por canal independiente antes de aprobar.

## 4. Pruebas
- Abrir /exec directamente: debe responder JSON ok:false/auth:required y NO inventario.
- Sin sesión no debe cargar datos ni abrir módulos.
- Inicio Google: debe indicar correo y rol confirmado por servidor. Una cuenta sin aprobación queda pendiente.
- Validar en dos perfiles de navegador separados que cada auditor y comité solo ve su módulo; comprobar con datos ficticios las operaciones permitidas. Revisar consola y Network sin copiar ID tokens.
- El ID token se mantiene en memoria; al vencer, volver a iniciar sesión. Los datos y cola locales del nuevo entorno se separan por cuenta; los datos previos V91/V92 no se borran ni migran. No cambiar de cuenta con operaciones sin sincronizar.

## Limitaciones obligatorias
- Google tokeninfo sirve para desarrollo/depuración, no es la verificación recomendada en producción. Para producción utilizar un backend con validación criptográfica oficial de ID tokens (firma, audiencia, emisor, vigencia) y sesiones, autorización robusta, mitigación XSS/CSRF, controles de entrada y límites de solicitudes.
- CORS real aún no verificado; POST text/plain sin cookies ni preflight innecesario es una propuesta de integración, no garantía de éxito. No aplicar bypass de seguridad. Si falla, revisar respuesta y migrar a una arquitectura backend adecuada.
- Fotos Drive, importación directa de novedades al comité y cierres con fotos no habilitados en este entorno aislado. El código original queda en el respaldo. No es una actualización funcional completa de producción.
- No se ha probado registro real, revocación real, concurrencia de autenticación, dispositivos, cámara ni GitHub Pages. Las lecturas de prueba comparten los datos ficticios del panel para los perfiles aprobados; permisos por sede individual y cierre histórico siguen pendientes.
- La V91 publicada sigue sin el nuevo mecanismo de autenticación. No se ha modificado ni auditado la configuración de acceso real en producción. El módulo regional sigue pendiente.

## Pruebas locales realizadas
- node --check de los JavaScript y Codigo.gs.
- node tests/backend.test.cjs: 5 pruebas simuladas anteriores superadas.
- node tests/auth.test.cjs: validación de claims simulados, audiencia/emisor/expiración incorrectos, credencial ausente, carriles, sede regional, votos de otro usuario, estado pendiente y GET sin datos. No son llamadas reales a Google.
