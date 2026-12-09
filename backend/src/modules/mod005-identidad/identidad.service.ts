/**
 * MOD-005 · Identidad — Reglas de negocio de cuentas e inicio de sesión.
 *
 * Cuando llega aquí, los datos ya pasaron la validación de FORMA con Zod
 * (validate.middleware). Esta capa aplica las reglas que dependen de la BD:
 *   1. Correo y matrícula no deben existir → 409 CONFLICT.
 *   2. La contraseña se guarda como hash BCrypt (costo BCRYPT_COST >= 10).
 *   3. Se devuelve el usuario público (UsuarioDTO), jamás el hash.
 */
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../../config/env';
import type {
  CrearUsuarioRequest,
  LoginRequest,
  RegistroRequest,
  Rol,
  UsuarioDTO,
} from '../../schemas/api.contracts';
import { AppError } from '../../types/http.types';
import {
  buscarDuplicados,
  buscarPorCorreo,
  type UsuarioConHash,
  insertarUsuario,
  listarUsuarios as listarUsuariosRepo,
  type Duplicados,
  type FiltrosUsuarios,
} from './identidad.repository';

const MENSAJE_CORREO_DUPLICADO = 'Este correo ya está registrado';
const MENSAJE_MATRICULA_DUPLICADA = 'Esta matrícula ya está registrada';

/** 409 con el detalle por campo, en el mismo formato que los errores de Zod. */
const errorDuplicado = (dup: Duplicados): AppError => {
  const campos = [
    ...(dup.correo
      ? [{ ruta: 'body.correo', mensaje: MENSAJE_CORREO_DUPLICADO, codigo: 'duplicado' }]
      : []),
    ...(dup.matricula
      ? [{ ruta: 'body.matricula', mensaje: MENSAJE_MATRICULA_DUPLICADA, codigo: 'duplicado' }]
      : []),
  ];
  const message =
    dup.correo && dup.matricula
      ? 'El correo y la matrícula ya están registrados'
      : dup.correo
        ? MENSAJE_CORREO_DUPLICADO
        : MENSAJE_MATRICULA_DUPLICADA;
  return AppError.conflict(message, 'CONFLICT', { campos });
};

/**
 * Si dos registros iguales llegan al mismo tiempo, ambos pueden pasar la
 * verificación previa; el UNIQUE de MySQL rechaza al segundo con ER_DUP_ENTRY.
 * Aquí lo traducimos al mismo 409 detallado usando el nombre de la llave.
 */
const duplicadoDesdeMysql = (err: unknown): Duplicados | null => {
  if (typeof err !== 'object' || err === null) return null;
  const { code, sqlMessage } = err as { code?: unknown; sqlMessage?: unknown };
  if (code !== 'ER_DUP_ENTRY' || typeof sqlMessage !== 'string') return null;
  return {
    correo: sqlMessage.includes('UK_usuario_correo'),
    matricula: sqlMessage.includes('UK_usuario_matricula'),
  };
};

/** Único punto donde se hashea una contraseña (registro, alta y recuperación). */
export const hashContrasena = (contrasena: string): Promise<string> => bcrypt.hash(contrasena, env.BCRYPT_COST);

interface DatosCuenta {
  nombre: string;
  correo: string;
  contrasena: string;
  matricula: string | null;
  rol: Rol;
}

/**
 * Crea una cuenta: verifica duplicados, hashea con BCrypt e inserta.
 * Lo comparten el autorregistro (solo Alumno) y el alta por Administrador.
 */
const crearCuenta = async (datos: DatosCuenta): Promise<UsuarioDTO> => {
  const dup = await buscarDuplicados(datos.correo, datos.matricula);
  if (dup.correo || dup.matricula) throw errorDuplicado(dup);

  const contrasena_hash = await hashContrasena(datos.contrasena);

  let id_usuario: number;
  try {
    id_usuario = await insertarUsuario({
      matricula: datos.matricula,
      nombre: datos.nombre,
      correo: datos.correo,
      contrasena_hash,
      rol: datos.rol,
    });
  } catch (err) {
    const dupCarrera = duplicadoDesdeMysql(err);
    if (dupCarrera && (dupCarrera.correo || dupCarrera.matricula)) throw errorDuplicado(dupCarrera);
    throw err; // Cualquier otro error lo maneja error.middleware
  }

  return {
    id_usuario,
    matricula: datos.matricula,
    nombre: datos.nombre,
    correo: datos.correo,
    rol: datos.rol,
    activo: true,
  };
};

/** Autorregistro público. El esquema Zod ya garantizó que rol === 'Alumno'. */
export const registrarAlumno = (datos: RegistroRequest): Promise<UsuarioDTO> => crearCuenta(datos);

/** Solo el Alumno está obligado a usar el correo del dominio institucional. */
export const esCorreoInstitucional = (correo: string): boolean =>
  correo.toLowerCase().endsWith(`@${env.CORREO_DOMINIO_INSTITUCIONAL.toLowerCase()}`);

export const MENSAJE_CORREO_ALUMNO = `El correo del Alumno debe ser @${env.CORREO_DOMINIO_INSTITUCIONAL}`;

/**
 * Alta por Administrador (POST /usuarios): único camino para crear Docente, Personal o Administrador.
 * Docente, Personal y Administrador aceptan cualquier dominio; el Alumno, solo el institucional.
 */
export const crearUsuario = (datos: CrearUsuarioRequest): Promise<UsuarioDTO> => {
  if (datos.rol === 'Alumno' && !esCorreoInstitucional(datos.correo)) {
    return Promise.reject(
      AppError.badRequest(MENSAJE_CORREO_ALUMNO, {
        campos: [{ ruta: 'body.correo', mensaje: MENSAJE_CORREO_ALUMNO, codigo: 'custom' }],
      }),
    );
  }
  return crearCuenta({ ...datos, matricula: datos.matricula ?? null });
};

export const listarUsuarios = (filtros: FiltrosUsuarios) => listarUsuariosRepo(filtros);

/* ---- Inicio de sesión (SCRUM-15) -------------------------------------------- */

/**
 * Bloqueo por fuerza bruta (RNF-004): 5 contraseñas incorrectas en 15 min
 * bloquean ese correo durante 15 min → 429.
 * Se guarda en memoria del proceso: se reinicia al reiniciar el servidor y no se
 * comparte entre varias instancias (suficiente para un solo contenedor backend).
 */
const MAX_INTENTOS = 5;
const VENTANA_MS = 15 * 60 * 1000;
const intentosFallidos = new Map<string, { fallos: number; desde: number; bloqueadoHasta: number }>();

const verificarBloqueo = (correo: string): void => {
  const registro = intentosFallidos.get(correo);
  if (!registro) return;
  const ahora = Date.now();
  if (registro.bloqueadoHasta > ahora) {
    const minutos = Math.ceil((registro.bloqueadoHasta - ahora) / 60_000);
    throw new AppError(
      429,
      'TOO_MANY_REQUESTS',
      `Demasiados intentos fallidos. Intenta de nuevo en ${minutos} minuto${minutos === 1 ? '' : 's'}.`,
    );
  }
  if (ahora - registro.desde > VENTANA_MS) intentosFallidos.delete(correo);
};

const registrarFallo = (correo: string): void => {
  const ahora = Date.now();
  const previo = intentosFallidos.get(correo);
  const registro =
    previo && ahora - previo.desde <= VENTANA_MS ? previo : { fallos: 0, desde: ahora, bloqueadoHasta: 0 };
  // Entran también correos sin cuenta: se descartan los vencidos para que el mapa no crezca sin control.
  if (intentosFallidos.size >= 10_000) {
    for (const [c, r] of intentosFallidos) {
      if (ahora - r.desde > VENTANA_MS && r.bloqueadoHasta <= ahora) intentosFallidos.delete(c);
    }
  }
  registro.fallos += 1;
  if (registro.fallos >= MAX_INTENTOS) registro.bloqueadoHasta = ahora + VENTANA_MS;
  intentosFallidos.set(correo, registro);
};

/** Al restablecer la contraseña se olvidan los intentos fallidos anteriores. */
export const quitarBloqueo = (correo: string): void => {
  intentosFallidos.delete(correo);
};

/** Sin cuenta se compara contra este hash: se tarda lo mismo que con una contraseña incorrecta. */
export const hashRelleno = bcrypt.hash(randomBytes(8).toString('hex'), env.BCRYPT_COST);

/**
 * Verifica credenciales. La contraseña se compara SIEMPRE contra el hash BCrypt
 * (bcrypt.compare); nunca se guarda ni se compara en texto plano. Cuenta inexistente y
 * contraseña incorrecta dan el mismo error. El hash devuelto es solo para firmar la sesión.
 */
export const iniciarSesion = async (datos: LoginRequest): Promise<UsuarioConHash> => {
  verificarBloqueo(datos.correo);

  const usuario = await buscarPorCorreo(datos.correo);
  const coincide = await bcrypt.compare(datos.contrasena, usuario?.contrasena_hash ?? (await hashRelleno));
  if (!usuario || !coincide) {
    registrarFallo(datos.correo); // también sin cuenta: el 429 tampoco debe revelarla
    throw new AppError(401, 'UNAUTHENTICATED', 'Correo o contraseña incorrectos.');
  }

  if (!usuario.activo) {
    throw AppError.forbidden('Tu cuenta está desactivada. Contacta al administrador.');
  }

  // Solo el Alumno debe entrar con el correo institucional (se revisa tras validar la contraseña).
  if (usuario.rol === 'Alumno' && !esCorreoInstitucional(usuario.correo)) {
    throw AppError.forbidden(`Los alumnos deben iniciar sesión con su correo @${env.CORREO_DOMINIO_INSTITUCIONAL}.`);
  }

  intentosFallidos.delete(datos.correo);
  return usuario;
};
