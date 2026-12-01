/**
 * MOD-002 · Configuración — Reglas del catálogo de actividades.
 *
 * Visibilidad por rol (API_ROUTES · SCRUM-24): el Alumno solo ve talleres
 * 'Activa' o 'Llena'; Borrador, Cerrada e Inactiva quedan ocultos aunque los
 * pida por query o por id. El personal (Administrador, Personal, Docente) ve todos.
 */
import type {
  ActividadDTO,
  CatalogoActividadesQuery,
  EstadoActividad,
  Rol,
} from '../../schemas/api.contracts';
import { AppError } from '../../types/http.types';
import { buscarActividadPorId, listarActividades } from './actividades.repository';

const VISIBLES_ALUMNO: EstadoActividad[] = ['Activa', 'Llena'];

const estadosPermitidos = (rol: Rol, solicitado?: EstadoActividad): EstadoActividad[] | null => {
  if (rol !== 'Alumno') return solicitado ? [solicitado] : [];
  if (!solicitado) return VISIBLES_ALUMNO;
  return VISIBLES_ALUMNO.includes(solicitado) ? [solicitado] : null; // null = nada visible
};

export const consultarCatalogo = async (
  rol: Rol,
  query: CatalogoActividadesQuery,
): Promise<{ actividades: ActividadDTO[]; total: number }> => {
  const estados = estadosPermitidos(rol, query.estado);
  if (estados === null) return { actividades: [], total: 0 };
  return listarActividades({
    page: query.page,
    limit: query.limit,
    id_periodo: query.id_periodo,
    q: query.q || undefined,
    estados,
  });
};

export const consultarActividad = async (rol: Rol, id_actividad: number): Promise<ActividadDTO> => {
  const actividad = await buscarActividadPorId(id_actividad);
  // 404 también cuando el Alumno no debe verla: no revelamos que existe.
  if (!actividad || (rol === 'Alumno' && !VISIBLES_ALUMNO.includes(actividad.estado))) {
    throw AppError.notFound('La actividad no existe o no está disponible');
  }
  return actividad;
};
