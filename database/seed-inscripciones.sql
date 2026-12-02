-- =============================================================================
-- SIAE · Inscripciones de ejemplo para "Mis inscripciones" (SOLO desarrollo).
--
-- Atajo para pruebas: deja inscripciones listas sin usar POST /inscripciones (SCRUM-30).
-- Requisitos: schema.sql y seed-catalogo.sql ya ejecutados, y al menos dos
-- alumnos activos.
--
-- Deja:
--   - Alumno 1 inscrito en Voleibol (con avance) y en Fútbol.
--   - Alumno 2 inscrito en Fútbol.
--   Fútbol tiene cupo 2 → queda 'Llena' con 2 de 2. Si un alumno se da de
--   baja, el taller debe volver a 'Activa'.
-- Se puede volver a ejecutar: no duplica inscripciones activas.
--
-- Uso (desde la raíz del repo):
--   mysql -u root -p --default-character-set=utf8mb4 -e "source database/seed-inscripciones.sql"
-- =============================================================================

USE siae;

SET @alumno1 := (SELECT id_usuario FROM USUARIO WHERE rol = 'Alumno' AND activo = TRUE ORDER BY id_usuario LIMIT 1);
SET @alumno2 := (SELECT id_usuario FROM USUARIO WHERE rol = 'Alumno' AND activo = TRUE ORDER BY id_usuario LIMIT 1 OFFSET 1);
SET @voleibol := (SELECT id_actividad FROM ACTIVIDAD WHERE nombre = 'Voleibol' ORDER BY id_actividad DESC LIMIT 1);
SET @futbol := (SELECT id_actividad FROM ACTIVIDAD WHERE nombre = 'Fútbol' ORDER BY id_actividad DESC LIMIT 1);

INSERT INTO INSCRIPCION (id_alumno, id_actividad)
SELECT t.alumno, t.actividad
FROM (
  SELECT @alumno1 AS alumno, @voleibol AS actividad
  UNION ALL SELECT @alumno1, @futbol
  UNION ALL SELECT @alumno2, @futbol
) AS t
WHERE t.alumno IS NOT NULL AND t.actividad IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM INSCRIPCION i
    WHERE i.id_alumno = t.alumno AND i.id_actividad = t.actividad AND i.estado = 'Activa'
  );

-- Un registro de avance por inscripción (1:1); Voleibol con asistencia capturada.
INSERT IGNORE INTO AVANCE_ACADEMICO (id_inscripcion, porcentaje_asistencia)
SELECT i.id_inscripcion, IF(i.id_actividad = @voleibol, 75.00, 0)
FROM INSCRIPCION i
WHERE i.id_alumno IN (@alumno1, @alumno2);

-- Fútbol vuelve a quedar lleno (por si una prueba anterior lo liberó).
UPDATE ACTIVIDAD SET estado = 'Llena' WHERE id_actividad = @futbol;
