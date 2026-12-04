
import os
from flask import Flask, render_template
from dotenv import load_dotenv

# =====================================
# CONFIGURACIÓN INICIAL
# =====================================

# Cargar variables de entorno
load_dotenv()

# Inicializar aplicación Flask
app = Flask(__name__)

# Obtener configuración pública de Supabase
SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY")


# =====================================
# RUTA PRINCIPAL
# =====================================

@app.route("/")
def evaluacion_creditos():

    # Verificar configuración
    if not SUPABASE_URL or not SUPABASE_ANON_KEY:
        return "Error: faltan las variables de configuración de Supabase en .env", 500

    return render_template(
        "evaluacion_creditos.html",
        supabase_url=SUPABASE_URL,
        supabase_anon_key=SUPABASE_ANON_KEY
    )


# =====================================
# EJECUTAR SERVIDOR
# =====================================

if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True
    )
