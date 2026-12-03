/**
 * MOD-003 · Evaluador — Acceso a datos de CONSTANCIA (SCRUM-37, 38 · RN-005).
 * Solo SQL parametrizado. El folio se asigna dentro de la transacción del
 * servicio, con las filas de folio de PARAMETRO_SISTEMA bloqueadas.
 */
import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';

export interface AlumnoConstancia {
  id_usuario: number;
  matricula: string;
  nombre: string;
  activo: boolean;
}

export interface ConstanciaRow {
  folio: string;
  id_alumno: number;
  creditos_acumulados: number;
  codigo_verificacion: string;
  fecha_emision: Date;
}

interface AlumnoRow extends RowDataPacket {
  id_usuario: number;
  matricula: string;
  nombre: string;
  activo: number; // BOOLEAN = TINYINT(1)
}

const aAlumno = (r: AlumnoRow): AlumnoConstancia => ({
  id_usuario: r.id_usuario,
  matricula: r.matricula,
  nombre: r.nombre,
  activo: Boolean(r.activo),
});

const COLUMNAS = 'folio, id_alumno, creditos_acumulados, codigo_verificacion, fecha_emision';

/** Lee y BLOQUEA al alumno: serializa dos emisiones simultáneas para la misma persona. */
export const bloquearAlumno = async (conn: PoolConnection, id_alumno: number): Promise<AlumnoConstancia | null> => {
  const [rows] = await conn.execute<AlumnoRow[]>(
    "SELECT id_usuario, matricula, nombre, activo FROM USUARIO WHERE id_usuario = ? AND rol = 'Alumno' FOR UPDATE",
    [id_alumno],
  );
  return rows[0] ? aAlumno(rows[0]) : null;
};

export const buscarAlumno = async (id_alumno: number): Promise<AlumnoConstancia | null> => {
  const [rows] = await pool.execute<AlumnoRow[]>(
    "SELECT id_usuario, matricula, nombre, activo FROM USUARIO WHERE id_usuario = ? AND rol = 'Alumno'",
    [id_alumno],
  );
  return rows[0] ? aAlumno(rows[0]) : null;
};

export const buscarConstanciaDeAlumno = async (
  db: Pool | PoolConnection,
  id_alumno: number,
): Promise<ConstanciaRow | null> => {
  const [rows] = await db.execute<(RowDataPacket & ConstanciaRow)[]>(
    `SELECT ${COLUMNAS} FROM CONSTANCIA WHERE id_alumno = ?`,
    [id_alumno],
  );
  return rows[0] ?? null;
};

export const buscarConstanciaPorFolio = async (folio: string): Promise<ConstanciaRow | null> => {
  const [rows] = await pool.execute<(RowDataPacket & ConstanciaRow)[]>(`SELECT ${COLUMNAS} FROM CONSTANCIA WHERE folio = ?`, [
    folio,
  ]);
  return rows[0] ?? null;
};

export const insertarConstancia = async (
  conn: PoolConnection,
  datos: { folio: string; id_alumno: number; id_emisor: number; creditos_acumulados: number; codigo_verificacion: string },
): Promise<void> => {
  await conn.execute(
    `INSERT INTO CONSTANCIA (folio, id_alumno, id_emisor, creditos_acumulados, codigo_verificacion)
     VALUES (?, ?, ?, ?, ?)`,
    [datos.folio, datos.id_alumno, datos.id_emisor, datos.creditos_acumulados, datos.codigo_verificacion],
  );
};

/** Talleres acreditados del alumno (se listan en el PDF). */
export const listarAcreditados = async (id_alumno: number): Promise<{ actividad: string; periodo: string }[]> => {
  const [rows] = await pool.execute<(RowDataPacket & { actividad: string; periodo: string })[]>(
    `SELECT a.nombre AS actividad, p.nombre AS periodo
       FROM INSCRIPCION i
       JOIN AVANCE_ACADEMICO av ON av.id_inscripcion = i.id_inscripcion
       JOIN ACTIVIDAD a ON a.id_actividad = i.id_actividad
       JOIN PERIODO p ON p.id_periodo = a.id_periodo
      WHERE i.id_alumno = ? AND av.estatus_credito = 'Acreditado'
      ORDER BY p.fecha_hora_inicio, a.nombre`,
    [id_alumno],
  );
  return rows.map((r) => ({ actividad: r.actividad, periodo: r.periodo }));
};
