/**
 * Catálogo de aulas (MOD-002 · SCRUM-19). Tipos espejo de aulaDtoSchema
 * en backend/src/schemas/api.contracts.ts.
 */
import { apiGet, apiPatch, apiPost } from './client';

export interface AulaDTO {
  id_aula: number;
  nombre: string;
  ubicacion: string | null;
  capacidad: number;
}

export type DatosAula = Omit<AulaDTO, 'id_aula'>;

/** GET /aulas (Administrador y Personal). */
export const listarAulas = (): Promise<AulaDTO[]> => apiGet<AulaDTO[]>('/aulas');

/** POST /aulas (Administrador y Personal). 409 si el nombre ya existe. */
export const crearAula = (datos: DatosAula): Promise<AulaDTO> => apiPost<AulaDTO>('/aulas', datos);

/** PATCH /aulas/:id (Administrador y Personal). */
export const actualizarAula = (id: number, cambios: Partial<DatosAula>): Promise<AulaDTO> =>
  apiPatch<AulaDTO>(`/aulas/${id}`, cambios);
