/**
 * MOD-005 · Identidad — Routers Express (ver app.ts):
 *   identidadRouter → /api/v1/auth      (registro, login, logout, me, recuperación)
 *   usuariosRouter  → /api/v1/usuarios  (solo Administrador)
 */
import { Router } from 'express';
import { env } from '../../config/env';
import { requireAuth, requireRole } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import {
  actualizarUsuarioSchema,
  buildRegistroSchema,
  cambiarEstadoUsuarioSchema,
  crearUsuarioSchema,
  loginSchema,
  idParamsSchema,
  listarUsuariosQuerySchema,
} from '../../schemas/api.contracts';
import { cambiarEstado, crear, editar, eliminar, listar, login, logout, me, registrar } from './identidad.controller';
import { recuperacionRouter } from './recuperacion.routes';

export const identidadRouter = Router();

// Público: autorregistro de Alumno (SCRUM-11 / HU-008D).
identidadRouter.post(
  '/registro',
  validate({ body: buildRegistroSchema(env.CORREO_DOMINIO_INSTITUCIONAL) }),
  registrar,
);

// SCRUM-15: sesión con JWT en cookie HttpOnly.
identidadRouter.post('/login', validate({ body: loginSchema }), login);
identidadRouter.post('/logout', logout);
identidadRouter.get('/me', requireAuth, me);

// SCRUM-16: recuperación de contraseña por correo (público).
identidadRouter.use(recuperacionRouter);

// SCRUM-17: administración de cuentas. El rol se verifica en el SERVIDOR (RBAC).
export const usuariosRouter = Router();
usuariosRouter.use(requireAuth, requireRole('Administrador'));
usuariosRouter.get('/', validate({ query: listarUsuariosQuerySchema }), listar);
usuariosRouter.post('/', validate({ body: crearUsuarioSchema }), crear);
usuariosRouter.patch('/:id', validate({ params: idParamsSchema, body: actualizarUsuarioSchema }), editar);
usuariosRouter.patch('/:id/estado', validate({ params: idParamsSchema, body: cambiarEstadoUsuarioSchema }), cambiarEstado);
usuariosRouter.delete('/:id', validate({ params: idParamsSchema }), eliminar);
