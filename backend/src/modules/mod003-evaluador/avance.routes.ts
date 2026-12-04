/**
 * MOD-003 · Evaluador — Routers de avance y evaluación (SCRUM-34, 35).
 *
 *   avanceInscripcionRouter → /api/v1/inscripciones  (montar ANTES de inscripcionesRouter,
 *                                                     que exige rol Alumno a todo lo que recibe)
 *     PUT  /:id/avance    captura asistencia/evidencia · Administrador, Personal, Docente responsable
 *     POST /:id/evaluar   evaluación oficial (motor)   · Administrador y Personal
 *
 *   avanceActividadRouter → /api/v1/actividades
 *     GET  /:id/avance    alumnos del taller con su avance · Administrador, Personal, Docente responsable
 *
 *   pendientesRouter → /api/v1/evaluador/pendientes
 *     GET  /              bandeja de evaluación oficial (todos los talleres) · Administrador y Personal
 */
import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import {
  avanceParamsSchema,
  evaluarInscripcionSchema,
  idParamsSchema,
  registrarAvanceSchema,
} from '../../schemas/api.contracts';
import { capturar, evaluar, grupo, pendientes } from './avance.controller';

export const avanceInscripcionRouter = Router();

avanceInscripcionRouter.put(
  '/:id/avance',
  requireAuth,
  requireRole('Administrador', 'Personal', 'Docente'),
  validate({ params: avanceParamsSchema, body: registrarAvanceSchema }),
  capturar,
);
avanceInscripcionRouter.post(
  '/:id/evaluar',
  requireAuth,
  requireRole('Administrador', 'Personal'),
  validate({ params: idParamsSchema, body: evaluarInscripcionSchema }),
  evaluar,
);

export const avanceActividadRouter = Router();

avanceActividadRouter.get(
  '/:id/avance',
  requireAuth,
  requireRole('Administrador', 'Personal', 'Docente'),
  validate({ params: idParamsSchema }),
  grupo,
);

export const pendientesRouter = Router();

pendientesRouter.get('/', requireAuth, requireRole('Administrador', 'Personal'), pendientes);
