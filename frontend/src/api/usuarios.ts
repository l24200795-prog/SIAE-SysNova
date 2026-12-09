/**
 * Administración de cuentas (MOD-005 · SCRUM-17). Solo Administrador: el
 * backend responde 403 a cualquier otro rol aunque se llame desde el navegador.
 */
import type { Rol, UsuarioDTO } from './auth';
import { apiDelete, apiGet, apiPatch, apiPost } from './client';

export interface CrearUsuarioRequest {
  nombre: string;
  correo: string;
  contrasena: string;
  rol: Rol;
  matricula: string | null;
}

/** GET /usuarios → últimos usuarios registrados (máx. 100). */
export const listarUsuarios = (): Promise<UsuarioDTO[]> => apiGet<UsuarioDTO[]>('/usuarios?limit=100');

/** POST /usuarios → 201 con el usuario creado. */
export const crearUsuario = (datos: CrearUsuarioRequest): Promise<UsuarioDTO> =>
  apiPost<UsuarioDTO>('/usuarios', datos);

/** PATCH /usuarios/:id → edita nombre, correo o rol. La matrícula es inmutable (RN-002). */
export const actualizarUsuario = (
  id_usuario: number,
  cambios: Partial<Pick<UsuarioDTO, 'nombre' | 'correo' | 'rol'>>,
): Promise<UsuarioDTO> => apiPatch<UsuarioDTO>(`/usuarios/${id_usuario}`, cambios);

/** PATCH /usuarios/:id/estado → baja o reactivación lógica (RN-007). */
export const cambiarEstadoUsuario = (id_usuario: number, activo: boolean): Promise<UsuarioDTO> =>
  apiPatch<UsuarioDTO>(`/usuarios/${id_usuario}/estado`, { activo });

/** DELETE /usuarios/:id → borra la cuenta. 409 si tiene historial (entonces hay que darla de baja). */
export const eliminarUsuario = (id_usuario: number): Promise<{ mensaje: string }> =>
  apiDelete<{ mensaje: string }>(`/usuarios/${id_usuario}`);
