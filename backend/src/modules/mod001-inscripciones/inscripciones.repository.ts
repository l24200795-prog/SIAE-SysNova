/**
 * MOD-001 · Inscripciones — Acceso a datos de INSCRIPCION (SCRUM-31 · SCR-005).
 *
 * Solo SQL parametrizado (mysql2). Toda consulta de "mis inscripciones" filtra
 * por id_alumno, que el servicio toma del JWT (anti-IDOR, RNF-003).
 */
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import type { EstadoActividad, EstadoInscripcion, EstadoPeriodo, MiInscripcionDTO } from '../../schemas/api.contracts';

interface MiInscripcionRow extends RowDataPacket {
  id_inscripcion: number;
  id_actividad: number;
  actividad_nombre: string;
  periodo_nombre: string;
  periodo_estado: EstadoPeriodo;
  fecha_registro: Date;
  estado: EstadoInscripcion;
  fecha_cancelacion: Date | null;
  aula_nombre: string;
  dias: string;
  hora_inicio: string;
  hora_fin: string;
  porcentaje_asistencia: string | null; // DECIMAL llega como texto
  estatus_credito: MiInscripcionDTO['estatus_credito'] | null;
}

const aDTO = (r: MiInscripcionRow): MiInscripcionDTO => ({
  id_inscripcion: r.id_inscripcion,
  id_actividad: r.id_actividad,
  actividad_nombre: r.actividad_nombre,
  periodo_nombre: r.periodo_nombre,
  periodo_estado: r.periodo_estado,
  fecha_registro: r.fecha_registro.toISOString(),
  estado: r.estado,
  fecha_cancelacion: r.fecha_cancelacion ? r.fecha_cancelacion.toISOString() : null,
  aula_nombre: r.aula_nombre,
  dias: r.dias,
  hora_inicio: r.hora_inicio,
  hora_fin: r.hora_fin,
  // Sin fila de avance (inscripción anterior a AVANCE_ACADEMICO) = aún sin captura.
  porcentaje_asistencia: Number(r.porcentaje_asistencia ?? 0),
  estatus_credito: r.estatus_credito ?? 'Pendiente',
});

/**
 * Periodo "actual" para el alumno: el 'Activo'; si no hay, el más reciente que
 * ya empezó (así, al cerrar el periodo, el alumno sigue viendo sus talleres).
 */
export const buscarPeriodoActual = async (): Promise<number | null> => {
  const [rows] = await pool.execute<(RowDataPacket & { id_periodo: number })[]>(
    `SELECT id_periodo FROM PERIODO
      ORDER BY estado = 'Activo' DESC, fecha_hora_inicio <= NOW() DESC, fecha_hora_inicio DESC
      LIMIT 1`,
  );
  return rows[0]?.id_periodo ?? null;
};

export const listarMisInscripciones = async (f: {
  id_alumno: number;
  id_periodo: number;
  estado?: EstadoInscripcion;
}): Promise<MiInscripcionDTO[]> => {
  const valores: (string | number)[] = [f.id_alumno, f.id_periodo];
  let filtroEstado = '';
  if (f.estado) {
    filtroEstado = 'AND i.estado = ?';
    valores.push(f.estado);
  }
  const [rows] = await pool.execute<MiInscripcionRow[]>(
    `SELECT i.id_inscripcion, i.id_actividad, a.nombre AS actividad_nombre,
            p.nombre AS periodo_nombre, p.estado AS periodo_estado,
            i.fecha_registro, i.estado, i.fecha_cancelacion,
            au.nombre AS aula_nombre, a.dias, a.hora_inicio, a.hora_fin,
            av.porcentaje_asistencia, av.estatus_credito
       FROM INSCRIPCION i
       JOIN ACTIVIDAD a ON a.id_actividad = i.id_actividad
       JOIN PERIODO p   ON p.id_periodo = a.id_periodo
       JOIN AULA au     ON au.id_aula = a.id_aula
       LEFT JOIN AVANCE_ACADEMICO av ON av.id_inscripcion = i.id_inscripcion
      WHERE i.id_alumno = ? AND a.id_periodo = ? ${filtroEstado}
      ORDER BY i.estado = 'Activa' DESC, a.nombre ASC`,
    valores,
  );
  return rows.map(aDTO);
};

/* ---- Alta y baja (dentro de una transacción) ----------------------------- */

/** Sin bloqueo: solo para saber qué actividad bloquear primero. */
export const leerActividadDeInscripcion = async (conn: PoolConnection, id_inscripcion: number): Promise<number | null> => {
  const [rows] = await conn.execute<(RowDataPacket & { id_actividad: number })[]>(
    'SELECT id_actividad FROM INSCRIPCION WHERE id_inscripcion = ?',
    [id_inscripcion],
  );
  return rows[0]?.id_actividad ?? null;
};

export interface ActividadBloqueada {
  nombre: string;
  estado: EstadoActividad;
  cupo_maximo: number;
  periodo_estado: EstadoPeriodo;
}

/** Bloquea la actividad (mismo orden que la inscripción: ACTIVIDAD primero, evita deadlocks). */
export const bloquearActividad = async (conn: PoolConnection, id_actividad: number): Promise<ActividadBloqueada | null> => {
  const [rows] = await conn.execute<(RowDataPacket & ActividadBloqueada)[]>(
    `SELECT a.nombre, a.estado, a.cupo_maximo, p.estado AS periodo_estado
       FROM ACTIVIDAD a JOIN PERIODO p ON p.id_periodo = a.id_periodo
      WHERE a.id_actividad = ? FOR UPDATE`,
    [id_actividad],
  );
  return rows[0] ?? null;
};

export const bloquearInscripcion = async (
  conn: PoolConnection,
  id_inscripcion: number,
): Promise<{ id_alumno: number; id_actividad: number; estado: EstadoInscripcion } | null> => {
  const [rows] = await conn.execute<
    (RowDataPacket & { id_alumno: number; id_actividad: number; estado: EstadoInscripcion })[]
  >('SELECT id_alumno, id_actividad, estado FROM INSCRIPCION WHERE id_inscripcion = ? FOR UPDATE', [id_inscripcion]);
  return rows[0] ?? null;
};

export const marcarCancelada = async (conn: PoolConnection, id_inscripcion: number): Promise<void> => {
  await conn.execute(
    "UPDATE INSCRIPCION SET estado = 'Cancelada', fecha_cancelacion = NOW() WHERE id_inscripcion = ?",
    [id_inscripcion],
  );
};

export const contarActivas = async (conn: PoolConnection, id_actividad: number): Promise<number> => {
  const [rows] = await conn.execute<(RowDataPacket & { total: number })[]>(
    "SELECT COUNT(*) AS total FROM INSCRIPCION WHERE id_actividad = ? AND estado = 'Activa'",
    [id_actividad],
  );
  return Number(rows[0]?.total ?? 0);
};

/* ---- Alta de inscripción (dentro de una transacción · SCRUM-30) ---------- */

/**
 * ¿El alumno ya tiene una inscripción vigente ('Activa') o ya cursada
 * ('Evaluada') en esta actividad? Una 'Cancelada' no cuenta: puede volver a
 * inscribirse. Se llama con la ACTIVIDAD ya bloqueada, así que dos peticiones
 * simultáneas del mismo alumno no pueden pasar las dos.
 */
export const tieneInscripcionVigente = async (
  conn: PoolConnection,
  id_alumno: number,
  id_actividad: number,
): Promise<EstadoInscripcion | null> => {
  const [rows] = await conn.execute<(RowDataPacket & { estado: EstadoInscripcion })[]>(
    `SELECT estado FROM INSCRIPCION
      WHERE id_alumno = ? AND id_actividad = ? AND estado IN ('Activa', 'Evaluada')
      LIMIT 1`,
    [id_alumno, id_actividad],
  );
  return rows[0]?.estado ?? null;
};

/** INSERT INSCRIPCION + su AVANCE_ACADEMICO (relación 1:1). Devuelve el id nuevo. */
export const insertarInscripcion = async (conn: PoolConnection, id_alumno: number, id_actividad: number): Promise<number> => {
  const [res] = await conn.execute<ResultSetHeader>(
    'INSERT INTO INSCRIPCION (id_alumno, id_actividad) VALUES (?, ?)',
    [id_alumno, id_actividad],
  );
  await conn.execute('INSERT INTO AVANCE_ACADEMICO (id_inscripcion) VALUES (?)', [res.insertId]);
  return res.insertId;
};

export const marcarLlena = async (conn: PoolConnection, id_actividad: number): Promise<void> => {
  await conn.execute("UPDATE ACTIVIDAD SET estado = 'Llena' WHERE id_actividad = ? AND estado = 'Activa'", [id_actividad]);
};

export const reabrirActividad = async (conn: PoolConnection, id_actividad: number): Promise<void> => {
  await conn.execute("UPDATE ACTIVIDAD SET estado = 'Activa' WHERE id_actividad = ? AND estado = 'Llena'", [id_actividad]);
};

export const buscarMiInscripcion = async (
  conn: PoolConnection,
  id_inscripcion: number,
): Promise<{ fecha_registro: Date; fecha_cancelacion: Date | null; periodo_nombre: string } | null> => {
  const [rows] = await conn.execute<
    (RowDataPacket & { fecha_registro: Date; fecha_cancelacion: Date | null; periodo_nombre: string })[]
  >(
    `SELECT i.fecha_registro, i.fecha_cancelacion, p.nombre AS periodo_nombre
       FROM INSCRIPCION i JOIN ACTIVIDAD a ON a.id_actividad = i.id_actividad
       JOIN PERIODO p ON p.id_periodo = a.id_periodo
      WHERE i.id_inscripcion = ?`,
    [id_inscripcion],
  );
  return rows[0] ?? null;
};
