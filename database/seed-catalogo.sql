-- =============================================================================
-- SIAE · Datos de ejemplo para el catálogo de actividades (SOLO desarrollo).
--
-- Requisitos: haber ejecutado schema.sql y tener al menos un usuario Docente o
-- Administrador (npm run seed:admin en backend/). Ese usuario queda como
-- responsable de los talleres.
--
-- Uso (desde la raíz del repo):
--   mysql -u root -p siae < database/seed-catalogo.sql
-- =============================================================================

USE siae;

INSERT INTO PERIODO (nombre, fecha_hora_inicio, fecha_hora_fin, estado)
VALUES ('Enero-Junio 2027', '2027-01-25 08:00:00', '2027-06-11 20:00:00', 'Activo');
SET @periodo := LAST_INSERT_ID();

INSERT IGNORE INTO AULA (nombre, ubicacion, capacidad) VALUES
  ('Gimnasio', 'Edificio deportivo', 60),
  ('Sala de música', 'Edificio K, planta baja', 25),
  ('Cancha de fútbol', 'Zona deportiva norte', 40),
  ('Laboratorio de cómputo 3', 'Edificio D, primer piso', 30);

SET @responsable := (
  SELECT id_usuario FROM USUARIO
  WHERE rol IN ('Docente', 'Administrador') AND activo = TRUE
  ORDER BY rol = 'Docente' DESC, id_usuario
  LIMIT 1
);

INSERT INTO ACTIVIDAD
  (id_periodo, id_aula, id_responsable, nombre, descripcion, dias, hora_inicio, hora_fin, cupo_maximo, estado)
SELECT @periodo, a.id_aula, @responsable, t.nombre, t.descripcion, t.dias, t.hora_inicio, t.hora_fin, t.cupo, t.estado
FROM (
  SELECT 'Gimnasio' AS aula, 'Voleibol' AS nombre, 'Fundamentos, técnica y juego en equipo.' AS descripcion,
         'Lunes, Miércoles' AS dias, '13:00' AS hora_inicio, '15:00' AS hora_fin, 30 AS cupo, 'Activa' AS estado
  UNION ALL SELECT 'Sala de música', 'Rondalla', 'Guitarra, voz y repertorio tradicional.',
         'Martes, Jueves', '16:00', '18:00', 20, 'Activa'
  UNION ALL SELECT 'Cancha de fútbol', 'Fútbol', 'Entrenamiento y torneo interno.',
         'Viernes', '12:00', '14:00', 2, 'Llena'
  UNION ALL SELECT 'Laboratorio de cómputo 3', 'Club de programación', 'Retos de programación competitiva.',
         'Sábado', '09:00', '12:00', 25, 'Activa'
  UNION ALL SELECT 'Gimnasio', 'Ajedrez', 'Borrador: aún no visible para alumnos.',
         'Miércoles', '10:00', '12:00', 15, 'Borrador'
) AS t
JOIN AULA a ON a.nombre = t.aula
WHERE @responsable IS NOT NULL;
