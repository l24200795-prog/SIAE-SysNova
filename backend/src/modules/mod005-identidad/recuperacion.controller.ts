/**
 * MOD-005 · Identidad — Controladores HTTP de recuperación de contraseña (SCRUM-16).
 */
import type { NextFunction, Request, Response } from 'express';
import type {
  RestablecerContrasenaRequest,
  SolicitarRecuperacionRequest,
  VerificarCodigoRequest,
} from '../../schemas/api.contracts';
import { ok } from '../../types/http.types';
import { restablecer, solicitarCodigo, verificarCodigo } from './recuperacion.service';

/** POST /api/v1/auth/forgot-password → 200 genérico. */
export const solicitar = (req: Request, res: Response, next: NextFunction): void => {
  try {
    const { correo } = req.body as SolicitarRecuperacionRequest;
    res.status(200).json(ok(solicitarCodigo(correo)));
  } catch (err) {
    next(err);
  }
};

/** POST /api/v1/auth/verify-reset-code → { token } de un solo uso. */
export const verificar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { correo, codigo } = req.body as VerificarCodigoRequest;
    res.status(200).json(ok(await verificarCodigo(correo, codigo)));
  } catch (err) {
    next(err);
  }
};

/** POST /api/v1/auth/reset-password → { mensaje }. */
export const restablecerContrasena = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { token, contrasena_nueva } = req.body as RestablecerContrasenaRequest;
    res.status(200).json(ok(await restablecer(token, contrasena_nueva)));
  } catch (err) {
    next(err);
  }
};
