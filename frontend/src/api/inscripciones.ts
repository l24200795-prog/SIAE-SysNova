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

/* ---- Gestión del grupo (personal y docente responsable · SCRUM-28) ------- */

/** Espejo de inscritoGrupoDtoSchema. */
export interface InscritoGrupoDTO {
  id_inscripcion: number;
  matricula: string;
  nombre: string;
  correo: string;
  estado: EstadoInscripcion;
  fecha_registro: string;
  fecha_cancelacion: string | null;
}

/** GET /actividades/:id/inscritos → alumnos del taller (activos primero). */
export const listarInscritos = (id_actividad: number): Promise<InscritoGrupoDTO[]> =>
  apiGet<InscritoGrupoDTO[]>(`/actividades/${id_actividad}/inscritos`);

/** Lo que recibe el alumno promotor (RN-008 · CA-009-1): solo matrícula y nombre de los inscritos activos. */
export type InscritoLecturaDTO = Pick<InscritoGrupoDTO, 'id_inscripcion' | 'matricula' | 'nombre'>;

/** GET /actividades/:id/inscritos como alumno promotor → lista del grupo en modo lectura. */
export const listarGrupoLectura = (id_actividad: number): Promise<InscritoLecturaDTO[]> =>
  apiGet<InscritoLecturaDTO[]>(`/actividades/${id_actividad}/inscritos`);

/** PATCH /actividades/:id/inscritos/:id_inscripcion/baja. Solo después de confirmar en pantalla. */
export const darDeBajaInscrito = (
  id_actividad: number,
  id_inscripcion: number,
): Promise<{ id_inscripcion: number; lugar_liberado: boolean; lugares_disponibles: number }> =>
  apiPatch(`/actividades/${id_actividad}/inscritos/${id_inscripcion}/baja`, { confirmacion: true });
