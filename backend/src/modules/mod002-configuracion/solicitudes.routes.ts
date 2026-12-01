/**
 * MOD-002 · Configuración — Solicitudes de responsable de taller (SCRUM-33). Ver app.ts:
 *   solicitudActividadRouter → /api/v1/actividades
 *     POST  /:id/solicitud-responsable   Docente: pide un taller sin docente
 *   solicitudesRouter → /api/v1/solicitudes-responsable
 *     GET   /me                          Docente: sus solicitudes
 *     GET   /?estado=Pendiente           Administrador
 *     PATCH /:id/aprobar | /:id/rechazar Administrador ({ confirmacion: true })
 */
import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { confirmarSolicitudSchema, idParamsSchema, listarSolicitudesQuerySchema } from '../../schemas/api.contracts';
import { aprobar, listar, mias, rechazar, solicitar } from './solicitudes.controller';

export const solicitudActividadRouter = Router();
solicitudActividadRouter.post(
  '/:id/solicitud-responsable',
  requireAuth,
  requireRole('Docente'),
  validate({ params: idParamsSchema, body: confirmarSolicitudSchema }),
  solicitar,
);

export const solicitudesRouter = Router();
solicitudesRouter.use(requireAuth);
solicitudesRouter.get('/me', requireRole('Docente'), mias);
solicitudesRouter.get('/', requireRole('Administrador'), validate({ query: listarSolicitudesQuerySchema }), listar);
solicitudesRouter.patch(
  '/:id/aprobar',
  requireRole('Administrador'),
  validate({ params: idParamsSchema, body: confirmarSolicitudSchema }),
  aprobar,
);
solicitudesRouter.patch(
  '/:id/rechazar',
  requireRole('Administrador'),
  validate({ params: idParamsSchema, body: confirmarSolicitudSchema }),
  rechazar,
);
