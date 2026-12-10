/**
 * MOD-005 · Identidad — Controladores HTTP.
 *
 * Traducen HTTP ↔ servicio: toman el body ya validado, llaman al servicio y
 * responden con el sobre estándar { ok: true, data }. Los errores se pasan a
 * next() para que error.middleware genere el JSON (400, 401, 403, 404, 409, 429...).
 */
import type { NextFunction, Request, Response } from 'express';
import { env } from '../../config/env';
import { emitirToken, opcionesCookie } from '../../middlewares/auth.middleware';
import type {
  ActualizarUsuarioRequest,
  CambiarEstadoUsuarioRequest,
  CrearUsuarioRequest,
  LoginRequest,
  RegistroRequest,
  SesionDTO,
  UsuarioDTO,
} from '../../schemas/api.contracts';
import { AppError, ok } from '../../types/http.types';
import { listarActividadesResponsable, type FiltrosUsuarios } from './identidad.repository';
import { actualizarUsuario, cambiarEstadoUsuario, eliminarUsuario } from './cuentas.service';
import { enviarBienvenida } from './bienvenida.correo';
import { crearUsuario, iniciarSesion, listarUsuarios, registrarAlumno } from './identidad.service';

/**
 * SesionDTO del contrato, con los talleres de los que el usuario es responsable
 * (permiso dinámico RN-008: docente o alumno promotor).
 */
const aSesion = async (usuario: UsuarioDTO): Promise<SesionDTO> => ({
  usuario,
  actividades_responsable: await listarActividadesResponsable(usuario.id_usuario),
});

/** POST /api/v1/auth/registro → 201 Created con el UsuarioDTO. */
export const registrar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const usuario = await registrarAlumno(req.body as RegistroRequest);
    res.status(201).json(ok(usuario));
    // La cuenta ya está guardada: el correo se envía en segundo plano y un fallo no la afecta.
    void enviarBienvenida(usuario);
  } catch (err) {
    next(err);
  }
};

/** POST /api/v1/auth/login → 200 con SesionDTO + Set-Cookie HttpOnly con el JWT. */
export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { contrasena_hash, ...usuario } = await iniciarSesion(req.body as LoginRequest);
    const token = emitirToken(usuario, contrasena_hash);
    res.cookie(env.COOKIE_NAME, token, opcionesCookie(token));
    res.status(200).json(ok(await aSesion(usuario)));
  } catch (err) {
    next(err);
  }
};

/** POST /api/v1/auth/logout → borra la cookie de sesión. */
export const logout = (_req: Request, res: Response): void => {
  res.clearCookie(env.COOKIE_NAME, opcionesCookie());
  res.status(200).json(ok({ mensaje: 'Sesión cerrada' }));
};

/** GET /api/v1/auth/me → sesión actual (requireAuth ya cargó req.usuario). */
export const me = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.usuario) throw AppError.unauthenticated();
    res.status(200).json(ok(await aSesion(req.usuario)));
  } catch (err) {
    next(err);
  }
};

/** GET /api/v1/usuarios (Administrador) → lista paginada. */
export const listar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const filtros = req.query as unknown as FiltrosUsuarios;
    const { usuarios, total } = await listarUsuarios(filtros);
    res.status(200).json(ok(usuarios, { page: filtros.page, limit: filtros.limit, total }));
  } catch (err) {
    next(err);
  }
};

/** POST /api/v1/usuarios (Administrador) → 201 con el usuario creado. */
export const crear = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const usuario = await crearUsuario(req.body as CrearUsuarioRequest);
    res.status(201).json(ok(usuario));
    // Igual que en el autorregistro: en segundo plano y sin afectar la cuenta creada.
    void enviarBienvenida(usuario, 'administrador');
  } catch (err) {
    next(err);
  }
};

/** PATCH /api/v1/usuarios/:id (Administrador) → UsuarioDTO editado (SCRUM-17). */
export const editar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.usuario) throw AppError.unauthenticated();
    const { id } = req.params as unknown as { id: number };
    res.status(200).json(ok(await actualizarUsuario(req.usuario, id, req.body as ActualizarUsuarioRequest)));
  } catch (err) {
    next(err);
  }
};

/** PATCH /api/v1/usuarios/:id/estado (Administrador) → baja o reactivación lógica (SCRUM-17, RN-007). */
export const cambiarEstado = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.usuario) throw AppError.unauthenticated();
    const { id } = req.params as unknown as { id: number };
    const { activo } = req.body as CambiarEstadoUsuarioRequest;
    res.status(200).json(ok(await cambiarEstadoUsuario(req.usuario, id, activo)));
  } catch (err) {
    next(err);
  }
};

/** DELETE /api/v1/usuarios/:id (Administrador) → 200. Solo cuentas sin historial. */
export const eliminar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.usuario) throw AppError.unauthenticated();
    const { id } = req.params as unknown as { id: number };
    await eliminarUsuario(req.usuario, id);
    res.status(200).json(ok({ mensaje: 'Cuenta eliminada' }));
  } catch (err) {
    next(err);
  }
};
