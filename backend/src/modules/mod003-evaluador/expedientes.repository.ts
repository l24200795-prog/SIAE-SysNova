/**
 * MOD-003 · Evaluador — Lectura del expediente de un alumno (SCRUM-27).
 *
 * Una sola consulta parametrizada: entra por UK_usuario_matricula y llega al
 * historial por FK_inscripcion_alumno (id_alumno); no recorre tablas completas.
 * LEFT JOIN: un alumno sin inscripciones devuelve una fila con historial en NULL.
 */
import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import type { EstadoActividad, EstadoInscripcion, EstadoPeriodo, EstatusCredito } from '../../schemas/api.contracts';

export interface FilaExpediente extends RowDataPacket {
  id_usuario: number;
  matricula: string;
  nombre: string;
  correo: string;
  activo: number; // BOOLEAN de MySQL = TINYINT(1)
  id_inscripcion: number | null; // NULL = sin inscripciones
  fecha_registro: Date;
  estado_inscripcion: EstadoInscripcion;
  actividad_nombre: string;
  actividad_estado: EstadoActividad;
  periodo_nombre: string;
  periodo_estado: EstadoPeriodo;
  estatus_credito: EstatusCredito | null; // NULL = sin fila de avance
  fecha_evaluacion: Date | null;
}

export const leerExpediente = async (matricula: string): Promise<FilaExpediente[]> => {
  const [rows] = await pool.execute<FilaExpediente[]>(
    `SELECT u.id_usuario, u.matricula, u.nombre, u.correo, u.activo,
            i.id_inscripcion, i.fecha_registro, i.estado AS estado_inscripcion,
            a.nombre AS actividad_nombre, a.estado AS actividad_estado,
            p.nombre AS periodo_nombre, p.estado AS periodo_estado,
            av.estatus_credito, av.fecha_evaluacion
       FROM USUARIO u
       LEFT JOIN INSCRIPCION i       ON i.id_alumno = u.id_usuario
       LEFT JOIN ACTIVIDAD a         ON a.id_actividad = i.id_actividad
       LEFT JOIN PERIODO p           ON p.id_periodo = a.id_periodo
       LEFT JOIN AVANCE_ACADEMICO av ON av.id_inscripcion = i.id_inscripcion
      WHERE u.matricula = ? AND u.rol = 'Alumno'
      ORDER BY p.fecha_hora_inicio DESC, i.fecha_registro DESC, i.id_inscripcion DESC`,
    [matricula],
  );
  return rows;
};
