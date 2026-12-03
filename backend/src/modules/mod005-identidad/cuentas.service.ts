/**
 * MOD-005 · Identidad — Edición y baja lógica de cuentas (SCRUM-17). Solo Administrador.
 *
 * Reglas (todas en servidor, dentro de una transacción con la cuenta bloqueada):
 *   - La matrícula es inmutable (RN-002): por eso el rol 'Alumno' no se asigna ni se
 *     quita por edición (un Alumno siempre tiene matrícula y los demás roles nunca).
 *   - El correo debe ser del dominio institucional (si no, la cuenta no podría
 *     iniciar sesión) y único → 409 en el campo.
 *   - Un administrador no puede quitarse su propio rol ni darse de baja: así
 *     siempre queda al menos un administrador activo con acceso.
 *   - Baja = activo FALSE (RN-007, nunca DELETE). requireAuth vuelve a leer la
 *     cuenta en cada petición, así que la baja corta la sesión de inmediato.
 */
import { enTransaccion } from '../../config/db';
import { env } from '../../config/env';
import type { ActualizarUsuarioRequest, UsuarioDTO } from '../../schemas/api.contracts';
import { AppError } from '../../types/http.types';
import { actualizarActivo, actualizarDatosUsuario, bloquearUsuarioPorId, correoEnUso } from './identidad.repository';

const errorCampo = (campo: string, mensaje: string, status: 400 | 409 = 409) =>
  status === 409
    ? AppError.conflict(mensaje, 'CONFLICT', { campos: [{ ruta: `body.${campo}`, mensaje, codigo: 'custom' }] })
    : AppError.badRequest(mensaje, { campos: [{ ruta: `body.${campo}`, mensaje, codigo: 'custom' }] });

export const actualizarUsuario = (
  admin: UsuarioDTO,
  id_usuario: number,
  cambios: ActualizarUsuarioRequest,
): Promise<UsuarioDTO> =>
  enTransaccion(async (conn) => {
    const actual = await bloquearUsuarioPorId(conn, id_usuario);
    if (!actual) throw AppError.notFound('La cuenta no existe');

    const rol = cambios.rol ?? actual.rol;
    if (rol !== actual.rol) {
      if (actual.rol === 'Alumno' || rol === 'Alumno') {
        throw errorCampo('rol', 'El rol Alumno no se puede asignar ni quitar: el número de control es inmutable');
      }
      if (actual.id_usuario === admin.id_usuario) {
        throw errorCampo('rol', 'No puedes quitarte tu propio rol de Administrador');
      }
    }

    const correo = cambios.correo ?? actual.correo;
    if (correo !== actual.correo) {
      if (!correo.endsWith(`@${env.CORREO_DOMINIO_INSTITUCIONAL}`)) {
        throw errorCampo('correo', `El correo debe ser @${env.CORREO_DOMINIO_INSTITUCIONAL}`, 400);
      }
      if (await correoEnUso(conn, correo, id_usuario)) throw errorCampo('correo', 'Este correo ya está registrado');
    }

    const nuevo: UsuarioDTO = { ...actual, nombre: cambios.nombre ?? actual.nombre, correo, rol };
    await actualizarDatosUsuario(conn, nuevo);
    return nuevo;
  });

export const cambiarEstadoUsuario = (admin: UsuarioDTO, id_usuario: number, activo: boolean): Promise<UsuarioDTO> =>
  enTransaccion(async (conn) => {
    const actual = await bloquearUsuarioPorId(conn, id_usuario);
    if (!actual) throw AppError.notFound('La cuenta no existe');
    if (!activo && actual.id_usuario === admin.id_usuario) {
      throw AppError.conflict('No puedes darte de baja a ti mismo');
    }
    if (actual.activo !== activo) await actualizarActivo(conn, id_usuario, activo);
    return { ...actual, activo };
  });
