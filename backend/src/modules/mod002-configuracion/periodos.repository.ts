/**
 * MOD-002 · Configuración — Acceso a datos de PERIODO (SCRUM-18).
 *
 * Solo SQL parametrizado (mysql2). Los cambios de estado van en transacción
 * con SELECT ... FOR UPDATE para que dos administradores no activen dos
 * periodos a la vez (RN-001).
 */
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import type { EstadoPeriodo, PeriodoDTO } from '../../schemas/api.contracts';

interface PeriodoRow extends RowDataPacket {
  id_periodo: number;
  nombre: string;
  fecha_hora_inicio: Date;
  fecha_hora_fin: Date;
  estado: EstadoPeriodo;
}

const COLUMNAS = 'id_periodo, nombre, fecha_hora_inicio, fecha_hora_fin, estado';

const aDTO = (r: PeriodoRow): PeriodoDTO => ({
  id_periodo: r.id_periodo,
  nombre: r.nombre,
  fecha_hora_inicio: r.fecha_hora_inicio.toISOString(),
  fecha_hora_fin: r.fecha_hora_fin.toISOString(),
  estado: r.estado,
});

/** Todos los periodos, el más reciente primero. */
export const listarPeriodos = async (): Promise<PeriodoDTO[]> => {
  const [rows] = await pool.execute<PeriodoRow[]>(
    `SELECT ${COLUMNAS} FROM PERIODO ORDER BY fecha_hora_inicio DESC, id_periodo DESC`,
  );
  return rows.map(aDTO);
};

export const buscarPeriodo = async (id_periodo: number): Promise<PeriodoDTO | null> => {
  const [rows] = await pool.execute<PeriodoRow[]>(`SELECT ${COLUMNAS} FROM PERIODO WHERE id_periodo = ?`, [id_periodo]);
  return rows[0] ? aDTO(rows[0]) : null;
};

/** Lee y BLOQUEA el periodo dentro de la transacción de `conn`. */
export const bloquearPeriodo = async (conn: PoolConnection, id_periodo: number): Promise<PeriodoDTO | null> => {
  const [rows] = await conn.execute<PeriodoRow[]>(
    `SELECT ${COLUMNAS} FROM PERIODO WHERE id_periodo = ? FOR UPDATE`,
    [id_periodo],
  );
  return rows[0] ? aDTO(rows[0]) : null;
};

/** Periodos 'Activo' distintos de `excepto`, bloqueados (serializa las activaciones simultáneas). */
export const bloquearActivos = async (conn: PoolConnection, excepto: number): Promise<PeriodoDTO[]> => {
  const [rows] = await conn.execute<PeriodoRow[]>(
    `SELECT ${COLUMNAS} FROM PERIODO WHERE estado = 'Activo' AND id_periodo <> ? FOR UPDATE`,
    [excepto],
  );
  return rows.map(aDTO);
};

export const insertarPeriodo = async (nombre: string, inicio: Date, fin: Date): Promise<number> => {
  const [res] = await pool.execute<ResultSetHeader>(
    "INSERT INTO PERIODO (nombre, fecha_hora_inicio, fecha_hora_fin, estado) VALUES (?, ?, ?, 'Programado')",
    [nombre, inicio, fin],
  );
  return res.insertId;
};

export const actualizarPeriodo = async (
  conn: PoolConnection,
  id_periodo: number,
  datos: { nombre: string; fecha_hora_inicio: Date; fecha_hora_fin: Date },
): Promise<void> => {
  await conn.execute('UPDATE PERIODO SET nombre = ?, fecha_hora_inicio = ?, fecha_hora_fin = ? WHERE id_periodo = ?', [
    datos.nombre,
    datos.fecha_hora_inicio,
    datos.fecha_hora_fin,
    id_periodo,
  ]);
};

export const actualizarEstadoPeriodo = async (
  conn: PoolConnection,
  id_periodo: number,
  estado: EstadoPeriodo,
): Promise<void> => {
  await conn.execute('UPDATE PERIODO SET estado = ? WHERE id_periodo = ?', [estado, id_periodo]);
};
