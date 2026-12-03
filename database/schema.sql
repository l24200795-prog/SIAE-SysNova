-- =============================================================================
-- SIAE · SYS NOVA (ITP) — Esquema MySQL 8.0 (InnoDB, utf8mb4)
--
-- Estado: PROPUESTA para SCRUM-11 / HU-008D (Registro de cuentas institucionales).
--         Solo incluye la tabla USUARIO. Debe revisarla el responsable de BD
--         (Regla de equipo #4 y #8) antes de fusionar a main.
--
-- Columnas alineadas con usuarioDtoSchema / crearUsuarioSchema de
-- backend/src/schemas/api.contracts.ts (Tabla 31 del diccionario de datos).
--
-- Uso (desde la raíz del repo):
--   mysql -u root -p < database/schema.sql
-- =============================================================================

CREATE DATABASE IF NOT EXISTS siae
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE siae;

-- -----------------------------------------------------------------------------
-- USUARIO (Tabla 31)
--  - correo y matricula son UNIQUE: la BD es la autoridad final contra
--    duplicados, incluso si dos registros llegan al mismo tiempo (RN-002).
--    Una columna UNIQUE admite varios NULL, por eso el personal (sin matrícula)
--    no choca entre sí.
--  - contrasena_hash guarda SOLO el hash BCrypt (60 caracteres), nunca la
--    contraseña en texto plano (CA-008-1).
--  - activo = baja lógica (RN-007): nunca se borra físicamente un usuario.
--  - El CHECK replica la regla "solo el rol Alumno tiene matrícula".
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS USUARIO (
  id_usuario      INT          NOT NULL AUTO_INCREMENT,
  matricula       VARCHAR(10)  NULL,
  nombre          VARCHAR(150) NOT NULL,
  correo          VARCHAR(150) NOT NULL,
  contrasena_hash CHAR(60)     NOT NULL,
  rol             ENUM('Administrador', 'Personal', 'Docente', 'Alumno') NOT NULL,
  activo          BOOLEAN      NOT NULL DEFAULT TRUE,
  fecha_registro  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT PK_usuario PRIMARY KEY (id_usuario),
  CONSTRAINT UK_usuario_correo UNIQUE (correo),
  CONSTRAINT UK_usuario_matricula UNIQUE (matricula),
  CONSTRAINT CK_usuario_matricula_rol CHECK (
    (rol = 'Alumno' AND matricula IS NOT NULL) OR
    (rol <> 'Alumno' AND matricula IS NULL)
  )
) ENGINE = InnoDB;

-- -----------------------------------------------------------------------------
-- RECUPERACION_CONTRASENA (SCRUM-16 · PROPUESTA, debe revisarla el responsable de BD).
--  - codigo_hash: BCrypt del código de 6 dígitos enviado por correo.
--  - token_hash:  SHA-256 del token que se entrega al verificar el código.
--  - Nunca se guardan el código ni el token en texto plano. No se borran filas:
--    al usarse o vencer por un código nuevo solo cambia el estado.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS RECUPERACION_CONTRASENA (
  id_recuperacion  INT              NOT NULL AUTO_INCREMENT,
  id_usuario       INT              NOT NULL,
  codigo_hash      CHAR(60)         NOT NULL,
  token_hash       CHAR(64)         NULL,
  estado           ENUM('Pendiente', 'Verificado', 'Usado', 'Invalidado') NOT NULL DEFAULT 'Pendiente',
  intentos         TINYINT UNSIGNED NOT NULL DEFAULT 0,
  fecha_expiracion DATETIME         NOT NULL,
  fecha_creacion   DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT PK_recuperacion_contrasena PRIMARY KEY (id_recuperacion),
  CONSTRAINT UK_recuperacion_token UNIQUE (token_hash),
  CONSTRAINT FK_recuperacion_usuario FOREIGN KEY (id_usuario) REFERENCES USUARIO (id_usuario),
  INDEX IX_recuperacion_usuario_fecha (id_usuario, fecha_creacion)
) ENGINE = InnoDB;

-- =============================================================================
-- MOD-002 · Catálogo de actividades (SCRUM-24 / SCRUM-29 · SCR-002)
-- PROPUESTA: columnas alineadas con periodoDtoSchema, aulaDtoSchema,
-- actividadBase/actividadDtoSchema e inscripcionDtoSchema del contrato.
-- Debe revisarla el responsable de BD antes de fusionar a main.
-- =============================================================================

-- PERIODO (Tabla 32): solo puede haber uno 'Activo' a la vez (RN-001, se valida en servicio).
CREATE TABLE IF NOT EXISTS PERIODO (
  id_periodo        INT          NOT NULL AUTO_INCREMENT,
  nombre            VARCHAR(100) NOT NULL,
  fecha_hora_inicio DATETIME     NOT NULL,
  fecha_hora_fin    DATETIME     NOT NULL,
  estado            ENUM('Programado', 'Activo', 'Cerrado') NOT NULL DEFAULT 'Programado',

  CONSTRAINT PK_periodo PRIMARY KEY (id_periodo),
  CONSTRAINT CK_periodo_fechas CHECK (fecha_hora_fin > fecha_hora_inicio)
) ENGINE = InnoDB;

-- AULA (Tabla 33)
CREATE TABLE IF NOT EXISTS AULA (
  id_aula    INT          NOT NULL AUTO_INCREMENT,
  nombre     VARCHAR(100) NOT NULL,
  ubicacion  VARCHAR(150) NULL,
  capacidad  INT          NOT NULL,

  CONSTRAINT PK_aula PRIMARY KEY (id_aula),
  CONSTRAINT UK_aula_nombre UNIQUE (nombre),
  CONSTRAINT CK_aula_capacidad CHECK (capacidad > 0)
) ENGINE = InnoDB;

-- ACTIVIDAD / TALLER (Tabla 34). 'Inactiva' = baja lógica (RN-007).
CREATE TABLE IF NOT EXISTS ACTIVIDAD (
  id_actividad   INT          NOT NULL AUTO_INCREMENT,
  id_periodo     INT          NOT NULL,
  id_aula        INT          NOT NULL,
  id_responsable INT          NULL, -- NULL = taller sin docente (se asigna por solicitud aprobada)
  nombre         VARCHAR(100) NOT NULL,
  descripcion    VARCHAR(500) NULL,
  dias           VARCHAR(60)  NOT NULL, -- p. ej. "Lunes, Miércoles"
  hora_inicio    TIME         NOT NULL,
  hora_fin       TIME         NOT NULL,
  cupo_maximo    INT          NOT NULL,
  estado         ENUM('Borrador', 'Activa', 'Llena', 'Cerrada', 'Inactiva') NOT NULL DEFAULT 'Borrador',

  CONSTRAINT PK_actividad PRIMARY KEY (id_actividad),
  CONSTRAINT FK_actividad_periodo FOREIGN KEY (id_periodo) REFERENCES PERIODO (id_periodo),
  CONSTRAINT FK_actividad_aula FOREIGN KEY (id_aula) REFERENCES AULA (id_aula),
  CONSTRAINT FK_actividad_responsable FOREIGN KEY (id_responsable) REFERENCES USUARIO (id_usuario),
  CONSTRAINT CK_actividad_horas CHECK (hora_fin > hora_inicio),
  CONSTRAINT CK_actividad_cupo CHECK (cupo_maximo > 0),
  INDEX IX_actividad_periodo_estado (id_periodo, estado)
) ENGINE = InnoDB;

-- SCRUM-33: en bases creadas antes, id_responsable era NOT NULL. MODIFY es
-- idempotente: volver a ejecutar este archivo no cambia nada.
ALTER TABLE ACTIVIDAD MODIFY id_responsable INT NULL;

-- SOLICITUD_RESPONSABLE (SCRUM-33 · PROPUESTA, debe revisarla el responsable de BD).
-- Un docente pide ser responsable de un taller SIN docente; solo el
-- Administrador la aprueba o rechaza. Al aprobar una, las demás pendientes del
-- mismo taller se rechazan. Nunca se borran (historial).
CREATE TABLE IF NOT EXISTS SOLICITUD_RESPONSABLE (
  id_solicitud     INT      NOT NULL AUTO_INCREMENT,
  id_actividad     INT      NOT NULL,
  id_docente       INT      NOT NULL,
  estado           ENUM('Pendiente', 'Aprobada', 'Rechazada') NOT NULL DEFAULT 'Pendiente',
  fecha_solicitud  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_resolucion DATETIME NULL,
  id_resuelve      INT      NULL, -- Administrador que aprobó/rechazó

  CONSTRAINT PK_solicitud_responsable PRIMARY KEY (id_solicitud),
  CONSTRAINT FK_solicitud_actividad FOREIGN KEY (id_actividad) REFERENCES ACTIVIDAD (id_actividad),
  CONSTRAINT FK_solicitud_docente FOREIGN KEY (id_docente) REFERENCES USUARIO (id_usuario),
  CONSTRAINT FK_solicitud_resuelve FOREIGN KEY (id_resuelve) REFERENCES USUARIO (id_usuario),
  INDEX IX_solicitud_estado (estado, fecha_solicitud),
  INDEX IX_solicitud_actividad_estado (id_actividad, estado)
) ENGINE = InnoDB;

-- INSCRIPCION (Tabla 35). Se crea aquí porque el catálogo calcula
-- lugares_disponibles = cupo_maximo - inscripciones 'Activa'.
CREATE TABLE IF NOT EXISTS INSCRIPCION (
  id_inscripcion    INT      NOT NULL AUTO_INCREMENT,
  id_alumno         INT      NOT NULL,
  id_actividad      INT      NOT NULL,
  fecha_registro    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  estado            ENUM('Activa', 'Cancelada', 'Evaluada') NOT NULL DEFAULT 'Activa',
  fecha_cancelacion DATETIME NULL,

  CONSTRAINT PK_inscripcion PRIMARY KEY (id_inscripcion),
  CONSTRAINT FK_inscripcion_alumno FOREIGN KEY (id_alumno) REFERENCES USUARIO (id_usuario),
  CONSTRAINT FK_inscripcion_actividad FOREIGN KEY (id_actividad) REFERENCES ACTIVIDAD (id_actividad),
  INDEX IX_inscripcion_actividad_estado (id_actividad, estado)
) ENGINE = InnoDB;

-- AVANCE_ACADEMICO (Tabla 36): 1:1 con INSCRIPCION (se crea junto con la
-- inscripción, SCRUM-30). Columnas de avanceDtoSchema del contrato.
-- PROPUESTA (SCRUM-31): debe revisarla el responsable de BD.
--  - porcentaje_asistencia/evidencia_cumplida: los captura el docente (SCRUM-34).
--  - estatus_credito/fecha_evaluacion: solo los cambia la evaluación oficial (SCRUM-35, RN-003).
CREATE TABLE IF NOT EXISTS AVANCE_ACADEMICO (
  id_inscripcion        INT          NOT NULL,
  porcentaje_asistencia DECIMAL(5,2) NOT NULL DEFAULT 0,
  evidencia_cumplida    BOOLEAN      NOT NULL DEFAULT FALSE,
  estatus_credito       ENUM('Pendiente', 'Acreditado', 'No acreditado') NOT NULL DEFAULT 'Pendiente',
  fecha_evaluacion      DATETIME     NULL,

  CONSTRAINT PK_avance_academico PRIMARY KEY (id_inscripcion),
  CONSTRAINT FK_avance_inscripcion FOREIGN KEY (id_inscripcion) REFERENCES INSCRIPCION (id_inscripcion),
  CONSTRAINT CK_avance_asistencia CHECK (porcentaje_asistencia BETWEEN 0 AND 100)
) ENGINE = InnoDB;

-- MATERIAL (Tabla 37 · MOD-004 · SCRUM-33). Columnas de materialDtoSchema.
-- PROPUESTA: debe revisarla el responsable de BD.
--  - ruta_archivo: SOLO el nombre generado dentro de uploads/materiales/
--    (nunca una ruta absoluta ni el nombre que mandó el usuario).
--  - tipo_mime: mismo catálogo que MIME_PERMITIDOS del contrato.
CREATE TABLE IF NOT EXISTS MATERIAL (
  id_material      INT          NOT NULL AUTO_INCREMENT,
  id_actividad     INT          NOT NULL,
  id_usuario_carga INT          NOT NULL,
  nombre_original  VARCHAR(255) NOT NULL,
  tipo_mime        VARCHAR(100) NOT NULL,
  tamano_bytes     INT          NOT NULL,
  ruta_archivo     VARCHAR(255) NOT NULL,
  fecha_carga      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT PK_material PRIMARY KEY (id_material),
  CONSTRAINT UK_material_ruta UNIQUE (ruta_archivo),
  CONSTRAINT FK_material_actividad FOREIGN KEY (id_actividad) REFERENCES ACTIVIDAD (id_actividad),
  CONSTRAINT FK_material_usuario FOREIGN KEY (id_usuario_carga) REFERENCES USUARIO (id_usuario),
  CONSTRAINT CK_material_tipo_mime CHECK (tipo_mime IN (
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png'
  )),
  CONSTRAINT CK_material_tamano CHECK (tamano_bytes > 0),
  INDEX IX_material_actividad (id_actividad)
) ENGINE = InnoDB;

-- =============================================================================
-- MOD-002 · Parámetros operativos globales (SCRUM-25 · RIES-DIS-003)
-- PROPUESTA: columnas alineadas con parametroDtoSchema del contrato
-- (clave, valor, descripcion). Debe revisarla el responsable de BD.
-- =============================================================================

-- PARAMETRO_SISTEMA (Tabla 38): un registro por parámetro; el valor se guarda
-- como texto y el servicio valida su formato según la clave.
CREATE TABLE IF NOT EXISTS PARAMETRO_SISTEMA (
  clave        VARCHAR(50)  NOT NULL,
  valor        VARCHAR(100) NOT NULL,
  descripcion  VARCHAR(255) NULL,

  CONSTRAINT PK_parametro_sistema PRIMARY KEY (clave)
) ENGINE = InnoDB;

-- Valores iniciales. INSERT IGNORE: volver a ejecutar este archivo NO pisa lo
-- que el Administrador ya configuró.
--  - folio_consecutivo    = número que llevará la PRÓXIMA constancia.
--  - folio_ultimo_emitido = último número ya usado; solo lo actualiza la emisión
--    de constancias (SCRUM-37) dentro de su transacción. No se edita por la API.
INSERT IGNORE INTO PARAMETRO_SISTEMA (clave, valor, descripcion) VALUES
  ('asistencia_minima',    '80',        'Porcentaje mínimo de asistencia para acreditar (0-100)'),
  ('tamano_maximo_mb',     '5',         'Tamaño máximo por archivo subido, en MB'),
  ('folio_prefijo',        'SIAE-2026', 'Prefijo de los folios de constancia'),
  ('folio_consecutivo',    '1',         'Número consecutivo de la próxima constancia'),
  ('folio_ultimo_emitido', '0',         'Último número de folio emitido (solo lectura)'),
  ('firma_nombre',         'Por definir', 'Nombre de quien firma las constancias'),
  ('firma_cargo',          'Jefatura del Departamento de Actividades Extraescolares', 'Cargo de quien firma las constancias'),
  ('creditos_requeridos',  '2',         'Talleres acreditados que necesita un alumno para quedar Liberado (SCRUM-36)');

-- -----------------------------------------------------------------------------
-- CONSTANCIA (SCRUM-37 / SCRUM-38 · RN-005). Una por alumno liberado.
--  - folio: prefijo + consecutivo de PARAMETRO_SISTEMA, asignado dentro de una
--    transacción con SELECT ... FOR UPDATE (sin huecos ni duplicados).
--  - codigo_verificacion: valor aleatorio que va en el QR (?h=...). Sin él, la
--    verificación pública responde 404, así no se pueden enumerar folios.
--  - creditos_acumulados: foto del expediente al momento de emitir.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS CONSTANCIA (
  id_constancia       INT          NOT NULL AUTO_INCREMENT,
  folio               VARCHAR(50)  NOT NULL,
  id_alumno           INT          NOT NULL,
  id_emisor           INT          NOT NULL,
  creditos_acumulados INT          NOT NULL,
  codigo_verificacion VARCHAR(64)  NOT NULL,
  fecha_emision       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT PK_constancia PRIMARY KEY (id_constancia),
  CONSTRAINT UK_constancia_folio UNIQUE (folio),
  CONSTRAINT UK_constancia_alumno UNIQUE (id_alumno),
  CONSTRAINT FK_constancia_alumno FOREIGN KEY (id_alumno) REFERENCES USUARIO (id_usuario),
  CONSTRAINT FK_constancia_emisor FOREIGN KEY (id_emisor) REFERENCES USUARIO (id_usuario),
  CONSTRAINT CK_constancia_creditos CHECK (creditos_acumulados >= 0)
) ENGINE = InnoDB;

-- -----------------------------------------------------------------------------
-- Usuario de aplicación con privilegios mínimos (ajusta la contraseña y cópiala
-- a DB_PASSWORD en backend/.env — nunca la subas al repositorio).
-- -----------------------------------------------------------------------------
-- CREATE USER IF NOT EXISTS 'siae_app'@'%' IDENTIFIED BY 'cambia_esta_contrasena';
-- GRANT SELECT, INSERT, UPDATE ON siae.* TO 'siae_app'@'%';
