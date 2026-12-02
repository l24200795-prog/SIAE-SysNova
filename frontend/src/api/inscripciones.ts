/**
 * Mis inscripciones y baja voluntaria (MOD-001 · SCRUM-31 · SCR-005). Tipos espejo
 * de miInscripcionDtoSchema e inscripcionDtoSchema en backend/src/schemas/api.contracts.ts.
 */
import { apiGet, apiPatch, apiPost } from './client';

export type EstadoInscripcion = 'Activa' | 'Cancelada' | 'Evaluada';
export type EstatusCredito = 'Pendiente' | 'Acreditado' | 'No acreditado';

export interface InscripcionDTO {
  id_inscripcion: number;
  id_actividad: number;
  actividad_nombre: string;
  periodo_nombre: string;
  fecha_registro: string;
  estado: EstadoInscripcion;
  fecha_cancelacion: string | null;
}

export interface MiInscripcionDTO extends InscripcionDTO {
  periodo_estado: 'Programado' | 'Activo' | 'Cerrado';
  aula_nombre: string;
  dias: string;
  hora_inicio: string; // "HH:MM:SS"
  hora_fin: string;
  porcentaje_asistencia: number;
  estatus_credito: EstatusCredito;
}

/** GET /inscripciones/me → inscripciones del alumno en el periodo actual. */
export const listarMisInscripciones = (): Promise<MiInscripcionDTO[]> =>
  apiGet<MiInscripcionDTO[]>('/inscripciones/me');

/**
 * POST /inscripciones (SCRUM-30). El servidor valida periodo, cupo y duplicados
 * dentro de una transacción; errores: 409 CUPO_AGOTADO · PERIODO_NO_ACTIVO · CONFLICT.
 */
export const inscribirse = (
  id_actividad: number,
): Promise<{ inscripcion: InscripcionDTO; lugares_disponibles: number; actividad_llena: boolean }> =>
  apiPost('/inscripciones', { id_actividad });

/** PATCH /inscripciones/:id/cancelar. Solo se llama después de que el alumno confirma en el modal. */
export const cancelarInscripcion = (
  id_inscripcion: number,
): Promise<{ inscripcion: InscripcionDTO; lugar_liberado: boolean }> =>
  apiPatch(`/inscripciones/${id_inscripcion}/cancelar`, { confirmacion: true });
