/**
 * MOD-002 · Configuración — Router de actividades (montado en /api/v1/actividades).
 *   GET /      catálogo (SCR-002) · cualquier usuario con sesión
 *   GET /:id   detalle  (SCR-003) · cualquier usuario con sesión
 * Alta, edición y cambio de estado (STAFF) llegan en SCRUM-24.
 */
import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { catalogoActividadesQuerySchema, idParamsSchema } from '../../schemas/api.contracts';
import { detalle, listar } from './actividades.controller';

export const actividadesRouter = Router();

actividadesRouter.use(requireAuth);
actividadesRouter.get('/', validate({ query: catalogoActividadesQuerySchema }), listar);
actividadesRouter.get('/:id', validate({ params: idParamsSchema }), detalle);
