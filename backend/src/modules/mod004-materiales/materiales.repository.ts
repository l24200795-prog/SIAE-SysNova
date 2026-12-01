/**
 * MOD-004 · Materiales — Acceso a datos de MATERIAL (SCRUM-33). Solo SQL parametrizado.
 */
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { env } from '../../config/env';
import { pool } from '../../config/db';
import type { MaterialDTO } from '../../schemas/api.contracts';

interface MaterialRow extends RowDataPacket {
  id_material: number;
  id_actividad: number;
  nombre_original: string;
  tipo_mime: MaterialDTO['tipo_mime'];
  tamano_bytes: number;
  ruta_archivo: string;
  fecha_carga: Date;
  id_usuario_carga: number;
  cargado_por_nombre: string;
}

const SELECT_MATERIAL = `
  SELECT m.id_material, m.id_actividad, m.nombre_original, m.tipo_mime, m.tamano_bytes,
         m.ruta_archivo, m.fecha_carga, m.id_usuario_carga, u.nombre AS cargado_por_nombre
    FROM MATERIAL m
    JOIN USUARIO u ON u.id_usuario = m.id_usuario_carga`;

/** El DTO nunca lleva ruta_archivo: solo la URL de descarga autenticada. */
const aDTO = (r: MaterialRow): MaterialDTO => ({
  id_material: r.id_material,
  id_actividad: r.id_actividad,
  nombre_original: r.nombre_original,
  tipo_mime: r.tipo_mime,
  tamano_bytes: r.tamano_bytes,
  fecha_carga: r.fecha_carga.toISOString(),
  cargado_por: { id_usuario: r.id_usuario_carga, nombre: r.cargado_por_nombre },
  url_descarga: `${env.API_PREFIX}/materiales/${r.id_material}/descarga`,
});

/** Datos de la actividad necesarios para autorizar. */
export const buscarActividad = async (id_actividad: number): Promise<{ id_responsable: number | null } | null> => {
  const [rows] = await pool.execute<(RowDataPacket & { id_responsable: number | null })[]>(
    'SELECT id_responsable FROM ACTIVIDAD WHERE id_actividad = ?',
    [id_actividad],
  );
  return rows[0] ?? null;
};

/** ¿El alumno está inscrito (inscripción vigente o ya evaluada) en la actividad? */
export const alumnoInscrito = async (id_alumno: number, id_actividad: number): Promise<boolean> => {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT 1 FROM INSCRIPCION
      WHERE id_alumno = ? AND id_actividad = ? AND estado IN ('Activa', 'Evaluada') LIMIT 1`,
    [id_alumno, id_actividad],
  );
  return rows.length > 0;
};

export const insertarMaterial = async (m: {
  id_actividad: number;
  id_usuario_carga: number;
  nombre_original: string;
  tipo_mime: string;
  tamano_bytes: number;
  ruta_archivo: string;
}): Promise<number> => {
  const [res] = await pool.execute<ResultSetHeader>(
    `INSERT INTO MATERIAL (id_actividad, id_usuario_carga, nombre_original, tipo_mime, tamano_bytes, ruta_archivo)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [m.id_actividad, m.id_usuario_carga, m.nombre_original, m.tipo_mime, m.tamano_bytes, m.ruta_archivo],
  );
  return res.insertId;
};

export const listarPorActividad = async (id_actividad: number): Promise<MaterialDTO[]> => {
  const [rows] = await pool.execute<MaterialRow[]>(
    `${SELECT_MATERIAL} WHERE m.id_actividad = ? ORDER BY m.fecha_carga DESC, m.id_material DESC`,
    [id_actividad],
  );
  return rows.map(aDTO);
};

export const buscarMaterial = async (
  id_material: number,
): Promise<{ dto: MaterialDTO; ruta_archivo: string } | null> => {
  const [rows] = await pool.execute<MaterialRow[]>(`${SELECT_MATERIAL} WHERE m.id_material = ?`, [id_material]);
  return rows[0] ? { dto: aDTO(rows[0]), ruta_archivo: rows[0].ruta_archivo } : null;
};
