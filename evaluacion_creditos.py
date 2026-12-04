

# =========================================
# SIAE - SISTEMA INTEGRAL DE ACTIVIDADES
# EXTRAESCOLARES
# =========================================

import os

from flask import Flask, render_template
from dotenv import load_dotenv

# Cargar variables del archivo .env
load_dotenv()

app = Flask(__name__)

# Obtener configuración de Supabase
SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY")


# =========================================
# VALIDAR CONFIGURACIÓN
# =========================================

if not SUPABASE_URL or not SUPABASE_ANON_KEY:
    raise RuntimeError(
        "Falta SUPABASE_URL o SUPABASE_ANON_KEY en el archivo .env"
    )


# =========================================
# CONFIGURACIÓN PARA LAS PLANTILLAS
# =========================================

def configuracion_supabase():
    return {
        "supabase_url": SUPABASE_URL,
        "supabase_anon_key": SUPABASE_ANON_KEY
    }


# =========================================
# EVALUACIÓN DE CRÉDITOS
# =========================================

@app.route("/")
def evaluacion_creditos():
    return render_template(
        "evaluacion_creditos.html",
        **configuracion_supabase()
    )


# =========================================
# CONSTANCIAS
# =========================================

@app.route("/constancias")
def constancias():
    return render_template(
        "constancias.html",
        **configuracion_supabase()
    )


# =========================================
# INICIAR SERVIDOR
# =========================================

if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True
    )
