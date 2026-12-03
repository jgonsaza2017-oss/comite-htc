/* HTE AuditPro V92
   Autenticación mediante Google Identity Services
*/

window.HTC = window.HTC || {};

HTC.GoogleAuth = (() => {
    const CLIENT_ID =
        '162399622305-s6bhse7rpaosg45bto00278v58o4n5rh.apps.googleusercontent.com';

    let credencialGoogle = null;

    function inicializar() {
        if (!window.google?.accounts?.id) {
            mostrarEstado('No se pudo cargar Google. Recarga la página.');
            return;
        }

        google.accounts.id.initialize({
            client_id: CLIENT_ID,
            callback: recibirCredencial,
            auto_select: false,
            cancel_on_tap_outside: true,
            ux_mode: 'popup'
        });

        const contenedor = document.getElementById('googleLoginButton');

        if (contenedor) {
            google.accounts.id.renderButton(contenedor, {
                theme: 'outline',
                size: 'large',
                shape: 'rectangular',
                text: 'continue_with',
                locale: 'es'
            });
        }
    }

    function recibirCredencial(respuesta) {
        if (!respuesta?.credential) {
            mostrarEstado('No se recibió una credencial válida.');
            return;
        }

        credencialGoogle = respuesta.credential;

        mostrarEstado(
            'Cuenta seleccionada. Validación del servidor pendiente.'
        );
    }

    function mostrarEstado(mensaje) {
        const elemento = document.getElementById('estadoGoogleAuth');

        if (elemento) {
            elemento.textContent = mensaje;
        }
    }

    function obtenerCredencial() {
        return credencialGoogle;
    }

    function cerrarSesion() {
        credencialGoogle = null;

        if (window.google?.accounts?.id) {
            google.accounts.id.disableAutoSelect();
        }

        mostrarEstado('Sesión cerrada.');
    }

    return {
        inicializar,
        obtenerCredencial,
        cerrarSesion
    };
})();

window.addEventListener('load', () => {
    HTC.GoogleAuth.inicializar();
});