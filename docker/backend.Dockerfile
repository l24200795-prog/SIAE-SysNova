# =============================================================================
# SIAE · Backend (Node.js + Express + TypeScript) — SCRUM-11
# Contexto de construcción: ./backend (ver docker-compose.yml)
# =============================================================================

# --- 1) Compilar TypeScript → dist/ -------------------------------------------
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# --- 2) Imagen final: solo dependencias de producción + dist/ -----------------
FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist

# Carpeta de archivos de Multer; en Compose se monta el volumen "uploads" aquí.
RUN mkdir -p uploads/materiales uploads/constancias && chown -R node:node uploads

# Sin privilegios de root dentro del contenedor.
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
