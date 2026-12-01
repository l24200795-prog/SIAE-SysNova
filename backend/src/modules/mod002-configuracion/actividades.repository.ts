/**
 * MOD-002 · Configuración — Acceso a datos de ACTIVIDAD (catálogo SCR-002).
 *
 * Solo SQL parametrizado (mysql2). lugares_disponibles se calcula aquí como
 * cupo_maximo - inscripciones 'Activa'; es informativo, la inscripción real
 * vuelve a validar el cupo dentro de su transacción (RN-002).
 */
import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import type { ActividadDTO, EstadoActividad } from '../../schemas/api.contracts';

export interface FiltrosActividades {
  page: number;
  limit: number;
  id_periodo?: number;
  q?: string;
  /** Estados permitidos (el servicio lo restringe según el rol). Vacío = todos. */
  estados: EstadoActividad[];
}

interface ActividadRow extends RowDataPacket {
  id_actividad: number;
  id_periodo: number;
  nombre: string;
  descripcion: string | null;
  dias: string;
  hora_inicio: string;
  hora_fin: string;
  cupo_maximo: number;
  inscritos: number | string;
  estado: EstadoActividad;
  id_aula: number;
  aula_nombre: string;
  aula_ubicacion: string | null;
  id_responsable: number | null; // NULL = taller sin docente
  responsable_nombre: string | null;
}

const SELECT_ACTIVIDAD = `
  SELECT a.id_actividad, a.id_periodo, a.nombre, a.descripcion, a.dias,
         a.hora_inicio, a.hora_fin, a.cupo_maximo, a.estado,
         au.id_aula, au.nombre AS aula_nombre, au.ubicacion AS aula_ubicacion,
         u.id_usuario AS id_responsable, u.nombre AS responsable_nombre,
         (SELECT COUNT(*) FROM INSCRIPCION i
           WHERE i.id_actividad = a.id_actividad AND i.estado = 'Activa') AS inscritos
  FROM ACTIVIDAD a
  JOIN AULA au ON au.id_aula = a.id_aula
  LEFT JOIN USUARIO u ON u.id_usuario = a.id_responsable`;

const aActividadDTO = (r: ActividadRow): ActividadDTO => ({
  id_actividad: r.id_actividad,
  id_periodo: r.id_periodo,
  nombre: r.nombre,
  descripcion: r.descripcion,
  dias: r.dias,
  hora_inicio: r.hora_inicio,
  hora_fin: r.hora_fin,
  cupo_maximo: r.cupo_maximo,
  lugares_disponibles: Math.max(0, r.cupo_maximo - Number(r.inscritos)),
  estado: r.estado,
  aula: { id_aula: r.id_aula, nombre: r.aula_nombre, ubicacion: r.aula_ubicacion },
  responsable:
    r.id_responsable !== null && r.responsable_nombre !== null
      ? { id_usuario: r.id_responsable, nombre: r.responsable_nombre }
      : null,
});

/** Lista paginada del catálogo con filtros opcionales. */
export const listarActividades = async (
  f: FiltrosActividades,
): Promise<{ actividades: ActividadDTO[]; total: number }> => {
  const condiciones: string[] = [];
  const valores: unknown[] = [];
  if (f.id_periodo) {
    condiciones.push('a.id_periodo = ?');
    valores.push(f.id_periodo);
  }
  if (f.estados.length > 0) {
    condiciones.push(`a.estado IN (${f.estados.map(() => '?').join(', ')})`);
    valores.push(...f.estados);
  }
  if (f.q) {
    condiciones.push('(a.nombre LIKE ? OR a.descripcion LIKE ?)');
    const patron = `%${f.q}%`;
    valores.push(patron, patron);
  }
  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

  // pool.query: MySQL 8 no acepta LIMIT/OFFSET como parámetros preparados (ver identidad.repository).
  const [rows] = await pool.query<ActividadRow[]>(
    `${SELECT_ACTIVIDAD} ${where} ORDER BY a.nombre ASC, a.id_actividad ASC LIMIT ? OFFSET ?`,
    [...valores, f.limit, (f.page - 1) * f.limit],
  );
  const [conteo] = await pool.query<(RowDataPacket & { total: number })[]>(
    `SELECT COUNT(*) AS total FROM ACTIVIDAD a ${where}`,
    valores,
  );
  return { actividades: rows.map(aActividadDTO), total: Number(conteo[0]?.total ?? 0) };
};

/** Detalle de una actividad (SCR-003). */
export const buscarActividadPorId = async (id_actividad: number): Promise<ActividadDTO | null> => {
  const [rows] = await pool.execute<ActividadRow[]>(`${SELECT_ACTIVIDAD} WHERE a.id_actividad = ? LIMIT 1`, [
    id_actividad,
  ]);
  return rows[0] ? aActividadDTO(rows[0]) : null;
};
