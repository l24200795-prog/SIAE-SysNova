/**
 * MOD-001 · Inscripciones — Gestión del grupo (SCRUM-28). Montado en /api/v1/actividades.
 *   GET   /:id/inscritos                        lista del grupo · staff, docente responsable o alumno promotor
 *   PATCH /:id/inscritos/:id_inscripcion/baja   da de baja a un alumno ({ confirmacion: true })
 *   PATCH /:id/cupo                             cambia el cupo ({ cupo_maximo })
 * Las dos PATCH: Administrador, Personal o docente responsable, con periodo 'Activo'.
 */
import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import {
  bajaInscritoParamsSchema,
  bajaInscritoSchema,
  cambiarCupoSchema,
  idParamsSchema,
} from '../../schemas/api.contracts';
import { baja, cupo, inscritos } from './grupo.controller';

export const grupoActividadRouter = Router();

grupoActividadRouter.get('/:id/inscritos', requireAuth, validate({ params: idParamsSchema }), inscritos);
grupoActividadRouter.patch(
  '/:id/inscritos/:id_inscripcion/baja',
  requireAuth,
  requireRole('Administrador', 'Personal', 'Docente'),
  validate({ params: bajaInscritoParamsSchema, body: bajaInscritoSchema }),
  baja,
);
grupoActividadRouter.patch(
  '/:id/cupo',
  requireAuth,
  requireRole('Administrador', 'Personal', 'Docente'),
  validate({ params: idParamsSchema, body: cambiarCupoSchema }),
  cupo,
);
