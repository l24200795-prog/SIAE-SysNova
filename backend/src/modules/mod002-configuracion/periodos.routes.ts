/**
 * MOD-002 · Configuración — Router de periodos (montado en /api/v1/periodos · SCRUM-18).
 *   GET   /             lista de periodos           · cualquier sesión
 *   POST  /             crea periodo 'Programado'   · Administrador
 *   PATCH /:id          edita nombre y fechas       · Administrador
 *   PATCH /:id/estado   Programado → Activo → Cerrado (un solo Activo, RN-001) · Administrador
 */
import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import {
  actualizarPeriodoSchema,
  cambiarEstadoPeriodoSchema,
  crearPeriodoSchema,
  idParamsSchema,
} from '../../schemas/api.contracts';
import { actualizar, cambiarEstado, crear, listar } from './periodos.controller';

export const periodosRouter = Router();

periodosRouter.use(requireAuth);
periodosRouter.get('/', listar);

const soloAdmin = requireRole('Administrador');
periodosRouter.post('/', soloAdmin, validate({ body: crearPeriodoSchema }), crear);
periodosRouter.patch('/:id', soloAdmin, validate({ params: idParamsSchema, body: actualizarPeriodoSchema }), actualizar);
periodosRouter.patch(
  '/:id/estado',
  soloAdmin,
  validate({ params: idParamsSchema, body: cambiarEstadoPeriodoSchema }),
  cambiarEstado,
);
