/**
 * MOD-001 · Inscripciones — Controladores HTTP (SCRUM-31).
 * El id del alumno SIEMPRE sale de req.usuario (JWT), nunca del body/params.
 */
import type { NextFunction, Request, Response } from 'express';
import type { EstadoInscripcion } from '../../schemas/api.contracts';
import { AppError, ok } from '../../types/http.types';
import { cancelarInscripcion, consultarMisInscripciones } from './inscripciones.service';

/** GET /api/v1/inscripciones/me → MiInscripcionDTO[] del periodo actual (o ?id_periodo). */
export const misInscripciones = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.usuario) throw AppError.unauthenticated();
    const query = req.query as unknown as { id_periodo?: number; estado?: EstadoInscripcion };
    res.status(200).json(ok(await consultarMisInscripciones(req.usuario.id_usuario, query)));
  } catch (err) {
    next(err);
  }
};

/** PATCH /api/v1/inscripciones/:id/cancelar → { inscripcion, lugar_liberado }. */
export const cancelar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.usuario) throw AppError.unauthenticated();
    const { id } = req.params as unknown as { id: number };
    res.status(200).json(ok(await cancelarInscripcion(req.usuario.id_usuario, id)));
  } catch (err) {
    next(err);
  }
};
