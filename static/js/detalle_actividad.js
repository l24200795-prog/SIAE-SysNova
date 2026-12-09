
/* ============================================================
   SIAE - HU-007B
   DETALLE DE ACTIVIDAD E INSCRIPCIÓN CONCURRENTE
============================================================ */


/* ============================================================
   1. VALIDAR CONEXIÓN CON SUPABASE
============================================================ */

if (!window.db) {
    throw new Error(
        "No se ha inicializado Supabase. Verifica supabase.js."
    );
}

const db = window.db;

console.log(
    "HU-007B: Cliente Supabase disponible."
);


/* ============================================================
   2. CONFIGURACIÓN GENERAL
============================================================ */

const API_URL = window.location.origin;

const TIEMPO_TOAST = 4000;

const rutaActual = window.location.pathname;

const partesRuta = rutaActual
    .split("/")
    .filter(Boolean);

const idActividad = Number(
    partesRuta[partesRuta.length - 1]
);


/* ============================================================
   3. ELEMENTOS HTML
============================================================ */

const elementos = {

    nombre: document.getElementById("nombre-actividad"),

    descripcion: document.getElementById(
        "descripcion-actividad"
    ),

    dias: document.getElementById("dias-actividad"),

    horario: document.getElementById(
        "horario-actividad"
    ),

    creditos: document.getElementById(
        "creditos-actividad"
    ),

    periodo: document.getElementById(
        "periodo-actividad"
    ),

    estadoCupo: document.getElementById(
        "estado-cupo"
    ),

    barra: document.getElementById(
        "barra-disponibilidad"
    ),

    inscritos: document.getElementById(
        "total-inscritos"
    ),

    disponibles: document.getElementById(
        "lugares-disponibles"
    ),

    cupoMaximo: document.getElementById(
        "cupo-maximo"
    ),

    boton: document.getElementById(
        "btn-inscribirme"
    ),

    mensaje: document.getElementById(
        "mensaje-estado"
    ),

    toast: document.getElementById("toast")

};


/* ============================================================
   4. VARIABLES DE CONTROL
============================================================ */

let actividadActual = null;

let periodoActual = null;

let inscripcionActual = null;

let solicitudEnProceso = false;

let temporizadorToast = null;


/* ============================================================
   5. VALIDAR ELEMENTOS HTML
============================================================ */

function validarElementosHTML() {

    for (const [nombre, elemento] of Object.entries(elementos)) {

        if (!elemento) {

            console.error(
                "No se encontró el elemento HTML:",
                nombre
            );

            return false;
        }
    }

    return true;
}


/* ============================================================
   6. OBTENER SESIÓN DE SUPABASE
============================================================ */

async function obtenerSesion() {

    const { data, error } = await db.auth.getSession();

    if (error) {

        console.error(
            "ERROR AL OBTENER SESIÓN:",
            error.message
        );

        throw new Error(
            "No fue posible consultar tu sesión de Supabase."
        );
    }

    if (!data.session) {

        throw new Error(
            "No hay una sesión activa. Inicia sesión nuevamente."
        );
    }

    console.log(
        "HU-007B: Sesión de Supabase encontrada."
    );

    return data.session;
}


/* ============================================================
   7. COMUNICACIÓN CON EL BACKEND FASTAPI
============================================================ */

async function solicitarBackend(
    endpoint,
    metodo = "GET"
) {

    const sesion = await obtenerSesion();

    const respuesta = await fetch(
        `${API_URL}${endpoint}`,
        {
            method: metodo,

            headers: {
                "Authorization": `Bearer ${sesion.access_token}`,
                "Content-Type": "application/json"
            }
        }
    );

    let resultado;

    try {

        resultado = await respuesta.json();

    } catch (error) {

        throw new Error(
            "El servidor devolvió una respuesta que no es JSON."
        );
    }

    if (!respuesta.ok) {

        const error = new Error(
            resultado.detail ||
            "Ocurrió un error al comunicarse con el servidor."
        );

        error.status = respuesta.status;

        console.error(
            "ERROR DE API:",
            respuesta.status,
            resultado
        );

        throw error;
    }

    console.log(
        `HU-007B: ${metodo} ${endpoint} completado.`,
        resultado
    );

    return resultado;
}


/* ============================================================
   8. MOSTRAR NOTIFICACIONES TOAST
============================================================ */

function mostrarToast(
    mensaje,
    tipo = "exito"
) {

    if (!elementos.toast) {
        return;
    }

    clearTimeout(temporizadorToast);

    elementos.toast.textContent = mensaje;

    elementos.toast.classList.remove(
        "visible",
        "error",
        "advertencia",
        "exito"
    );

    elementos.toast.classList.add(tipo);

    // Permitir que el navegador registre el cambio.
    requestAnimationFrame(() => {

        elementos.toast.classList.add("visible");

    });

    temporizadorToast = setTimeout(() => {

        elementos.toast.classList.remove("visible");

    }, TIEMPO_TOAST);
}


/* ============================================================
   9. MOSTRAR MENSAJES DE ESTADO
============================================================ */

function mostrarMensaje(mensaje) {

    if (elementos.mensaje) {

        elementos.mensaje.textContent = mensaje;

    }
}


/* ============================================================
   10. ACTUALIZAR TEXTO DE ELEMENTOS
============================================================ */

function mostrarTexto(elemento, valor) {

    if (!elemento) {
        return;
    }

    elemento.textContent =
        valor !== null &&
        valor !== undefined &&
        valor !== ""
            ? valor
            : "No disponible";
}


/* ============================================================
   11. CONFIGURAR BOTÓN DE INSCRIPCIÓN
============================================================ */

function configurarBotonInscripcion(inscripcion) {

    const boton = elementos.boton;

    if (!boton) {
        return;
    }

    boton.disabled = true;

    boton.classList.remove("deshabilitado");

    if (inscripcion.ya_inscrito) {

        boton.textContent = "Ya estás inscrito";

        boton.classList.add("deshabilitado");

        mostrarMensaje(
            "Ya tienes una inscripción registrada para esta actividad."
        );

        return;
    }

    if (!periodoActual || periodoActual.estado !== "Activo") {

        boton.textContent = "Inscripciones cerradas";

        boton.classList.add("deshabilitado");

        mostrarMensaje(
            "Las inscripciones para este periodo están cerradas."
        );

        return;
    }

    if (
        actividadActual &&
        actividadActual.disponibilidad &&
        actividadActual.disponibilidad.llena
    ) {

        boton.textContent = "Cupo agotado";

        boton.classList.add("deshabilitado");

        mostrarMensaje(
            "Esta actividad ya no cuenta con lugares disponibles."
        );

        return;
    }

    if (!inscripcion.puede_inscribirse) {

        boton.textContent =
            inscripcion.mensaje_boton || "No disponible";

        boton.classList.add("deshabilitado");

        mostrarMensaje(
            "No es posible realizar la inscripción."
        );

        return;
    }

    boton.textContent = "Inscribirme";

    boton.disabled = false;

    mostrarMensaje(
        "Hay lugares disponibles. Puedes realizar tu inscripción."
    );
}


/* ============================================================
   12. MOSTRAR INFORMACIÓN DE LA ACTIVIDAD
============================================================ */

function renderizarActividad(datos) {

    actividadActual = datos;

    const actividad = datos.actividad;

    periodoActual = datos.periodo;

    inscripcionActual = datos.inscripcion;

    const disponibilidad = datos.disponibilidad;

    console.log(
        "HU-007B: Datos de actividad recibidos.",
        datos
    );


    // --------------------------------------------------------
    // INFORMACIÓN GENERAL
    // --------------------------------------------------------

    mostrarTexto(
        elementos.nombre,
        actividad.nombre
    );

    mostrarTexto(
        elementos.descripcion,
        "Consulta la información completa de esta actividad extraescolar."
    );

    mostrarTexto(
        elementos.dias,
        actividad.dias
    );

    mostrarTexto(
        elementos.horario,
        actividad.horario
    );

    mostrarTexto(
        elementos.creditos,
        `${actividad.creditos_valor} crédito(s)`
    );

    mostrarTexto(
        elementos.periodo,
        periodoActual.nombre
    );


    // --------------------------------------------------------
    // DISPONIBILIDAD
    // --------------------------------------------------------

    const cupoMaximo = Number(
        disponibilidad.cupo_maximo
    );

    const inscritos = Number(
        disponibilidad.inscritos
    );

    const disponibles = Number(
        disponibilidad.lugares_disponibles
    );

    mostrarTexto(
        elementos.inscritos,
        inscritos
    );

    mostrarTexto(
        elementos.disponibles,
        disponibles
    );

    mostrarTexto(
        elementos.cupoMaximo,
        cupoMaximo
    );


    // --------------------------------------------------------
    // BARRA DE DISPONIBILIDAD
    // --------------------------------------------------------

    const porcentaje = cupoMaximo > 0
        ? Math.min(
            (inscritos / cupoMaximo) * 100,
            100
        )
        : 0;

    if (elementos.barra) {

        elementos.barra.style.width =
            `${porcentaje}%`;

    }


    // --------------------------------------------------------
    // ESTADO DEL CUPO
    // --------------------------------------------------------

    if (disponibilidad.llena) {

        mostrarTexto(
            elementos.estadoCupo,
            "Agotado"
        );

    } else {

        mostrarTexto(
            elementos.estadoCupo,
            "Disponible"
        );

    }


    // --------------------------------------------------------
    // CONFIGURAR BOTÓN
    // --------------------------------------------------------

    configurarBotonInscripcion(
        inscripcionActual
    );

}


/* ============================================================
   13. CONSULTAR DETALLE DE ACTIVIDAD
============================================================ */

async function cargarDetalleActividad() {

    try {

        console.log(
            "HU-007B: Consultando actividad:",
            idActividad
        );

        const datos = await solicitarBackend(
            `/api/actividades/${idActividad}`,
            "GET"
        );

        renderizarActividad(datos);

        console.log(
            "HU-007B: Detalle de actividad cargado correctamente."
        );

        return datos;

    } catch (error) {

        console.error(
            "ERROR AL CARGAR DETALLE:",
            error
        );

        mostrarTexto(
            elementos.nombre,
            "No fue posible cargar la actividad"
        );

        mostrarTexto(
            elementos.descripcion,
            error.message
        );

        mostrarMensaje(error.message);

        if (error.status === 401) {

            mostrarToast(
                "Tu sesión ha expirado. Inicia sesión nuevamente.",
                "error"
            );

        } else if (error.status === 403) {

            mostrarToast(
                error.message,
                "error"
            );

        } else if (error.status === 404) {

            mostrarToast(
                "La actividad solicitada no existe.",
                "error"
            );

        } else {

            mostrarToast(
                "No fue posible consultar la actividad.",
                "error"
            );

        }

        return null;
    }
}


/* ============================================================
   14. EJECUTAR INSCRIPCIÓN
============================================================ */

async function ejecutarInscripcion() {

    if (solicitudEnProceso) {
        return;
    }

    if (!inscripcionActual ||
        !inscripcionActual.puede_inscribirse) {

        return;
    }

    solicitudEnProceso = true;

    elementos.boton.disabled = true;

    elementos.boton.textContent = "Procesando inscripción...";

    mostrarMensaje(
        "Estamos procesando tu inscripción. Espera un momento."
    );

    try {

        console.log(
            "HU-007B: Enviando solicitud de inscripción."
        );

        const resultado = await solicitarBackend(
            `/api/actividades/${idActividad}/inscribirse`,
            "POST"
        );

        // ----------------------------------------------------
        // INSCRIPCIÓN EXITOSA
        // ----------------------------------------------------

        if (resultado.exito) {

            mostrarToast(
                resultado.mensaje,
                "exito"
            );

            mostrarMensaje(
                "Tu inscripción se registró correctamente."
            );

            console.log(
                "HU-007B: Inscripción realizada.",
                resultado
            );

            // Actualizar la disponibilidad.
            await cargarDetalleActividad();

        }

    } catch (error) {

        console.error(
            "ERROR AL REALIZAR INSCRIPCIÓN:",
            error
        );

        // ----------------------------------------------------
        // CONFLICTO: HTTP 409
        // ----------------------------------------------------

        if (error.status === 409) {

            mostrarToast(
                error.message,
                "advertencia"
            );

            mostrarMensaje(
                error.message
            );

            // Actualizar el estado real del cupo.
            await cargarDetalleActividad();

        }

        // ----------------------------------------------------
        // ERROR DE AUTENTICACIÓN
        // ----------------------------------------------------

        else if (error.status === 401) {

            mostrarToast(
                "Tu sesión ha expirado. Inicia sesión nuevamente.",
                "error"
            );

            mostrarMensaje(
                error.message
            );

        }

        // ----------------------------------------------------
        // ERROR DE PERMISOS
        // ----------------------------------------------------

        else if (error.status === 403) {

            mostrarToast(
                error.message,
                "error"
            );

            mostrarMensaje(
                error.message
            );

        }

        // ----------------------------------------------------
        // OTROS ERRORES
        // ----------------------------------------------------

        else {

            mostrarToast(
                error.message,
                "error"
            );

            mostrarMensaje(
                "No fue posible completar la inscripción."
            );

        }

        if (error.status !== 401 && error.status !== 403) {

            await cargarDetalleActividad();

        }

    } finally {

        solicitudEnProceso = false;

        // Recuperar el estado correcto del botón.
        if (inscripcionActual) {

            configurarBotonInscripcion(
                inscripcionActual
            );

        }

    }

}


/* ============================================================
   15. EVENTO DEL BOTÓN INSCRIBIRME
============================================================ */

function registrarEventos() {

    elementos.boton.addEventListener(
        "click",
        ejecutarInscripcion
    );

}


/* ============================================================
   16. INICIALIZAR MÓDULO
============================================================ */

async function inicializarModulo() {

    console.log(
        "HU-007B: Iniciando módulo de detalle de actividad."
    );

    try {

        if (!validarElementosHTML()) {

            throw new Error(
                "No se encontraron todos los elementos HTML necesarios."
            );

        }

        if (
            !Number.isInteger(idActividad) ||
            idActividad <= 0
        ) {

            throw new Error(
                "El identificador de actividad no es válido."
            );

        }

        registrarEventos();

        // Validar sesión antes de consultar la actividad.
        await obtenerSesion();

        // Consultar información desde FastAPI.
        await cargarDetalleActividad();

    } catch (error) {

        console.error(
            "ERROR AL INICIALIZAR HU-007B:",
            error
        );

        mostrarTexto(
            elementos.nombre,
            "No fue posible iniciar el módulo"
        );

        mostrarMensaje(
            error.message
        );

        mostrarToast(
            error.message,
            "error"
        );

    }

}


/* ============================================================
   17. INICIALIZACIÓN SEGURA
============================================================ */

/*
   IMPORTANTE:

   Este archivo se carga dinámicamente desde detalle_actividad.html.

   Si DOMContentLoaded ya ocurrió, el evento no volverá a ejecutarse.

   Por eso comprobamos document.readyState:

   - loading: esperamos DOMContentLoaded.
   - interactive o complete: inicializamos inmediatamente.
*/

if (document.readyState === "loading") {

    document.addEventListener(
        "DOMContentLoaded",
        inicializarModulo,
        { once: true }
    );

} else {

    inicializarModulo();

}
