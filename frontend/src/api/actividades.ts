/**
 * Catálogo de actividades (MOD-002 · SCR-002). Tipos espejo de actividadDtoSchema
 * en backend/src/schemas/api.contracts.ts.
 */
import { apiGet } from './client';

export type EstadoActividad = 'Borrador' | 'Activa' | 'Llena' | 'Cerrada' | 'Inactiva';

export interface ActividadDTO {
  id_actividad: number;
  id_periodo: number;
  nombre: string;
  descripcion: string | null;
  dias: string;
  hora_inicio: string; // "HH:MM:SS"
  hora_fin: string;
  cupo_maximo: number;
  /** Informativo: el servidor vuelve a validar el cupo al inscribir. */
  lugares_disponibles: number;
  estado: EstadoActividad;
  aula: { id_aula: number; nombre: string; ubicacion: string | null };
  /** null = taller sin docente asignado. */
  responsable: { id_usuario: number; nombre: string } | null;
}

export interface FiltrosCatalogo {
  q?: string;
  estado?: EstadoActividad;
  id_periodo?: number;
}

/** GET /actividades → hasta 100 talleres (límite técnico del contrato). */
export const listarActividades = (filtros: FiltrosCatalogo = {}): Promise<ActividadDTO[]> => {
  const params = new URLSearchParams({ limit: '100' });
  if (filtros.q) params.set('q', filtros.q);
  if (filtros.estado) params.set('estado', filtros.estado);
  if (filtros.id_periodo) params.set('id_periodo', String(filtros.id_periodo));
  return apiGet<ActividadDTO[]>(`/actividades?${params.toString()}`);
};

/** GET /actividades/:id → detalle (SCR-003). */
export const obtenerActividad = (id_actividad: number): Promise<ActividadDTO> =>
  apiGet<ActividadDTO>(`/actividades/${id_actividad}`);
