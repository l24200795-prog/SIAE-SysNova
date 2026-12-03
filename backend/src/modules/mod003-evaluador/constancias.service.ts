/**
 * MOD-003 · Evaluador — Constancias con folio consecutivo y QR (SCRUM-37, 38 · RN-005).
 *
 * Emisión (Administrador y Personal), en UNA transacción:
 *   1. Bloquea al alumno (dos emisiones simultáneas no duplican folio).
 *   2. Si ya tiene constancia, la devuelve tal cual (no gasta otro folio).
 *   3. Exige expediente "Liberado": acreditados >= creditos_requeridos → si no, 409.
 *   4. Toma folio_consecutivo con SELECT ... FOR UPDATE, guarda la constancia y
 *      avanza el contador (folio_ultimo_emitido = usado, consecutivo = usado + 1).
 *
 * Verificación pública: folio + código aleatorio del QR. Si cualquiera de los
 * dos no coincide → 404, sin decir cuál (no se pueden enumerar folios).
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { enTransaccion } from '../../config/db';
import { env } from '../../config/env';
import type {
  ConstanciaDTO,
  ConstanciaResumenDTO,
  UsuarioDTO,
  VerificacionConstanciaDTO,
} from '../../schemas/api.contracts';
import { AppError } from '../../types/http.types';
import { actualizarValor, bloquearParametros, leerValores } from '../mod002-configuracion/parametros.repository';
import { generarPdfConstancia } from './constancia.pdf';
import {
  bloquearAlumno,
  buscarAlumno,
  buscarConstanciaDeAlumno,
  buscarConstanciaPorFolio,
  insertarConstancia,
  listarAcreditados,
  type AlumnoConstancia,
  type ConstanciaRow,
} from './constancias.repository';
import { contarAcreditados, leerParametrosCredito } from './creditos.repository';

const INSTITUCION = 'Instituto Tecnológico de Pachuca · Departamento de Actividades Extraescolares';

export const urlPdf = (folio: string): string => `${env.API_PREFIX}/evaluador/constancias/${encodeURIComponent(folio)}/pdf`;

const urlVerificacion = (c: ConstanciaRow): string =>
  `${env.PUBLIC_APP_URL.replace(/\/$/, '')}/verificar/${encodeURIComponent(c.folio)}?h=${c.codigo_verificacion}`;

export const aResumen = (c: ConstanciaRow): ConstanciaResumenDTO => ({
  folio: c.folio,
  fecha_emision: c.fecha_emision.toISOString(),
  url_pdf: urlPdf(c.folio),
});

const aDTO = (c: ConstanciaRow, alumno: AlumnoConstancia): ConstanciaDTO => ({
  folio: c.folio,
  fecha_emision: c.fecha_emision.toISOString(),
  alumno: { id_usuario: alumno.id_usuario, matricula: alumno.matricula, nombre: alumno.nombre },
  creditos_acumulados: c.creditos_acumulados,
  url_verificacion: urlVerificacion(c),
  url_pdf: urlPdf(c.folio),
});

export const emitirConstancia = async (
  emisor: UsuarioDTO,
  id_alumno: number,
): Promise<{ constancia: ConstanciaDTO; nueva: boolean }> => {
  const { creditos_requeridos } = await leerParametrosCredito();

  return enTransaccion(async (conn) => {
    const alumno = await bloquearAlumno(conn, id_alumno);
    if (!alumno) throw AppError.notFound('El alumno no existe');

    const existente = await buscarConstanciaDeAlumno(conn, id_alumno);
    if (existente) return { constancia: aDTO(existente, alumno), nueva: false };

    const creditos_acumulados = await contarAcreditados(conn, id_alumno);
    if (creditos_acumulados < creditos_requeridos) {
      throw AppError.conflict(
        `El alumno aún no está liberado: tiene ${creditos_acumulados} de ${creditos_requeridos} créditos requeridos`,
        'CONFLICT',
        { creditos_acumulados, creditos_requeridos },
      );
    }

    const folios = await bloquearParametros(conn, ['folio_prefijo', 'folio_consecutivo']);
    const prefijo = folios.get('folio_prefijo')?.valor;
    const consecutivo = Number(folios.get('folio_consecutivo')?.valor);
    if (!prefijo || !Number.isInteger(consecutivo) || consecutivo < 1) {
      throw new Error('Faltan folio_prefijo / folio_consecutivo válidos en PARAMETRO_SISTEMA');
    }

    const nueva: ConstanciaRow = {
      folio: `${prefijo}-${String(consecutivo).padStart(6, '0')}`,
      id_alumno,
      creditos_acumulados,
      codigo_verificacion: randomBytes(32).toString('base64url'),
      fecha_emision: new Date(),
    };
    await insertarConstancia(conn, { ...nueva, id_emisor: emisor.id_usuario });
    await actualizarValor(conn, 'folio_ultimo_emitido', String(consecutivo));
    await actualizarValor(conn, 'folio_consecutivo', String(consecutivo + 1));

    const guardada = (await buscarConstanciaDeAlumno(conn, id_alumno)) ?? nueva; // fecha exacta de MySQL
    return { constancia: aDTO(guardada, alumno), nueva: true };
  });
};

/** PDF de la constancia: staff o el alumno dueño (RN-006 → 403 si es ajena). */
export const pdfConstancia = async (usuario: UsuarioDTO, folio: string): Promise<{ folio: string; pdf: Buffer }> => {
  const c = await buscarConstanciaPorFolio(folio);
  if (!c) throw AppError.notFound('La constancia no existe');
  const esStaff = usuario.rol === 'Administrador' || usuario.rol === 'Personal';
  if (!esStaff && c.id_alumno !== usuario.id_usuario) throw AppError.forbidden();

  const alumno = await buscarAlumno(c.id_alumno);
  if (!alumno) throw AppError.notFound('La constancia no existe');
  const [talleres, firma] = await Promise.all([
    listarAcreditados(c.id_alumno),
    leerValores(['firma_nombre', 'firma_cargo']),
  ]);

  const pdf = await generarPdfConstancia({
    folio: c.folio,
    fecha_emision: c.fecha_emision,
    alumno_nombre: alumno.nombre,
    matricula: alumno.matricula,
    creditos_acumulados: c.creditos_acumulados,
    talleres,
    firma_nombre: firma.get('firma_nombre') ?? '',
    firma_cargo: firma.get('firma_cargo') ?? '',
    url_verificacion: urlVerificacion(c),
  });
  return { folio: c.folio, pdf };
};

const mismoCodigo = (a: string, b: string): boolean => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export const verificarConstancia = async (folio: string, h: string): Promise<VerificacionConstanciaDTO> => {
  const c = await buscarConstanciaPorFolio(folio);
  if (!c || !mismoCodigo(c.codigo_verificacion, h)) {
    throw AppError.notFound('No existe una constancia válida con estos datos');
  }
  const alumno = await buscarAlumno(c.id_alumno);
  if (!alumno) throw AppError.notFound('No existe una constancia válida con estos datos');
  return {
    valida: true,
    folio: c.folio,
    fecha_emision: c.fecha_emision.toISOString(),
    alumno_nombre: alumno.nombre,
    matricula: alumno.matricula,
    creditos_acumulados: c.creditos_acumulados,
    institucion: INSTITUCION,
  };
};
