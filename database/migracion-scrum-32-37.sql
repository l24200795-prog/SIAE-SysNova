-- =============================================================================
-- Migración para bases YA creadas (no vuelvas a ejecutar schema.sql completo).
-- Agrega lo que necesitan:
--   - SCRUM-16  recuperación de contraseña   → tabla RECUPERACION_CONTRASENA
--   - SCRUM-36  estado "Liberado"            → parámetro creditos_requeridos
--   - SCRUM-37  constancias con folio y QR   → tabla CONSTANCIA
-- Es idempotente: se puede ejecutar varias veces sin dañar datos.
--   cmd /c "mysql -u root -p --default-character-set=utf8mb4 siae < database\migracion-scrum-32-37.sql"
-- =============================================================================
USE siae;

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

INSERT IGNORE INTO PARAMETRO_SISTEMA (clave, valor, descripcion) VALUES
  ('creditos_requeridos', '2', 'Talleres acreditados que necesita un alumno para quedar Liberado (SCRUM-36)');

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
