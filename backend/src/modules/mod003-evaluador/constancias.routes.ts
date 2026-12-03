/**
 * MOD-003 · Evaluador — Routers de constancias (SCRUM-37, 38).
 *
 *   constanciasRouter → /api/v1/evaluador/constancias
 *     POST /:id_alumno   emite (o devuelve la ya emitida) · Administrador y Personal
 *     GET  /:folio/pdf   PDF · staff o el alumno dueño (anti-IDOR en el servicio)
 *
 *   verificacionRouter → /api/v1/public/constancias  (público, sin sesión)
 *     GET  /verificar/:folio?h=...   datos mínimos de la constancia o 404
 */
import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import {
  constanciaPdfParamsSchema,
  generarConstanciaBodySchema,
  generarConstanciaParamsSchema,
  verificarConstanciaParamsSchema,
  verificarConstanciaQuerySchema,
} from '../../schemas/api.contracts';
import { descargarPdf, emitir, verificar } from './constancias.controller';

export const constanciasRouter = Router();

constanciasRouter.use(requireAuth);
constanciasRouter.post(
  '/:id_alumno',
  requireRole('Administrador', 'Personal'),
  validate({ params: generarConstanciaParamsSchema, body: generarConstanciaBodySchema }),
  emitir,
);
constanciasRouter.get('/:folio/pdf', validate({ params: constanciaPdfParamsSchema }), descargarPdf);

export const verificacionRouter = Router();

verificacionRouter.get(
  '/verificar/:folio',
  validate({ params: verificarConstanciaParamsSchema, query: verificarConstanciaQuerySchema }),
  verificar,
);
