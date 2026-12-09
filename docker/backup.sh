
#!/bin/bash

set -Eeuo pipefail

# ==========================================
# SIAE-SYSNOVA - RESPALDOS AUTOMATICOS
# RNF-009
# ==========================================

FECHA=$(date +"%Y-%m-%d_%H-%M-%S")
BACKUP_DIR="/backups"
UPLOADS_DIR="/app/uploads"

mkdir -p "$BACKUP_DIR"

echo "[$FECHA] Iniciando respaldo diario SIAE-SysNova..."

# Validar conexión a PostgreSQL
if [ -z "${SUPABASE_DB_URL:-}" ]; then
    echo "ERROR: SUPABASE_DB_URL no está configurada."
    exit 1
fi

# Validar directorio de archivos
if [ ! -d "$UPLOADS_DIR" ]; then
    echo "ERROR: No existe el directorio $UPLOADS_DIR"
    exit 1
fi

# 1. Respaldo PostgreSQL
echo "Generando respaldo de PostgreSQL..."

ARCHIVO_DB="$BACKUP_DIR/siae_db_${FECHA}.sql.gz"

pg_dump "$SUPABASE_DB_URL" | gzip > "$ARCHIVO_DB"

if [ ! -s "$ARCHIVO_DB" ]; then
    echo "ERROR: El respaldo de PostgreSQL está vacío."
    exit 1
fi

# 2. Respaldo de archivos
echo "Generando respaldo de uploads..."

ARCHIVO_UPLOADS="$BACKUP_DIR/siae_uploads_${FECHA}.tar.gz"

tar -czf "$ARCHIVO_UPLOADS" -C /app uploads

if [ ! -s "$ARCHIVO_UPLOADS" ]; then
    echo "ERROR: El respaldo de archivos está vacío."
    exit 1
fi

# 3. Verificar integridad de archivos comprimidos
gzip -t "$ARCHIVO_DB"
gzip -t "$ARCHIVO_UPLOADS"

# 4. Rotación: conservar respaldos durante 7 días
find "$BACKUP_DIR" -type f \
    \( -name "siae_db_*.sql.gz" -o -name "siae_uploads_*.tar.gz" \) \
    -mtime +7 -delete

echo "[$FECHA] RESPALDO COMPLETADO CORRECTAMENTE."
echo "Base de datos: $ARCHIVO_DB"
echo "Archivos: $ARCHIVO_UPLOADS"

