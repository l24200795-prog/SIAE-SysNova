# SIAE · Sistema de Información e Histórico Digital de Créditos Complementarios

Plataforma web del **Departamento de Actividades Extraescolares del Instituto Tecnológico de Pachuca (ITP)** para administrar talleres extraescolares, inscripciones concurrentes, avance académico, cómputo automático de créditos complementarios y emisión de constancias con folio y QR.

Desarrollado por el equipo **SYS NOVA** · Proyecto Jira **SysNova II** (clave `SCRUM`).

---

## Tabla de contenido

1. [Equipo](#equipo)
2. [Arquitectura](#arquitectura)
3. [Stack tecnológico](#stack-tecnológico)
4. [Estructura del repositorio](#estructura-del-repositorio)
5. [Módulos del backend](#módulos-del-backend)
6. [Reglas de negocio innegociables](#reglas-de-negocio-innegociables)
7. [Contratos de la API](#contratos-de-la-api)
8. [Puesta en marcha](#puesta-en-marcha)
9. [Flujo de trabajo Git y ramas](#flujo-de-trabajo-git-y-ramas)
10. [Reglas de trabajo del equipo](#reglas-de-trabajo-del-equipo)

---

## Equipo

| Integrante | Rol |
|---|---|
| Alejandro García Villegas | Líder técnico / Scrum Master · Backend, seguridad y arquitectura |
| Alan Daniel Castro Espinoza | Base de datos · Backend · QA |
| Axel Ortiz Pérez | Frontend React · Tailwind · UI/UX |
| Alam Noe Nol Atanacio | DevOps · Backend/Frontend |

---

## Arquitectura

SIAE es un **monolito modular**: un solo backend desplegable, organizado en módulos desacoplados por dominio (MOD-001 a MOD-005), consumido por una SPA en React mediante una API REST JSON.

```
                            Navegador
                  ┌─────────────┴─────┐
           :5173  │                   │  :3000 /api/v1 (cookie JWT, CORS)
             ┌────▼───────────┐   ┌───▼──────────────────────────────┐
             │ React 18 + Vite│   │ Node.js + Express + TypeScript   │
             │ Tailwind · Zod │   │ ┌──────────────────────────────┐ │
             └────────────────┘   │ │ Middlewares globales          │ │
                                  │ │ helmet · cors · cookie-parser │ │
                                  │ │ auth JWT · RBAC · validate Zod│ │
                                  │ │ error handler                 │ │
                                  │ └──────────────────────────────┘ │
                                  │  MOD-001  MOD-002  MOD-003        │
                                  │  MOD-004  MOD-005                 │
                                  └───┬───────────────────────┬──────┘
                                      │ mysql2 (async/await)  │ Multer
                              ┌───────▼────────┐      ┌───────▼───────┐
                              │ MySQL 8.0      │      │ Carpeta        │
                              │ InnoDB · 3FN   │      │ uploads/       │
                              └────────────────┘      └───────────────┘
                                 Brevo o Resend (API HTTPS) → correo
```

Se ejecuta directamente en Windows: MySQL 8.0 como servicio local, backend y frontend con `npm` (ver [Puesta en marcha](#puesta-en-marcha)).

### Principios de diseño

- **Identidad desde el servidor**: el `id_usuario`, rol y matrícula se leen del JWT en cookie `HttpOnly`/`Secure`; nunca del body, params o query (anti-IDOR, RNF-003).
- **Validación en dos capas**: Zod en el frontend (UX) y Zod + transacción SQL en el backend (autoridad final).
- **Crédito inviolable**: el saldo lo calcula exclusivamente el motor MOD-003 (RN-003, RN-004).
- **Parámetros centralizados**: límites y folios en `PARAMETRO_SISTEMA`, sin valores fijos en código (RIES-DIS-003).
- **Historial preservado**: baja lógica en entidades clave, nunca `DELETE` físico (RN-007).

---

## Stack tecnológico

| Capa | Tecnología |
|---|---|
| Frontend | React 18 + Vite + Tailwind CSS · Formik + Zod |
| Backend | Node.js (>= 20) + Express 4 + TypeScript (strict) |
| Validación | Zod (contratos compartidos en `backend/src/schemas/api.contracts.ts`) |
| Base de datos | MySQL 8.0, InnoDB, 3FN · driver nativo `mysql2` con `async/await` y transacciones explícitas (sin ORM) |
| Autenticación | JWT en cookie `HttpOnly`/`Secure`/`SameSite` · BCrypt (costo >= 10) |
| Autorización | Middleware RBAC: Administrador, Personal, Docente, Alumno (+ permiso dinámico de promotor RN-008) |
| Archivos | Multer (PDF, DOCX, JPG, PNG; tamaño máximo desde `PARAMETRO_SISTEMA`) |
| Correo | Brevo o Resend (API HTTPS; compatible con Render Free) |
| Infraestructura | Windows · MySQL 8.0 local · Node.js/npm (sin contenedores) |

### Paleta institucional (Tailwind)

| Token | Hex |
|---|---|
| Primario | `#1D4ED8` |
| Fondo | `#F8FAFC` |
| Superficie | `#FFFFFF` |
| Texto | `#0F172A` |
| Éxito | `#15803D` |
| Error | `#B91C1C` |

---

## Estructura del repositorio

```
SIAE-SysNova/
├── backend/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── app.ts                  # Express: middlewares globales, /api/health, montaje de módulos
│       ├── server.ts               # Arranque HTTP y cierre ordenado
│       ├── config/
│       │   └── env.ts              # Variables de entorno tipadas y validadas con Zod
│       ├── middlewares/
│       │   ├── error.middleware.ts     # Errores → JSON estándar (Zod, MySQL, Multer, AppError)
│       │   └── validate.middleware.ts  # validate({ body, params, query })
│       ├── schemas/
│       │   └── api.contracts.ts    # Contratos JSON + esquemas Zod de MOD-001…MOD-005
│       ├── types/
│       │   └── http.types.ts       # ApiResponse, AppError, códigos de error
│       └── modules/
│           ├── mod001-inscripciones/
│           ├── mod002-configuracion/
│           ├── mod003-evaluador/
│           ├── mod004-materiales/
│           └── mod005-identidad/
├── frontend/                       # SPA React 18 + Vite (SCRUM-13)
├── database/                       # DDL, seeders y migraciones MySQL 8 (SCRUM-2)
├── uploads/                        # Archivos de Multer (contenido ignorado por Git)
├── .env.example
└── README.md
```

Convención interna sugerida para cada módulo:

```
modXXX-nombre/
├── nombre.routes.ts       # Router Express + validate() + RBAC
├── nombre.controller.ts   # Traduce HTTP ↔ servicio
├── nombre.service.ts      # Reglas de negocio y transacciones
└── nombre.repository.ts   # SQL con mysql2 (consultas parametrizadas)
```

---

## Módulos del backend

| Módulo | Responsabilidad | Tickets principales |
|---|---|---|
| **MOD-001 Inscripciones** | Inscripción concurrente con `SELECT ... FOR UPDATE`, baja voluntaria en dos pasos, listas de grupo | SCRUM-30, 31, 28 |
| **MOD-002 Configuración** | Periodos lectivos, aulas, talleres (baja lógica), `PARAMETRO_SISTEMA` | SCRUM-18, 19, 24, 25 |
| **MOD-003 Evaluador** | Captura de asistencia/evidencias, motor automático de créditos, estado "Liberado", expedientes, constancias con folio y QR | SCRUM-27, 32, 34, 35, 36, 37, 38 |
| **MOD-004 Materiales** | Repositorio de materiales por taller (Multer) | SCRUM-33 |
| **MOD-005 Identidad/RBAC** | Login BCrypt + JWT, bloqueo por fuerza bruta, recuperación de contraseña por correo (Brevo/Resend), cuentas y roles | SCRUM-15, 16, 17 |

---

## Reglas de negocio innegociables

| ID | Regla | Cómo se aplica |
|---|---|---|
| RN-001 | Operaciones solo con periodo `Activo` | Validación en servicio contra `PERIODO.estado` y hora del servidor |
| RN-002 | Número de control único e inmutable / sin sobrecupo | `UNIQUE` en BD; matrícula fuera de los esquemas de edición; conteo dentro de transacción |
| RN-003 | Crédito solo si el dictamen es `Acreditado` | Motor MOD-003 con parámetros de `PARAMETRO_SISTEMA` |
| RN-004 | Nadie edita el saldo manualmente | Esquemas `.strict()` rechazan `creditos`/`estatus_credito`; no existe endpoint de escritura |
| RN-005 | Folio consecutivo único + QR | Folios configurados en `PARAMETRO_SISTEMA` |
| RN-006 | El alumno solo ve su propio expediente | Identidad desde JWT; 403 si intenta otro recurso |
| RN-007 | Baja lógica, nunca `DELETE` físico | Endpoints `PATCH .../estado`; FKs `ON DELETE RESTRICT` |
| RN-008 | Promotor conserva rol Alumno; lectura de su grupo | Permiso dinámico por `ACTIVIDAD.id_responsable` |
| RIES-DIS-001 | Inscripción y baja con transacción ACID | `START TRANSACTION` + `SELECT ... FOR UPDATE` + `COMMIT/ROLLBACK` |
| RIES-DIS-003 | Sin límites fijos en código | Lectura de `PARAMETRO_SISTEMA` |
| RNF-003 | RBAC + propiedad del recurso en servidor | Middleware de roles + verificación de dueño → HTTP 403 |

---

## Contratos de la API

- Prefijo: `/api/v1` · Healthcheck: `GET /api/health`
- Formato de respuesta:

```json
// Éxito
{ "ok": true, "data": { }, "meta": { "page": 1, "limit": 20, "total": 57 } }

// Error
{
  "ok": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Los datos enviados no son válidos",
    "details": { "campos": [{ "ruta": "body.cupo_maximo", "mensaje": "El cupo debe ser mayor que cero", "codigo": "too_small" }] }
  }
}
```

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `VALIDATION_ERROR` / `BAD_REQUEST` | Zod, JSON inválido, FK inexistente, CHECK violado |
| 401 | `UNAUTHENTICATED` | Sin cookie o JWT expirado |
| 403 | `FORBIDDEN` | Rol no autorizado o recurso ajeno (IDOR) |
| 404 | `NOT_FOUND` | Ruta o recurso inexistente |
| 409 | `CONFLICT` / `CUPO_AGOTADO` / `PERIODO_NO_ACTIVO` | Duplicados, integridad, concurrencia, reglas RN |
| 413 | `PAYLOAD_TOO_LARGE` | Archivo mayor al límite de `PARAMETRO_SISTEMA` |
| 429 | `TOO_MANY_REQUESTS` | Bloqueo por intentos fallidos (RNF-004) |
| 500 | `INTERNAL_ERROR` | Error no controlado (sin detalles en producción) |

El catálogo completo de endpoints, roles RBAC y esquemas de cada body está en `API_ROUTES` dentro de [`backend/src/schemas/api.contracts.ts`](backend/src/schemas/api.contracts.ts). Ese archivo puede copiarse al frontend: solo depende de `zod`.

Ejemplo de uso en una ruta:

```ts
import { validate } from '../../middlewares/validate.middleware';
import { crearInscripcionSchema } from '../../schemas/api.contracts';

router.post('/', requireAuth, requireRole('Alumno'), validate({ body: crearInscripcionSchema }), controller.crear);
```

---

## Puesta en marcha

Todo corre directamente en Windows, sin Docker: MySQL como servicio de Windows, el backend y el frontend con `npm`.

```
Navegador ──► http://localhost:5173  (frontend · Vite)
                    │  fetch con cookie
                    ▼
              http://localhost:3000/api/v1  (backend · Express)
                    │                      │
                    ▼                      ▼
          MySQL 8.0 · localhost:3306    carpeta uploads/
```

### 1. Software necesario

| Programa | Versión | Para qué |
|---|---|---|
| [Node.js](https://nodejs.org) (incluye npm) | 20 o superior | Backend y frontend |
| [MySQL Community Server](https://dev.mysql.com/downloads/installer/) | 8.0 | Base de datos (instálalo como servicio `MySQL80`, puerto 3306) |
| MySQL Workbench (opcional) | 8.0 | Ver y editar la BD con interfaz gráfica |
| Git | cualquiera | Clonar el repositorio |

### 2. Iniciar MySQL

El instalador deja MySQL como servicio de Windows que arranca solo. Para comprobarlo o iniciarlo (PowerShell como administrador):

```powershell
Get-Service MySQL80          # Status debe ser Running
Start-Service MySQL80        # si está detenido
```

También puedes usar `services.msc` → **MySQL80** → Iniciar.

### 3. Crear la base de datos (solo la primera vez)

Desde la raíz del repo, en **MySQL Workbench** (File → Open SQL Script → Execute) o en una terminal con `mysql` en el PATH (`C:\Program Files\MySQL\MySQL Server 8.0\bin`):

```powershell
# Crea la base siae con sus tablas y relaciones
cmd /c "mysql -u root -p < database\schema.sql"
```

Crea el usuario que usa el backend (como `root`, en Workbench o en `mysql -u root -p`):

```sql
CREATE USER IF NOT EXISTS 'siae_app'@'localhost' IDENTIFIED BY 'tu_contraseña';
GRANT SELECT, INSERT, UPDATE ON siae.* TO 'siae_app'@'localhost';
```

Datos de ejemplo (opcional, solo desarrollo):

```powershell
cmd /c "mysql -u root -p --default-character-set=utf8mb4 siae < database\seed-catalogo.sql"
cmd /c "mysql -u root -p --default-character-set=utf8mb4 siae < database\seed-inscripciones.sql"
```

> Si ya tienes la base `siae` con datos, **no vuelvas a ejecutar** `schema.sql`. Aplica solo la migración (crea `RECUPERACION_CONTRASENA`, `CONSTANCIA` y el parámetro `creditos_requeridos`; se puede ejecutar varias veces):
>
> ```powershell
> cmd /c "mysql -u root -p --default-character-set=utf8mb4 siae < database\migracion-scrum-32-37.sql"
> ```

### 4. Conectar el backend con MySQL

```powershell
copy .env.example backend\.env
```

Edita `backend\.env`:

| Variable | Valor |
|---|---|
| `DB_HOST` / `DB_PORT` | `localhost` / `3306` |
| `DB_NAME` | `siae` |
| `DB_USER` / `DB_PASSWORD` | el usuario creado en el paso 3 |
| `JWT_SECRET`, `COOKIE_SECRET` | cadenas aleatorias: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `BREVO_API_KEY` | API key de [Brevo](https://app.brevo.com/settings/keys/api) (`xkeysib-...`). Tiene prioridad sobre Resend; no requiere dominio propio |
| `RESEND_API_KEY` | API key de [Resend](https://resend.com/api-keys) (`re_...`); se usa si no hay `BREVO_API_KEY`. Sin ninguna de las dos la recuperación responde 503 y no se envía la bienvenida |
| `EMAIL_FROM` | Remitente. Brevo: un remitente verificado en Brevo (p. ej. `SIAE ITP <siae@gmail.com>`). Resend: un correo de tu dominio verificado. Prueba: `npm run correo:prueba -- tu@correo.com` |
| `UPLOADS_DIR` | `../uploads` (materiales en la carpeta `uploads\materiales` de la raíz) |
| `SEED_ADMIN_PASSWORD` | contraseña temporal del administrador inicial |
| `PUBLIC_APP_URL` | URL pública del frontend; el QR de las constancias apunta a `<PUBLIC_APP_URL>/verificar/...` |

### 5. Iniciar el backend

```powershell
cd backend
npm install
npm run seed:admin        # solo la primera vez: crea admin.siae (si ya existe, no hace nada)
npm run dev               # http://localhost:3000
```

| Script | Descripción |
|---|---|
| `npm run dev` | Servidor con recarga (tsx watch) |
| `npm run build` | Compila TypeScript a `dist/` |
| `npm start` | Ejecuta `dist/server.js` (después de `build`) |
| `npm run typecheck` | Verificación de tipos sin emitir |
| `npm run seed:admin` | Crea el administrador inicial |

### 6. Iniciar el frontend

En **otra** terminal:

```powershell
cd frontend
npm install
npm run dev               # http://localhost:5173
```

El frontend llama a `http://localhost:3000/api/v1` por defecto. Si la API está en otra dirección, crea `frontend\.env` con `VITE_API_URL=...`; si cambias el puerto del frontend, actualiza `CORS_ORIGIN` en `backend\.env`.

### Inicio rápido (doble clic)

Una vez hechos los pasos 1 a 4, haz **doble clic en `iniciar-siae.bat`** (raíz del repo). Abre dos ventanas, *SIAE backend* y *SIAE frontend* (no las cierres mientras usas SIAE), y abre `http://localhost:5173` en cuanto responde. Si SIAE ya estaba encendido, solo abre la página; si faltan `node_modules`, ejecuta `npm install` primero. Para apagarlo, cierra esas dos ventanas.

### 7. Comprobar que todo funciona

1. `http://localhost:3000/api/health` responde `{"ok":true,...}` (backend arriba).
2. La terminal del backend no muestra errores de conexión a MySQL (`ECONNREFUSED`: MySQL detenido · `ER_ACCESS_DENIED_ERROR`: usuario o contraseña de `backend\.env`).
3. Abre `http://localhost:5173`, inicia sesión con `admin.siae` y entra al panel `/admin`.
4. Como docente, sube un material a un taller: el archivo aparece en `uploads\materiales\`.

### Registro de usuarios (SCRUM-11 · HU-008D)

`POST /api/v1/auth/registro` (público). Solo crea cuentas con rol `Alumno`; las cuentas de Docente, Personal y Administrador las crea un Administrador (`POST /api/v1/usuarios`).

```bash
curl -i -X POST http://localhost:3000/api/v1/auth/registro \
  -H "Content-Type: application/json" \
  -d '{"nombre":"Ana López","correo":"l20200795@pachuca.tecnm.mx","contrasena":"Segura123","matricula":"20200795","rol":"Alumno"}'
```

| HTTP | `code` | Cuándo |
|---|---|---|
| 201 | — | Cuenta creada; responde el `UsuarioDTO` (nunca el hash) |
| 400 | `VALIDATION_ERROR` | Correo no institucional, campos faltantes, matrícula faltante, rol distinto de `Alumno`, campos extra |
| 409 | `CONFLICT` | Correo o matrícula ya registrados (`details.campos` indica cuál) |

### Inicio de sesión y roles (SCRUM-15 · HU-008A)

- `POST /api/v1/auth/login` compara la contraseña con el hash BCrypt y emite el JWT en la cookie `HttpOnly` (`SameSite=Lax`, `Secure` en producción). `GET /auth/me` devuelve la sesión y `POST /auth/logout` la cierra.
- En la pantalla se puede escribir el correo completo o solo el **usuario** (la parte antes de la `@`, p. ej. `admin.siae` o `l24200824`).
- Respuestas: `401` correo o contraseña incorrectos (no revela si la cuenta existe) · `403` cuenta desactivada · `429` tras 5 contraseñas incorrectas en 15 min (bloqueo en memoria del proceso).
- Paneles por rol: `/admin`, `/alumno`, `/docente`, `/personal`. El backend aplica `requireAuth` + `requireRole` (401/403); las guardas de React son solo UX.
- `GET/POST /api/v1/usuarios` (solo Administrador): único camino para crear Docente, Personal o Administrador.
- `PATCH /api/v1/usuarios/:id` y `PATCH /api/v1/usuarios/:id/estado` (solo Administrador, SCRUM-17): editan nombre, correo institucional y rol, y dan de baja o reactivan la cuenta (baja lógica, RN-007). La matrícula es inmutable, así que el rol Alumno no se asigna ni se quita; un administrador no puede quitarse su rol ni darse de baja. La baja cierra la sesión abierta de inmediato.

**Administrador inicial** (una sola vez por base de datos):

```bash
# 1) En backend/.env (nunca en Git): SEED_ADMIN_PASSWORD='una-contraseña-fuerte'
cd backend
npm run seed:admin        # crea admin.siae@<CORREO_DOMINIO_INSTITUCIONAL>; si ya existe, no hace nada
```

Cambia la contraseña temporal después del primer inicio de sesión.

> Con `NODE_ENV=production` la cookie de sesión es `Secure` y requiere HTTPS (por ejemplo, detrás de un proxy inverso con certificado).

### Recuperación de contraseña (SCRUM-16)

Flujo en `/recuperar-contrasena`: correo → código de 6 dígitos → nueva contraseña.

| Endpoint (público) | Qué hace |
|---|---|
| `POST /api/v1/auth/forgot-password` | Envía el código por correo. Respuesta genérica: no revela si la cuenta existe. `503` si no hay `BREVO_API_KEY` ni `RESEND_API_KEY` |
| `POST /api/v1/auth/verify-reset-code` | Código correcto → token de un solo uso. `400` si es incorrecto, venció o agotó intentos |
| `POST /api/v1/auth/reset-password` | Token → nueva contraseña (BCrypt) |

- El código vence en 10 minutos, admite 5 intentos y se guarda solo como hash. Pedir otro anula el anterior (espera de 60 s, máximo 5 por hora).
- Al cambiar la contraseña se cierran las sesiones abiertas: el JWT lleva una huella de la contraseña.
- Requiere la tabla `RECUPERACION_CONTRASENA` de `database/schema.sql`.
- El correo sale desde `EMAIL_FROM` por Brevo (gratis: 300 al día, remitente verificado, sin dominio propio) o por Resend (gratis: 100 al día; para entregar a cualquiera requiere un dominio verificado).

### Periodos y aulas (SCRUM-18 · SCRUM-19)

| Endpoint | Rol | Qué hace |
|---|---|---|
| `GET /api/v1/periodos` | cualquier sesión | Lista de periodos |
| `POST /api/v1/periodos` | Administrador | Crea periodo `Programado` |
| `PATCH /api/v1/periodos/:id` | Administrador | Edita nombre y fechas (no si está `Cerrado`) |
| `PATCH /api/v1/periodos/:id/estado` | Administrador | `Programado → Activo → Cerrado` (o `Programado → Cerrado`). **Solo un periodo `Activo`** (RN-001, transacción con `FOR UPDATE`) |
| `GET/POST /api/v1/aulas`, `PATCH /api/v1/aulas/:id` | Administrador, Personal | Catálogo de aulas; nombre único (409) |

Pantallas: `/admin/periodos` y `/aulas`.

### Avance, evaluación y liberación (SCRUM-34 · 35 · 36)

| Endpoint | Rol | Qué hace |
|---|---|---|
| `GET /api/v1/actividades/:id/avance` | Admin, Personal, docente responsable | Alumnos del taller con su avance |
| `PUT /api/v1/inscripciones/:id/avance` | Admin, Personal, docente responsable | Captura `porcentaje_asistencia` y `evidencia_cumplida`. Periodo `Activo`, inscripción `Activa`. No cambia el dictamen |
| `POST /api/v1/inscripciones/:id/evaluar` | Administrador, Personal | **Motor de créditos**: `Acreditado` ⇔ asistencia ≥ `asistencia_minima` y evidencia cumplida. La inscripción pasa a `Evaluada` (definitivo). Devuelve el saldo y si quedó `liberado` |

- Nadie escribe el saldo (RN-004): se cuenta siempre a partir de los dictámenes `Acreditado`.
- **Liberado** = acreditados ≥ `creditos_requeridos` (`PARAMETRO_SISTEMA`, editable en `/admin/parametros`).
- Pantalla: detalle del taller (`/catalogo/:id`) → sección *Avance y evaluación*. El docente entra desde `/docente/talleres`.

### Mis créditos y constancias (SCRUM-32 · 37 · 38)

| Endpoint | Rol | Qué hace |
|---|---|---|
| `GET /api/v1/expedientes/me` | Alumno | Su expediente; la matrícula sale del JWT (RN-006) |
| `POST /api/v1/evaluador/constancias/:id_alumno` | Administrador, Personal | Emite la constancia si el alumno está liberado (409 si no). Folio `PREFIJO-000123` tomado con `FOR UPDATE` de `PARAMETRO_SISTEMA` (RN-005). Si ya tenía, devuelve la misma |
| `GET /api/v1/evaluador/constancias/:folio/pdf` | staff o el alumno dueño | PDF generado al momento (pdfkit) con QR (qrcode) |
| `GET /api/v1/public/constancias/verificar/:folio?h=` | público | Verifica el QR. Sin el código `h` correcto → 404 (no se pueden enumerar folios) |

Pantallas: `/alumno/creditos` (alumno), `/expedientes` → *Emitir constancia* (ventanilla) y `/verificar/:folio` (pública, destino del QR).

---

## Flujo de trabajo Git y ramas

### Ramas

| Rama | Uso |
|---|---|
| `main` | Código estable. **Solo se fusiona con aprobación explícita del líder técnico.** Protegida, sin pushes directos. |
| `develop` | Integración del sprint (opcional según acuerdo del equipo). |
| `feature/SCRUM-XX-descripcion-corta` | Una rama por ticket de Jira. Ej.: `feature/SCRUM-15-login` |
| `fix/SCRUM-XX-descripcion` | Corrección de un defecto ligado a un ticket. |
| `hotfix/descripcion` | Corrección urgente sobre `main` (requiere aprobación). |

### Convención de commits

```
SCRUM-XX: <tipo>: <descripción en imperativo>

tipos: feat · fix · refactor · docs · test · chore · db
ej.:   SCRUM-14: feat: agrega middleware de validación con Zod
```

### Pull Requests

1. Crea la rama desde `main` actualizado: `git checkout -b feature/SCRUM-XX-nombre`.
2. Mueve el ticket en Jira de **Asignada** a **En desarrollo**.
3. Antes del PR: `npm run typecheck` y `npm run build` sin errores.
4. Abre el PR con título `SCRUM-XX: <resumen>` y en la descripción incluye: criterios de aceptación (BDD) cubiertos, evidencia (captura o prueba), y cambios en BD/contratos si los hay.
5. Revisión obligatoria de Alejandro. Checklist de auditoría:
   - [ ] Sin `DELETE` físico en entidades clave (RN-007)
   - [ ] Inscripción/baja con transacción y `SELECT ... FOR UPDATE`
   - [ ] Sin límites hardcodeados (usa `PARAMETRO_SISTEMA`)
   - [ ] Rol RBAC + propiedad del recurso validados en servidor (403)
   - [ ] Ningún endpoint escribe el saldo de créditos
   - [ ] Consultas SQL parametrizadas (sin concatenar strings)
   - [ ] Body/params/query validados con esquemas de `api.contracts.ts`
6. Adjunta el enlace del PR al ticket en Jira.

---

## Reglas de trabajo del equipo

1. Reporte diario antes de terminar el día: avance (con clave SCRUM), plan de mañana y bloqueos.
2. Dudas y revisiones de 9:00 a 11:00.
3. Si te atoras más de 45 minutos, avisa al líder de inmediato.
4. Cambios en diseño, base de datos, contratos API o lógica se consultan antes con Alejandro.
5. Nada llega a `main` sin aprobación explícita de Alejandro.
6. Jira siempre actualizado, con evidencia al cerrar el ticket.
7. Una rama por ticket con su ID (`feature/SCRUM-XX-...`).
8. Prohibido modificar tablas, columnas, ENUMs o rutas `/api/*` sin avisar al equipo.
9. Cumplir los criterios de aceptación BDD de cada ticket.

---

© SYS NOVA · Instituto Tecnológico de Pachuca
