/**
 * MOD-003 · Evaluador — Router de expedientes (montado en /api/v1/expedientes).
 *   GET /:matricula   búsqueda en ventanilla · Administrador y Personal
 *   GET /me           autoconsulta del alumno (SCRUM-32) · Alumno; la matrícula sale del JWT
 */
import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { expedienteParamsSchema } from '../../schemas/api.contracts';
import { buscar, mio } from './expedientes.controller';

export const expedientesRouter = Router();

// Antes que /:matricula.
expedientesRouter.get('/me', requireAuth, requireRole('Alumno'), mio);

expedientesRouter.get(
  '/:matricula',
  requireAuth,
  requireRole('Administrador', 'Personal'),
  validate({ params: expedienteParamsSchema }),
  buscar,
);
