
/* =====================================
   CONEXIÓN CON SUPABASE
===================================== */

// Obtener configuración enviada por Flask
const configuracion = window.SUPABASE_CONFIG;


// Validar configuración
if (
    !configuracion ||
    !configuracion.url ||
    !configuracion.anonKey
) {
    console.error(
        "No se encontró la configuración de Supabase."
    );

    throw new Error(
        "Configuración de Supabase incompleta."
    );
}


// Validar biblioteca
if (
    !window.supabase ||
    !window.supabase.createClient
) {
    console.error(
        "No se pudo cargar la biblioteca de Supabase."
    );

    throw new Error(
        "Biblioteca de Supabase no disponible."
    );
}


// Crear cliente
window.db = window.supabase.createClient(
    configuracion.url,
    configuracion.anonKey
);


console.log(
    "Conexión con Supabase inicializada correctamente."
);


/* =====================================
   AUTENTICACIÓN
===================================== */


// Obtener sesión actual
async function obtenerSesion() {

    const { data, error } = await window.db.auth.getSession();

    if (error) {

        console.error(
            "Error al obtener sesión:",
            error.message
        );

        return null;
    }

    return data.session;
}


// Obtener usuario autenticado
async function obtenerUsuario() {

    const { data, error } = await window.db.auth.getUser();

    if (error) {

        console.error(
            "Error al obtener usuario:",
            error.message
        );

        return null;
    }

    return data.user;
}


// Cerrar sesión
async function cerrarSesion() {

    const { error } = await window.db.auth.signOut();

    if (error) {

        console.error(
            "Error al cerrar sesión:",
            error.message
        );

        return false;
    }

    return true;
}
