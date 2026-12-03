/**
 * MOD-003 · Evaluador — Expediente del alumno.
 *   - Ventanilla (SCRUM-27): Administrador y Personal buscan por número de control.
 *   - Autoconsulta (SCRUM-32): el alumno ve el SUYO; la matrícula sale del JWT (RN-006).
 * Solo lectura: los créditos se cuentan, nunca se escriben (RN-004). "Liberado"
 * = acreditados >= PARAMETRO_SISTEMA.creditos_requeridos (SCRUM-36).
 */
import { pool } from '../../config/db';
import type { ExpedienteVentanillaDTO } from '../../schemas/api.contracts';
import { AppError } from '../../types/http.types';
import { aResumen } from './constancias.service';
import { buscarConstanciaDeAlumno } from './constancias.repository';
import { leerParametrosCredito } from './creditos.repository';
import { leerExpediente } from './expedientes.repository';

/** Texto exacto de CA-003-2. */
export const MENSAJE_NO_LOCALIZADO = 'Estudiante no localizado en la base de datos';

export const consultarExpediente = async (matricula: string): Promise<ExpedienteVentanillaDTO> => {
  const filas = await leerExpediente(matricula);
  const alumno = filas[0];
  if (!alumno) throw AppError.notFound(MENSAJE_NO_LOCALIZADO);

  const historial = filas.flatMap((f) =>
    f.id_inscripcion === null
      ? []
      : [
          {
            id_inscripcion: f.id_inscripcion,
            periodo_nombre: f.periodo_nombre,
            periodo_estado: f.periodo_estado,
            actividad_nombre: f.actividad_nombre,
            actividad_estado: f.actividad_estado,
            estado_inscripcion: f.estado_inscripcion,
            fecha_registro: f.fecha_registro.toISOString(),
            estatus_credito: f.estatus_credito ?? ('Pendiente' as const),
            fecha_evaluacion: f.fecha_evaluacion ? f.fecha_evaluacion.toISOString() : null,
          },
        ],
  );

  // RN-003: solo cuenta el dictamen 'Acreditado'.
  const creditos_acumulados = historial.filter((h) => h.estatus_credito === 'Acreditado').length;
  const [{ creditos_requeridos }, constancia] = await Promise.all([
    leerParametrosCredito(),
    buscarConstanciaDeAlumno(pool, alumno.id_usuario),
  ]);

  return {
    alumno: {
      id_usuario: alumno.id_usuario,
      matricula: alumno.matricula,
      nombre: alumno.nombre,
      correo: alumno.correo,
      activo: Boolean(alumno.activo),
    },
    creditos_acumulados,
    creditos_requeridos,
    liberado: creditos_acumulados >= creditos_requeridos,
    constancia: constancia ? aResumen(constancia) : null,
    historial,
  };
};
