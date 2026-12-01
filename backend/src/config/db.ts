/**
 * SIAE - Pool de conexiones MySQL 8 (driver nativo mysql2, sin ORM).
 *
 * Un pool reutiliza conexiones abiertas en lugar de abrir una nueva por cada
 * petición. Se crea una sola vez y todos los repositorios lo importan.
 *
 * Reglas:
 *  - Usar SIEMPRE consultas parametrizadas (pool.execute(sql, [valores])),
 *    nunca concatenar valores en el SQL (previene inyección SQL).
 *  - Las credenciales salen de env.ts (backend/.env), nunca del código.
 */
import mysql, { type Pool, type PoolConnection } from 'mysql2/promise';
import { env } from './env';

export const pool: Pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  connectionLimit: env.DB_CONNECTION_LIMIT,
  waitForConnections: true,
  charset: 'utf8mb4',
});

/**
 * Ejecuta `trabajo` en una transacción con una conexión dedicada del pool:
 * COMMIT si termina bien, ROLLBACK si lanza (y el error se propaga).
 */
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

/** Cierra el pool en el apagado ordenado del servidor (server.ts). */
export const closePool = (): Promise<void> => pool.end();
