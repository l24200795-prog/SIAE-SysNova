/**
 * MOD-002 · Configuración — Solicitudes de responsable de taller (SCRUM-33).
 *
 * 1. El Docente solicita un taller que NO tiene docente (id_responsable NULL).
 *    Si ya tiene docente → 409: nadie puede quitarle el taller a otro.
 * 2. Solo el Administrador aprueba o rechaza.
 *    Al aprobar (una transacción, con la ACTIVIDAD bloqueada FOR UPDATE):
 *      - el taller debe seguir sin docente (si otro ya lo obtuvo → 409),
 *      - se asigna id_responsable, la solicitud pasa a 'Aprobada' y las
 *        demás pendientes del mismo taller pasan a 'Rechazada'.
 * El docente y el administrador siempre salen del JWT.
 */
import { enTransaccion } from '../../config/db';
import type { EstadoSolicitud, SolicitudResponsableDTO } from '../../schemas/api.contracts';
import { AppError } from '../../types/http.types';
import {
  asignarResponsable,
  bloquearActividad,
  bloquearSolicitud,
  buscarSolicitud,
  docenteActivo,
  insertarSolicitud,
  leerActividadDeSolicitud,
  listarDelDocente,
  listarSolicitudes,
  rechazarOtrasPendientes,
  resolverSolicitud,
  tienePendiente,
} from './solicitudes.repository';

const YA_TIENE_DOCENTE = 'Este taller ya tiene docente responsable';

export const solicitarTaller = (id_docente: number, id_actividad: number): Promise<SolicitudResponsableDTO> =>
  enTransaccion(async (conn) => {
    const actividad = await bloquearActividad(conn, id_actividad);
    if (!actividad) throw AppError.notFound('La actividad no existe');
    if (actividad.estado === 'Inactiva') throw AppError.conflict('No puedes solicitar un taller dado de baja');
    if (actividad.id_responsable !== null) throw AppError.conflict(YA_TIENE_DOCENTE);
    if (await tienePendiente(conn, id_actividad, id_docente)) {
      throw AppError.conflict('Ya enviaste una solicitud para este taller; espera la respuesta del Administrador');
    }
    const id = await insertarSolicitud(conn, id_actividad, id_docente);
    const creada = await buscarSolicitud(conn, id);
    if (!creada) throw new Error('La solicitud recién creada no se encontró');
    return creada;
  });

export const consultarMisSolicitudes = (id_docente: number) => listarDelDocente(id_docente);

export const consultarSolicitudes = (estado?: EstadoSolicitud) => listarSolicitudes(estado);

const resolver = (id_admin: number, id_solicitud: number, decision: 'Aprobada' | 'Rechazada') =>
  enTransaccion(async (conn) => {
    const noExiste = () => AppError.notFound('La solicitud no existe');
    const id_actividad = await leerActividadDeSolicitud(conn, id_solicitud);
    if (!id_actividad) throw noExiste();

    // Mismo orden de bloqueo que solicitarTaller (ACTIVIDAD primero) para evitar deadlocks.
    const actividad = await bloquearActividad(conn, id_actividad);
    const solicitud = await bloquearSolicitud(conn, id_solicitud);
    if (!actividad || !solicitud) throw noExiste();
    if (solicitud.estado !== 'Pendiente') {
      throw AppError.conflict(`Esta solicitud ya fue ${solicitud.estado.toLowerCase()}`);
    }

    if (decision === 'Aprobada') {
      if (actividad.id_responsable !== null) throw AppError.conflict(`${YA_TIENE_DOCENTE}; rechaza esta solicitud`);
      if (!(await docenteActivo(conn, solicitud.id_docente))) {
        throw AppError.conflict('La cuenta del docente ya no está activa; rechaza esta solicitud');
      }
      await asignarResponsable(conn, id_actividad, solicitud.id_docente);
      await rechazarOtrasPendientes(conn, id_actividad, id_solicitud, id_admin);
    }
    await resolverSolicitud(conn, id_solicitud, decision, id_admin);

    const resultado = await buscarSolicitud(conn, id_solicitud);
    if (!resultado) throw noExiste();
    return resultado;
  });

export const aprobarSolicitud = (id_admin: number, id_solicitud: number) => resolver(id_admin, id_solicitud, 'Aprobada');
export const rechazarSolicitud = (id_admin: number, id_solicitud: number) => resolver(id_admin, id_solicitud, 'Rechazada');
