/**
 * MOD-001 · Inscripciones — Reglas de "Mis inscripciones" y baja voluntaria
 * (SCRUM-31 · SCR-005 · WF-006).
 *
 * Baja voluntaria, en UNA transacción (RIES-DIS-001):
 *   1. SELECT ... FOR UPDATE de la ACTIVIDAD y luego de la INSCRIPCION
 *      (mismo orden que la inscripción para no provocar deadlocks).
 *   2. La inscripción debe ser del alumno del JWT; si no → 404 (no revelamos
 *      que existe una inscripción ajena, anti-IDOR).
 *   3. El periodo debe estar 'Activo'; si no → 409 PERIODO_NO_ACTIVO y no se toca nada.
 *   4. Solo una inscripción 'Activa' se puede dar de baja → si no, 409.
 *   5. INSCRIPCION → 'Cancelada' + fecha_cancelacion = NOW().
 *   6. Si la actividad estaba 'Llena' y ahora hay lugar → vuelve a 'Activa'.
 * Cualquier error hace ROLLBACK de todo.
 */
import { enTransaccion } from '../../config/db';
import type { EstadoInscripcion, InscripcionDTO, MiInscripcionDTO } from '../../schemas/api.contracts';
import { AppError } from '../../types/http.types';
import {
  bloquearActividad,
  bloquearInscripcion,
  buscarMiInscripcion,
  buscarPeriodoActual,
  contarActivas,
  leerActividadDeInscripcion,
  listarMisInscripciones,
  marcarCancelada,
  reabrirActividad,
} from './inscripciones.repository';

export const MENSAJE_PERIODO_CERRADO = 'Las bajas solo se permiten durante el periodo de inscripción';

export const consultarMisInscripciones = async (
  id_alumno: number,
  query: { id_periodo?: number; estado?: EstadoInscripcion },
): Promise<MiInscripcionDTO[]> => {
  const id_periodo = query.id_periodo ?? (await buscarPeriodoActual());
  if (!id_periodo) return [];
  return listarMisInscripciones({ id_alumno, id_periodo, estado: query.estado });
};

export interface ResultadoBaja {
  inscripcion: InscripcionDTO;
  /** true si la actividad pasó de 'Llena' a 'Activa'. */
  lugar_liberado: boolean;
}

export const cancelarInscripcion = (id_alumno: number, id_inscripcion: number): Promise<ResultadoBaja> =>
  enTransaccion(async (conn) => {
    const noExiste = () => AppError.notFound('La inscripción no existe');

    const id_actividad = await leerActividadDeInscripcion(conn, id_inscripcion);
    if (!id_actividad) throw noExiste();

    const actividad = await bloquearActividad(conn, id_actividad);
    const inscripcion = await bloquearInscripcion(conn, id_inscripcion);
    if (!actividad || !inscripcion || inscripcion.id_alumno !== id_alumno) throw noExiste();

    if (actividad.periodo_estado !== 'Activo') {
      throw AppError.conflict(MENSAJE_PERIODO_CERRADO, 'PERIODO_NO_ACTIVO');
    }
    if (inscripcion.estado !== 'Activa') {
      throw AppError.conflict(`Solo puedes dar de baja una inscripción activa (esta está ${inscripcion.estado.toLowerCase()})`);
    }

    await marcarCancelada(conn, id_inscripcion);

    let lugar_liberado = false;
    if (actividad.estado === 'Llena' && (await contarActivas(conn, id_actividad)) < actividad.cupo_maximo) {
      await reabrirActividad(conn, id_actividad);
      lugar_liberado = true;
    }

    const fila = await buscarMiInscripcion(conn, id_inscripcion);
    return {
      inscripcion: {
        id_inscripcion,
        id_actividad,
        actividad_nombre: actividad.nombre,
        periodo_nombre: fila?.periodo_nombre ?? '',
        fecha_registro: fila ? fila.fecha_registro.toISOString() : '',
        estado: 'Cancelada',
        fecha_cancelacion: fila?.fecha_cancelacion ? fila.fecha_cancelacion.toISOString() : null,
      },
      lugar_liberado,
    };
  });
