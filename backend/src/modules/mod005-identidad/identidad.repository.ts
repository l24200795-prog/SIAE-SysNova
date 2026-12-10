/**
 * MOD-005 · Identidad — Acceso a datos de USUARIO (SQL con mysql2).
 *
 * Esta capa SOLO habla con la base de datos. No conoce HTTP ni reglas de
 * negocio. Todas las consultas son parametrizadas (los "?" se rellenan de
 * forma segura por mysql2), nunca se concatenan valores en el SQL.
 */
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import type { Rol, UsuarioDTO } from '../../schemas/api.contracts';

export interface NuevoUsuario {
  matricula: string | null;
  nombre: string;
  correo: string;
  contrasena_hash: string;
  rol: Rol;
}

export interface Duplicados {
  correo: boolean;
  matricula: boolean;
}

interface DuplicadoRow extends RowDataPacket {
  correo: string;
  matricula: string | null;
}

/** Indica si ya existe un usuario con ese correo y/o esa matrícula. */
export const buscarDuplicados = async (
  correo: string,
  matricula: string | null,
): Promise<Duplicados> => {
  const [rows] = await pool.execute<DuplicadoRow[]>(
    'SELECT correo, matricula FROM USUARIO WHERE correo = ? OR matricula = ? LIMIT 2',
    [correo, matricula],
  );
  return {
    correo: rows.some((r) => r.correo === correo),
    matricula: matricula !== null && rows.some((r) => r.matricula === matricula),
  };
};

/** Inserta el usuario y devuelve su id_usuario generado. */
export const insertarUsuario = async (usuario: NuevoUsuario): Promise<number> => {
  const [result] = await pool.execute<ResultSetHeader>(
    'INSERT INTO USUARIO (matricula, nombre, correo, contrasena_hash, rol) VALUES (?, ?, ?, ?, ?)',
    [usuario.matricula, usuario.nombre, usuario.correo, usuario.contrasena_hash, usuario.rol],
  );
  return result.insertId;
};

/* ---- Inicio de sesión y administración de usuarios (SCRUM-15 / SCRUM-17) ---- */

interface UsuarioRow extends RowDataPacket {
  id_usuario: number;
  matricula: string | null;
  nombre: string;
  correo: string;
  contrasena_hash: string;
  rol: Rol;
  activo: number; // BOOLEAN de MySQL = TINYINT(1)
}

/** Usuario con su hash: SOLO para uso interno del servicio (login). Nunca se responde tal cual. */
export type UsuarioConHash = UsuarioDTO & { contrasena_hash: string };

const COLUMNAS_PUBLICAS = 'id_usuario, matricula, nombre, correo, rol, activo';

const aUsuarioDTO = (r: UsuarioRow): UsuarioDTO => ({
  id_usuario: r.id_usuario,
  matricula: r.matricula,
  nombre: r.nombre,
  correo: r.correo,
  rol: r.rol,
  activo: Boolean(r.activo),
});

/** Busca por correo (incluye el hash para compararlo con BCrypt). */
export const buscarPorCorreo = async (correo: string): Promise<UsuarioConHash | null> => {
  const [rows] = await pool.execute<UsuarioRow[]>(
    `SELECT ${COLUMNAS_PUBLICAS}, contrasena_hash FROM USUARIO WHERE correo = ? LIMIT 1`,
    [correo],
  );
  return rows[0] ? { ...aUsuarioDTO(rows[0]), contrasena_hash: rows[0].contrasena_hash } : null;
};

/** Busca por id. Lo usa requireAuth para confirmar que la cuenta sigue activa, con el mismo rol y contraseña. */
export const buscarPorId = async (id_usuario: number): Promise<UsuarioConHash | null> => {
  const [rows] = await pool.execute<UsuarioRow[]>(
    `SELECT ${COLUMNAS_PUBLICAS}, contrasena_hash FROM USUARIO WHERE id_usuario = ? LIMIT 1`,
    [id_usuario],
  );
  return rows[0] ? { ...aUsuarioDTO(rows[0]), contrasena_hash: rows[0].contrasena_hash } : null;
};

/** Cambia solo el hash (recuperación de contraseña, SCRUM-16), dentro de la transacción del servicio. */
export const actualizarContrasena = async (
  conn: PoolConnection,
  id_usuario: number,
  contrasena_hash: string,
): Promise<void> => {
  await conn.execute('UPDATE USUARIO SET contrasena_hash = ? WHERE id_usuario = ?', [contrasena_hash, id_usuario]);
};

export interface FiltrosUsuarios {
  page: number;
  limit: number;
  rol?: Rol;
  activo?: boolean;
  q?: string;
}

/** Lista paginada de usuarios (sin hash). Los filtros se agregan como fragmentos fijos + parámetros. */
export const listarUsuarios = async (
  f: FiltrosUsuarios,
): Promise<{ usuarios: UsuarioDTO[]; total: number }> => {
  const condiciones: string[] = [];
  const valores: unknown[] = [];
  if (f.rol) {
    condiciones.push('rol = ?');
    valores.push(f.rol);
  }
  if (f.activo !== undefined) {
    condiciones.push('activo = ?');
    valores.push(f.activo);
  }
  if (f.q) {
    condiciones.push('(nombre LIKE ? OR correo LIKE ? OR matricula LIKE ?)');
    const patron = `%${f.q}%`;
    valores.push(patron, patron, patron);
  }
  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

  // pool.query (no execute) porque MySQL 8 no acepta LIMIT/OFFSET como parámetros
  // de sentencia preparada; mysql2 sigue escapando los valores de forma segura.
  const [rows] = await pool.query<UsuarioRow[]>(
    `SELECT ${COLUMNAS_PUBLICAS} FROM USUARIO ${where} ORDER BY id_usuario DESC LIMIT ? OFFSET ?`,
    [...valores, f.limit, (f.page - 1) * f.limit],
  );
  const [conteo] = await pool.query<(RowDataPacket & { total: number })[]>(
    `SELECT COUNT(*) AS total FROM USUARIO ${where}`,
    valores,
  );
  return {
    usuarios: rows.map(aUsuarioDTO),
    total: Number(conteo[0]?.total ?? 0),
  };
};

/* ---- Edición y baja lógica de cuentas (SCRUM-17) ----------------------------- */

/** Lee y BLOQUEA la cuenta dentro de la transacción del servicio. */
export const bloquearUsuarioPorId = async (conn: PoolConnection, id_usuario: number): Promise<UsuarioDTO | null> => {
  const [rows] = await conn.execute<UsuarioRow[]>(
    `SELECT ${COLUMNAS_PUBLICAS} FROM USUARIO WHERE id_usuario = ? FOR UPDATE`,
    [id_usuario],
  );
  return rows[0] ? aUsuarioDTO(rows[0]) : null;
};

/** ¿Otra cuenta ya usa ese correo? */
export const correoEnUso = async (conn: PoolConnection, correo: string, excepto: number): Promise<boolean> => {
  const [rows] = await conn.execute<RowDataPacket[]>(
    'SELECT 1 FROM USUARIO WHERE correo = ? AND id_usuario <> ? LIMIT 1',
    [correo, excepto],
  );
  return rows.length > 0;
};

/** Nombre, correo y rol. La matrícula NO se toca nunca (RN-002). */
export const actualizarDatosUsuario = async (
  conn: PoolConnection,
  u: Pick<UsuarioDTO, 'id_usuario' | 'nombre' | 'correo' | 'rol'>,
): Promise<void> => {
  await conn.execute('UPDATE USUARIO SET nombre = ?, correo = ?, rol = ? WHERE id_usuario = ?', [
    u.nombre,
    u.correo,
    u.rol,
    u.id_usuario,
  ]);
};

/** Baja o reactivación lógica (RN-007): nunca DELETE. */
export const actualizarActivo = async (conn: PoolConnection, id_usuario: number, activo: boolean): Promise<void> => {
  await conn.execute('UPDATE USUARIO SET activo = ? WHERE id_usuario = ?', [activo, id_usuario]);
};

/* ---- Eliminación definitiva de cuentas --------------------------------------- */

/**
 * Registros que dependen de la cuenta (llaves foráneas hacia USUARIO).
 * Con cualquiera de ellos la cuenta NO se borra: se perdería el historial académico.
 * Las inscripciones Canceladas no cuentan: el alumno se dio de baja y no generan
 * crédito; se borran junto con la cuenta.
 */
const HISTORIAL_USUARIO = [
  {
    etiqueta: 'inscripciones activas o evaluadas',
    sql: "SELECT COUNT(*) AS n FROM INSCRIPCION WHERE id_alumno = ? AND estado <> 'Cancelada'",
  },
  { etiqueta: 'constancias', sql: 'SELECT COUNT(*) AS n FROM CONSTANCIA WHERE id_alumno = ? OR id_emisor = ?' },
  { etiqueta: 'talleres a su cargo', sql: 'SELECT COUNT(*) AS n FROM ACTIVIDAD WHERE id_responsable = ?' },
  { etiqueta: 'solicitudes de responsable', sql: 'SELECT COUNT(*) AS n FROM SOLICITUD_RESPONSABLE WHERE id_docente = ? OR id_resuelve = ?' },
  { etiqueta: 'materiales subidos', sql: 'SELECT COUNT(*) AS n FROM MATERIAL WHERE id_usuario_carga = ?' },
] as const;

/** Devuelve qué historial tiene la cuenta (vacío = se puede borrar). */
export const historialDeUsuario = async (conn: PoolConnection, id_usuario: number): Promise<string[]> => {
  const encontrados: string[] = [];
  for (const { etiqueta, sql } of HISTORIAL_USUARIO) {
    const params = Array.from({ length: (sql.match(/\?/g) ?? []).length }, () => id_usuario);
    const [rows] = await conn.execute<RowDataPacket[]>(sql, params);
    if (Number(rows[0]?.n ?? 0) > 0) encontrados.push(etiqueta);
  }
  return encontrados;
};

/**
 * Borra la cuenta junto con lo que no es historial: sus códigos de recuperación y
 * sus inscripciones Canceladas (con su AVANCE_ACADEMICO, que depende de ellas).
 */
export const eliminarUsuario = async (conn: PoolConnection, id_usuario: number): Promise<void> => {
  await conn.execute('DELETE FROM RECUPERACION_CONTRASENA WHERE id_usuario = ?', [id_usuario]);
  await conn.execute(
    `DELETE a FROM AVANCE_ACADEMICO a
       JOIN INSCRIPCION i ON i.id_inscripcion = a.id_inscripcion
      WHERE i.id_alumno = ? AND i.estado = 'Cancelada'`,
    [id_usuario],
  );
  await conn.execute("DELETE FROM INSCRIPCION WHERE id_alumno = ? AND estado = 'Cancelada'", [id_usuario]);
  await conn.execute('DELETE FROM USUARIO WHERE id_usuario = ?', [id_usuario]);
};

/**
 * IDs de los talleres (que no están dados de baja) de los que el usuario es
 * responsable. Es el permiso dinámico RN-008: el alumno promotor sigue siendo Alumno.
 */
export const listarActividadesResponsable = async (id_usuario: number): Promise<number[]> => {
  const [rows] = await pool.execute<(RowDataPacket & { id_actividad: number })[]>(
    "SELECT id_actividad FROM ACTIVIDAD WHERE id_responsable = ? AND estado <> 'Inactiva' ORDER BY id_actividad",
    [id_usuario],
  );
  return rows.map((r) => r.id_actividad);
};
