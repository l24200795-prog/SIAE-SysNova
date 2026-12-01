/**
 * MOD-002 · Configuración — Acceso a datos de SOLICITUD_RESPONSABLE (SCRUM-33).
 * Solo SQL parametrizado. Las escrituras van dentro de la transacción del servicio.
 */
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../config/db';
import type { EstadoActividad, EstadoSolicitud, SolicitudResponsableDTO } from '../../schemas/api.contracts';

interface SolicitudRow extends RowDataPacket {
  id_solicitud: number;
  id_actividad: number;
  actividad_nombre: string;
  id_docente: number;
  docente_nombre: string;
  docente_correo: string;
  estado: EstadoSolicitud;
  fecha_solicitud: Date;
  fecha_resolucion: Date | null;
}

const SELECT_SOLICITUD = `
  SELECT s.id_solicitud, s.id_actividad, a.nombre AS actividad_nombre,
         s.id_docente, u.nombre AS docente_nombre, u.correo AS docente_correo,
         s.estado, s.fecha_solicitud, s.fecha_resolucion
    FROM SOLICITUD_RESPONSABLE s
    JOIN ACTIVIDAD a ON a.id_actividad = s.id_actividad
    JOIN USUARIO u   ON u.id_usuario = s.id_docente`;

const aDTO = (r: SolicitudRow): SolicitudResponsableDTO => ({
  id_solicitud: r.id_solicitud,
  id_actividad: r.id_actividad,
  actividad_nombre: r.actividad_nombre,
  docente: { id_usuario: r.id_docente, nombre: r.docente_nombre, correo: r.docente_correo },
  estado: r.estado,
  fecha_solicitud: r.fecha_solicitud.toISOString(),
  fecha_resolucion: r.fecha_resolucion ? r.fecha_resolucion.toISOString() : null,
});

export const listarSolicitudes = async (estado?: EstadoSolicitud): Promise<SolicitudResponsableDTO[]> => {
  const [rows] = estado
    ? await pool.execute<SolicitudRow[]>(`${SELECT_SOLICITUD} WHERE s.estado = ? ORDER BY s.fecha_solicitud ASC`, [estado])
    : await pool.execute<SolicitudRow[]>(`${SELECT_SOLICITUD} ORDER BY s.fecha_solicitud DESC`);
  return rows.map(aDTO);
};

export const listarDelDocente = async (id_docente: number): Promise<SolicitudResponsableDTO[]> => {
  const [rows] = await pool.execute<SolicitudRow[]>(
    `${SELECT_SOLICITUD} WHERE s.id_docente = ? ORDER BY s.fecha_solicitud DESC`,
    [id_docente],
  );
  return rows.map(aDTO);
};

export const buscarSolicitud = async (
  conn: PoolConnection,
  id_solicitud: number,
): Promise<SolicitudResponsableDTO | null> => {
  const [rows] = await conn.execute<SolicitudRow[]>(`${SELECT_SOLICITUD} WHERE s.id_solicitud = ?`, [id_solicitud]);
  return rows[0] ? aDTO(rows[0]) : null;
};

/** Bloquea la actividad: serializa solicitudes y aprobaciones del mismo taller. */
export const bloquearActividad = async (
  conn: PoolConnection,
  id_actividad: number,
): Promise<{ id_responsable: number | null; estado: EstadoActividad } | null> => {
  const [rows] = await conn.execute<(RowDataPacket & { id_responsable: number | null; estado: EstadoActividad })[]>(
    'SELECT id_responsable, estado FROM ACTIVIDAD WHERE id_actividad = ? FOR UPDATE',
    [id_actividad],
  );
  return rows[0] ?? null;
};

export const bloquearSolicitud = async (
  conn: PoolConnection,
  id_solicitud: number,
): Promise<{ id_actividad: number; id_docente: number; estado: EstadoSolicitud } | null> => {
  const [rows] = await conn.execute<
    (RowDataPacket & { id_actividad: number; id_docente: number; estado: EstadoSolicitud })[]
  >('SELECT id_actividad, id_docente, estado FROM SOLICITUD_RESPONSABLE WHERE id_solicitud = ? FOR UPDATE', [id_solicitud]);
  return rows[0] ?? null;
};

/** Sin bloqueo: solo para saber qué actividad bloquear primero. */
export const leerActividadDeSolicitud = async (conn: PoolConnection, id_solicitud: number): Promise<number | null> => {
  const [rows] = await conn.execute<(RowDataPacket & { id_actividad: number })[]>(
    'SELECT id_actividad FROM SOLICITUD_RESPONSABLE WHERE id_solicitud = ?',
    [id_solicitud],
  );
  return rows[0]?.id_actividad ?? null;
};

export const tienePendiente = async (conn: PoolConnection, id_actividad: number, id_docente: number): Promise<boolean> => {
  const [rows] = await conn.execute<RowDataPacket[]>(
    "SELECT 1 FROM SOLICITUD_RESPONSABLE WHERE id_actividad = ? AND id_docente = ? AND estado = 'Pendiente' LIMIT 1",
    [id_actividad, id_docente],
  );
  return rows.length > 0;
};

export const insertarSolicitud = async (conn: PoolConnection, id_actividad: number, id_docente: number): Promise<number> => {
  const [res] = await conn.execute<ResultSetHeader>(
    'INSERT INTO SOLICITUD_RESPONSABLE (id_actividad, id_docente) VALUES (?, ?)',
    [id_actividad, id_docente],
  );
  return res.insertId;
};

export const resolverSolicitud = async (
  conn: PoolConnection,
  id_solicitud: number,
  estado: 'Aprobada' | 'Rechazada',
  id_admin: number,
): Promise<void> => {
  await conn.execute(
    'UPDATE SOLICITUD_RESPONSABLE SET estado = ?, fecha_resolucion = NOW(), id_resuelve = ? WHERE id_solicitud = ?',
    [estado, id_admin, id_solicitud],
  );
};

/** Al aprobar una, las demás pendientes del mismo taller quedan rechazadas. */
export const rechazarOtrasPendientes = async (
  conn: PoolConnection,
  id_actividad: number,
  id_solicitud_aprobada: number,
  id_admin: number,
): Promise<void> => {
  await conn.execute(
    `UPDATE SOLICITUD_RESPONSABLE SET estado = 'Rechazada', fecha_resolucion = NOW(), id_resuelve = ?
      WHERE id_actividad = ? AND estado = 'Pendiente' AND id_solicitud <> ?`,
    [id_admin, id_actividad, id_solicitud_aprobada],
  );
};

export const asignarResponsable = async (conn: PoolConnection, id_actividad: number, id_docente: number): Promise<void> => {
  await conn.execute('UPDATE ACTIVIDAD SET id_responsable = ? WHERE id_actividad = ?', [id_docente, id_actividad]);
};

export const docenteActivo = async (conn: PoolConnection, id_usuario: number): Promise<boolean> => {
  const [rows] = await conn.execute<RowDataPacket[]>(
    "SELECT 1 FROM USUARIO WHERE id_usuario = ? AND rol = 'Docente' AND activo = TRUE",
    [id_usuario],
  );
  return rows.length > 0;
};
