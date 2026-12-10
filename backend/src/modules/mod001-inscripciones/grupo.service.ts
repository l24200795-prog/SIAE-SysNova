/**
 * MOD-001 · Inscripciones — Gestión del grupo de un taller (SCRUM-28).
 *
 * Quién puede (la identidad SIEMPRE viene del JWT):
 *   - Administrador y Personal: cualquier taller.
 *   - Docente: solo los talleres de los que es responsable (ACTIVIDAD.id_responsable).
 *   - Alumno promotor (RN-008): solo VER la lista de su taller, y de ella solo
 *     matrícula y nombre de los inscritos activos (CA-009-1).
 *   Cualquier otro → 403.
 *
 * Baja de un alumno y cambio de cupo, cada uno en UNA transacción
 * (RIES-DIS-001), con el mismo orden de bloqueo que la inscripción
 * (ACTIVIDAD primero, luego INSCRIPCION) para no provocar deadlocks:
 *   - Solo con periodo 'Activo' (RN-001) → si no, 409 PERIODO_NO_ACTIVO.
 *   - Baja: la inscripción debe ser de ESTE taller (si no → 404) y estar 'Activa'.
 *     Si el taller estaba 'Llena' y queda lugar → vuelve a 'Activa'.
 *   - Cupo: nunca menor que las inscripciones 'Activa' (Tabla 40) → 409.
 *     El estado Llena/Activa se recalcula con el nuevo cupo.
 */
import { enTransaccion } from '../../config/db';
import type { EstadoActividad, InscritoGrupoDTO, UsuarioDTO } from '../../schemas/api.contracts';
import { AppError } from '../../types/http.types';
import {
  actualizarCupo,
  bloquearActividad,
  bloquearInscripcion,
  buscarResponsable,
  contarActivas,
  leerEstadoActividad,
  listarInscritos,
  marcarCancelada,
  reabrirActividad,
  type ActividadBloqueada,
} from './inscripciones.repository';

export const MENSAJE_GRUPO_PERIODO_CERRADO = 'Solo se puede modificar el grupo durante el periodo de inscripción';

const esStaff = (u: UsuarioDTO) => u.rol === 'Administrador' || u.rol === 'Personal';

/** Administrador, Personal o docente responsable del taller. */
const puedeGestionar = (u: UsuarioDTO, id_responsable: number | null): boolean =>
  esStaff(u) || (u.rol === 'Docente' && id_responsable === u.id_usuario);

const sinPermiso = () => AppError.forbidden('Solo el docente responsable o el personal autorizado pueden administrar este grupo');

/** Lo que recibe el alumno promotor (RN-008 · CA-009-1): solo matrícula y nombre. */
export type InscritoLecturaDTO = Pick<InscritoGrupoDTO, 'id_inscripcion' | 'matricula' | 'nombre'>;

export const consultarInscritos = async (
  usuario: UsuarioDTO,
  id_actividad: number,
): Promise<InscritoGrupoDTO[] | InscritoLecturaDTO[]> => {
  const actividad = await buscarResponsable(id_actividad);
  if (!actividad) throw AppError.notFound('La actividad no existe');
  const promotor = usuario.rol === 'Alumno' && actividad.id_responsable === usuario.id_usuario;
  if (!puedeGestionar(usuario, actividad.id_responsable) && !promotor) throw sinPermiso();
  const inscritos = await listarInscritos(id_actividad);
  if (!promotor) return inscritos;
  // El promotor no ve correos, bajas ni fechas: solo los inscritos activos.
  return inscritos
    .filter((i) => i.estado === 'Activa')
    .map(({ id_inscripcion, matricula, nombre }) => ({ id_inscripcion, matricula, nombre }));
};

/** Bloquea la actividad y aplica permiso + periodo activo (común a baja y cupo). */
const bloquearParaGestionar = async (
  conn: Parameters<typeof bloquearActividad>[0],
  usuario: UsuarioDTO,
  id_actividad: number,
): Promise<ActividadBloqueada> => {
  const actividad = await bloquearActividad(conn, id_actividad);
  if (!actividad) throw AppError.notFound('La actividad no existe');
  if (!puedeGestionar(usuario, actividad.id_responsable)) throw sinPermiso();
  if (actividad.periodo_estado !== 'Activo') {
    throw AppError.conflict(MENSAJE_GRUPO_PERIODO_CERRADO, 'PERIODO_NO_ACTIVO');
  }
  return actividad;
};

export interface ResultadoBajaInscrito {
  id_inscripcion: number;
  /** true si el taller pasó de 'Llena' a 'Activa'. */
  lugar_liberado: boolean;
  lugares_disponibles: number;
}

export const darDeBajaInscrito = (
  usuario: UsuarioDTO,
  id_actividad: number,
  id_inscripcion: number,
): Promise<ResultadoBajaInscrito> =>
  enTransaccion(async (conn) => {
    const actividad = await bloquearParaGestionar(conn, usuario, id_actividad);

    const inscripcion = await bloquearInscripcion(conn, id_inscripcion);
    if (!inscripcion || inscripcion.id_actividad !== id_actividad) {
      throw AppError.notFound('El alumno no está inscrito en este taller');
    }
    if (inscripcion.estado !== 'Activa') {
      throw AppError.conflict(`Solo se puede dar de baja una inscripción activa (esta está ${inscripcion.estado.toLowerCase()})`);
    }

    await marcarCancelada(conn, id_inscripcion);

    const activas = await contarActivas(conn, id_actividad);
    let lugar_liberado = false;
    if (actividad.estado === 'Llena' && activas < actividad.cupo_maximo) {
      await reabrirActividad(conn, id_actividad);
      lugar_liberado = true;
    }
    return { id_inscripcion, lugar_liberado, lugares_disponibles: Math.max(0, actividad.cupo_maximo - activas) };
  });

export interface ResultadoCupo {
  cupo_maximo: number;
  inscritos: number;
  lugares_disponibles: number;
  estado: EstadoActividad;
}

export const cambiarCupo = (usuario: UsuarioDTO, id_actividad: number, cupo_maximo: number): Promise<ResultadoCupo> =>
  enTransaccion(async (conn) => {
    await bloquearParaGestionar(conn, usuario, id_actividad);

    const inscritos = await contarActivas(conn, id_actividad);
    if (cupo_maximo < inscritos) {
      throw AppError.conflict(
        `El cupo no puede ser menor que los ${inscritos} alumnos inscritos. Da de baja alumnos primero si necesitas reducirlo.`,
        'CONFLICT',
        { campos: [{ ruta: 'body.cupo_maximo', mensaje: `Mínimo ${inscritos} (alumnos inscritos)`, codigo: 'too_small' }] },
      );
    }

    await actualizarCupo(conn, id_actividad, cupo_maximo, inscritos);
    const estado = (await leerEstadoActividad(conn, id_actividad)) ?? 'Activa';
    return { cupo_maximo, inscritos, lugares_disponibles: cupo_maximo - inscritos, estado };
  });
