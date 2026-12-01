/**
 * Solicitudes para ser responsable de un taller (SCRUM-33). Tipos espejo de
 * solicitudResponsableDtoSchema en backend/src/schemas/api.contracts.ts.
 *
 * El Docente solo puede pedir talleres sin docente; el Administrador aprueba o rechaza.
 */
import { apiGet, apiPatch, apiPost } from './client';

export type EstadoSolicitud = 'Pendiente' | 'Aprobada' | 'Rechazada';

export interface SolicitudResponsableDTO {
  id_solicitud: number;
  id_actividad: number;
  actividad_nombre: string;
  docente: { id_usuario: number; nombre: string; correo: string };
  estado: EstadoSolicitud;
  fecha_solicitud: string;
  fecha_resolucion: string | null;
}

const CONFIRMAR = { confirmacion: true };

/** Docente: POST /actividades/:id/solicitud-responsable */
export const solicitarTaller = (id_actividad: number): Promise<SolicitudResponsableDTO> =>
  apiPost<SolicitudResponsableDTO>(`/actividades/${id_actividad}/solicitud-responsable`, CONFIRMAR);

/** Docente: GET /solicitudes-responsable/me */
export const misSolicitudes = (): Promise<SolicitudResponsableDTO[]> =>
  apiGet<SolicitudResponsableDTO[]>('/solicitudes-responsable/me');

/** Administrador: GET /solicitudes-responsable?estado=Pendiente */
export const solicitudesPendientes = (): Promise<SolicitudResponsableDTO[]> =>
  apiGet<SolicitudResponsableDTO[]>('/solicitudes-responsable?estado=Pendiente');

/** Administrador: PATCH /solicitudes-responsable/:id/aprobar | rechazar */
export const resolverSolicitud = (id_solicitud: number, decision: 'aprobar' | 'rechazar'): Promise<SolicitudResponsableDTO> =>
  apiPatch<SolicitudResponsableDTO>(`/solicitudes-responsable/${id_solicitud}/${decision}`, CONFIRMAR);
