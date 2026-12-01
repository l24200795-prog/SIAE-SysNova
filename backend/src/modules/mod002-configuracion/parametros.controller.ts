/**
 * MOD-002 · Configuración — Controladores HTTP de PARAMETRO_SISTEMA (SCRUM-25).
 * Responden con el sobre estándar { ok: true, data }.
 */
import type { NextFunction, Request, Response } from 'express';
import type { ActualizarParametroRequest } from '../../schemas/api.contracts';
import { ok } from '../../types/http.types';
import { actualizarParametro, consultarParametros, consultarParametrosPublicos } from './parametros.service';

/** GET /api/v1/parametros/publicos → { asistencia_minima, tamano_maximo_mb } (sin sesión). */
export const publicos = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    res.status(200).json(ok(await consultarParametrosPublicos()));
  } catch (err) {
    next(err);
  }
};

/** GET /api/v1/parametros → ParametroDTO[] (Administrador). */
export const listar = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    res.status(200).json(ok(await consultarParametros()));
  } catch (err) {
    next(err);
  }
};

/** PATCH /api/v1/parametros/:clave → ParametroDTO actualizado (Administrador). */
export const actualizar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { clave } = req.params as { clave: string };
    const { valor } = req.body as ActualizarParametroRequest;
    res.status(200).json(ok(await actualizarParametro(clave, valor)));
  } catch (err) {
    next(err);
  }
};
