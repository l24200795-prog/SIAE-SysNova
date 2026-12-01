/**
 * MOD-002 · Configuración — Controladores HTTP del catálogo de actividades.
 * Responden con el sobre estándar { ok: true, data, meta? }.
 */
import type { NextFunction, Request, Response } from 'express';
import type { CatalogoActividadesQuery } from '../../schemas/api.contracts';
import { AppError, ok } from '../../types/http.types';
import { consultarActividad, consultarCatalogo } from './actividades.service';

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
