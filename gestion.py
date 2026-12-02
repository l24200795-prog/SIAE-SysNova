import os

from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request
from postgrest.exceptions import APIError
from supabase import Client, create_client

# ==========================================
# CONFIGURACIÓN
# ==========================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

load_dotenv(os.path.join(BASE_DIR, ".env"))

app = Flask(__name__, static_folder='.', static_url_path='')

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise RuntimeError(
        "Faltan SUPABASE_URL o SUPABASE_KEY en el archivo .env"
    )

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)


# ==========================================
# FUNCIONES AUXILIARES
# ==========================================

def obtener_datos():
    """Obtiene los datos JSON de la petición."""
    return request.get_json(silent=True) or {}


def validar_texto(valor):
    """Valida que el valor sea texto y elimina espacios."""
    return valor.strip() if isinstance(valor, str) else ""


def respuesta_error_supabase(error):
    """Registra y devuelve información del error de Supabase."""

    app.logger.error(
        "ERROR SUPABASE | Código: %s | Mensaje: %s | "
        "Detalles: %s | Sugerencia: %s",
        getattr(error, "code", None),
        getattr(error, "message", None),
        getattr(error, "details", None),
        getattr(error, "hint", None)
    )

    if getattr(error, "code", None) == "23505":
        return jsonify({
            "error": "Ya existe un expediente con ese Número de Control.",
            "codigo": "23505"
        }), 409

    if getattr(error, "code", None) == "42501":
        return jsonify({
            "error": "Supabase rechazó la operación por falta de permisos o por una política RLS.",
            "codigo": "42501"
        }), 403

    return jsonify({
        "error": "No fue posible completar la operación en la base de datos.",
        "codigo": getattr(error, "code", None),
        "detalle": getattr(error, "message", str(error))
    }), 400


def respuesta_error_interno(mensaje, error):
    """Registra errores inesperados sin exponer información sensible."""

    app.logger.exception(mensaje)

    return jsonify({
        "error": mensaje
    }), 500


# ==========================================
# PÁGINA PRINCIPAL
# ==========================================

@app.route('/')
def index():
    return render_template('gestion.html')


# ==========================================
# CONSULTAR EXPEDIENTES
# ==========================================

@app.route('/api/estudiantes', methods=['GET'])
def obtener_estudiantes():

    try:
        response = (
            supabase.table('estudiantes')
            .select('*')
            .order('numero_control')
            .execute()
        )

        return jsonify(response.data), 200

    except APIError as e:
        return respuesta_error_supabase(e)

    except Exception:
        app.logger.exception("Error al consultar estudiantes")

        return jsonify({
            "error": "Error interno al consultar los expedientes."
        }), 500


# ==========================================
# ALTA DE EXPEDIENTES
# ==========================================

@app.route('/api/estudiantes', methods=['POST'])
def registrar_estudiante():

    data = obtener_datos()

    numero_control = validar_texto(data.get('numero_control'))
    nombre = validar_texto(data.get('nombre'))
    carrera = validar_texto(data.get('carrera'))
    correo = validar_texto(data.get('correo_institucional'))

    creditos = data.get('creditos_acumulados', 0)

    # Validar campos obligatorios
    if not all([numero_control, nombre, carrera, correo]):
        return jsonify({
            "error": "Todos los campos obligatorios deben completarse."
        }), 400

    # Validar créditos
    if type(creditos) is not int or creditos < 0:
        return jsonify({
            "error": "Los créditos deben ser un número entero igual o mayor que cero."
        }), 400

    # Validar formato básico del correo
    if '@' not in correo or '.' not in correo.split('@')[-1]:
        return jsonify({
            "error": "El correo institucional no tiene un formato válido."
        }), 400

    nuevo_estudiante = {
        "numero_control": numero_control,
        "nombre": nombre,
        "carrera": carrera,
        "correo_institucional": correo,
        "creditos_acumulados": creditos,
        "activo": True
    }

    try:
        response = (
            supabase.table('estudiantes')
            .insert(nuevo_estudiante)
            .execute()
        )

        return jsonify({
            "mensaje": "Expediente registrado exitosamente.",
            "estudiante": response.data[0] if response.data else None
        }), 201

    except APIError as e:
        return respuesta_error_supabase(e)

    except Exception:
        app.logger.exception("Error al registrar estudiante")

        return jsonify({
            "error": "Error interno al registrar el expediente."
        }), 500


# ==========================================
# EDICIÓN DE EXPEDIENTES
# ==========================================

@app.route('/api/estudiantes/<numero_control>', methods=['PUT'])
def actualizar_estudiante(numero_control):

    data = obtener_datos()

    nombre = validar_texto(data.get('nombre'))
    carrera = validar_texto(data.get('carrera'))
    correo = validar_texto(data.get('correo_institucional'))

    if not all([nombre, carrera, correo]):
        return jsonify({
            "error": "Nombre, Carrera y Correo Institucional son obligatorios."
        }), 400

    if '@' not in correo or '.' not in correo.split('@')[-1]:
        return jsonify({
            "error": "El correo institucional no tiene un formato válido."
        }), 400

    try:
        # Comprobar existencia
        consulta = (
            supabase.table('estudiantes')
            .select('numero_control')
            .eq('numero_control', numero_control)
            .execute()
        )

        if not consulta.data:
            return jsonify({
                "error": "Expediente no encontrado."
            }), 404

        # No modificar Número de Control ni créditos
        datos_actualizados = {
            "nombre": nombre,
            "carrera": carrera,
            "correo_institucional": correo
        }

        supabase.table('estudiantes') \
            .update(datos_actualizados) \
            .eq('numero_control', numero_control) \
            .execute()

        return jsonify({
            "mensaje": (
                "Expediente actualizado correctamente. "
                "El Número de Control y los créditos se conservaron."
            )
        }), 200

    except APIError as e:
        return respuesta_error_supabase(e)

    except Exception:
        app.logger.exception("Error al actualizar estudiante")

        return jsonify({
            "error": "Error interno al actualizar el expediente."
        }), 500


# ==========================================
# BAJA LÓGICA Y REACTIVACIÓN
# ==========================================

@app.route('/api/estudiantes/<numero_control>/baja', methods=['PATCH'])
def baja_logica_estudiante(numero_control):

    data = obtener_datos()

    nuevo_estado = data.get('activo')

    if not isinstance(nuevo_estado, bool):
        return jsonify({
            "error": "Debe especificarse el estado activo como true o false."
        }), 400

    try:
        consulta = (
            supabase.table('estudiantes')
            .select('numero_control')
            .eq('numero_control', numero_control)
            .execute()
        )

        if not consulta.data:
            return jsonify({
                "error": "Expediente no encontrado."
            }), 404

        supabase.table('estudiantes') \
            .update({"activo": nuevo_estado}) \
            .eq('numero_control', numero_control) \
            .execute()

        accion = (
            "reactivado"
            if nuevo_estado
            else "dado de baja lógica"
        )

        return jsonify({
            "mensaje": (
                f"El expediente {numero_control} ha sido {accion}. "
                "Su información permanece conservada."
            ),
            "activo": nuevo_estado
        }), 200

    except APIError as e:
        return respuesta_error_supabase(e)

    except Exception:
        app.logger.exception("Error al procesar baja lógica")

        return jsonify({
            "error": "Error interno al procesar la baja lógica."
        }), 500


# ==========================================
# INICIAR SERVIDOR
# ==========================================

if __name__ == '__main__':
    app.run(debug=True)
