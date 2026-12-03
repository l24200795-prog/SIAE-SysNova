/**
 * MOD-005 · Identidad — Acceso a datos de RECUPERACION_CONTRASENA (SCRUM-16).
 *
 * Solo SQL parametrizado. Las fechas se calculan con el reloj de MySQL. Todas
 * las escrituras van con el USUARIO bloqueado (bloquearUsuario), que serializa
 * las peticiones simultáneas de la misma cuenta.
 */
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';

/** Debe ser la PRIMERA consulta de la transacción. null = no existe o está inactivo. */
export const bloquearUsuario = async (conn: PoolConnection, id_usuario: number): Promise<{ correo: string } | null> => {
  const [rows] = await conn.execute<(RowDataPacket & { correo: string })[]>(
    'SELECT correo FROM USUARIO WHERE id_usuario = ? AND activo = TRUE FOR UPDATE',
    [id_usuario],
  );
  return rows[0] ?? null;
};

/** Solicitudes de la última hora y del último lapso de espera. */
export const contarSolicitudes = async (
  conn: PoolConnection,
  id_usuario: number,
  espera_s: number,
): Promise<{ ultimaHora: number; enEspera: number }> => {
  const [rows] = await conn.execute<(RowDataPacket & { ultima_hora: number; en_espera: number | string | null })[]>(
    `SELECT COUNT(*) AS ultima_hora, SUM(fecha_creacion > NOW() - INTERVAL ? SECOND) AS en_espera
       FROM RECUPERACION_CONTRASENA
      WHERE id_usuario = ? AND fecha_creacion > NOW() - INTERVAL 1 HOUR`,
    [espera_s, id_usuario],
  );
  return { ultimaHora: Number(rows[0]?.ultima_hora ?? 0), enEspera: Number(rows[0]?.en_espera ?? 0) };
};

/** Un código nuevo (o un cambio de contraseña) anula los anteriores. */
export const invalidarVigentes = async (conn: PoolConnection, id_usuario: number): Promise<void> => {
  await conn.execute(
    "UPDATE RECUPERACION_CONTRASENA SET estado = 'Invalidado' WHERE id_usuario = ? AND estado IN ('Pendiente', 'Verificado')",
    [id_usuario],
  );
};

export const insertarRecuperacion = async (
  conn: PoolConnection,
  id_usuario: number,
  codigo_hash: string,
  minutos: number,
): Promise<number> => {
  const [res] = await conn.execute<ResultSetHeader>(
    `INSERT INTO RECUPERACION_CONTRASENA (id_usuario, codigo_hash, fecha_expiracion)
     VALUES (?, ?, NOW() + INTERVAL ? MINUTE)`,
    [id_usuario, codigo_hash, minutos],
  );
  return res.insertId;
};

/** El envío del correo falló: el código nunca llegó, así que deja de valer. */
export const invalidarRecuperacion = async (id_recuperacion: number): Promise<void> => {
  await pool.execute(
    "UPDATE RECUPERACION_CONTRASENA SET estado = 'Invalidado' WHERE id_recuperacion = ? AND estado = 'Pendiente'",
    [id_recuperacion],
  );
};

export interface CodigoVigente {
  id_recuperacion: number;
  codigo_hash: string;
  intentos: number;
}

export const buscarCodigoVigente = async (conn: PoolConnection, id_usuario: number): Promise<CodigoVigente | null> => {
  const [rows] = await conn.execute<(RowDataPacket & CodigoVigente)[]>(
    `SELECT id_recuperacion, codigo_hash, intentos FROM RECUPERACION_CONTRASENA
      WHERE id_usuario = ? AND estado = 'Pendiente' AND fecha_expiracion > NOW()
      ORDER BY id_recuperacion DESC LIMIT 1`,
    [id_usuario],
  );
  return rows[0] ?? null;
};

/** Suma un intento fallido; al llegar al máximo el código queda invalidado. */
export const registrarIntentoFallido = async (
  conn: PoolConnection,
  id_recuperacion: number,
  max_intentos: number,
): Promise<void> => {
  // MySQL evalúa las asignaciones de izquierda a derecha: "estado" ya ve el intento sumado.
  await conn.execute(
    `UPDATE RECUPERACION_CONTRASENA
        SET intentos = intentos + 1, estado = IF(intentos >= ?, 'Invalidado', estado)
      WHERE id_recuperacion = ?`,
    [max_intentos, id_recuperacion],
  );
};

export const marcarVerificado = async (
  conn: PoolConnection,
  id_recuperacion: number,
  token_hash: string,
  minutos: number,
): Promise<void> => {
  await conn.execute(
    `UPDATE RECUPERACION_CONTRASENA
        SET estado = 'Verificado', token_hash = ?, fecha_expiracion = NOW() + INTERVAL ? MINUTE
      WHERE id_recuperacion = ?`,
    [token_hash, minutos, id_recuperacion],
  );
};

/** Sin bloqueo: solo para saber qué usuario bloquear primero. */
export const buscarUsuarioPorToken = async (token_hash: string): Promise<number | null> => {
  const [rows] = await pool.execute<(RowDataPacket & { id_usuario: number })[]>(
    'SELECT id_usuario FROM RECUPERACION_CONTRASENA WHERE token_hash = ?',
    [token_hash],
  );
  return rows[0]?.id_usuario ?? null;
};

export const buscarTokenVigente = async (conn: PoolConnection, token_hash: string): Promise<number | null> => {
  const [rows] = await conn.execute<(RowDataPacket & { id_recuperacion: number })[]>(
    `SELECT id_recuperacion FROM RECUPERACION_CONTRASENA
      WHERE token_hash = ? AND estado = 'Verificado' AND fecha_expiracion > NOW()`,
    [token_hash],
  );
  return rows[0]?.id_recuperacion ?? null;
};

export const marcarUsado = async (conn: PoolConnection, id_recuperacion: number): Promise<void> => {
  await conn.execute("UPDATE RECUPERACION_CONTRASENA SET estado = 'Usado' WHERE id_recuperacion = ?", [id_recuperacion]);
};
