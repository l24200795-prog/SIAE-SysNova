/**
 * MOD-002 · Configuración — Acceso a datos de PARAMETRO_SISTEMA (SCRUM-25).
 *
 * Solo SQL parametrizado (mysql2). Las actualizaciones van en transacción con
 * SELECT ... FOR UPDATE para que la validación del folio (comparar contra el
 * último emitido) y la escritura ocurran sin que otra petición se cuele en medio.
 */
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import type { ParametroDTO } from '../../schemas/api.contracts';

interface ParametroRow extends RowDataPacket {
  clave: string;
  valor: string;
  descripcion: string | null;
}

const aDTO = (r: ParametroRow): ParametroDTO => ({ clave: r.clave, valor: r.valor, descripcion: r.descripcion });

/** Todos los parámetros, ordenados por clave. */
export const listarParametros = async (): Promise<ParametroDTO[]> => {
  const [rows] = await pool.execute<ParametroRow[]>(
    'SELECT clave, valor, descripcion FROM PARAMETRO_SISTEMA ORDER BY clave',
  );
  return rows.map(aDTO);
};

/** Valores de las claves indicadas (las que no existan simplemente no aparecen). */
export const leerValores = async (claves: readonly string[]): Promise<Map<string, string>> => {
  if (claves.length === 0) return new Map();
  const [rows] = await pool.execute<ParametroRow[]>(
    `SELECT clave, valor FROM PARAMETRO_SISTEMA WHERE clave IN (${claves.map(() => '?').join(', ')})`,
    [...claves],
  );
  return new Map(rows.map((r) => [r.clave, r.valor]));
};

/** Lee y BLOQUEA las filas indicadas dentro de la transacción de `conn`. */
export const bloquearParametros = async (
  conn: PoolConnection,
  claves: readonly string[],
): Promise<Map<string, ParametroDTO>> => {
  const [rows] = await conn.execute<ParametroRow[]>(
    `SELECT clave, valor, descripcion FROM PARAMETRO_SISTEMA
      WHERE clave IN (${claves.map(() => '?').join(', ')}) FOR UPDATE`,
    [...claves],
  );
  return new Map(rows.map((r) => [r.clave, aDTO(r)]));
};

export const actualizarValor = async (conn: PoolConnection, clave: string, valor: string): Promise<void> => {
  await conn.execute('UPDATE PARAMETRO_SISTEMA SET valor = ? WHERE clave = ?', [valor, clave]);
};

/** Ejecuta `trabajo` en una transacción: COMMIT si termina bien, ROLLBACK si lanza. */
export const enTransaccion = async <T>(trabajo: (conn: PoolConnection) => Promise<T>): Promise<T> => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const resultado = await trabajo(conn);
    await conn.commit();
    return resultado;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};
