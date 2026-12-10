/**
 * MOD-002 · Configuración — Acceso a datos de ACTIVIDAD (catálogo SCR-002 y gestión SCR-006).
 *
 * Solo SQL parametrizado (mysql2). lugares_disponibles se calcula aquí como
 * cupo_maximo - inscripciones 'Activa'; es informativo, la inscripción real
 * vuelve a validar el cupo dentro de su transacción (RN-002).
 */
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import type {
  ActividadDTO,
  ActualizarActividadRequest,
  CrearActividadRequest,
  EstadoActividad,
  EstadoPeriodo,
  OpcionesActividadDTO,
} from '../../schemas/api.contracts';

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

/* ---- Gestión de talleres (SCR-006 · SCRUM-24) ----------------------------- */

/**
 * Quién puede ser responsable de un taller: docente, personal o alumno promotor
 * con cuenta activa (RN-008: el alumno conserva su rol y solo puede VER su grupo).
 */
const ES_RESPONSABLE_VALIDO = "rol IN ('Docente', 'Personal', 'Alumno') AND activo = TRUE";

export const listarOpciones = async (): Promise<OpcionesActividadDTO> => {
  const [periodos] = await pool.execute<RowDataPacket[]>(
    'SELECT id_periodo, nombre, estado FROM PERIODO ORDER BY fecha_hora_inicio DESC',
  );
  const [aulas] = await pool.execute<RowDataPacket[]>(
    'SELECT id_aula, nombre, ubicacion, capacidad FROM AULA ORDER BY nombre',
  );
  const [responsables] = await pool.execute<RowDataPacket[]>(
    `SELECT id_usuario, nombre, rol FROM USUARIO WHERE ${ES_RESPONSABLE_VALIDO} ORDER BY nombre`,
  );
  return {
    periodos: periodos as OpcionesActividadDTO['periodos'],
    aulas: aulas as OpcionesActividadDTO['aulas'],
    responsables: responsables as OpcionesActividadDTO['responsables'],
  };
};

export const estadoPeriodo = async (conn: PoolConnection, id_periodo: number): Promise<EstadoPeriodo | null> => {
  const [rows] = await conn.execute<(RowDataPacket & { estado: EstadoPeriodo })[]>(
    'SELECT estado FROM PERIODO WHERE id_periodo = ?',
    [id_periodo],
  );
  return rows[0]?.estado ?? null;
};

export const existeAula = async (conn: PoolConnection, id_aula: number): Promise<boolean> => {
  const [rows] = await conn.execute<RowDataPacket[]>('SELECT 1 FROM AULA WHERE id_aula = ?', [id_aula]);
  return rows.length > 0;
};

export const responsableValido = async (conn: PoolConnection, id_usuario: number): Promise<boolean> => {
  const [rows] = await conn.execute<RowDataPacket[]>(
    `SELECT 1 FROM USUARIO WHERE id_usuario = ? AND ${ES_RESPONSABLE_VALIDO}`,
    [id_usuario],
  );
  return rows.length > 0;
};

export const insertarActividad = async (conn: PoolConnection, d: CrearActividadRequest): Promise<number> => {
  const [res] = await conn.execute<ResultSetHeader>(
    `INSERT INTO ACTIVIDAD
       (id_periodo, id_aula, id_responsable, nombre, descripcion, dias, hora_inicio, hora_fin, cupo_maximo, estado)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [d.id_periodo, d.id_aula, d.id_responsable, d.nombre, d.descripcion ?? null, d.dias, d.hora_inicio, d.hora_fin, d.cupo_maximo, d.estado],
  );
  return res.insertId;
};

export interface TallerBloqueado {
  id_periodo: number;
  periodo_estado: EstadoPeriodo;
  hora_inicio: string;
  hora_fin: string;
  cupo_maximo: number;
  estado: EstadoActividad;
}

/** Mismo bloqueo (ACTIVIDAD + PERIODO) que la inscripción: debe ser la PRIMERA consulta de la transacción. */
export const bloquearTaller = async (conn: PoolConnection, id_actividad: number): Promise<TallerBloqueado | null> => {
  const [rows] = await conn.execute<(RowDataPacket & TallerBloqueado)[]>(
    `SELECT a.id_periodo, p.estado AS periodo_estado, a.hora_inicio, a.hora_fin, a.cupo_maximo, a.estado
       FROM ACTIVIDAD a JOIN PERIODO p ON p.id_periodo = a.id_periodo
      WHERE a.id_actividad = ? FOR UPDATE`,
    [id_actividad],
  );
  return rows[0] ?? null;
};

/** ¿Tiene inscripciones de cualquier estado (historial)? */
export const tieneInscripciones = async (conn: PoolConnection, id_actividad: number): Promise<boolean> => {
  const [rows] = await conn.execute<RowDataPacket[]>('SELECT 1 FROM INSCRIPCION WHERE id_actividad = ? LIMIT 1', [
    id_actividad,
  ]);
  return rows.length > 0;
};

/** Columnas editables (lista fija: los nombres nunca vienen del cliente). El cupo va aparte (actualizarCupo). */
const COLUMNAS_EDITABLES = [
  'id_periodo',
  'id_aula',
  'id_responsable',
  'nombre',
  'descripcion',
  'dias',
  'hora_inicio',
  'hora_fin',
] as const;

export const actualizarDatos = async (
  conn: PoolConnection,
  id_actividad: number,
  cambios: ActualizarActividadRequest,
): Promise<void> => {
  const columnas = COLUMNAS_EDITABLES.filter((c) => cambios[c] !== undefined);
  if (columnas.length === 0) return;
  await conn.execute(
    `UPDATE ACTIVIDAD SET ${columnas.map((c) => `${c} = ?`).join(', ')} WHERE id_actividad = ?`,
    [...columnas.map((c) => cambios[c] ?? null), id_actividad],
  );
};

export const actualizarEstado = async (conn: PoolConnection, id_actividad: number, estado: EstadoActividad): Promise<void> => {
  await conn.execute('UPDATE ACTIVIDAD SET estado = ? WHERE id_actividad = ?', [estado, id_actividad]);
};
