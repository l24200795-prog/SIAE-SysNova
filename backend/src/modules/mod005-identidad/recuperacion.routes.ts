/**
 * MOD-005 · Identidad — Router de recuperación de contraseña (SCRUM-16), público.
 * Lo monta identidadRouter en /api/v1/auth:
 *   POST /forgot-password     envía el código (respuesta genérica)
 *   POST /verify-reset-code   código correcto → token de un solo uso
 *   POST /reset-password      token → nueva contraseña
 */
import { Router } from 'express';
import { validate } from '../../middlewares/validate.middleware';
import {
  restablecerContrasenaSchema,
  solicitarRecuperacionSchema,
  verificarCodigoSchema,
} from '../../schemas/api.contracts';
import { restablecerContrasena, solicitar, verificar } from './recuperacion.controller';

export const recuperacionRouter = Router();

recuperacionRouter.post('/forgot-password', validate({ body: solicitarRecuperacionSchema }), solicitar);
recuperacionRouter.post('/verify-reset-code', validate({ body: verificarCodigoSchema }), verificar);
recuperacionRouter.post('/reset-password', validate({ body: restablecerContrasenaSchema }), restablecerContrasena);
