/**
 * MOD-003 · Evaluador — Acceso a datos del avance y del saldo de créditos
 * (SCRUM-34, 35, 36). Solo SQL parametrizado.
 *
 * El saldo NUNCA se guarda ni se edita (RN-004): se cuenta siempre a partir de
 * los dictámenes 'Acreditado' de AVANCE_ACADEMICO.
 */
import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import type {
  AvanceDTO,
  AvanceGrupoItemDTO,
  EstadoInscripcion,
  EstadoPeriodo,
  EstatusCredito,
  PendienteEvaluacionDTO,
} from '../../schemas/api.contracts';
import { leerValores } from '../mod002-configuracion/parametros.repository';

interface AvanceRow extends RowDataPacket {
  id_inscripcion: number;
  porcentaje_asistencia: string | number; // DECIMAL llega como texto
  evidencia_cumplida: number;
  estatus_credito: EstatusCredito;
  fecha_evaluacion: Date | null;
}

const aAvance = (r: AvanceRow): AvanceDTO => ({
  id_inscripcion: r.id_inscripcion,
  porcentaje_asistencia: Number(r.porcentaje_asistencia),
  evidencia_cumplida: Boolean(r.evidencia_cumplida),
  estatus_credito: r.estatus_credito,
  fecha_evaluacion: r.fecha_evaluacion ? r.fecha_evaluacion.toISOString() : null,
});

/** Alumnos del taller sin las bajas, con su avance (sin fila de avance = valores iniciales). */
export const listarAvanceGrupo = async (id_actividad: number): Promise<AvanceGrupoItemDTO[]> => {
  const [rows] = await pool.execute<(AvanceRow & { matricula: string; nombre: string; estado: EstadoInscripcion })[]>(
    `SELECT i.id_inscripcion, u.matricula, u.nombre, i.estado,
            COALESCE(av.porcentaje_asistencia, 0) AS porcentaje_asistencia,
            COALESCE(av.evidencia_cumplida, FALSE) AS evidencia_cumplida,
            COALESCE(av.estatus_credito, 'Pendiente') AS estatus_credito,
            av.fecha_evaluacion
       FROM INSCRIPCION i
       JOIN USUARIO u ON u.id_usuario = i.id_alumno
       LEFT JOIN AVANCE_ACADEMICO av ON av.id_inscripcion = i.id_inscripcion
      WHERE i.id_actividad = ? AND i.estado <> 'Cancelada'
      ORDER BY u.nombre ASC, i.id_inscripcion ASC`,
    [id_actividad],
  );
  return rows.map((r) => ({ ...aAvance(r), matricula: r.matricula, nombre: r.nombre, estado: r.estado }));
};

/**
 * Bandeja de evaluación oficial (SCRUM-35): inscripciones 'Activa' cuyo periodo
 * ya permite evaluar ('Activo' o 'Cerrado', igual que evaluarInscripcion).
 */
export const listarPendientesEvaluacion = async (): Promise<PendienteEvaluacionDTO[]> => {
  const [rows] = await pool.execute<
    (AvanceRow & {
      matricula: string;
      nombre: string;
      estado: EstadoInscripcion;
      id_actividad: number;
      actividad: string;
      periodo: string;
      periodo_estado: EstadoPeriodo;
    })[]
  >(
    `SELECT i.id_inscripcion, u.matricula, u.nombre, i.estado,
            a.id_actividad, a.nombre AS actividad, p.nombre AS periodo, p.estado AS periodo_estado,
            COALESCE(av.porcentaje_asistencia, 0) AS porcentaje_asistencia,
            COALESCE(av.evidencia_cumplida, FALSE) AS evidencia_cumplida,
            COALESCE(av.estatus_credito, 'Pendiente') AS estatus_credito,
            av.fecha_evaluacion
       FROM INSCRIPCION i
       JOIN USUARIO u ON u.id_usuario = i.id_alumno
       JOIN ACTIVIDAD a ON a.id_actividad = i.id_actividad
       JOIN PERIODO p ON p.id_periodo = a.id_periodo
       LEFT JOIN AVANCE_ACADEMICO av ON av.id_inscripcion = i.id_inscripcion
      WHERE i.estado = 'Activa' AND p.estado IN ('Activo', 'Cerrado')
      ORDER BY p.fecha_hora_inicio DESC, a.nombre ASC, u.nombre ASC, i.id_inscripcion ASC`,
  );
  return rows.map((r) => ({
    ...aAvance(r),
    matricula: r.matricula,
    nombre: r.nombre,
    estado: r.estado,
    id_actividad: r.id_actividad,
    actividad: r.actividad,
    periodo: r.periodo,
    periodo_estado: r.periodo_estado,
  }));
};

/** Lee y BLOQUEA el avance. Si la inscripción es anterior a AVANCE_ACADEMICO, crea la fila primero. */
export const bloquearAvance = async (conn: PoolConnection, id_inscripcion: number): Promise<AvanceDTO> => {
  await conn.execute('INSERT IGNORE INTO AVANCE_ACADEMICO (id_inscripcion) VALUES (?)', [id_inscripcion]);
  const [rows] = await conn.execute<AvanceRow[]>(
    `SELECT id_inscripcion, porcentaje_asistencia, evidencia_cumplida, estatus_credito, fecha_evaluacion
       FROM AVANCE_ACADEMICO WHERE id_inscripcion = ? FOR UPDATE`,
    [id_inscripcion],
  );
  return aAvance(rows[0]!);
};

/** Solo métricas: el dictamen (estatus_credito) no se toca aquí (RN-003). */
export const guardarMetricas = async (
  conn: PoolConnection,
  id_inscripcion: number,
  porcentaje_asistencia: number,
  evidencia_cumplida: boolean,
): Promise<void> => {
  await conn.execute(
    'UPDATE AVANCE_ACADEMICO SET porcentaje_asistencia = ?, evidencia_cumplida = ? WHERE id_inscripcion = ?',
    [porcentaje_asistencia, evidencia_cumplida, id_inscripcion],
  );
};

/** Dictamen oficial: fija estatus_credito + fecha y cierra la inscripción como 'Evaluada'. */
export const registrarDictamen = async (
  conn: PoolConnection,
  id_inscripcion: number,
  estatus: Exclude<EstatusCredito, 'Pendiente'>,
): Promise<void> => {
  await conn.execute(
    'UPDATE AVANCE_ACADEMICO SET estatus_credito = ?, fecha_evaluacion = NOW() WHERE id_inscripcion = ?',
    [estatus, id_inscripcion],
  );
  await conn.execute("UPDATE INSCRIPCION SET estado = 'Evaluada' WHERE id_inscripcion = ?", [id_inscripcion]);
};

/** Saldo del alumno = talleres con dictamen 'Acreditado' (RN-003, RN-004). */
export const contarAcreditados = async (db: Pool | PoolConnection, id_alumno: number): Promise<number> => {
  const [rows] = await db.execute<(RowDataPacket & { total: number })[]>(
    `SELECT COUNT(*) AS total
       FROM INSCRIPCION i JOIN AVANCE_ACADEMICO av ON av.id_inscripcion = i.id_inscripcion
      WHERE i.id_alumno = ? AND av.estatus_credito = 'Acreditado'`,
    [id_alumno],
  );
  return Number(rows[0]?.total ?? 0);
};

export interface ParametrosCredito {
  asistencia_minima: number;
  creditos_requeridos: number;
}

/** Reglas del motor, siempre desde PARAMETRO_SISTEMA (RIES-DIS-003). */
export const leerParametrosCredito = async (): Promise<ParametrosCredito> => {
  const valores = await leerValores(['asistencia_minima', 'creditos_requeridos']);
  const asistencia = valores.get('asistencia_minima');
  const requeridos = valores.get('creditos_requeridos');
  if (asistencia === undefined || requeridos === undefined) {
    throw new Error(
      'Faltan parámetros de créditos en PARAMETRO_SISTEMA (ejecuta database/migracion-scrum-32-37.sql)',
    );
  }
  return { asistencia_minima: Number(asistencia), creditos_requeridos: Number(requeridos) };
};
