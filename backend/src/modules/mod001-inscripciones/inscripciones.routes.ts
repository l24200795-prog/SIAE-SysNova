/**
 * MOD-001 · Inscripciones — Router (montado en /api/v1/inscripciones).
 *   GET   /me            mis inscripciones del periodo actual · Alumno
 *   PATCH /:id/cancelar  baja voluntaria ({ confirmacion: true }) · Alumno, solo la suya
 * POST / (inscribirse) llega en SCRUM-30.
 */
import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { cancelarInscripcionSchema, idParamsSchema, misInscripcionesQuerySchema } from '../../schemas/api.contracts';
import { cancelar, misInscripciones } from './inscripciones.controller';

export const inscripcionesRouter = Router();

inscripcionesRouter.use(requireAuth, requireRole('Alumno'));
inscripcionesRouter.get('/me', validate({ query: misInscripcionesQuerySchema }), misInscripciones);
inscripcionesRouter.patch(
  '/:id/cancelar',
  validate({ params: idParamsSchema, body: cancelarInscripcionSchema }),
  cancelar,
);
