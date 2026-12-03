/**
 * Periodos escolares (MOD-002 · SCRUM-18). Tipos espejo de periodoDtoSchema
 * en backend/src/schemas/api.contracts.ts.
 */
import { apiGet, apiPatch, apiPost } from './client';

export type EstadoPeriodo = 'Programado' | 'Activo' | 'Cerrado';

export interface PeriodoDTO {
  id_periodo: number;
  nombre: string;
  /** ISO-8601 en UTC. */
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
  estado: EstadoPeriodo;
}

/** Fechas en ISO-8601 (UTC). */
export interface DatosPeriodo {
  nombre: string;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
}

/** GET /periodos (cualquier sesión). */
export const listarPeriodos = (): Promise<PeriodoDTO[]> => apiGet<PeriodoDTO[]>('/periodos');

/** POST /periodos (Administrador). Nace 'Programado'. */
export const crearPeriodo = (datos: DatosPeriodo): Promise<PeriodoDTO> => apiPost<PeriodoDTO>('/periodos', datos);

/** PATCH /periodos/:id (Administrador). Solo los campos que cambiaron. */
export const actualizarPeriodo = (id: number, cambios: Partial<DatosPeriodo>): Promise<PeriodoDTO> =>
  apiPatch<PeriodoDTO>(`/periodos/${id}`, cambios);

/** PATCH /periodos/:id/estado (Administrador). Solo un periodo 'Activo' a la vez (RN-001). */
export const cambiarEstadoPeriodo = (id: number, estado: EstadoPeriodo): Promise<PeriodoDTO> =>
  apiPatch<PeriodoDTO>(`/periodos/${id}/estado`, { estado });
