/**
 * Endpoints de identidad (MOD-005). Los tipos reflejan RegistroRequest,
 * LoginRequest, UsuarioDTO y SesionDTO de backend/src/schemas/api.contracts.ts.
 */
import { apiGet, apiPost } from './client';

export type Rol = 'Administrador' | 'Personal' | 'Docente' | 'Alumno';

export interface RegistroRequest {
  nombre: string;
  correo: string;
  contrasena: string;
  matricula: string;
  rol: 'Alumno';
}

export interface UsuarioDTO {
  id_usuario: number;
  matricula: string | null;
  nombre: string;
  correo: string;
  rol: Rol;
  activo: boolean;
}

/** POST /auth/registro → 201 con el usuario creado. */
export const registrarUsuario = (datos: RegistroRequest): Promise<UsuarioDTO> =>
  apiPost<UsuarioDTO>('/auth/registro', datos);

export interface LoginRequest {
  correo: string;
  contrasena: string;
}

export interface SesionDTO {
  usuario: UsuarioDTO;
  actividades_responsable: number[];
}

/** POST /auth/login → 200 con la sesión; el JWT llega en una cookie HttpOnly (JS no la ve). */
export const iniciarSesion = (datos: LoginRequest): Promise<SesionDTO> =>
  apiPost<SesionDTO>('/auth/login', datos);

/** GET /auth/me → sesión actual, o ApiError 401 si no hay sesión. */
export const obtenerSesion = (): Promise<SesionDTO> => apiGet<SesionDTO>('/auth/me');

/** POST /auth/logout → el servidor borra la cookie. */
export const cerrarSesion = (): Promise<unknown> => apiPost('/auth/logout');

export interface SolicitarRecuperacionRequest {
  correo: string;
}

/** POST /auth/forgot-password → 200 genérico (no revela si el correo existe). */
export const solicitarRecuperacion = (datos: SolicitarRecuperacionRequest): Promise<{ mensaje: string }> =>
  apiPost('/auth/forgot-password', datos);

/** POST /auth/verify-reset-code → token de un solo uso para cambiar la contraseña. */
export const verificarCodigo = (datos: { correo: string; codigo: string }): Promise<{ token: string }> =>
  apiPost('/auth/verify-reset-code', datos);

/** POST /auth/reset-password → cambia la contraseña con el token. */
export const restablecerContrasena = (datos: {
  token: string;
  contrasena_nueva: string;
  confirmacion: string;
}): Promise<{ mensaje: string }> => apiPost('/auth/reset-password', datos);
