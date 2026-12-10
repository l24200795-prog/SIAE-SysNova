/**
 * MOD-002 · Configuración — Reglas del catálogo y de la gestión de actividades.
 *
 * Visibilidad por rol (API_ROUTES · SCRUM-24): el Alumno solo ve talleres
 * 'Activa' o 'Llena'; Borrador, Cerrada e Inactiva quedan ocultos aunque los
 * pida por query o por id. El personal (Administrador, Personal, Docente) ve todos.
 *
 * Gestión (SCR-006 · SCRUM-24), solo Administrador y Personal (requireRole):
 *   - Periodo existente y no 'Cerrado' (RN-001), aula existente y responsable
 *     Docente/Personal activo; si no → 400 con el campo señalado.
 *   - Edición y cambio de estado, en UNA transacción que primero bloquea la
 *     ACTIVIDAD con FOR UPDATE, igual que la inscripción (RIES-DIS-001): nadie
 *     puede inscribirse entre el conteo de inscritos y el cambio de cupo.
 *   - El cupo nunca baja de las inscripciones 'Activa' (Tabla 40) → 409.
 *   - Baja lógica (RN-007): solo cambia ACTIVIDAD.estado a 'Inactiva'. No toca
 *     INSCRIPCION, AVANCE_ACADEMICO ni MATERIAL.
 */
import type { PoolConnection } from 'mysql2/promise';
import { enTransaccion } from '../../config/db';
import type {
  ActividadDTO,
  ActualizarActividadRequest,
  CambiarEstadoActividadRequest,
  CatalogoActividadesQuery,
  CrearActividadRequest,
  EstadoActividad,
  OpcionesActividadDTO,
  Rol,
} from '../../schemas/api.contracts';
import { AppError } from '../../types/http.types';
import { actualizarCupo, contarActivas, marcarLlena } from '../mod001-inscripciones/inscripciones.repository';
import {
  actualizarDatos,
  actualizarEstado,
  bloquearTaller,
  buscarActividadPorId,
  estadoPeriodo,
  existeAula,
  insertarActividad,
  listarActividades,
  listarOpciones,
  responsableValido,
  tieneInscripciones,
} from './actividades.repository';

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

/* ---- Gestión de talleres (SCR-006 · SCRUM-24) ----------------------------- */

interface CampoInvalido {
  ruta: string;
  mensaje: string;
  codigo: string;
}

const campo = (nombre: string, mensaje: string): CampoInvalido => ({ ruta: `body.${nombre}`, mensaje, codigo: 'custom' });

export const consultarOpciones = (): Promise<OpcionesActividadDTO> => listarOpciones();

/** Valida solo las referencias enviadas (en una edición parcial pueden faltar). */
const validarReferencias = async (
  conn: PoolConnection,
  d: { id_periodo?: number; id_aula?: number; id_responsable?: number },
): Promise<void> => {
  const campos: CampoInvalido[] = [];
  if (d.id_periodo !== undefined) {
    const estado = await estadoPeriodo(conn, d.id_periodo);
    if (!estado) campos.push(campo('id_periodo', 'El periodo no existe'));
    else if (estado === 'Cerrado') campos.push(campo('id_periodo', 'El periodo está cerrado'));
  }
  if (d.id_aula !== undefined && !(await existeAula(conn, d.id_aula))) {
    campos.push(campo('id_aula', 'El aula no existe'));
  }
  if (d.id_responsable !== undefined && !(await responsableValido(conn, d.id_responsable))) {
    campos.push(campo('id_responsable', 'El responsable debe ser un docente, personal o alumno promotor con cuenta activa'));
  }
  if (campos.length > 0) throw AppError.badRequest('Revisa el periodo, el aula y el responsable', { campos });
};

/** Relee el taller ya confirmado (después del COMMIT). */
const releer = async (id_actividad: number): Promise<ActividadDTO> => {
  const actividad = await buscarActividadPorId(id_actividad);
  if (!actividad) throw AppError.notFound('La actividad no existe');
  return actividad;
};

export const crearTaller = async (datos: CrearActividadRequest): Promise<ActividadDTO> => {
  const id = await enTransaccion(async (conn) => {
    await validarReferencias(conn, datos);
    return insertarActividad(conn, datos);
  });
  return releer(id);
};

export const actualizarTaller = async (id_actividad: number, cambios: ActualizarActividadRequest): Promise<ActividadDTO> => {
  await enTransaccion(async (conn) => {
    const taller = await bloquearTaller(conn, id_actividad);
    if (!taller) throw AppError.notFound('La actividad no existe');
    if (taller.periodo_estado === 'Cerrado') {
      throw AppError.conflict('No se puede editar un taller de un periodo cerrado', 'PERIODO_NO_ACTIVO');
    }

    // Edición parcial: se compara la hora enviada con la ya guardada.
    if ((cambios.hora_fin ?? taller.hora_fin) <= (cambios.hora_inicio ?? taller.hora_inicio)) {
      const mensaje = 'La hora final debe ser posterior a la hora de inicio';
      throw AppError.badRequest(mensaje, { campos: [campo('hora_fin', mensaje)] });
    }
    await validarReferencias(conn, cambios);

    // Mover de periodo un taller con inscripciones alteraría el historial de los alumnos.
    if (
      cambios.id_periodo !== undefined &&
      cambios.id_periodo !== taller.id_periodo &&
      (await tieneInscripciones(conn, id_actividad))
    ) {
      const mensaje = 'No se puede cambiar el periodo: el taller ya tiene inscripciones registradas';
      throw AppError.conflict(mensaje, 'CONFLICT', { campos: [campo('id_periodo', mensaje)] });
    }

    await actualizarDatos(conn, id_actividad, cambios);

    if (cambios.cupo_maximo !== undefined) {
      const inscritos = await contarActivas(conn, id_actividad);
      if (cambios.cupo_maximo < inscritos) {
        throw AppError.conflict(
          `El cupo no puede ser menor que los ${inscritos} alumnos inscritos actualmente`,
          'CONFLICT',
          { campos: [campo('cupo_maximo', `Mínimo ${inscritos} (alumnos inscritos)`)] },
        );
      }
      await actualizarCupo(conn, id_actividad, cambios.cupo_maximo, inscritos); // recalcula Llena/Activa
    }
  });
  return releer(id_actividad);
};

export const cambiarEstadoTaller = async (
  id_actividad: number,
  estado: CambiarEstadoActividadRequest['estado'],
): Promise<ActividadDTO> => {
  await enTransaccion(async (conn) => {
    const taller = await bloquearTaller(conn, id_actividad);
    if (!taller) throw AppError.notFound('La actividad no existe');
    if (taller.estado === estado) throw AppError.conflict(`El taller ya está en estado ${estado}`);

    // Desactivar y cerrar siempre se permite; publicar o volver a borrador, no en un periodo cerrado (RN-001).
    if ((estado === 'Activa' || estado === 'Borrador') && taller.periodo_estado === 'Cerrado') {
      throw AppError.conflict('El periodo del taller está cerrado', 'PERIODO_NO_ACTIVO');
    }
    const inscritos = await contarActivas(conn, id_actividad);
    if (estado === 'Borrador' && inscritos > 0) {
      throw AppError.conflict(`No puede volver a Borrador: tiene ${inscritos} alumnos inscritos`);
    }

    await actualizarEstado(conn, id_actividad, estado);
    if (estado === 'Activa' && inscritos >= taller.cupo_maximo) await marcarLlena(conn, id_actividad);
  });
  return releer(id_actividad);
};
