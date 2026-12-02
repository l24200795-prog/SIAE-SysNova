/**
 * MOD-003 · Evaluador — Router de expedientes (montado en /api/v1/expedientes).
 *   GET /:matricula   búsqueda en ventanilla · Administrador y Personal
 * La autoconsulta del alumno (GET /me) llega en SCRUM-32.
 */
import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { expedienteParamsSchema } from '../../schemas/api.contracts';
import { buscar } from './expedientes.controller';

export const expedientesRouter = Router();

expedientesRouter.get(
  '/:matricula',
  requireAuth,
  requireRole('Administrador', 'Personal'),
  validate({ params: expedienteParamsSchema }),
  buscar,
);
