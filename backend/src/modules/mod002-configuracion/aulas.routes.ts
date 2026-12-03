/**
 * MOD-002 · Configuración — Router de aulas (montado en /api/v1/aulas · SCRUM-19).
 *   GET   /      catálogo de aulas · Administrador y Personal
 *   POST  /      alta de aula      · Administrador y Personal
 *   PATCH /:id   edita aula        · Administrador y Personal
 */
import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { actualizarAulaSchema, crearAulaSchema, idParamsSchema } from '../../schemas/api.contracts';
import { actualizar, crear, listar } from './aulas.controller';

export const aulasRouter = Router();

aulasRouter.use(requireAuth, requireRole('Administrador', 'Personal'));
aulasRouter.get('/', listar);
aulasRouter.post('/', validate({ body: crearAulaSchema }), crear);
aulasRouter.patch('/:id', validate({ params: idParamsSchema, body: actualizarAulaSchema }), actualizar);
