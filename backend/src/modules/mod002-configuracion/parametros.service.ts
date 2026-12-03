/**
 * MOD-002 · Configuración — Reglas de PARAMETRO_SISTEMA (SCRUM-25 · RIES-DIS-003).
 *
 * El contrato solo exige que `valor` sea texto de 1 a 100 caracteres; la
 * validación según la clave vive aquí:
 *   asistencia_minima    entero 0-100
 *   tamano_maximo_mb     entero 1-50
 *   folio_prefijo        letras, números y guiones (máx. 30), en mayúsculas
 *   folio_consecutivo    entero >= 1 y MAYOR que folio_ultimo_emitido
 *                        (no se puede reutilizar un folio ya emitido, RN-005)
 *   firma_nombre/cargo   texto de 3 a 100 caracteres
 *   creditos_requeridos  entero 1-20 (talleres acreditados para quedar Liberado, SCRUM-36)
 *   folio_ultimo_emitido solo lectura: lo mueve la emisión de constancias (SCRUM-37)
 */
import type { ParametroDTO, ParametrosPublicosDTO } from '../../schemas/api.contracts';
import { AppError } from '../../types/http.types';
import { actualizarValor, bloquearParametros, enTransaccion, leerValores, listarParametros } from './parametros.repository';

const ENTERO = /^\d+$/;

/** Devuelve el valor normalizado, o un mensaje de error si no es válido. */
type Validador = (valor: string) => { valor: string } | { error: string };

const entero = (min: number, max: number, nombre: string): Validador => (v) => {
  if (!ENTERO.test(v)) return { error: `${nombre} debe ser un número entero` };
  const n = Number(v);
  if (n < min || n > max) return { error: `${nombre} debe estar entre ${min} y ${max}` };
  return { valor: String(n) }; // "080" → "80"
};

const texto = (nombre: string): Validador => (v) =>
  v.length < 3 ? { error: `${nombre} debe tener al menos 3 caracteres` } : { valor: v };

const VALIDADORES: Record<string, Validador> = {
  asistencia_minima: entero(0, 100, 'La asistencia mínima'),
  tamano_maximo_mb: entero(1, 50, 'El tamaño máximo'),
  folio_prefijo: (v) =>
    /^[A-Za-z0-9-]{1,30}$/.test(v)
      ? { valor: v.toUpperCase() }
      : { error: 'El prefijo solo admite letras, números y guiones (máx. 30)' },
  folio_consecutivo: entero(1, 999_999_999, 'El consecutivo'),
  firma_nombre: texto('El nombre de quien firma'),
  firma_cargo: texto('El cargo de quien firma'),
  creditos_requeridos: entero(1, 20, 'Los créditos requeridos'),
};

const SOLO_LECTURA = new Set(['folio_ultimo_emitido']);

export const consultarParametros = (): Promise<ParametroDTO[]> => listarParametros();

export const actualizarParametro = async (clave: string, valorRecibido: string): Promise<ParametroDTO> => {
  if (SOLO_LECTURA.has(clave)) {
    throw AppError.conflict('Este parámetro solo lo actualiza la emisión de constancias');
  }
  const validador = VALIDADORES[clave];
  if (!validador) throw AppError.notFound('El parámetro no existe o no es configurable');

  const resultado = validador(valorRecibido);
  // Mismo formato de detalle que la validación Zod, para que el formulario lo muestre en el campo.
  if ('error' in resultado) {
    throw AppError.badRequest(resultado.error, { campos: [{ ruta: 'body.valor', mensaje: resultado.error }] });
  }

  return enTransaccion(async (conn) => {
    const filas = await bloquearParametros(conn, [clave, 'folio_ultimo_emitido']);
    const actual = filas.get(clave);
    if (!actual) throw AppError.notFound('El parámetro no existe o no es configurable');

    if (clave === 'folio_consecutivo') {
      const ultimo = Number(filas.get('folio_ultimo_emitido')?.valor ?? 0);
      if (Number(resultado.valor) <= ultimo) {
        throw AppError.conflict(
          `El consecutivo debe ser mayor que el último folio emitido (${ultimo}). El mínimo permitido es ${ultimo + 1}.`,
          'CONFLICT',
          { ultimo_emitido: ultimo, minimo_permitido: ultimo + 1 },
        );
      }
    }

    await actualizarValor(conn, clave, resultado.valor);
    return { ...actual, valor: resultado.valor };
  });
};

/** Lo que React puede leer sin sesión. Si falta una fila, 500: la BD está incompleta. */
export const consultarParametrosPublicos = async (): Promise<ParametrosPublicosDTO> => {
  const valores = await leerValores(['asistencia_minima', 'tamano_maximo_mb']);
  const asistencia = valores.get('asistencia_minima');
  const tamano = valores.get('tamano_maximo_mb');
  if (asistencia === undefined || tamano === undefined) {
    throw new Error('Faltan parámetros públicos en PARAMETRO_SISTEMA (ejecuta database/schema.sql)');
  }
  return { asistencia_minima: Number(asistencia), tamano_maximo_mb: Number(tamano) };
};
