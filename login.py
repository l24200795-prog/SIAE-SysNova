import time
from fastapi import FastAPI, Request, Response, HTTPException, status, Depends
from fastapi.responses import JSONResponse
from pydantic import BaseModel, EmailStr
from supabase import create_client, Client

app = FastAPI(title="SIAE Auth - SCR-001")

SUPABASE_URL = "https://rcfzefidcedatuisrfjn.supabase.co"
SUPABASE_ANON_KEY = "sb_publishable_zMtnRe-lanswQwXXsOWKIA_HSVar5pW"
supabase: Client = create_client(SUPABASE_URL, SUPABASE_ANON_KEY)

# --- CONFIGURACIÓN DE SEGURIDAD (CA-008-2 y CA-008-3) ---
MAX_INTENTOS = 5
VENTANA_BLOQUEO_SEG = 15 * 60       # 15 minutos
TIMEOUT_INACTIVIDAD_SEG = 30 * 60   # 30 minutos (cambia a 7200 para 2 horas)

# Almacén en memoria para rate-limiting (en producción usar Redis)
intentos_fallidos: dict[str, list[float]] = {}

RUTAS_POR_ROL = {
    "ADMINISTRADOR": "/panel/admin",
    "PERSONAL": "/panel/personal",
    "DOCENTE": "/panel/docente",
    "ALUMNO": "/panel/alumno",
}

class LoginRequest(BaseModel):
    correo: EmailStr
    password: str


def verificar_rate_limit(llave: str):
    """Criterio 2: Bloquea al 6to intento tras 5 fallos en 15 minutos."""
    ahora = time.time()
    historial = [t for t in intentos_fallidos.get(llave, []) if ahora - t < VENTANA_BLOQUEO_SEG]
    intentos_fallidos[llave] = historial

    if len(historial) >= MAX_INTENTOS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Acceso bloqueado temporalmente por múltiples intentos fallidos. Intente de nuevo en 15 minutos."
        )


def registrar_fallo(llave: str):
    intentos_fallidos.setdefault(llave, []).append(time.time())


# --- CRITERIO 1 y 2: ENDPOINT DE LOGIN (SCR-001) ---
@app.post("/api/auth/login")
def login(datos: LoginRequest, request: Request, response: Response):
    llave_cliente = f"{request.client.host}:{datos.correo.lower()}"
    verificar_rate_limit(llave_cliente)

    # Mensaje genérico obligatorio (no revela si falló correo o contraseña)
    error_generico = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Credenciales inválidas o usuario sin acceso."
    )

    try:
        # 1. Autenticar con Supabase Auth (signInWithPassword)
        auth_res = supabase.auth.sign_in_with_password({
            "email": datos.correo,
            "password": datos.password
        })
    except Exception:
        registrar_fallo(llave_cliente)
        raise error_generico

    if not auth_res.user or not auth_res.session:
        registrar_fallo(llave_cliente)
        raise error_generico

    # 2. Verificar estado activo y rol en public.usuario
    perfil_res = (
        supabase.table("usuario")
        .select("id_usuario, nombre, rol, activo")
        .eq("auth_user_id", auth_res.user.id)
        .single()
        .execute()
    )
    perfil = perfil_res.data

    if not perfil or not perfil.get("activo"):
        registrar_fallo(llave_cliente)
        raise error_generico

    # Limpiar historial de fallos al iniciar sesión con éxito
    intentos_fallidos.pop(llave_cliente, None)

    rol = perfil["rol"]
    ruta_destino = RUTAS_POR_ROL.get(rol, "/login")

    # 3. Emitir cookie JWT segura (HttpOnly, Secure) y cookie de actividad
    res = JSONResponse(content={
        "mensaje": "Inicio de sesión exitoso",
        "rol": rol,
        "redirect_url": ruta_destino
    })
    res.set_cookie(
        key="siae_access_token",
        value=auth_res.session.access_token,
        httponly=True,
        secure=True,          # Requiere HTTPS en producción
        samesite="lax",
        max_age=TIMEOUT_INACTIVIDAD_SEG
    )
    res.set_cookie(
        key="siae_last_activity",
        value=str(int(time.time())),
        httponly=True,
        secure=True,
        samesite="lax",
        max_age=TIMEOUT_INACTIVIDAD_SEG
    )
    return res


# --- CRITERIO 3: MIDDLEWARE DE INACTIVIDAD Y EXPIRACIÓN ---
@app.middleware("http")
async def validar_sesion_e_inactividad(request: Request, call_next):
    rutas_publicas = ["/api/auth/login", "/login", "/docs", "/openapi.json"]
    if request.url.path in rutas_publicas:
        return await call_next(request)

    token = request.cookies.get("siae_access_token")
    ultima_actividad = request.cookies.get("siae_last_activity")

    if not token or not ultima_actividad:
        return JSONResponse(
            status_code=status.HTTP_401_UNAUTHORIZED,
            content={"detail": "Sesión no iniciada o expirada", "redirect_url": "/login"}
        )

    ahora = int(time.time())
    if ahora - int(ultima_actividad) > TIMEOUT_INACTIVIDAD_SEG:
        res = JSONResponse(
            status_code=status.HTTP_401_UNAUTHORIZED,
            content={"detail": "Sesión expirada por inactividad", "redirect_url": "/login"}
        )
        res.delete_cookie("siae_access_token")
        res.delete_cookie("siae_last_activity")
        return res

    # Renovar ventana de actividad en cada petición válida (sliding expiration)
    response = await call_next(request)
    response.set_cookie(
        key="siae_last_activity",
        value=str(ahora),
        httponly=True,
        secure=True,
        samesite="lax",
        max_age=TIMEOUT_INACTIVIDAD_SEG
    )
    return response