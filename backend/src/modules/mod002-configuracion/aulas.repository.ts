/**
 * MOD-002 · Configuración — Acceso a datos de AULA (SCRUM-19).
 * Solo SQL parametrizado. El nombre es único (UK_aula_nombre): un duplicado
 * llega como ER_DUP_ENTRY y el error.middleware lo traduce a 409.
 */
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import type { AulaDTO } from '../../schemas/api.contracts';

interface AulaRow extends RowDataPacket {
  id_aula: number;
  nombre: string;
  ubicacion: string | null;
  capacidad: number;
}

const aDTO = (r: AulaRow): AulaDTO => ({
  id_aula: r.id_aula,
  nombre: r.nombre,
  ubicacion: r.ubicacion,
  capacidad: r.capacidad,
});

export const listarAulas = async (): Promise<AulaDTO[]> => {
  const [rows] = await pool.execute<AulaRow[]>('SELECT id_aula, nombre, ubicacion, capacidad FROM AULA ORDER BY nombre');
  return rows.map(aDTO);
};

export const buscarAula = async (id_aula: number): Promise<AulaDTO | null> => {
  const [rows] = await pool.execute<AulaRow[]>(
    'SELECT id_aula, nombre, ubicacion, capacidad FROM AULA WHERE id_aula = ?',
    [id_aula],
  );
  return rows[0] ? aDTO(rows[0]) : null;
};

/** ¿Hay otra aula con ese nombre? (para dar el error en el campo, antes que el UNIQUE). */
export const existeNombre = async (nombre: string, excepto = 0): Promise<boolean> => {
  const [rows] = await pool.execute<RowDataPacket[]>('SELECT 1 FROM AULA WHERE nombre = ? AND id_aula <> ? LIMIT 1', [
    nombre,
    excepto,
  ]);
  return rows.length > 0;
};

export const insertarAula = async (datos: Omit<AulaDTO, 'id_aula'>): Promise<number> => {
  const [res] = await pool.execute<ResultSetHeader>('INSERT INTO AULA (nombre, ubicacion, capacidad) VALUES (?, ?, ?)', [
    datos.nombre,
    datos.ubicacion,
    datos.capacidad,
  ]);
  return res.insertId;
};

export const actualizarAula = async (aula: AulaDTO): Promise<void> => {
  await pool.execute('UPDATE AULA SET nombre = ?, ubicacion = ?, capacidad = ? WHERE id_aula = ?', [
    aula.nombre,
    aula.ubicacion,
    aula.capacidad,
    aula.id_aula,
  ]);
};
