/**
 * MOD-002 · Configuración — Router de actividades (montado en /api/v1/actividades).
 *   GET   /             catálogo (SCR-002) · cualquier usuario con sesión
 *   GET   /:id          detalle  (SCR-003) · cualquier usuario con sesión
 * Gestión de talleres (SCR-006 · SCRUM-24) · solo Administrador y Personal:
 *   GET   /opciones     periodos, aulas y responsables para el formulario
 *   POST  /             alta (Borrador o Activa)
 *   PATCH /:id          edición (el cupo nunca menor que los inscritos activos)
 *   PATCH /:id/estado   cambio de estado; 'Inactiva' = baja lógica (RN-007)
 */
import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import {
  actualizarActividadSchema,
  cambiarEstadoActividadSchema,
  catalogoActividadesQuerySchema,
  crearActividadSchema,
  idParamsSchema,
} from '../../schemas/api.contracts';
import { actualizar, cambiarEstado, crear, detalle, listar, opciones } from './actividades.controller';

export const actividadesRouter = Router();

const soloStaff = requireRole('Administrador', 'Personal');

actividadesRouter.use(requireAuth);
actividadesRouter.get('/', validate({ query: catalogoActividadesQuerySchema }), listar);
actividadesRouter.get('/opciones', soloStaff, opciones); // antes de /:id
actividadesRouter.get('/:id', validate({ params: idParamsSchema }), detalle);

actividadesRouter.post('/', soloStaff, validate({ body: crearActividadSchema }), crear);
actividadesRouter.patch('/:id', soloStaff, validate({ params: idParamsSchema, body: actualizarActividadSchema }), actualizar);
actividadesRouter.patch(
  '/:id/estado',
  soloStaff,
  validate({ params: idParamsSchema, body: cambiarEstadoActividadSchema }),
  cambiarEstado,
);