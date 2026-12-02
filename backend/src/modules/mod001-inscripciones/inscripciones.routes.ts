/**
 * MOD-001 · Inscripciones — Router (montado en /api/v1/inscripciones).
 *   POST  /              inscribirse ({ id_actividad }) · Alumno (SCRUM-30)
 *   GET   /me            mis inscripciones del periodo actual · Alumno
 *   PATCH /:id/cancelar  baja voluntaria ({ confirmacion: true }) · Alumno, solo la suya
 */
import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import {
  cancelarInscripcionSchema,
  crearInscripcionSchema,
  idParamsSchema,
  misInscripcionesQuerySchema,
} from '../../schemas/api.contracts';
import { cancelar, inscribir, misInscripciones } from './inscripciones.controller';

export const inscripcionesRouter = Router();

inscripcionesRouter.use(requireAuth, requireRole('Alumno'));
inscripcionesRouter.post('/', validate({ body: crearInscripcionSchema }), inscribir);
inscripcionesRouter.get('/me', validate({ query: misInscripcionesQuerySchema }), misInscripciones);
inscripcionesRouter.patch(
  '/:id/cancelar',
  validate({ params: idParamsSchema, body: cancelarInscripcionSchema }),
  cancelar,
);
