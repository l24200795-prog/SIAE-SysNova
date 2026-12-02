/**
 * Expediente de un alumno (MOD-003 · SCRUM-27). Tipos espejo de
 * expedienteVentanillaDtoSchema en backend/src/schemas/api.contracts.ts.
 */
import type { EstadoActividad } from './actividades';
import { apiGet } from './client';
import type { EstadoInscripcion, EstatusCredito } from './inscripciones';

export interface HistorialItemDTO {
  id_inscripcion: number;
  periodo_nombre: string;
  periodo_estado: 'Programado' | 'Activo' | 'Cerrado';
  actividad_nombre: string;
  actividad_estado: EstadoActividad;
  estado_inscripcion: EstadoInscripcion;
  fecha_registro: string;
  estatus_credito: EstatusCredito;
  fecha_evaluacion: string | null;
}

export interface ExpedienteDTO {
  alumno: { id_usuario: number; matricula: string | null; nombre: string; correo: string; activo: boolean };
  /** Talleres con dictamen 'Acreditado'; lo cuenta el servidor. */
  creditos_acumulados: number;
  historial: HistorialItemDTO[];
}

/** GET /expedientes/:matricula (Administrador y Personal). 404 NOT_FOUND si no existe. */
export const buscarExpediente = (matricula: string): Promise<ExpedienteDTO> =>
  apiGet<ExpedienteDTO>(`/expedientes/${encodeURIComponent(matricula)}`);
