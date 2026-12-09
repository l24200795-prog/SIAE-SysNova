
#!/bin/bash

set -Eeuo pipefail

# ==========================================
# SIAE-SYSNOVA - MONITOREO DE DISCO
# RIES-005
# ==========================================

UMBRAL=80
DIRECTORIO="/backups"
FECHA=$(date +"%Y-%m-%d %H:%M:%S")

# Verificar que exista el directorio
if [ ! -d "$DIRECTORIO" ]; then
    echo "[$FECHA] ERROR: No existe $DIRECTORIO"
    exit 1
fi

# Obtener porcentaje de almacenamiento utilizado
USO_ACTUAL=$(df -P "$DIRECTORIO" | awk 'NR==2 {gsub("%",""); print $5}')

# Validar resultado
if ! [[ "$USO_ACTUAL" =~ ^[0-9]+$ ]]; then
    echo "[$FECHA] ERROR: No se pudo obtener el uso del disco."
    exit 1
fi

echo "[$FECHA] Uso de almacenamiento local: ${USO_ACTUAL}%"

# Comprobar umbral del 80%
if [ "$USO_ACTUAL" -ge "$UMBRAL" ]; then

    MENSAJE="ALERTA PREVENTIVA [RIES-005]: El volumen de almacenamiento alcanzó ${USO_ACTUAL}% (umbral: ${UMBRAL}%). Libere respaldos antiguos o amplíe el volumen."

    echo "$MENSAJE" | tee -a "$DIRECTORIO/alertas_disco.log"

    # Notificación opcional mediante webhook
    if [ -n "${ALERT_WEBHOOK_URL:-}" ]; then

        curl --fail --silent --show-error \
            -X POST \
            -H "Content-Type: application/json" \
            -d "{\"content\":\"$MENSAJE\"}" \
            "$ALERT_WEBHOOK_URL" \
            || echo "[$FECHA] ERROR: No se pudo enviar la notificación."

    fi

else
    echo "[$FECHA] Estado normal: almacenamiento por debajo del umbral."
fi

