import os
from pathlib import Path as FilePath
import re
from typing import Optional
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Path, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
import jwt
from supabase import Client, create_client

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY")
JWT_SECRET = os.getenv("JWT_SECRET", "tu_secreto_super_seguro")
JWT_ALGORITHM = "HS256"

if not SUPABASE_URL or not SUPABASE_ANON_KEY:
    raise RuntimeError("Faltan SUPABASE_URL o SUPABASE_ANON_KEY en el archivo .env")

supabase: Client = create_client(SUPABASE_URL, SUPABASE_ANON_KEY)

BASE_DIR = FilePath(__file__).resolve().parent

app = FastAPI(title="SIAE - Módulo Ventanilla y Portal Estudiante (Supabase API)")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/js", StaticFiles(directory=BASE_DIR / "js"), name="js")
app.mount("/templates", StaticFiles(directory=BASE_DIR / "templates"), name="templates")


@app.get("/")
@app.get("/main")
@app.get("/ventanilla")
def vista_ventanilla():
    return FileResponse(BASE_DIR / "templates" / "ventanilla.html")


@app.get("/estudiante/dashboard", response_class=FileResponse)
def vista_dashboard_estudiante():
    return FileResponse(BASE_DIR / "templates" / "dashboard_estudiante.html")


@app.get("/api/ventanilla/expediente/{numero_control}")
def consultar_expediente(
    numero_control: str = Path(..., min_length=8, max_length=8, pattern=r"^\d{8}$")
):
    # FA-2: Validación de formato en servidor
    if not re.match(r"^\d{8}$", numero_control):
        raise HTTPException(
            status_code=400,
            detail="El Número de Control debe tener exactamente 8 dígitos numéricos.",
        )

    try:
        # 1. Consultar ficha general del alumno
        res_alumno = (
            supabase.table("alumno")
            .select(
                "numero_control, nombre_completo, carrera, semestre, correo_institucional, estatus_academico"
            )
            .eq("numero_control", numero_control)
            .execute()
        )

        # CA-003-2: Estudiante no localizado
        if not res_alumno.data:
            raise HTTPException(
                status_code=404,
                detail="Estudiante no localizado en la base de datos",
            )

        alumno = res_alumno.data[0]

        # 2. Consultar historial de inscripciones con relación a la tabla taller
        res_talleres = (
            supabase.table("inscripcion_taller")
            .select(
                "periodo, estatus, taller(nombre_taller, categoria, creditos)"
            )
            .eq("numero_control", numero_control)
            .order("periodo", desc=True)
            .execute()
        )

        talleres = []
        for row in res_talleres.data or []:
            info_taller = row.get("taller") or {}
            talleres.append(
                {
                    "nombre_taller": info_taller.get("nombre_taller", "Sin nombre"),
                    "categoria": info_taller.get("categoria", "—"),
                    "creditos": float(info_taller.get("creditos", 0)),
                    "periodo": row.get("periodo", "—"),
                    "estatus": row.get("estatus", "—"),
                }
            )

        # Calcular saldo únicamente con talleres ACREDITADOS
        saldo_creditos = round(
            sum(t["creditos"] for t in talleres if t["estatus"] == "ACREDITADO"),
            1,
        )

        # CA-003-1: Respuesta completa
        return {
            "alumno": alumno,
            "talleres": talleres,
            "saldo_creditos": saldo_creditos,
            "creditos_requeridos": 5.0,
        }

    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Error al consultar Supabase: {exc}",
        )


def _extraer_token_jwt(request: Request) -> str:
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.lower().startswith("bearer "):
        return auth_header.split(" ", 1)[1].strip()

    for nombre_cookie in ("siae_token", "access_token", "token"):
        token_cookie = request.cookies.get(nombre_cookie)
        if token_cookie:
            return token_cookie

    raise HTTPException(status_code=401, detail="No autenticado: falta token JWT")


@app.get("/api/estudiante/mi-expediente")
def obtener_mi_expediente(
    request: Request,
    numero_control_param: Optional[str] = Query(None, alias="numero_control"),
    id_usuario_param: Optional[str] = Query(None, alias="id_usuario"),
):
    token = _extraer_token_jwt(request)
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="El token ha expirado")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Token JWT inválido")

    id_usuario_token = payload.get("id_usuario")
    rol = (payload.get("rol") or "").upper()

    if not id_usuario_token:
        raise HTTPException(status_code=401, detail="Token sin id_usuario")
    if rol and rol != "ALUMNO":
        raise HTTPException(status_code=403, detail="Acceso exclusivo para alumnos")

    # CA-007-2: Bloqueo Anti-IDOR si alteran query params
    if id_usuario_param and str(id_usuario_param) != str(id_usuario_token):
        raise HTTPException(
            status_code=403,
            detail="Acceso denegado (403 Forbidden): no puedes consultar otro id_usuario",
        )

    try:
        res_alumno = (
            supabase.table("alumno")
            .select(
                "numero_control, nombre_completo, carrera, semestre, correo_institucional, estatus_academico, id_usuario"
            )
            .eq("id_usuario", id_usuario_token)
            .execute()
        )
        if not res_alumno.data:
            raise HTTPException(status_code=404, detail="Alumno no encontrado")

        alumno = res_alumno.data[0]
        numero_control_real = str(alumno["numero_control"])

        if numero_control_param and str(numero_control_param).strip() != numero_control_real:
            raise HTTPException(
                status_code=403,
                detail="Acceso denegado (403 Forbidden): matrícula distinta a tu expediente",
            )

        res_talleres = (
            supabase.table("inscripcion_taller")
            .select("periodo, estatus, taller(nombre_taller, categoria, creditos)")
            .eq("numero_control", numero_control_real)
            .order("periodo", desc=True)
            .execute()
        )

        talleres = []
        for row in res_talleres.data or []:
            info_taller = row.get("taller") or {}
            talleres.append(
                {
                    "nombre_taller": info_taller.get("nombre_taller", "Sin nombre"),
                    "categoria": info_taller.get("categoria", "—"),
                    "creditos": float(info_taller.get("creditos", 0)),
                    "periodo": row.get("periodo", "—"),
                    "estatus": row.get("estatus", "—"),
                }
            )

        acreditados = round(
            sum(t["creditos"] for t in talleres if (t["estatus"] or "").upper() == "ACREDITADO"),
            1,
        )
        inscritos = round(
            sum(
                t["creditos"]
                for t in talleres
                if (t["estatus"] or "").upper() in ("INSCRITO", "CURSANDO")
            ),
            1,
        )
        pendientes = round(max(0.0, 5.0 - acreditados), 1)

        return {
            "alumno": alumno,
            "tarjetas": {
                "acreditados": acreditados,
                "inscritos": inscritos,
                "pendientes": pendientes,
                "creditos_requeridos": 5.0,
            },
            "talleres": talleres,
        }

    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Error en Supabase: {exc}")
    