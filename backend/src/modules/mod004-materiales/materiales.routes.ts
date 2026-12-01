/**
 * MOD-004 · Materiales — Routers (SCRUM-33). Ver app.ts:
 *   materialesActividadRouter → /api/v1/actividades
 *     GET  /:id/materiales   lista       · staff, docente responsable o alumno inscrito
 *     POST /:id/materiales   sube (multipart, campo "archivo") · Administrador, Personal o docente responsable
 *   materialesRouter → /api/v1/materiales
 *     GET  /:id/descarga     descarga autenticada · mismas reglas que la lista
 *
 * Orden en POST: sesión → rol → id válido → permiso sobre ESTE taller → Multer.
 * Así un usuario sin permiso no llega a escribir nada en disco.
 */
import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { idParamsSchema, subirMaterialParamsSchema } from '../../schemas/api.contracts';
import { recibirArchivo } from './materiales.almacenamiento';
import { autorizarSubida, descargar, listar, subir } from './materiales.controller';

export const materialesActividadRouter = Router();

materialesActividadRouter.get('/:id/materiales', requireAuth, validate({ params: idParamsSchema }), listar);
materialesActividadRouter.post(
  '/:id/materiales',
  requireAuth,
  requireRole('Administrador', 'Personal', 'Docente'),
  validate({ params: subirMaterialParamsSchema }),
  autorizarSubida,
  recibirArchivo,
  subir,
);

export const materialesRouter = Router();

materialesRouter.get('/:id/descarga', requireAuth, validate({ params: idParamsSchema }), descargar);
