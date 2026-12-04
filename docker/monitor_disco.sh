#!/bin/bash

UMBRAL=80
USO_ACTUAL=$(df -P /backups | awk 'NR==2 {gsub("%",""); print $5}')
FECHA=$(date +"%Y-%m-%d %H:%M:%S")

echo "[$FECHA] Uso de almacenamiento local: ${USO_ACTUAL}%"

if [ "$USO_ACTUAL" -ge "$UMBRAL" ]; then
  MENSAJE="ALERTA PREVENTIVA [RIES-005]: El volumen de almacenamiento alcanzó ${USO_ACTUAL}% (umbral: ${UMBRAL}%). Libere respaldos antiguos o amplíe el volumen."
  echo "$MENSAJE" >> /backups/alertas_disco.log
  echo "$MENSAJE" >&2

  # Opcional: envío de notificación por webhook (Discord/Slack/n8n) si está configurado
  if [ -n "$ALERT_WEBHOOK_URL" ]; then
    curl -s -X POST -H "Content-Type: application/json" \
      -d "{\"content\": \"$MENSAJE\"}" "$ALERT_WEBHOOK_URL" > /dev/null
  fi
fi