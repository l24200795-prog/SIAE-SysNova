/**
 * MOD-003 · Evaluador — Controlador HTTP de expedientes (SCRUM-27).
 */
import type { NextFunction, Request, Response } from 'express';
import { ok } from '../../types/http.types';
import { consultarExpediente } from './expedientes.service';

/** GET /api/v1/expedientes/:matricula → ExpedienteVentanillaDTO · 404 si no existe (STAFF). */
export const buscar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { matricula } = req.params as { matricula: string };
    res.status(200).json(ok(await consultarExpediente(matricula)));
  } catch (err) {
    next(err);
  }
};
