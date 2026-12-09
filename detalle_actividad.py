
import os
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from supabase import create_client
from supabase.client import Client


# ============================================================
# 1. CONFIGURACIÓN GENERAL
# ============================================================

BASE_DIR = Path(__file__).resolve().parent

load_dotenv(BASE_DIR / ".env")

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY")

if not SUPABASE_URL or not SUPABASE_ANON_KEY:
    raise RuntimeError(
        "Faltan SUPABASE_URL o SUPABASE_ANON_KEY en el archivo .env"
    )


# Cliente base de Supabase.
supabase_base: Client = create_client(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
)


# ============================================================
# 2. APLICACIÓN FASTAPI
# ============================================================

app = FastAPI(
    title="SIAE - Detalle de Actividad e Inscripción",
    description="Backend de la HU-007B del sistema SIAE.",
    version="1.0.0"
)


# ============================================================
# 3. CORS
# ============================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:8001",
        "http://localhost:8001",
        "http://127.0.0.1:5500",
        "http://localhost:5500"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


# ============================================================
# 4. ARCHIVOS ESTÁTICOS
# ============================================================

STATIC_DIR = BASE_DIR / "static"

if STATIC_DIR.exists():
    app.mount(
        "/static",
        StaticFiles(directory=str(STATIC_DIR)),
        name="static"
    )


# ============================================================
# 5. CLIENTE SUPABASE ASOCIADO AL TOKEN
# ============================================================

def obtener_cliente_usuario(token: str) -> Client:
    """
    Crea un cliente de Supabase asociado al JWT del usuario.
    """

    cliente = create_client(
        SUPABASE_URL,
        SUPABASE_ANON_KEY
    )

    cliente.postgrest.auth(token)

    return cliente


# ============================================================
# 6. AUTENTICACIÓN Y VALIDACIÓN DEL ALUMNO
# ============================================================

def obtener_usuario_autenticado(
    authorization: Optional[str]
):
    """
    Valida el token de Supabase y obtiene el ID y rol
    mediante las funciones:

        public.mi_id_usuario()
        public.mi_rol()
    """

    if not authorization:
        raise HTTPException(
            status_code=401,
            detail="No se proporcionó un token de autenticación."
        )

    if not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=401,
            detail="El formato del token de autenticación es incorrecto."
        )

    token = authorization.split(" ", 1)[1].strip()

    if not token:
        raise HTTPException(
            status_code=401,
            detail="El token de autenticación está vacío."
        )

    try:
        cliente = obtener_cliente_usuario(token)

        respuesta_auth = cliente.auth.get_user(token)

        if not respuesta_auth or not respuesta_auth.user:
            raise HTTPException(
                status_code=401,
                detail="La sesión no es válida. Inicia sesión nuevamente."
            )

        respuesta_id = cliente.rpc(
            "mi_id_usuario"
        ).execute()

        respuesta_rol = cliente.rpc(
            "mi_rol"
        ).execute()

        id_usuario = respuesta_id.data
        rol = respuesta_rol.data

        if isinstance(id_usuario, list):
            id_usuario = id_usuario[0] if id_usuario else None

        if isinstance(rol, list):
            rol = rol[0] if rol else None

        if id_usuario is None or rol is None:
            raise HTTPException(
                status_code=403,
                detail="No se encontró un usuario SIAE activo asociado a esta sesión."
            )

        if str(rol).upper() != "ALUMNO":
            raise HTTPException(
                status_code=403,
                detail="Solo los alumnos pueden inscribirse en actividades."
            )

        return cliente, int(id_usuario), str(rol).upper()

    except HTTPException:
        raise

    except Exception as error:
        print("ERROR DE AUTENTICACIÓN:", str(error))

        raise HTTPException(
            status_code=401,
            detail="No fue posible validar tu sesión. Inicia sesión nuevamente."
        )


# ============================================================
# 7. PÁGINA PRINCIPAL
# ============================================================

@app.get("/")
def inicio():
    return {
        "sistema": "SIAE",
        "modulo": "Detalle de Actividad e Inscripción",
        "historia_usuario": "HU-007B",
        "estado": "Funcionando"
    }


# ============================================================
# 8. DOCUMENTACIÓN DE LA API
# ============================================================

@app.get("/api")
def informacion_api():
    return {
        "modulo": "HU-007B",
        "endpoints": {
            "configuracion": "GET /api/config",
            "detalle": "GET /api/actividades/{id_actividad}",
            "inscripcion": "POST /api/actividades/{id_actividad}/inscribirse"
        }
    }


# ============================================================
# 8.1 CONFIGURACIÓN PARA EL CLIENTE JAVASCRIPT
# ============================================================

@app.get("/api/config")
def obtener_configuracion_supabase():
    """
    Proporciona al navegador la URL y la clave anon
    necesarias para inicializar Supabase.

    Nunca se debe proporcionar la clave service_role
    ni la contraseña de PostgreSQL.
    """

    return {
        "url": SUPABASE_URL,
        "anonKey": SUPABASE_ANON_KEY
    }


# ============================================================
# 9. CONSULTAR DETALLE DE UNA ACTIVIDAD
# ============================================================

@app.get("/api/actividades/{id_actividad}")
def consultar_detalle_actividad(
    id_actividad: int,
    authorization: Optional[str] = Header(default=None)
):
    """
    Consulta la actividad, su periodo y disponibilidad,
    además de verificar si el alumno ya está inscrito.
    """

    cliente, id_usuario, rol = obtener_usuario_autenticado(
        authorization
    )

    try:

        # ----------------------------------------------------
        # Consultar actividad
        # ----------------------------------------------------

        respuesta_actividad = (
            cliente.table("actividad")
            .select(
                "id_actividad, id_periodo, id_aula, "
                "id_responsable, nombre, dias, horario, "
                "cupo_maximo, creditos_valor"
            )
            .eq("id_actividad", id_actividad)
            .limit(1)
            .execute()
        )

        if not respuesta_actividad.data:
            raise HTTPException(
                status_code=404,
                detail="La actividad solicitada no existe."
            )

        actividad = respuesta_actividad.data[0]

        id_periodo = actividad["id_periodo"]
        cupo_maximo = int(actividad["cupo_maximo"])

        # ----------------------------------------------------
        # Consultar periodo
        # ----------------------------------------------------

        respuesta_periodo = (
            cliente.table("periodo")
            .select(
                "id_periodo, nombre, fecha_inicio, "
                "fecha_fin, estado"
            )
            .eq("id_periodo", id_periodo)
            .limit(1)
            .execute()
        )

        if not respuesta_periodo.data:
            raise HTTPException(
                status_code=404,
                detail="No se encontró el periodo de la actividad."
            )

        periodo = respuesta_periodo.data[0]
        estado_periodo = str(periodo["estado"])

        # ----------------------------------------------------
        # Consultar inscripciones
        # ----------------------------------------------------

        respuesta_inscritos = (
            cliente.table("inscripcion")
            .select("id_inscripcion", count="exact")
            .eq("id_actividad", id_actividad)
            .eq("id_periodo", id_periodo)
            .neq("estado", "Baja")
            .execute()
        )

        inscritos = (
            respuesta_inscritos.count
            if respuesta_inscritos.count is not None
            else len(respuesta_inscritos.data or [])
        )

        lugares_disponibles = max(
            cupo_maximo - inscritos,
            0
        )

        actividad_llena = inscritos >= cupo_maximo

        # ----------------------------------------------------
        # Verificar inscripción del alumno
        # ----------------------------------------------------

        respuesta_mi_inscripcion = (
            cliente.table("inscripcion")
            .select("id_inscripcion, estado")
            .eq("id_usuario", id_usuario)
            .eq("id_actividad", id_actividad)
            .eq("id_periodo", id_periodo)
            .limit(1)
            .execute()
        )

        ya_inscrito = bool(
            respuesta_mi_inscripcion.data
        )

        # ----------------------------------------------------
        # Determinar disponibilidad del botón
        # ----------------------------------------------------

        puede_inscribirse = (
            estado_periodo == "Activo"
            and not actividad_llena
            and not ya_inscrito
        )

        if ya_inscrito:
            mensaje_boton = "Ya estás inscrito"

        elif estado_periodo != "Activo":
            mensaje_boton = "Inscripciones cerradas"

        elif actividad_llena:
            mensaje_boton = "Cupo agotado"

        else:
            mensaje_boton = "Inscribirme"

        return {
            "actividad": actividad,
            "periodo": periodo,
            "disponibilidad": {
                "cupo_maximo": cupo_maximo,
                "inscritos": inscritos,
                "lugares_disponibles": lugares_disponibles,
                "llena": actividad_llena
            },
            "inscripcion": {
                "ya_inscrito": ya_inscrito,
                "puede_inscribirse": puede_inscribirse,
                "mensaje_boton": mensaje_boton
            }
        }

    except HTTPException:
        raise

    except Exception as error:

        print(
            "ERROR AL CONSULTAR DETALLE:",
            str(error)
        )

        raise HTTPException(
            status_code=500,
            detail="Ocurrió un error al consultar el detalle de la actividad."
        )


# ============================================================
# 10. INSCRIPCIÓN CONCURRENTE
# ============================================================

@app.post(
    "/api/actividades/{id_actividad}/inscribirse",
    status_code=201
)
def inscribir_alumno(
    id_actividad: int,
    authorization: Optional[str] = Header(default=None)
):
    """
    Ejecuta la función SQL sp_inscribir_alumno.

    La función SQL realiza:
    - Bloqueo de actividad mediante SELECT FOR UPDATE.
    - Validación del periodo activo.
    - Validación de inscripción duplicada.
    - Validación de cupo disponible.
    - Inserción de la inscripción.
    - Creación del avance académico si no existe.

    La transacción se controla en PostgreSQL.
    """

    cliente, id_usuario, rol = obtener_usuario_autenticado(
        authorization
    )

    try:

        respuesta = cliente.rpc(
            "sp_inscribir_alumno",
            {
                "p_id_actividad": id_actividad
            }
        ).execute()

        resultado = respuesta.data

        if isinstance(resultado, list):
            resultado = resultado[0] if resultado else {}

        if not isinstance(resultado, dict):
            resultado = {}

        nombre_actividad = resultado.get(
            "nombre_actividad",
            "la actividad"
        )

        return {
            "exito": True,
            "codigo": 201,
            "mensaje": (
                f"Te has inscrito correctamente en {nombre_actividad}."
            ),
            "inscripcion": resultado
        }

    except Exception as error:

        mensaje_error = str(error)
        mensaje_lower = mensaje_error.lower()

        # ----------------------------------------------------
        # Inscripción duplicada
        # ----------------------------------------------------

        if (
            "uk_inscripcion_unica" in mensaje_lower
            or "duplicate key" in mensaje_lower
            or "already exists" in mensaje_lower
            or "ya existe una inscripción" in mensaje_lower
        ):
            raise HTTPException(
                status_code=409,
                detail="Ya existe una inscripción para esta actividad."
            )

        # ----------------------------------------------------
        # Cupo agotado
        # ----------------------------------------------------

        if (
            "cupo se ha agotado" in mensaje_lower
            or "cupo agotado" in mensaje_lower
            or "sin lugares" in mensaje_lower
        ):
            raise HTTPException(
                status_code=409,
                detail="El cupo se ha agotado para esta actividad."
            )

        # ----------------------------------------------------
        # Periodo cerrado o inactivo
        # ----------------------------------------------------

        if (
            "periodo" in mensaje_lower
            and (
                "activo" in mensaje_lower
                or "cerrado" in mensaje_lower
                or "inscripciones" in mensaje_lower
            )
        ):
            raise HTTPException(
                status_code=409,
                detail="Las inscripciones para esta actividad están cerradas."
            )

        # ----------------------------------------------------
        # Actividad inexistente
        # ----------------------------------------------------

        if (
            "actividad no encontrada" in mensaje_lower
            or "no existe la actividad" in mensaje_lower
            or "la actividad no existe" in mensaje_lower
        ):
            raise HTTPException(
                status_code=404,
                detail="La actividad solicitada no existe."
            )

        # ----------------------------------------------------
        # Error de permisos
        # ----------------------------------------------------

        if (
            "permisos" in mensaje_lower
            or "autorizado" in mensaje_lower
            or "rol" in mensaje_lower
            or "solo los alumnos" in mensaje_lower
        ):
            raise HTTPException(
                status_code=403,
                detail="No tienes permisos para realizar esta inscripción."
            )

        # ----------------------------------------------------
        # Error no identificado
        # ----------------------------------------------------

        print(
            "ERROR EN sp_inscribir_alumno:",
            mensaje_error
        )

        raise HTTPException(
            status_code=500,
            detail="No fue posible completar la inscripción. Intenta nuevamente."
        )


# ============================================================
# 11. MOSTRAR PÁGINA DE DETALLE
# ============================================================

@app.get("/detalle-actividad/{id_actividad}")
def pagina_detalle_actividad(id_actividad: int):
    """
    Entrega el HTML del detalle de actividad.
    """

    archivo_html = (
        BASE_DIR
        / "templates"
        / "detalle_actividad.html"
    )

    if not archivo_html.exists():
        raise HTTPException(
            status_code=404,
            detail="No se encontró el archivo detalle_actividad.html."
        )

    return FileResponse(archivo_html)


# ============================================================
# 12. VERIFICACIÓN DEL BACKEND
# ============================================================

@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "modulo": "detalle_actividad",
        "historia": "HU-007B"
    }
