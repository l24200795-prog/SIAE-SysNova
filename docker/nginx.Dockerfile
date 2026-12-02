# =============================================================================
# SIAE · Nginx + SPA React (Vite) — SCRUM-11
# Contexto de construcción: raíz del repositorio (ver docker-compose.yml)
#
# 1) Compila el frontend con VITE_API_URL=/api/v1 (mismo origen que Nginx).
# 2) Nginx sirve los estáticos y reenvía /api/* al backend.
# =============================================================================

FROM node:20-alpine AS build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
ARG VITE_API_URL=/api/v1
ENV VITE_API_URL=${VITE_API_URL}
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
