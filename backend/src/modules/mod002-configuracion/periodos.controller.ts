/**
 * MOD-002 · Configuración — Controladores HTTP de PERIODO (SCRUM-18).
 */
import type { NextFunction, Request, Response } from 'express';
import type {
  ActualizarPeriodoRequest,
  CambiarEstadoPeriodoRequest,
  CrearPeriodoRequest,
} from '../../schemas/api.contracts';
import { ok } from '../../types/http.types';
import { actualizarPeriodo, cambiarEstadoPeriodo, consultarPeriodos, crearPeriodo } from './periodos.service';

/** GET /api/v1/periodos → PeriodoDTO[] */
export const listar = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    res.status(200).json(ok(await consultarPeriodos()));
  } catch (err) {
    next(err);
  }
};

/** POST /api/v1/periodos → 201 PeriodoDTO ('Programado') */
export const crear = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    res.status(201).json(ok(await crearPeriodo(req.body as CrearPeriodoRequest)));
  } catch (err) {
    next(err);
  }
};

/** PATCH /api/v1/periodos/:id → PeriodoDTO */
export const actualizar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params as unknown as { id: number };
    res.status(200).json(ok(await actualizarPeriodo(id, req.body as ActualizarPeriodoRequest)));
  } catch (err) {
    next(err);
  }
};

/** PATCH /api/v1/periodos/:id/estado → PeriodoDTO */
export const cambiarEstado = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params as unknown as { id: number };
    const { estado } = req.body as CambiarEstadoPeriodoRequest;
    res.status(200).json(ok(await cambiarEstadoPeriodo(id, estado)));
  } catch (err) {
    next(err);
  }
};
