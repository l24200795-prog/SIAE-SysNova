/**
 * MOD-002 · Configuración — Controladores HTTP de AULA (SCRUM-19).
 */
import type { NextFunction, Request, Response } from 'express';
import type { ActualizarAulaRequest, CrearAulaRequest } from '../../schemas/api.contracts';
import { ok } from '../../types/http.types';
import { actualizarAula, consultarAulas, crearAula } from './aulas.service';

/** GET /api/v1/aulas → AulaDTO[] */
export const listar = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    res.status(200).json(ok(await consultarAulas()));
  } catch (err) {
    next(err);
  }
};

/** POST /api/v1/aulas → 201 AulaDTO */
export const crear = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    res.status(201).json(ok(await crearAula(req.body as CrearAulaRequest)));
  } catch (err) {
    next(err);
  }
};

/** PATCH /api/v1/aulas/:id → AulaDTO */
export const actualizar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params as unknown as { id: number };
    res.status(200).json(ok(await actualizarAula(id, req.body as ActualizarAulaRequest)));
  } catch (err) {
    next(err);
  }
};
