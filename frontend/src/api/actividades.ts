/**
 * Catálogo de actividades (MOD-002 · SCR-002). Tipos espejo de actividadDtoSchema
 * en backend/src/schemas/api.contracts.ts.
 */
import type { Rol } from './auth';
import { apiGet, apiPatch, apiPost } from './client';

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

/**
 * PATCH /actividades/:id/cupo (Administrador, Personal o docente responsable).
 * El servidor rechaza un cupo menor que los inscritos activos (409).
 */
export const cambiarCupo = (
  id_actividad: number,
  cupo_maximo: number,
): Promise<{ cupo_maximo: number; inscritos: number; lugares_disponibles: number; estado: EstadoActividad }> =>
  apiPatch(`/actividades/${id_actividad}/cupo`, { cupo_maximo });

/* ---- Gestión de talleres (SCR-006 · SCRUM-24): solo Administrador y Personal ---- */

export interface OpcionesActividadDTO {
  periodos: { id_periodo: number; nombre: string; estado: 'Programado' | 'Activo' | 'Cerrado' }[];
  aulas: { id_aula: number; nombre: string; ubicacion: string | null; capacidad: number }[];
  responsables: { id_usuario: number; nombre: string; rol: Rol }[];
}

export interface CrearActividadRequest {
  id_periodo: number;
  id_aula: number;
  id_responsable: number;
  nombre: string;
  descripcion: string | null;
  dias: string; // "Lunes, Miércoles"
  hora_inicio: string; // "HH:MM"
  hora_fin: string;
  cupo_maximo: number;
  estado: 'Borrador' | 'Activa';
}

/** Solo los campos que cambiaron; el estado va por cambiarEstadoActividad. */
export type ActualizarActividadRequest = Partial<Omit<CrearActividadRequest, 'estado'>>;

/** GET /actividades/opciones → listas para el formulario. */
export const obtenerOpcionesActividad = (): Promise<OpcionesActividadDTO> =>
  apiGet<OpcionesActividadDTO>('/actividades/opciones');

/** POST /actividades → 201 con el taller creado. */
export const crearActividad = (datos: CrearActividadRequest): Promise<ActividadDTO> =>
  apiPost<ActividadDTO>('/actividades', datos);

/** PATCH /actividades/:id. El servidor rechaza un cupo menor que los inscritos activos (409). */
export const actualizarActividad = (id_actividad: number, cambios: ActualizarActividadRequest): Promise<ActividadDTO> =>
  apiPatch<ActividadDTO>(`/actividades/${id_actividad}`, cambios);

/** PATCH /actividades/:id/estado · 'Inactiva' = baja lógica (RN-007). */
export const cambiarEstadoActividad = (
  id_actividad: number,
  estado: Exclude<EstadoActividad, 'Llena'>,
): Promise<ActividadDTO> => apiPatch<ActividadDTO>(`/actividades/${id_actividad}/estado`, { estado });
