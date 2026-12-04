#!/bin/bash
set -e

FECHA=$(date +"%Y-%m-%d_%H-%M-%S")
BACKUP_DIR="/backups"
mkdir -p "$BACKUP_DIR"

echo "[$FECHA] Iniciando respaldo diario SIAE-SysNova..."

# 1. Volcado comprimido de la base de datos Supabase (PostgreSQL)
pg_dump "$SUPABASE_DB_URL" | gzip > "$BACKUP_DIR/siae_db_${FECHA}.sql.gz"

# 2. Respaldo comprimido del directorio de archivos (uploads)
tar -czf "$BACKUP_DIR/siae_uploads_${FECHA}.tar.gz" -C /app uploads

# 3. Rotación automática: conservar respaldos de los últimos 7 días
find "$BACKUP_DIR" -type f -mtime +7 -delete

echo "[$FECHA] Respaldo completado: siae_db_${FECHA}.sql.gz y siae_uploads_${FECHA}.tar.gz"