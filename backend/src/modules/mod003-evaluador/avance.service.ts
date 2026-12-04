/**
 * MOD-003 · Evaluador — Captura de avance y evaluación oficial (SCRUM-34, 35, 36).
 *
 * Captura (PUT /inscripciones/:id/avance):
 *   - Administrador, Personal o el docente RESPONSABLE del taller (si no → 403).
 *   - Solo con periodo 'Activo' (RN-001) e inscripción 'Activa'.
 *   - Solo guarda métricas; el dictamen sigue 'Pendiente' (RN-003).
 *
 * Evaluación oficial (POST /inscripciones/:id/evaluar) · solo Administrador y Personal:
 *   - Nadie elige el resultado: el motor decide con PARAMETRO_SISTEMA.asistencia_minima.
 *       Acreditado  ⇔  asistencia >= mínima  Y  evidencia cumplida
 *   - Periodo 'Activo' o 'Cerrado' (se evalúa al terminar el semestre), nunca 'Programado'.
 *   - La inscripción pasa a 'Evaluada': el dictamen es definitivo.
 *   - Devuelve el saldo recalculado y si el alumno quedó "Liberado" (SCRUM-36).
 *
 * Todo en UNA transacción, con el mismo orden de bloqueo que inscripciones
 * (ACTIVIDAD → INSCRIPCION → AVANCE) para no provocar deadlocks.
 */
import type { PoolConnection } from 'mysql2/promise';
import { enTransaccion } from '../../config/db';
import type {
  AvanceDTO,
  AvanceGrupoItemDTO,
  EvaluacionDTO,
  PendienteEvaluacionDTO,
  RegistrarAvanceRequest,
  UsuarioDTO,
} from '../../schemas/api.contracts';
import { AppError } from '../../types/http.types';
import {
  bloquearActividad,
  bloquearInscripcion,
  buscarResponsable,
  leerActividadDeInscripcion,
  type ActividadBloqueada,
} from '../mod001-inscripciones/inscripciones.repository';
import {
  bloquearAvance,
  contarAcreditados,
  guardarMetricas,
  leerParametrosCredito,
  listarAvanceGrupo,
  listarPendientesEvaluacion,
  registrarDictamen,
} from './creditos.repository';

const esStaff = (u: UsuarioDTO) => u.rol === 'Administrador' || u.rol === 'Personal';

const puedeCapturar = (u: UsuarioDTO, id_responsable: number | null): boolean =>
  esStaff(u) || (u.rol === 'Docente' && id_responsable === u.id_usuario);

const sinPermiso = () =>
  AppError.forbidden('Solo el docente responsable o el personal autorizado pueden capturar el avance de este grupo');

export const consultarAvanceGrupo = async (usuario: UsuarioDTO, id_actividad: number): Promise<AvanceGrupoItemDTO[]> => {
  const actividad = await buscarResponsable(id_actividad);
  if (!actividad) throw AppError.notFound('La actividad no existe');
  if (!puedeCapturar(usuario, actividad.id_responsable)) throw sinPermiso();
  return listarAvanceGrupo(id_actividad);
};

/** Bandeja de evaluación oficial (SCRUM-35): solo Administrador y Personal. */
export const consultarPendientesEvaluacion = async (usuario: UsuarioDTO): Promise<PendienteEvaluacionDTO[]> => {
  if (!esStaff(usuario)) throw AppError.forbidden('Solo el personal autorizado realiza la evaluación oficial');
  return listarPendientesEvaluacion();
};

/** Bloquea actividad e inscripción (en ese orden) y valida permiso. */
const bloquear = async (
  conn: PoolConnection,
  usuario: UsuarioDTO,
  id_inscripcion: number,
): Promise<{ actividad: ActividadBloqueada; estado: string; id_alumno: number }> => {
  const id_actividad = await leerActividadDeInscripcion(conn, id_inscripcion);
  if (!id_actividad) throw AppError.notFound('La inscripción no existe');
  const actividad = await bloquearActividad(conn, id_actividad);
  if (!actividad) throw AppError.notFound('La actividad no existe');
  if (!puedeCapturar(usuario, actividad.id_responsable)) throw sinPermiso();
  const inscripcion = await bloquearInscripcion(conn, id_inscripcion);
  if (!inscripcion) throw AppError.notFound('La inscripción no existe');
  return { actividad, estado: inscripcion.estado, id_alumno: inscripcion.id_alumno };
};

const errorEstado = (estado: string) =>
  AppError.conflict(
    estado === 'Evaluada'
      ? 'Esta inscripción ya tiene evaluación oficial; el dictamen es definitivo'
      : 'El alumno se dio de baja de este taller',
  );

export const registrarAvance = (
  usuario: UsuarioDTO,
  id_inscripcion: number,
  datos: RegistrarAvanceRequest,
): Promise<AvanceDTO> =>
  enTransaccion(async (conn) => {
    const { actividad, estado } = await bloquear(conn, usuario, id_inscripcion);
    if (actividad.periodo_estado !== 'Activo') {
      throw AppError.conflict('El avance solo se captura durante el periodo activo', 'PERIODO_NO_ACTIVO');
    }
    if (estado !== 'Activa') throw errorEstado(estado);

    const avance = await bloquearAvance(conn, id_inscripcion);
    await guardarMetricas(conn, id_inscripcion, datos.porcentaje_asistencia, datos.evidencia_cumplida);
    return { ...avance, porcentaje_asistencia: datos.porcentaje_asistencia, evidencia_cumplida: datos.evidencia_cumplida };
  });

export const evaluarInscripcion = async (usuario: UsuarioDTO, id_inscripcion: number): Promise<EvaluacionDTO> => {
  if (!esStaff(usuario)) throw AppError.forbidden('Solo el personal autorizado realiza la evaluación oficial');
  const parametros = await leerParametrosCredito();

  return enTransaccion(async (conn) => {
    const { actividad, estado, id_alumno } = await bloquear(conn, usuario, id_inscripcion);
    if (actividad.periodo_estado === 'Programado') {
      throw AppError.conflict('El periodo de este taller aún no inicia', 'PERIODO_NO_ACTIVO');
    }
    if (estado !== 'Activa') throw errorEstado(estado);

    const avance = await bloquearAvance(conn, id_inscripcion);
    const acreditado = avance.porcentaje_asistencia >= parametros.asistencia_minima && avance.evidencia_cumplida;
    const estatus = acreditado ? 'Acreditado' : 'No acreditado';
    await registrarDictamen(conn, id_inscripcion, estatus);

    const creditos_acumulados = await contarAcreditados(conn, id_alumno);
    return {
      avance: { ...avance, estatus_credito: estatus, fecha_evaluacion: new Date().toISOString() },
      asistencia_minima: parametros.asistencia_minima,
      creditos_acumulados,
      creditos_requeridos: parametros.creditos_requeridos,
      liberado: creditos_acumulados >= parametros.creditos_requeridos,
    };
  });
};
