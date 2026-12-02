/**
 * MOD-001 · Inscripciones — Controladores de la gestión del grupo (SCRUM-28).
 * El usuario SIEMPRE sale de req.usuario (JWT); los permisos los decide grupo.service.
 */
import type { NextFunction, Request, Response } from 'express';
import { AppError, ok } from '../../types/http.types';
import { cambiarCupo, consultarInscritos, darDeBajaInscrito } from './grupo.service';

/** GET /api/v1/actividades/:id/inscritos → InscritoGrupoDTO[] */
export const inscritos = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.usuario) throw AppError.unauthenticated();
    const { id } = req.params as unknown as { id: number };
    res.status(200).json(ok(await consultarInscritos(req.usuario, id)));
  } catch (err) {
    next(err);
  }
};

/** PATCH /api/v1/actividades/:id/inscritos/:id_inscripcion/baja → { id_inscripcion, lugar_liberado, lugares_disponibles } */
export const baja = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.usuario) throw AppError.unauthenticated();
    const { id, id_inscripcion } = req.params as unknown as { id: number; id_inscripcion: number };
    res.status(200).json(ok(await darDeBajaInscrito(req.usuario, id, id_inscripcion)));
  } catch (err) {
    next(err);
  }
};

/** PATCH /api/v1/actividades/:id/cupo ({ cupo_maximo }) → { cupo_maximo, inscritos, lugares_disponibles, estado } */
export const cupo = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.usuario) throw AppError.unauthenticated();
    const { id } = req.params as unknown as { id: number };
    const { cupo_maximo } = req.body as { cupo_maximo: number };
    res.status(200).json(ok(await cambiarCupo(req.usuario, id, cupo_maximo)));
  } catch (err) {
    next(err);
  }
};
