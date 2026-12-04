
/* =========================================
   SIAE - MÓDULO DE CONSTANCIAS
   HU-005B
========================================= */

document.addEventListener("DOMContentLoaded", iniciarModulo);

let db = null;
let usuarioActual = null;
let inscripcionesAlumno = [];


/* =========================================
   INICIALIZAR MÓDULO
========================================= */

async function iniciarModulo() {

    const contenedor = document.getElementById("lista-constancias");

    if (!window.db) {
        mostrarMensaje(
            "No se pudo conectar con Supabase. Verifica supabase.js.",
            "error"
        );

        contenedor.innerHTML = "";
        return;
    }

    db = window.db;

    await cargarConstancias();
}


/* =========================================
   CARGAR INFORMACIÓN DEL ALUMNO
========================================= */

async function cargarConstancias() {

    const contenedor = document.getElementById("lista-constancias");

    contenedor.innerHTML = "<p>Cargando constancias...</p>";

    try {

        // Obtener usuario autenticado
        const { data: sesionData, error: errorSesion } =
            await db.auth.getUser();

        if (errorSesion || !sesionData.user) {
            throw new Error("No hay una sesión activa. Inicia sesión nuevamente.");
        }

        const usuarioAuth = sesionData.user;

        // Obtener registro del alumno
        const { data: usuario, error: errorUsuario } = await db
            .from("usuario")
            .select("id_usuario, nombre, correo, rol, activo")
            .eq("auth_user_id", usuarioAuth.id)
            .maybeSingle();

        if (errorUsuario) {
            throw errorUsuario;
        }

        if (!usuario || usuario.rol !== "ALUMNO" || !usuario.activo) {
            throw new Error("Este módulo está disponible únicamente para alumnos activos.");
        }

        usuarioActual = usuario;

        // Obtener inscripciones acreditadas
        const { data: inscripciones, error: errorInscripciones } = await db
            .from("inscripcion")
            .select(`
                id_inscripcion,
                id_actividad,
                id_periodo,
                estado
            `)
            .eq("id_usuario", usuario.id_usuario)
            .eq("estado", "Acreditado");

        if (errorInscripciones) {
            throw errorInscripciones;
        }

        inscripcionesAlumno = inscripciones || [];

        if (inscripcionesAlumno.length === 0) {
            contenedor.innerHTML = `
                <p>
                    Todavía no tienes actividades acreditadas
                    para generar constancias.
                </p>
            `;
            return;
        }

        await consultarDatosConstancias();

    } catch (error) {

        console.error("Error al cargar constancias:", error);

        contenedor.innerHTML = "";

        mostrarMensaje(
            error.message || "No fue posible cargar las constancias.",
            "error"
        );
    }
}


/* =========================================
   CONSULTAR ACTIVIDADES Y EXPEDIENTES
========================================= */

async function consultarDatosConstancias() {

    const contenedor = document.getElementById("lista-constancias");

    const idsActividades = [
        ...new Set(inscripcionesAlumno.map(i => i.id_actividad))
    ];

    const idsPeriodos = [
        ...new Set(inscripcionesAlumno.map(i => i.id_periodo))
    ];

    const idsInscripciones = inscripcionesAlumno.map(
        i => i.id_inscripcion
    );

    // Consultar nombres de actividades
    const { data: actividades, error: errorActividades } = await db
        .from("actividad")
        .select("id_actividad, nombre")
        .in("id_actividad", idsActividades);

    if (errorActividades) {
        throw errorActividades;
    }

    // Consultar avances académicos
    const { data: avances, error: errorAvances } = await db
        .from("avance_academico")
        .select(`
            id_periodo,
            creditos_acumulados,
            estado_expediente
        `)
        .eq("id_usuario", usuarioActual.id_usuario)
        .in("id_periodo", idsPeriodos);

    if (errorAvances) {
        throw errorAvances;
    }

    // Consultar constancias existentes
    const { data: constancias, error: errorConstancias } = await db
        .from("constancia")
        .select(`
            id_constancia,
            id_inscripcion,
            folio,
            fecha_emision
        `)
        .in("id_inscripcion", idsInscripciones);

    if (errorConstancias) {
        throw errorConstancias;
    }

    const mapaActividades = new Map(
        (actividades || []).map(a => [a.id_actividad, a.nombre])
    );

    const mapaAvances = new Map(
        (avances || []).map(a => [a.id_periodo, a])
    );

    const mapaConstancias = new Map(
        (constancias || []).map(c => [c.id_inscripcion, c])
    );

    contenedor.innerHTML = "";

    inscripcionesAlumno.forEach(inscripcion => {

        const actividad = mapaActividades.get(
            inscripcion.id_actividad
        ) || "Actividad extraescolar";

        const avance = mapaAvances.get(
            inscripcion.id_periodo
        );

        const constancia = mapaConstancias.get(
            inscripcion.id_inscripcion
        );

        crearTarjetaConstancia(
            inscripcion,
            actividad,
            avance,
            constancia
        );
    });
}


/* =========================================
   CREAR TARJETA DE CONSTANCIA
========================================= */

function crearTarjetaConstancia(
    inscripcion,
    actividad,
    avance,
    constancia
) {

    const contenedor = document.getElementById("lista-constancias");

    const liberado =
        avance?.estado_expediente === "Liberado";

    const creditos = avance?.creditos_acumulados ?? 0;

    const requeridos = 2;

    const tarjeta = document.createElement("article");

    tarjeta.className = "constancia-card";

    const estadoExpediente = liberado
        ? `<span class="estado-constancia estado-liberado">
                Expediente Liberado
           </span>`
        : `<span class="estado-constancia estado-proceso">
                Expediente En proceso
           </span>`;

    let informacionConstancia = "";

    if (constancia) {

        informacionConstancia = `
            <span class="estado-constancia estado-emitida">
                Constancia emitida
            </span>

            <p>Folio:</p>

            <p class="constancia-folio">
                ${escaparHTML(constancia.folio)}
            </p>

            <p>
                Fecha de emisión:
                ${escaparHTML(constancia.fecha_emision)}
            </p>
        `;

    } else if (liberado) {

        informacionConstancia = `
            <p>
                Tu expediente cumple con los créditos requeridos.
            </p>
        `;

    } else {

        informacionConstancia = `
            <p>
                Necesitas alcanzar los créditos requeridos
                para generar tu constancia.
            </p>
        `;
    }

    tarjeta.innerHTML = `
        <h3>${escaparHTML(actividad)}</h3>

        <p>
            <strong>Inscripción:</strong>
            ${inscripcion.id_inscripcion}
        </p>

        <p>
            <strong>Créditos acumulados:</strong>
            ${creditos}
        </p>

        <p>
            <strong>Créditos requeridos:</strong>
            ${requeridos}
        </p>

        ${estadoExpediente}

        ${informacionConstancia}

        <button
            class="btn-constancia"
            type="button"
            ${(!liberado || constancia) ? "disabled" : ""}
        >
            ${constancia
                ? "Constancia generada"
                : liberado
                    ? "Generar constancia"
                    : "Constancia no disponible"
            }
        </button>
    `;

    const boton = tarjeta.querySelector("button");

    if (liberado && !constancia) {

        boton.addEventListener("click", () => {
            generarConstancia(inscripcion.id_inscripcion, boton);
        });
    }

    contenedor.appendChild(tarjeta);
}


/* =========================================
   GENERAR CONSTANCIA
========================================= */

async function generarConstancia(idInscripcion, boton) {

    if (!db || !usuarioActual) {
        mostrarMensaje("No hay una sesión válida.", "error");
        return;
    }

    const confirmar = confirm(
        "¿Deseas generar la constancia de esta actividad?"
    );

    if (!confirmar) {
        return;
    }

    boton.disabled = true;
    boton.textContent = "Generando...";

    try {

        const { data, error } = await db.rpc(
            "sp_generar_constancia",
            {
                p_id_inscripcion: idInscripcion
            }
        );

        if (error) {
            throw error;
        }

        const resultado = Array.isArray(data)
            ? data[0]
            : data;

        if (!resultado) {
            throw new Error(
                "Supabase no devolvió los datos de la constancia."
            );
        }

        mostrarMensaje(
            `Constancia generada correctamente. Folio: ${resultado.folio}`,
            "exito"
        );

        await cargarConstancias();

    } catch (error) {

        console.error("Error al generar constancia:", error);

        mostrarMensaje(
            error.message || "No fue posible generar la constancia.",
            "error"
        );

        boton.disabled = false;
        boton.textContent = "Generar constancia";
    }
}


/* =========================================
   MOSTRAR MENSAJES
========================================= */

function mostrarMensaje(texto, tipo) {

    const mensaje = document.getElementById("mensaje");

    mensaje.textContent = texto;

    mensaje.className = "mensaje-constancias";

    mensaje.classList.add(
        tipo === "exito"
            ? "mensaje-exito"
            : "mensaje-error"
    );

    mensaje.hidden = false;
}


/* =========================================
   ESCAPAR TEXTO HTML
========================================= */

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
