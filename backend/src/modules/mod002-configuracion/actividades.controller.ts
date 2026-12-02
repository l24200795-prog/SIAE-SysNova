/**
 * MOD-002 · Configuración — Controladores HTTP de actividades (catálogo y gestión).
 * Responden con el sobre estándar { ok: true, data, meta? }.
 */
import type { NextFunction, Request, Response } from 'express';
import type {
  ActualizarActividadRequest,
  CambiarEstadoActividadRequest,
  CatalogoActividadesQuery,
  CrearActividadRequest,
} from '../../schemas/api.contracts';
import { AppError, ok } from '../../types/http.types';
import {
  actualizarTaller,
  cambiarEstadoTaller,
  consultarActividad,
  consultarCatalogo,
  consultarOpciones,
  crearTaller,
} from './actividades.service';

/** GET /api/v1/actividades → catálogo paginado (SCR-002). */
export const listar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.usuario) throw AppError.unauthenticated();
    const query = req.query as unknown as CatalogoActividadesQuery;
    const { actividades, total } = await consultarCatalogo(req.usuario.rol, query);
    res.status(200).json(ok(actividades, { page: query.page, limit: query.limit, total }));
  } catch (err) {
    next(err);
  }
};

/** GET /api/v1/actividades/:id → detalle (SCR-003). */
export const detalle = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.usuario) throw AppError.unauthenticated();
    const { id } = req.params as unknown as { id: number };
    res.status(200).json(ok(await consultarActividad(req.usuario.rol, id)));
  } catch (err) {
    next(err);
  }
};

/** GET /api/v1/actividades/opciones → listas del formulario SCR-006 (STAFF). */
export const opciones = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    res.status(200).json(ok(await consultarOpciones()));
  } catch (err) {
    next(err);
  }
};

/** POST /api/v1/actividades → 201 ActividadDTO (STAFF). */
export const crear = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    res.status(201).json(ok(await crearTaller(req.body as CrearActividadRequest)));
  } catch (err) {
    next(err);
  }
};

/** PATCH /api/v1/actividades/:id → ActividadDTO (STAFF). */
export const actualizar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params as unknown as { id: number };
    res.status(200).json(ok(await actualizarTaller(id, req.body as ActualizarActividadRequest)));
  } catch (err) {
    next(err);
  }
};

/** PATCH /api/v1/actividades/:id/estado → ActividadDTO (STAFF). 'Inactiva' = baja lógica. */
export const cambiarEstado = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params as unknown as { id: number };
    const { estado } = req.body as CambiarEstadoActividadRequest;
    res.status(200).json(ok(await cambiarEstadoTaller(id, estado)));
  } catch (err) {
    next(err);
  }
};
