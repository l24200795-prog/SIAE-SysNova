
/* =========================================
   SIAE - EVALUACIÓN DE CRÉDITOS
   Autenticación + Evaluación + HU-005B
========================================= */


/* =========================================
   VALIDAR CONEXIÓN CON SUPABASE
========================================= */

if (!window.db) {
    throw new Error(
        "No se ha inicializado Supabase. Verifica supabase.js."
    );
}

const db = window.db;


/* =========================================
   ELEMENTOS HTML
========================================= */

const panelLogin = document.getElementById("panel-login");
const formularioLogin = document.getElementById("form-login");
const correoLogin = document.getElementById("correo-login");
const passwordLogin = document.getElementById("password-login");
const btnLogin = document.getElementById("btn-login");
const mensajeLogin = document.getElementById("mensaje-login");

const contenidoModulo = document.getElementById("contenido-modulo");
const usuarioSesion = document.getElementById("usuario-sesion");
const btnCerrarSesion = document.getElementById("btn-cerrar-sesion");

const listaInscripciones = document.getElementById("lista-inscripciones");
const mensaje = document.getElementById("mensaje");
const cargando = document.getElementById("cargando");
const btnRecargar = document.getElementById("btn-recargar");

const panelFormulario = document.getElementById("panel-formulario");
const formulario = document.getElementById("form-evaluacion");
const idInscripcion = document.getElementById("id-inscripcion");
const porcentajeAsistencia = document.getElementById("porcentaje-asistencia");
const evidenciaCumplida = document.getElementById("evidencia-cumplida");
const btnCancelar = document.getElementById("btn-cancelar");
const btnEvaluar = document.getElementById("btn-evaluar");

const alumnoSeleccionado = document.getElementById("alumno-seleccionado");
const actividadSeleccionada = document.getElementById("actividad-seleccionada");

const resultadoEvaluacion = document.getElementById("resultado-evaluacion");
const resultadoMensaje = document.getElementById("resultado-mensaje");
const resultadoCreditos = document.getElementById("resultado-creditos");


/* =========================================
   VALIDAR ELEMENTOS OBLIGATORIOS
========================================= */

const elementosObligatorios = {
    panelLogin,
    formularioLogin,
    correoLogin,
    passwordLogin,
    btnLogin,
    mensajeLogin,
    contenidoModulo,
    usuarioSesion,
    btnCerrarSesion,
    listaInscripciones,
    mensaje,
    cargando,
    panelFormulario,
    formulario,
    idInscripcion,
    porcentajeAsistencia,
    evidenciaCumplida,
    btnCancelar,
    btnEvaluar,
    alumnoSeleccionado,
    actividadSeleccionada,
    resultadoEvaluacion,
    resultadoMensaje,
    resultadoCreditos
};

for (const [nombre, elemento] of Object.entries(elementosObligatorios)) {
    if (!elemento) {
        throw new Error(
            `No se encontró el elemento HTML obligatorio: ${nombre}`
        );
    }
}


/* =========================================
   VARIABLES
========================================= */

let usuarioActual = null;
let perfilActual = null;


/* =========================================
   MENSAJES Y UTILIDADES
========================================= */

function mostrarMensajeLogin(texto, tipo = "error") {
    mensajeLogin.textContent = texto;
    mensajeLogin.className = `mensaje mensaje-${tipo}`;
    mensajeLogin.style.display = "block";
}

function ocultarMensajeLogin() {
    mensajeLogin.textContent = "";
    mensajeLogin.style.display = "none";
}

function mostrarMensaje(texto, tipo = "info") {
    mensaje.textContent = texto;
    mensaje.className = `mensaje mensaje-${tipo}`;
    mensaje.style.display = "block";
}

function ocultarMensaje() {
    mensaje.textContent = "";
    mensaje.style.display = "none";
}

function mostrarCargando(estado) {
    cargando.hidden = !estado;
}

function escaparHTML(valor) {
    return String(valor ?? "").replace(
        /[&<>"']/g,
        caracter => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[caracter]
    );
}


/* =========================================
   MOSTRAR INTERFACES
========================================= */

function mostrarLogin() {
    panelLogin.hidden = false;
    contenidoModulo.hidden = true;
}

function mostrarModulo() {
    panelLogin.hidden = true;
    contenidoModulo.hidden = false;
}


/* =========================================
   VALIDAR PERFIL SIAE
========================================= */

async function verificarUsuario() {

    const { data, error } = await db.auth.getUser();

    if (error) {
        console.error("Error al obtener usuario:", error);
        throw error;
    }

    if (!data.user) {
        throw new Error("No existe una sesión autenticada.");
    }

    usuarioActual = data.user;

    const { data: perfil, error: errorPerfil } = await db
        .from("usuario")
        .select(`
            id_usuario,
            nombre,
            correo,
            rol,
            activo,
            auth_user_id
        `)
        .eq("auth_user_id", usuarioActual.id)
        .single();

    if (errorPerfil) {
        console.error("Error al consultar perfil SIAE:", errorPerfil);
        throw new Error(
            `Error al consultar el perfil SIAE: ${errorPerfil.message}`
        );
    }

    if (!perfil) {
        throw new Error(
            "No se encontró un perfil SIAE vinculado con esta cuenta."
        );
    }

    if (!perfil.activo) {
        throw new Error("Tu cuenta SIAE está desactivada.");
    }

    const rolesPermitidos = ["DOCENTE", "COORDINADOR", "ADMIN"];

    if (!rolesPermitidos.includes(perfil.rol)) {
        throw new Error(
            "Tu rol no tiene permisos para evaluar créditos."
        );
    }

    perfilActual = perfil;

    return perfil;
}


/* =========================================
   INICIAR SESIÓN
========================================= */

async function iniciarSesion(evento) {

    evento.preventDefault();

    ocultarMensajeLogin();

    const correo = correoLogin.value.trim();
    const password = passwordLogin.value;

    if (!correo || !password) {
        mostrarMensajeLogin("Ingresa tu correo y contraseña.");
        return;
    }

    btnLogin.disabled = true;
    btnLogin.textContent = "Verificando acceso...";

    let autenticado = false;

    try {

        console.log("Iniciando autenticación con Supabase...");

        const { data, error } = await db.auth.signInWithPassword({
            email: correo,
            password: password
        });

        if (error) {
            console.error("ERROR REAL DE SUPABASE:", error);
            throw new Error(
                `Supabase (${error.status ?? "sin estado"}): ${error.message}`
            );
        }

        if (!data.user) {
            throw new Error(
                "Supabase no devolvió un usuario autenticado."
            );
        }

        autenticado = true;

        const perfil = await verificarUsuario();

        usuarioSesion.textContent =
            `${perfil.nombre} | ${perfil.rol}`;

        formularioLogin.reset();

        mostrarModulo();

        await cargarInscripciones();

    } catch (error) {

        console.error("ERROR DURANTE EL INICIO DE SESIÓN:", error);

        if (autenticado) {
            const { error: errorCierre } = await db.auth.signOut();

            if (errorCierre) {
                console.error("Error al cerrar sesión:", errorCierre);
            }
        }

        usuarioActual = null;
        perfilActual = null;

        mostrarLogin();

        mostrarMensajeLogin(
            error.message || "No fue posible iniciar sesión."
        );

    } finally {

        btnLogin.disabled = false;
        btnLogin.textContent = "Iniciar sesión";

    }
}


/* =========================================
   CERRAR SESIÓN
========================================= */

async function cerrarSesion() {

    btnCerrarSesion.disabled = true;

    try {

        const { error } = await db.auth.signOut();

        if (error) {
            throw error;
        }

        usuarioActual = null;
        perfilActual = null;

        formularioLogin.reset();
        cerrarFormulario();

        listaInscripciones.innerHTML = "";
        usuarioSesion.textContent = "";

        resultadoEvaluacion.hidden = true;
        resultadoEvaluacion.className = "";

        const detalle = document.getElementById("resultado-detalle");

        if (detalle) {
            detalle.remove();
        }

        ocultarMensaje();
        ocultarMensajeLogin();

        mostrarLogin();

    } catch (error) {

        console.error("Error al cerrar sesión:", error);

        mostrarMensaje(
            "No fue posible cerrar la sesión: " + error.message,
            "error"
        );

    } finally {

        btnCerrarSesion.disabled = false;

    }
}


/* =========================================
   RECUPERAR SESIÓN EXISTENTE
========================================= */

async function recuperarSesion() {

    try {

        const { data, error } = await db.auth.getSession();

        if (error) {
            throw error;
        }

        if (!data.session) {
            mostrarLogin();
            return;
        }

        const perfil = await verificarUsuario();

        usuarioSesion.textContent =
            `${perfil.nombre} | ${perfil.rol}`;

        mostrarModulo();

        await cargarInscripciones();

    } catch (error) {

        console.error("Error al recuperar sesión:", error);

        await db.auth.signOut();

        usuarioActual = null;
        perfilActual = null;

        mostrarLogin();

        mostrarMensajeLogin(
            error.message || "No fue posible recuperar tu sesión."
        );

    }
}


/* =========================================
   CARGAR INSCRIPCIONES
========================================= */

async function cargarInscripciones() {

    if (!perfilActual) {
        mostrarMensaje("No hay un usuario autorizado.", "error");
        return;
    }

    ocultarMensaje();
    mostrarCargando(true);

    listaInscripciones.innerHTML = "";
    panelFormulario.hidden = true;

    try {

        const { data: periodo, error: errorPeriodo } = await db
            .from("periodo")
            .select("id_periodo, nombre")
            .eq("estado", "Activo")
            .maybeSingle();

        if (errorPeriodo) {
            throw errorPeriodo;
        }

        if (!periodo) {
            mostrarMensaje("No existe un periodo activo.", "info");
            return;
        }

        const { data: inscripciones, error } = await db
            .from("inscripcion")
            .select(`
                id_inscripcion,
                id_usuario,
                id_actividad,
                id_periodo,
                estado,
                porcentaje_asistencia,
                evidencia_cumplida,
                creditos_otorgados
            `)
            .eq("id_periodo", periodo.id_periodo)
            .order("id_inscripcion", { ascending: true });

        if (error) {
            throw error;
        }

        if (!inscripciones || inscripciones.length === 0) {
            mostrarMensaje(
                "No hay inscripciones registradas en el periodo activo.",
                "info"
            );
            return;
        }

        const tarjetas = await Promise.all(

            inscripciones.map(async inscripcion => {

                const [
                    respuestaAlumno,
                    respuestaActividad
                ] = await Promise.all([

                    db
                        .from("usuario")
                        .select("nombre")
                        .eq("id_usuario", inscripcion.id_usuario)
                        .maybeSingle(),

                    db
                        .from("actividad")
                        .select("nombre")
                        .eq("id_actividad", inscripcion.id_actividad)
                        .eq("id_periodo", inscripcion.id_periodo)
                        .maybeSingle()

                ]);

                if (respuestaAlumno.error) {
                    throw respuestaAlumno.error;
                }

                if (respuestaActividad.error) {
                    throw respuestaActividad.error;
                }

                return {
                    ...inscripcion,
                    alumno: respuestaAlumno.data?.nombre ?? "Alumno no disponible",
                    actividad: respuestaActividad.data?.nombre ?? "Actividad no disponible"
                };

            })

        );

        mostrarInscripciones(tarjetas);

    } catch (error) {

        console.error("Error al cargar inscripciones:", error);

        mostrarMensaje(
            `No fue posible cargar las inscripciones: ${error.message}`,
            "error"
        );

    } finally {

        mostrarCargando(false);

    }
}


/* =========================================
   MOSTRAR INSCRIPCIONES
========================================= */

function mostrarInscripciones(inscripciones) {

    listaInscripciones.innerHTML = "";

    inscripciones.forEach(inscripcion => {

        const fila = document.createElement("tr");

        const puedeEvaluar =
            inscripcion.estado === "Inscrito" &&
            Number(inscripcion.creditos_otorgados ?? 0) === 0;

        const puedeVerResultado =
            inscripcion.estado === "Acreditado";

        let botonHTML = `
            <span>${escaparHTML(inscripcion.estado)}</span>
        `;

        if (puedeEvaluar) {
            botonHTML = `
                <button
                    type="button"
                    class="btn-evaluar-inscripcion">
                    Evaluar
                </button>
            `;
        } else if (puedeVerResultado) {
            botonHTML = `
                <button
                    type="button"
                    class="btn-ver-resultado">
                    Ver resultado
                </button>
            `;
        }

        fila.innerHTML = `
            <td>${escaparHTML(inscripcion.alumno)}</td>
            <td>${escaparHTML(inscripcion.actividad)}</td>
            <td>${escaparHTML(inscripcion.estado)}</td>
            <td>${Number(inscripcion.creditos_otorgados ?? 0)}</td>
            <td>${botonHTML}</td>
        `;

        if (puedeEvaluar) {
            fila.querySelector(".btn-evaluar-inscripcion")
                .addEventListener("click", () => abrirFormulario(inscripcion));
        }

        if (puedeVerResultado) {
            fila.querySelector(".btn-ver-resultado")
                .addEventListener("click", () => consultarResultado(inscripcion));
        }

        listaInscripciones.appendChild(fila);

    });

}


/* =========================================
   ABRIR FORMULARIO
========================================= */

function abrirFormulario(inscripcion) {

    formulario.reset();

    idInscripcion.value = inscripcion.id_inscripcion;

    alumnoSeleccionado.textContent = inscripcion.alumno;
    actividadSeleccionada.textContent = inscripcion.actividad;

    panelFormulario.hidden = false;

    ocultarResultado();

    panelFormulario.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });

}


/* =========================================
   CERRAR FORMULARIO
========================================= */

function cerrarFormulario() {
    formulario.reset();
    panelFormulario.hidden = true;
}


/* =========================================
   OCULTAR RESULTADO
========================================= */

function ocultarResultado() {

    resultadoEvaluacion.hidden = true;
    resultadoEvaluacion.className = "";

    const detalle = document.getElementById("resultado-detalle");

    if (detalle) {
        detalle.remove();
    }

}


/* =========================================
   EVALUAR INSCRIPCIÓN
========================================= */

async function evaluarInscripcion(evento) {

    evento.preventDefault();

    ocultarMensaje();

    const id = Number(idInscripcion.value);
    const asistencia = Number(porcentajeAsistencia.value);
    const evidencia = evidenciaCumplida.checked;

    if (!Number.isInteger(id) || id <= 0) {
        mostrarMensaje("La inscripción seleccionada no es válida.", "error");
        return;
    }

    if (
        porcentajeAsistencia.value === "" ||
        !Number.isFinite(asistencia) ||
        asistencia < 0 ||
        asistencia > 100
    ) {
        mostrarMensaje(
            "Ingresa una asistencia entre 0 y 100.",
            "error"
        );
        return;
    }

    btnEvaluar.disabled = true;
    btnEvaluar.textContent = "Evaluando...";

    try {

        console.log("INICIANDO EVALUACIÓN SIAE:", {
            id,
            asistencia,
            evidencia
        });

        const { data, error } = await db.rpc(
            "sp_evaluar_inscripcion",
            {
                p_id_inscripcion: id,
                p_porcentaje_asistencia: asistencia,
                p_evidencia_cumplida: evidencia
            }
        );

        console.log("RESPUESTA RPC:", data);
        console.log("ERROR RPC:", error);

        if (error) {
            throw new Error(
                `Error RPC (${error.code ?? "sin código"}): ${error.message}`
            );
        }

        const resultado = Array.isArray(data) ? data[0] : data;

        if (!resultado) {
            throw new Error(
                "Supabase no devolvió información de la evaluación."
            );
        }

        cerrarFormulario();

        await cargarInscripciones();

        await consultarResultado(
            { id_inscripcion: id },
            resultado
        );

    } catch (error) {

        console.error("ERROR AL EVALUAR INSCRIPCIÓN:", error);

        mostrarMensaje(
            error.message || "Ocurrió un error al evaluar la inscripción.",
            "error"
        );

    } finally {

        btnEvaluar.disabled = false;
        btnEvaluar.textContent = "Evaluar inscripción";

    }

}


/* =========================================
   CONSULTAR RESULTADO
   No ejecuta el procedimiento de evaluación.
========================================= */

async function consultarResultado(inscripcion, respuestaRPC = null) {

    ocultarMensaje();
    cerrarFormulario();

    const id = Number(inscripcion.id_inscripcion);

    if (!Number.isInteger(id) || id <= 0) {
        mostrarMensaje("La inscripción seleccionada no es válida.", "error");
        return;
    }

    try {

        mostrarCargando(true);

        const { data: registro, error: errorInscripcion } = await db
            .from("inscripcion")
            .select(`
                id_inscripcion,
                id_usuario,
                id_periodo,
                estado,
                creditos_otorgados
            `)
            .eq("id_inscripcion", id)
            .single();

        if (errorInscripcion) {
            throw errorInscripcion;
        }

        const { data: alumno, error: errorAlumno } = await db
            .from("usuario")
            .select("nombre")
            .eq("id_usuario", registro.id_usuario)
            .single();

        if (errorAlumno) {
            throw errorAlumno;
        }

        const { data: actividad, error: errorActividad } = await db
            .from("actividad")
            .select("nombre")
            .eq("id_periodo", registro.id_periodo)
            .eq("id_actividad", inscripcion.id_actividad ?? -1)
            .maybeSingle();

        // Si el botón Ver resultado no contiene id_actividad,
        // recuperamos la actividad desde la inscripción.
        let nombreActividad = actividad?.nombre;

        if (!nombreActividad) {

            const { data: inscripcionCompleta, error: errorCompleta } = await db
                .from("inscripcion")
                .select("id_actividad")
                .eq("id_inscripcion", id)
                .single();

            if (errorCompleta) {
                throw errorCompleta;
            }

            const { data: actividadCompleta, error: errorActividadCompleta } = await db
                .from("actividad")
                .select("nombre")
                .eq("id_actividad", inscripcionCompleta.id_actividad)
                .eq("id_periodo", registro.id_periodo)
                .single();

            if (errorActividadCompleta) {
                throw errorActividadCompleta;
            }

            nombreActividad = actividadCompleta.nombre;
        }

        const { data: avance, error: errorAvance } = await db
            .from("avance_academico")
            .select(`
                creditos_acumulados,
                estado_expediente
            `)
            .eq("id_usuario", registro.id_usuario)
            .eq("id_periodo", registro.id_periodo)
            .maybeSingle();

        if (errorAvance) {
            throw errorAvance;
        }

        mostrarResultado({
            inscripcion: registro,
            alumno: alumno.nombre,
            actividad: nombreActividad,
            avance: avance,
            respuestaRPC: respuestaRPC
        });

    } catch (error) {

        console.error("ERROR AL CONSULTAR RESULTADO:", error);

        mostrarMensaje(
            `No fue posible consultar el resultado: ${error.message}`,
            "error"
        );

    } finally {

        mostrarCargando(false);

    }

}


/* =========================================
   MOSTRAR RESULTADO - HU-005B
========================================= */

function mostrarResultado(datos) {

    const registro = datos.inscripcion;
    const avance = datos.avance;

    const creditosOtorgados = Number(
        registro.creditos_otorgados ?? 0
    );

    const creditosAcumulados = Number(
        avance?.creditos_acumulados ?? 0
    );

    const estadoExpediente =
        avance?.estado_expediente ?? "Sin expediente";

    resultadoEvaluacion.className = "";

    resultadoMensaje.textContent = "";

    resultadoCreditos.textContent =
        `Créditos otorgados: ${creditosOtorgados}. ` +
        `Créditos acumulados: ${creditosAcumulados}.`;

    if (estadoExpediente === "Liberado") {

        resultadoEvaluacion.classList.add("resultado-liberado");

        resultadoMensaje.textContent =
            "¡Felicidades! El expediente del alumno ha sido liberado.";

    } else if (registro.estado === "Acreditado") {

        resultadoEvaluacion.classList.add("resultado-acreditado");

        resultadoMensaje.textContent =
            "La actividad fue acreditada correctamente.";

    } else if (registro.estado === "No Acreditado") {

        resultadoEvaluacion.classList.add("resultado-no-acreditado");

        resultadoMensaje.textContent =
            "La actividad no cumplió los requisitos de acreditación.";

    } else {

        resultadoMensaje.textContent =
            "Información actual del expediente académico.";

    }

    let detalle = document.getElementById("resultado-detalle");

    if (!detalle) {
        detalle = document.createElement("div");
        detalle.id = "resultado-detalle";
        detalle.className = "resultado-detalle";
        resultadoEvaluacion.appendChild(detalle);
    }

    detalle.replaceChildren();

    const datosResultado = [
        ["Alumno", datos.alumno],
        ["Actividad", datos.actividad],
        ["Estado de la inscripción", registro.estado],
        ["Créditos otorgados", creditosOtorgados],
        ["Créditos acumulados", creditosAcumulados],
        ["Créditos requeridos", 2],
        ["Estado del expediente", estadoExpediente]
    ];

    datosResultado.forEach(([etiqueta, valor]) => {

        const parrafo = document.createElement("p");
        const fuerte = document.createElement("strong");

        fuerte.textContent = `${etiqueta}: `;

        parrafo.appendChild(fuerte);
        parrafo.appendChild(
            document.createTextNode(String(valor ?? "No disponible"))
        );

        detalle.appendChild(parrafo);

    });

    resultadoEvaluacion.hidden = false;

    resultadoEvaluacion.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });

    console.log("RESULTADO MOSTRADO:", datosResultado);

}


/* =========================================
   REGISTRAR EVENTOS
========================================= */

formularioLogin.addEventListener("submit", iniciarSesion);

btnCerrarSesion.addEventListener("click", cerrarSesion);

if (btnRecargar) {
    btnRecargar.addEventListener("click", cargarInscripciones);
}

btnCancelar.addEventListener("click", cerrarFormulario);

formulario.addEventListener("submit", evaluarInscripcion);


/* =========================================
   INICIAR APLICACIÓN
========================================= */

async function iniciarModulo() {

    mostrarLogin();

    mostrarCargando(false);

    await recuperarSesion();

}

document.addEventListener("DOMContentLoaded", iniciarModulo);
