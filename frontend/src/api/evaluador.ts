/**
 * Evaluador de créditos (MOD-003 · SCRUM-34, 35, 37, 38). Tipos espejo de
 * avanceDtoSchema, avanceGrupoItemDtoSchema, evaluacionDtoSchema,
 * constanciaDtoSchema y verificacionConstanciaDtoSchema en backend/src/schemas/api.contracts.ts.
 */
import { apiDescargar, apiGet, apiPost, apiPut } from './client';
import type { EstadoInscripcion, EstatusCredito } from './inscripciones';

export interface AvanceDTO {
  id_inscripcion: number;
  porcentaje_asistencia: number;
  evidencia_cumplida: boolean;
  estatus_credito: EstatusCredito;
  fecha_evaluacion: string | null;
}

export interface AvanceGrupoItemDTO extends AvanceDTO {
  matricula: string;
  nombre: string;
  estado: EstadoInscripcion;
}

/** Bandeja de evaluación (espejo de pendienteEvaluacionDtoSchema). */
export interface PendienteEvaluacionDTO extends AvanceGrupoItemDTO {
  id_actividad: number;
  actividad: string;
  periodo: string;
  periodo_estado: 'Programado' | 'Activo' | 'Cerrado';
}

export interface EvaluacionDTO {
  avance: AvanceDTO;
  asistencia_minima: number;
  creditos_acumulados: number;
  creditos_requeridos: number;
  liberado: boolean;
}

export interface ConstanciaDTO {
  folio: string;
  fecha_emision: string;
  alumno: { id_usuario: number; matricula: string; nombre: string };
  creditos_acumulados: number;
  url_verificacion: string;
  url_pdf: string;
}

export interface VerificacionConstanciaDTO {
  valida: true;
  folio: string;
  fecha_emision: string;
  alumno_nombre: string;
  matricula: string;
  creditos_acumulados: number;
  institucion: string;
}

/** GET /actividades/:id/avance (staff o docente responsable). */
export const listarAvanceGrupo = (id_actividad: number): Promise<AvanceGrupoItemDTO[]> =>
  apiGet<AvanceGrupoItemDTO[]>(`/actividades/${id_actividad}/avance`);

/** GET /evaluador/pendientes (Administrador y Personal): inscripciones por evaluar de todos los talleres. */
export const listarPendientesEvaluacion = (): Promise<PendienteEvaluacionDTO[]> =>
  apiGet<PendienteEvaluacionDTO[]>('/evaluador/pendientes');

/** PUT /inscripciones/:id/avance. Solo métricas; el dictamen lo da la evaluación oficial. */
export const registrarAvance = (
  id_inscripcion: number,
  datos: { porcentaje_asistencia: number; evidencia_cumplida: boolean },
): Promise<AvanceDTO> => apiPut<AvanceDTO>(`/inscripciones/${id_inscripcion}/avance`, datos);

/** POST /inscripciones/:id/evaluar (Administrador y Personal). Solo después de confirmar en pantalla. */
export const evaluarInscripcion = (id_inscripcion: number): Promise<EvaluacionDTO> =>
  apiPost<EvaluacionDTO>(`/inscripciones/${id_inscripcion}/evaluar`, { confirmacion: true });

/** POST /evaluador/constancias/:id_alumno (Administrador y Personal). Si ya existe, devuelve la misma. */
export const emitirConstancia = (id_alumno: number): Promise<ConstanciaDTO> =>
  apiPost<ConstanciaDTO>(`/evaluador/constancias/${id_alumno}`);

/** GET /evaluador/constancias/:folio/pdf (staff o el alumno dueño). */
export const descargarConstancia = (folio: string): Promise<void> =>
  apiDescargar(`/evaluador/constancias/${encodeURIComponent(folio)}/pdf`, `constancia-${folio}.pdf`);

/** GET /public/constancias/verificar/:folio?h=... (sin sesión). 404 si no es válida. */
export const verificarConstancia = (folio: string, h: string): Promise<VerificacionConstanciaDTO> =>
  apiGet<VerificacionConstanciaDTO>(
    `/public/constancias/verificar/${encodeURIComponent(folio)}?h=${encodeURIComponent(h)}`,
  );
