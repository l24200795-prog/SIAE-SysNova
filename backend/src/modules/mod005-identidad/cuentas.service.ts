/**
 * MOD-005 · Identidad — Edición y baja lógica de cuentas (SCRUM-17). Solo Administrador.
 *
 * Reglas (todas en servidor, dentro de una transacción con la cuenta bloqueada):
 *   - La matrícula es inmutable (RN-002): por eso el rol 'Alumno' no se asigna ni se
 *     quita por edición (un Alumno siempre tiene matrícula y los demás roles nunca).
 *   - El correo debe ser único → 409 en el campo. Solo el Alumno está obligado a
 *     usar el dominio institucional; Docente, Personal y Administrador, cualquiera.
 *   - Un administrador no puede quitarse su propio rol ni darse de baja: así
 *     siempre queda al menos un administrador activo con acceso.
 *   - Baja = activo FALSE (RN-007). requireAuth vuelve a leer la cuenta en cada
 *     petición, así que la baja corta la sesión de inmediato.
 *   - Eliminar = DELETE definitivo, SOLO si la cuenta no tiene historial
 *     (inscripciones, constancias, talleres, solicitudes, materiales). Con
 *     historial → 409: hay que darla de baja para no perder registros académicos.
 */
import { enTransaccion } from '../../config/db';
import type { ActualizarUsuarioRequest, UsuarioDTO } from '../../schemas/api.contracts';
import { AppError } from '../../types/http.types';
import { esCorreoInstitucional, MENSAJE_CORREO_ALUMNO } from './identidad.service';
import {
  actualizarActivo,
  actualizarDatosUsuario,
  bloquearUsuarioPorId,
  correoEnUso,
  eliminarUsuario as eliminarUsuarioRepo,
  historialDeUsuario,
} from './identidad.repository';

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
      if (rol === 'Alumno' && !esCorreoInstitucional(correo)) {
        throw errorCampo('correo', MENSAJE_CORREO_ALUMNO, 400);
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

export const eliminarUsuario = (admin: UsuarioDTO, id_usuario: number): Promise<void> =>
  enTransaccion(async (conn) => {
    const actual = await bloquearUsuarioPorId(conn, id_usuario);
    if (!actual) throw AppError.notFound('La cuenta no existe');
    if (actual.id_usuario === admin.id_usuario) {
      throw AppError.conflict('No puedes eliminar tu propia cuenta');
    }

    const historial = await historialDeUsuario(conn, id_usuario);
    if (historial.length > 0) {
      throw AppError.conflict(
        `No se puede eliminar a ${actual.nombre}: tiene ${historial.join(', ')}. ` +
          'Dale de baja para que no pueda entrar sin perder su historial.',
      );
    }

    await eliminarUsuarioRepo(conn, id_usuario);
  });
