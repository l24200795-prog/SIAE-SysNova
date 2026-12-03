/**
 * MOD-002 · Configuración — Reglas de PERIODO (SCRUM-18 · RN-001).
 *
 *  - Un periodo nace 'Programado'.
 *  - Transiciones válidas:  Programado → Activo → Cerrado   (y Programado → Cerrado
 *    para descartar uno que nunca se abrió). 'Cerrado' es definitivo: conserva el
 *    historial de inscripciones y créditos (RN-007).
 *  - Solo puede haber UN periodo 'Activo' a la vez (RN-001). Se valida dentro de
 *    una transacción con SELECT ... FOR UPDATE.
 *  - Un periodo 'Cerrado' ya no se edita.
 */
import type {
  ActualizarPeriodoRequest,
  CrearPeriodoRequest,
  EstadoPeriodo,
  PeriodoDTO,
} from '../../schemas/api.contracts';
import { AppError } from '../../types/http.types';
import { enTransaccion } from '../../config/db';
import {
  actualizarEstadoPeriodo,
  actualizarPeriodo as actualizarPeriodoRepo,
  bloquearActivos,
  bloquearPeriodo,
  buscarPeriodo,
  insertarPeriodo,
  listarPeriodos,
} from './periodos.repository';

const TRANSICIONES: Record<EstadoPeriodo, readonly EstadoPeriodo[]> = {
  Programado: ['Activo', 'Cerrado'],
  Activo: ['Cerrado'],
  Cerrado: [],
};

const NO_ENCONTRADO = 'El periodo no existe';

const errorFechas = () =>
  AppError.badRequest('La fecha de fin debe ser posterior a la de inicio', {
    campos: [
      { ruta: 'body.fecha_hora_fin', mensaje: 'La fecha de fin debe ser posterior a la de inicio', codigo: 'custom' },
    ],
  });

export const consultarPeriodos = (): Promise<PeriodoDTO[]> => listarPeriodos();

export const crearPeriodo = async (datos: CrearPeriodoRequest): Promise<PeriodoDTO> => {
  const id = await insertarPeriodo(datos.nombre, datos.fecha_hora_inicio, datos.fecha_hora_fin);
  const creado = await buscarPeriodo(id);
  if (!creado) throw new Error('El periodo recién creado no se encontró');
  return creado;
};

export const actualizarPeriodo = (id_periodo: number, cambios: ActualizarPeriodoRequest): Promise<PeriodoDTO> =>
  enTransaccion(async (conn) => {
    const actual = await bloquearPeriodo(conn, id_periodo);
    if (!actual) throw AppError.notFound(NO_ENCONTRADO);
    if (actual.estado === 'Cerrado') throw AppError.conflict('Un periodo cerrado ya no se puede editar');

    const nuevo = {
      nombre: cambios.nombre ?? actual.nombre,
      fecha_hora_inicio: cambios.fecha_hora_inicio ?? new Date(actual.fecha_hora_inicio),
      fecha_hora_fin: cambios.fecha_hora_fin ?? new Date(actual.fecha_hora_fin),
    };
    // El contrato solo compara las fechas cuando llegan las dos; aquí se compara contra lo guardado.
    if (nuevo.fecha_hora_fin <= nuevo.fecha_hora_inicio) throw errorFechas();

    await actualizarPeriodoRepo(conn, id_periodo, nuevo);
    return {
      ...actual,
      nombre: nuevo.nombre,
      fecha_hora_inicio: nuevo.fecha_hora_inicio.toISOString(),
      fecha_hora_fin: nuevo.fecha_hora_fin.toISOString(),
    };
  });

export const cambiarEstadoPeriodo = (id_periodo: number, estado: EstadoPeriodo): Promise<PeriodoDTO> =>
  enTransaccion(async (conn) => {
    const actual = await bloquearPeriodo(conn, id_periodo);
    if (!actual) throw AppError.notFound(NO_ENCONTRADO);
    if (actual.estado === estado) return actual; // idempotente

    if (!TRANSICIONES[actual.estado].includes(estado)) {
      throw AppError.conflict(`No se puede pasar un periodo de '${actual.estado}' a '${estado}'`);
    }

    if (estado === 'Activo') {
      const activos = await bloquearActivos(conn, id_periodo);
      if (activos.length > 0) {
        throw AppError.conflict(
          `Ya hay un periodo activo (${activos[0]!.nombre}). Ciérralo antes de activar otro.`,
          'CONFLICT',
          { id_periodo_activo: activos[0]!.id_periodo },
        );
      }
    }

    await actualizarEstadoPeriodo(conn, id_periodo, estado);
    return { ...actual, estado };
  });
