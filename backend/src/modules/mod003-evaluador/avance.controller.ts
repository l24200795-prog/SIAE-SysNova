/**
 * MOD-003 · Evaluador — Controladores HTTP de avance y evaluación (SCRUM-34, 35).
 * El usuario sale SIEMPRE de req.usuario (JWT), nunca del body.
 */
import type { NextFunction, Request, Response } from 'express';
import type { RegistrarAvanceRequest } from '../../schemas/api.contracts';
import { AppError, ok } from '../../types/http.types';
import {
  consultarAvanceGrupo,
  consultarPendientesEvaluacion,
  evaluarInscripcion,
  registrarAvance,
} from './avance.service';

const usuarioDe = (req: Request) => {
  if (!req.usuario) throw AppError.unauthenticated();
  return req.usuario;
};

/** GET /api/v1/actividades/:id/avance → AvanceGrupoItemDTO[] */
export const grupo = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params as unknown as { id: number };
    res.status(200).json(ok(await consultarAvanceGrupo(usuarioDe(req), id)));
  } catch (err) {
    next(err);
  }
};

/** PUT /api/v1/inscripciones/:id/avance → AvanceDTO */
export const capturar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params as unknown as { id: number };
    res.status(200).json(ok(await registrarAvance(usuarioDe(req), id, req.body as RegistrarAvanceRequest)));
  } catch (err) {
    next(err);
  }
};

/** POST /api/v1/inscripciones/:id/evaluar → EvaluacionDTO */
export const evaluar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params as unknown as { id: number };
    res.status(200).json(ok(await evaluarInscripcion(usuarioDe(req), id)));
  } catch (err) {
    next(err);
  }
};

/** GET /api/v1/evaluador/pendientes → PendienteEvaluacionDTO[] */
export const pendientes = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    res.status(200).json(ok(await consultarPendientesEvaluacion(usuarioDe(req))));
  } catch (err) {
    next(err);
  }
};
