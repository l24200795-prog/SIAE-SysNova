/**
 * MOD-002 · Configuración — Router de parámetros (montado en /api/v1/parametros).
 *   GET   /publicos  asistencia mínima y tamaño máximo de archivo · público
 *   GET   /          lista PARAMETRO_SISTEMA                       · Administrador
 *   PATCH /:clave    actualiza un parámetro                        · Administrador
 */
import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { actualizarParametroSchema, parametroParamsSchema } from '../../schemas/api.contracts';
import { actualizar, listar, publicos } from './parametros.controller';

export const parametrosRouter = Router();

// Público: debe declararse ANTES del requireAuth de abajo.
parametrosRouter.get('/publicos', publicos);

// El rol se verifica en el SERVIDOR (RBAC): otro rol → 403.
parametrosRouter.use(requireAuth, requireRole('Administrador'));
parametrosRouter.get('/', listar);
parametrosRouter.patch('/:clave', validate({ params: parametroParamsSchema, body: actualizarParametroSchema }), actualizar);
