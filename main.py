
import os
import re
from pathlib import Path as FilePath
from typing import Optional

from dotenv import load_dotenv
from fastapi import (
    FastAPI,
    HTTPException,
    Path,
    Query,
    Request
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
import jwt
from jwt.exceptions import ExpiredSignatureError, InvalidTokenError
from supabase import Client, create_client


# =========================================================
# 1. CONFIGURACIÓN
# =========================================================

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY")
JWT_SECRET = os.getenv("JWT_SECRET")
JWT_ALGORITHM = "HS256"

if not SUPABASE_URL or not SUPABASE_ANON_KEY:
    raise RuntimeError(
        "Faltan SUPABASE_URL o SUPABASE_ANON_KEY en .env"
    )

if not JWT_SECRET:
    raise RuntimeError(
        "Falta JWT_SECRET en el archivo .env"
    )

supabase: Client = create_client(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
)

BASE_DIR = FilePath(__file__).resolve().parent

app = FastAPI(
    title="SIAE - Ventanilla y Portal del Estudiante"
)


# =========================================================
# 2. CORS
# =========================================================

ORIGENES_PERMITIDOS = [
    origen.strip()
    for origen in os.getenv(
        "CORS_ORIGINS",
        "http://127.0.0.1:5500,"
        "http://localhost:5500,"
        "http://127.0.0.1:8000,"
        "http://localhost:8000"
    ).split(",")
    if origen.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGENES_PERMITIDOS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"]
)


# =========================================================
# 3. ARCHIVOS ESTÁTICOS
# =========================================================

CARPETA_JS = BASE_DIR / "js"
CARPETA_TEMPLATES = BASE_DIR / "templates"

if not CARPETA_JS.exists():
    raise RuntimeError(
        f"No existe la carpeta JavaScript: {CARPETA_JS}"
    )

if not CARPETA_TEMPLATES.exists():
    raise RuntimeError(
        f"No existe la carpeta templates: {CARPETA_TEMPLATES}"
    )

app.mount(
    "/js",
    StaticFiles(directory=CARPETA_JS),
    name="js"
)

app.mount(
    "/templates",
    StaticFiles(directory=CARPETA_TEMPLATES),
    name="templates"
)


# =========================================================
# 4. FUNCIONES DE CONSULTA
# =========================================================

def ejecutar_consulta(consulta, descripcion):
    """
    Ejecuta una consulta y evita convertir errores de
    permisos o conexión en falsos resultados 404.
    """

    try:
        return consulta.execute()

    except Exception as exc:
        mensaje = str(exc)

        print(
            f"ERROR SUPABASE [{descripcion}]: {mensaje}"
        )

        if (
            "permission denied" in mensaje.lower()
            or "row-level security" in mensaje.lower()
            or "42501" in mensaje
            or "403" in mensaje
        ):
            raise HTTPException(
                status_code=403,
                detail=(
                    f"Supabase bloqueó la consulta de {descripcion}. "
                    "Revisa las políticas RLS y los permisos."
                )
            )

        raise HTTPException(
            status_code=502,
            detail=(
                f"No fue posible consultar {descripcion} "
                "en Supabase."
            )
        )


def obtener_creditos_requeridos():
    """
    Lee CREDITOS_MINIMOS_EXTRAESCOLAR.
    No deja fijo el valor de créditos en el código.
    """

    resultado = ejecutar_consulta(
        supabase.table("parametro_sistema")
        .select("clave, valor")
        .eq(
            "clave",
            "CREDITOS_MINIMOS_EXTRAESCOLAR"
        )
        .limit(1),
        "parámetro de créditos"
    )

    if not resultado.data:
        raise HTTPException(
            status_code=500,
            detail=(
                "No se encontró el parámetro "
                "CREDITOS_MINIMOS_EXTRAESCOLAR."
            )
        )

    try:
        return float(resultado.data[0]["valor"])
    except (ValueError, TypeError, KeyError):
        raise HTTPException(
            status_code=500,
            detail="El parámetro de créditos tiene un valor inválido."
        )


def obtener_estudiante_por_numero(numero_control):
    """
    Consulta estudiantes y posteriormente su usuario asociado.
    """

    resultado_estudiante = ejecutar_consulta(
        supabase.table("estudiantes")
        .select(
            "numero_control, nombre, carrera, "
            "correo_institucional, activo"
        )
        .eq("numero_control", numero_control)
        .limit(1),
        "tabla estudiantes"
    )

    if not resultado_estudiante.data:
        return None

    estudiante = resultado_estudiante.data[0]

    if estudiante.get("activo") is not True:
        return None

    resultado_usuario = ejecutar_consulta(
        supabase.table("usuario")
        .select(
            "id_usuario, numero_control, nombre, "
            "correo, rol, activo, auth_user_id"
        )
        .eq("numero_control", numero_control)
        .eq("rol", "ALUMNO")
        .eq("activo", True)
        .limit(1),
        "tabla usuario"
    )

    if not resultado_usuario.data:
        return None

    usuario = resultado_usuario.data[0]

    return estudiante, usuario


def obtener_historial_inscripciones(id_usuario):
    """
    Consulta inscripciones, actividades y periodos.
    Respeta la relación compuesta entre id_actividad
    e id_periodo.
    """

    resultado = ejecutar_consulta(
        supabase.table("inscripcion")
        .select(
            "id_inscripcion, id_usuario, "
            "id_actividad, id_periodo, estado, "
            "creditos_otorgados, porcentaje_asistencia, "
            "evidencia_cumplida"
        )
        .eq("id_usuario", id_usuario)
        .order("id_periodo", desc=True),
        "tabla inscripcion"
    )

    inscripciones = resultado.data or []

    if not inscripciones:
        return []

    ids_actividades = list({
        fila["id_actividad"]
        for fila in inscripciones
    })

    ids_periodos = list({
        fila["id_periodo"]
        for fila in inscripciones
    })

    resultado_actividades = ejecutar_consulta(
        supabase.table("actividad")
        .select(
            "id_actividad, id_periodo, nombre, dias, horario"
        )
        .in_("id_actividad", ids_actividades),
        "tabla actividad"
    )

    resultado_periodos = ejecutar_consulta(
        supabase.table("periodo")
        .select("id_periodo, nombre, estado")
        .in_("id_periodo", ids_periodos),
        "tabla periodo"
    )

    actividades = {
        (
            fila["id_actividad"],
            fila["id_periodo"]
        ): fila
        for fila in (resultado_actividades.data or [])
    }

    periodos = {
        fila["id_periodo"]: fila
        for fila in (resultado_periodos.data or [])
    }

    equivalencias = {
        "Acreditado": "ACREDITADO",
        "Inscrito": "CURSANDO",
        "No Acreditado": "NO ACREDITADO",
        "Baja": "BAJA"
    }

    talleres = []

    for inscripcion in inscripciones:

        clave_actividad = (
            inscripcion["id_actividad"],
            inscripcion["id_periodo"]
        )

        actividad = actividades.get(
            clave_actividad,
            {}
        )

        periodo = periodos.get(
            inscripcion["id_periodo"],
            {}
        )

        estado_original = (
            inscripcion.get("estado") or ""
        ).strip()

        estatus = equivalencias.get(
            estado_original,
            estado_original.upper()
        )

        # El crédito válido es el registrado en la inscripción.
        # No se utiliza actividad.creditos_valor.
        creditos = 0.0

        if estado_original == "Acreditado":
            creditos = float(
                inscripcion.get("creditos_otorgados") or 0
            )

        talleres.append({
            "nombre_taller": actividad.get(
                "nombre",
                "Actividad no disponible"
            ),
            "categoria": "Extraescolar",
            "periodo": periodo.get(
                "nombre",
                "Sin periodo"
            ),
            "creditos": creditos,
            "estatus": estatus
        })

    return talleres


def calcular_creditos_acreditados(talleres):
    return round(
        sum(
            taller["creditos"]
            for taller in talleres
            if taller["estatus"] == "ACREDITADO"
        ),
        1
    )


def construir_datos_alumno(estudiante, usuario):
    return {
        "numero_control": estudiante.get("numero_control"),
        "nombre_completo": estudiante.get("nombre"),
        "carrera": estudiante.get("carrera"),
        "semestre": None,
        "correo_institucional": estudiante.get(
            "correo_institucional"
        ),
        "estatus_academico": "ACTIVO",
        "id_usuario": usuario.get("id_usuario")
    }


# =========================================================
# 5. VISTAS HTML
# =========================================================

@app.get("/")
@app.get("/main")
@app.get("/ventanilla")
def vista_ventanilla():
    archivo = CARPETA_TEMPLATES / "ventanilla.html"

    if not archivo.exists():
        raise HTTPException(
            status_code=404,
            detail="No se encontró ventanilla.html"
        )

    return FileResponse(archivo)


@app.get(
    "/estudiante/dashboard",
    response_class=FileResponse
)
def vista_dashboard_estudiante():
    archivo = (
        CARPETA_TEMPLATES /
        "dashboard_estudiante.html"
    )

    if not archivo.exists():
        raise HTTPException(
            status_code=404,
            detail="No se encontró dashboard_estudiante.html"
        )

    return FileResponse(archivo)


# =========================================================
# 6. API DE VENTANILLA
# =========================================================

@app.get("/api/ventanilla/expediente/{numero_control}")
def consultar_expediente(
    numero_control: str = Path(
        ...,
        min_length=8,
        max_length=8,
        pattern=r"^\d{8}$"
    )
):

    if not re.fullmatch(r"\d{8}", numero_control):
        raise HTTPException(
            status_code=400,
            detail=(
                "El Número de Control debe tener "
                "exactamente 8 dígitos."
            )
        )

    datos = obtener_estudiante_por_numero(
        numero_control
    )

    if not datos:
        raise HTTPException(
            status_code=404,
            detail=(
                "No se encontró un estudiante activo "
                "con una cuenta ALUMNO activa asociada."
            )
        )

    estudiante, usuario = datos

    talleres = obtener_historial_inscripciones(
        usuario["id_usuario"]
    )

    saldo_creditos = calcular_creditos_acreditados(
        talleres
    )

    creditos_requeridos = obtener_creditos_requeridos()

    alumno = construir_datos_alumno(
        estudiante,
        usuario
    )

    return {
        "alumno": alumno,
        "talleres": talleres,
        "saldo_creditos": saldo_creditos,
        "creditos_requeridos": creditos_requeridos
    }


# =========================================================
# 7. AUTENTICACIÓN JWT
# =========================================================

def extraer_token_jwt(request: Request):

    auth_header = request.headers.get("Authorization")

    if (
        auth_header
        and auth_header.lower().startswith("bearer ")
    ):
        token = auth_header.split(" ", 1)[1].strip()

        if token:
            return token

    for nombre_cookie in (
        "siae_token",
        "access_token",
        "token"
    ):
        token = request.cookies.get(nombre_cookie)

        if token:
            return token

    raise HTTPException(
        status_code=401,
        detail="No autenticado: falta token JWT."
    )


def validar_token_jwt(request: Request):

    token = extraer_token_jwt(request)

    try:
        return jwt.decode(
            token,
            JWT_SECRET,
            algorithms=[JWT_ALGORITHM],
            options={
                "require": ["exp"]
            }
        )

    except ExpiredSignatureError:
        raise HTTPException(
            status_code=401,
            detail="El token ha expirado."
        )

    except InvalidTokenError:
        raise HTTPException(
            status_code=401,
            detail="Token JWT inválido."
        )


# =========================================================
# 8. API DEL EXPEDIENTE PERSONAL
# =========================================================

@app.get("/api/estudiante/mi-expediente")
def obtener_mi_expediente(
    request: Request,
    numero_control_param: Optional[str] = Query(
        None,
        alias="numero_control"
    ),
    id_usuario_param: Optional[str] = Query(
        None,
        alias="id_usuario"
    )
):

    payload = validar_token_jwt(request)

    id_usuario_token = payload.get("id_usuario")
    rol_token = (payload.get("rol") or "").upper()

    if not id_usuario_token:
        raise HTTPException(
            status_code=401,
            detail="El token no contiene id_usuario."
        )

    # Protección contra IDOR.
    if (
        id_usuario_param is not None
        and str(id_usuario_param) != str(id_usuario_token)
    ):
        raise HTTPException(
            status_code=403,
            detail="No puedes consultar otro id_usuario."
        )

    resultado_usuario = ejecutar_consulta(
        supabase.table("usuario")
        .select(
            "id_usuario, numero_control, rol, activo"
        )
        .eq("id_usuario", id_usuario_token)
        .limit(1),
        "validación de usuario"
    )

    if not resultado_usuario.data:
        raise HTTPException(
            status_code=404,
            detail="Usuario no encontrado."
        )

    usuario = resultado_usuario.data[0]

    if usuario.get("activo") is not True:
        raise HTTPException(
            status_code=403,
            detail="La cuenta está inactiva."
        )

    if usuario.get("rol") != "ALUMNO":
        raise HTTPException(
            status_code=403,
            detail="Acceso exclusivo para alumnos."
        )

    if rol_token and rol_token != "ALUMNO":
        raise HTTPException(
            status_code=403,
            detail="El rol del token no está autorizado."
        )

    numero_control_real = str(
        usuario.get("numero_control") or ""
    )

    if not numero_control_real:
        raise HTTPException(
            status_code=404,
            detail="La cuenta no tiene Número de Control."
        )

    # Protección contra modificación de matrícula.
    if (
        numero_control_param is not None
        and numero_control_param.strip() != numero_control_real
    ):
        raise HTTPException(
            status_code=403,
            detail="No puedes consultar otra matrícula."
        )

    resultado_estudiante = ejecutar_consulta(
        supabase.table("estudiantes")
        .select(
            "numero_control, nombre, carrera, "
            "correo_institucional, activo"
        )
        .eq("numero_control", numero_control_real)
        .limit(1),
        "expediente del alumno"
    )

    if not resultado_estudiante.data:
        raise HTTPException(
            status_code=404,
            detail="Expediente estudiantil no encontrado."
        )

    estudiante = resultado_estudiante.data[0]

    if estudiante.get("activo") is not True:
        raise HTTPException(
            status_code=403,
            detail="El expediente está inactivo."
        )

    talleres = obtener_historial_inscripciones(
        usuario["id_usuario"]
    )

    acreditados = calcular_creditos_acreditados(
        talleres
    )

    # En este sistema las inscripciones generan créditos
    # solamente cuando se acreditan.
    inscritos = 0.0

    creditos_requeridos = obtener_creditos_requeridos()

    pendientes = round(
        max(0.0, creditos_requeridos - acreditados),
        1
    )

    alumno = construir_datos_alumno(
        estudiante,
        usuario
    )

    return {
        "alumno": alumno,
        "tarjetas": {
            "acreditados": acreditados,
            "inscritos": inscritos,
            "pendientes": pendientes,
            "creditos_requeridos": creditos_requeridos
        },
        "talleres": talleres
    }


# =========================================================
# 9. DIAGNÓSTICO TEMPORAL
# =========================================================

# Esta ruta es únicamente para desarrollo.
# Eliminarla antes de publicar el sistema.

if os.getenv("ENVIRONMENT", "development") == "development":

    @app.get(
        "/api/diagnostico/estudiante/{numero_control}"
    )
    def diagnostico_estudiante(
        numero_control: str = Path(
            ...,
            min_length=8,
            max_length=8,
            pattern=r"^\d{8}$"
        )
    ):

        resultado_estudiante = ejecutar_consulta(
            supabase.table("estudiantes")
            .select(
                "numero_control, nombre, activo"
            )
            .eq("numero_control", numero_control)
            .limit(1),
            "diagnóstico estudiantes"
        )

        resultado_usuario = ejecutar_consulta(
            supabase.table("usuario")
            .select(
                "id_usuario, numero_control, rol, activo"
            )
            .eq("numero_control", numero_control)
            .limit(1),
            "diagnóstico usuario"
        )

        return {
            "estudiantes": resultado_estudiante.data,
            "usuarios": resultado_usuario.data
        }
