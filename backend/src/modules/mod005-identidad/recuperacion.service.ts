/**
 * MOD-005 · Identidad — Recuperación de contraseña por correo (SCRUM-16).
 *
 *   1. solicitarCodigo:  genera un código de 6 dígitos y lo envía por correo. La
 *      respuesta es siempre la misma y el trabajo se hace DESPUÉS de responder,
 *      así ni el texto ni la demora revelan si la cuenta existe.
 *   2. verificarCodigo:  código correcto → token aleatorio de un solo uso.
 *   3. restablecer:      token válido → nueva contraseña (mismo BCrypt del registro)
 *      y correo de aviso de que la contraseña cambió (sin incluirla).
 *
 * En la BD solo hay hashes: BCrypt para el código (6 dígitos, se puede adivinar
 * por fuerza bruta) y SHA-256 para el token (256 bits aleatorios).
 */
import { createHash, randomBytes, randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { enTransaccion } from '../../config/db';
import { env } from '../../config/env';
import { AppError } from '../../types/http.types';
import { actualizarContrasena, buscarPorCorreo } from './identidad.repository';
import { hashContrasena, hashRelleno, quitarBloqueo } from './identidad.service';
import { correoConfigurado, ErrorCorreo } from '../../config/correo';
import { enviarAvisoCambio, enviarCodigo } from './recuperacion.correo';
import {
  bloquearUsuario,
  buscarCodigoVigente,
  buscarTokenVigente,
  buscarUsuarioPorToken,
  contarSolicitudes,
  insertarRecuperacion,
  invalidarRecuperacion,
  invalidarVigentes,
  marcarUsado,
  marcarVerificado,
  registrarIntentoFallido,
} from './recuperacion.repository';

const VIGENCIA_MIN = 10; // del código y, una vez verificado, del token
const MAX_INTENTOS = 5;
const ESPERA_S = 60;
const MAX_POR_HORA = 5;

const MENSAJE_SOLICITUD =
  'Si el correo pertenece a una cuenta activa, recibirás un código de recuperación. Revisa también la carpeta de spam.';
const MENSAJE_CODIGO = 'El código es incorrecto o ya no es válido. Revísalo o solicita uno nuevo.';
const MENSAJE_TOKEN = 'La verificación ya no es válida. Solicita un nuevo código.';

const sha256 = (valor: string): string => createHash('sha256').update(valor).digest('hex');

const procesarSolicitud = async (correo: string): Promise<void> => {
  const usuario = await buscarPorCorreo(correo);
  if (!usuario?.activo) return;

  const codigo = randomInt(0, 1_000_000).toString().padStart(6, '0');
  const codigo_hash = await bcrypt.hash(codigo, env.BCRYPT_COST);

  const id = await enTransaccion(async (conn) => {
    if (!(await bloquearUsuario(conn, usuario.id_usuario))) return null;
    const { ultimaHora, enEspera } = await contarSolicitudes(conn, usuario.id_usuario, ESPERA_S);
    if (enEspera > 0 || ultimaHora >= MAX_POR_HORA) return null; // en silencio: la respuesta no cambia
    await invalidarVigentes(conn, usuario.id_usuario);
    return insertarRecuperacion(conn, usuario.id_usuario, codigo_hash, VIGENCIA_MIN);
  });
  if (id === null) return;

  try {
    await enviarCodigo(usuario.correo, codigo, VIGENCIA_MIN);
  } catch (err) {
    await invalidarRecuperacion(id);
    throw err;
  }
};

export const solicitarCodigo = (correo: string): { mensaje: string } => {
  // No depende del correo, así que no revela nada de la cuenta.
  if (!correoConfigurado()) {
    throw new AppError(503, 'INTERNAL_ERROR', 'La recuperación de contraseña no está disponible por el momento.');
  }
  procesarSolicitud(correo).catch((err: unknown) => {
    if (err instanceof ErrorCorreo) return; // enviarCorreo ya lo registró
    // eslint-disable-next-line no-console
    console.error('[SIAE] Falló la solicitud de recuperación:', err instanceof Error ? err.message : err);
  });
  return { mensaje: MENSAJE_SOLICITUD };
};

const codigoInvalido = () =>
  AppError.badRequest(MENSAJE_CODIGO, { campos: [{ ruta: 'body.codigo', mensaje: MENSAJE_CODIGO, codigo: 'custom' }] });

export const verificarCodigo = async (correo: string, codigo: string): Promise<{ token: string }> => {
  const usuario = await buscarPorCorreo(correo);
  if (!usuario) {
    await bcrypt.compare(codigo, await hashRelleno);
    throw codigoInvalido();
  }

  // Devuelve null (no lanza) si falla: así el intento fallido sí se confirma con COMMIT.
  const token = await enTransaccion(async (conn) => {
    const activo = await bloquearUsuario(conn, usuario.id_usuario);
    const vigente = activo ? await buscarCodigoVigente(conn, usuario.id_usuario) : null;
    const coincide = await bcrypt.compare(codigo, vigente?.codigo_hash ?? (await hashRelleno));
    if (!vigente) return null;
    if (!coincide) {
      await registrarIntentoFallido(conn, vigente.id_recuperacion, MAX_INTENTOS);
      return null;
    }
    const nuevo = randomBytes(32).toString('hex');
    await marcarVerificado(conn, vigente.id_recuperacion, sha256(nuevo), VIGENCIA_MIN);
    return nuevo;
  });
  if (!token) throw codigoInvalido();
  return { token };
};

export const restablecer = async (token: string, contrasena: string): Promise<{ mensaje: string }> => {
  const token_hash = sha256(token);
  const id_usuario = await buscarUsuarioPorToken(token_hash);
  if (!id_usuario) throw AppError.badRequest(MENSAJE_TOKEN);

  const correo = await enTransaccion(async (conn) => {
    const usuario = await bloquearUsuario(conn, id_usuario);
    const id_recuperacion = usuario ? await buscarTokenVigente(conn, token_hash) : null;
    if (!usuario || !id_recuperacion) throw AppError.badRequest(MENSAJE_TOKEN);
    await actualizarContrasena(conn, id_usuario, await hashContrasena(contrasena));
    await marcarUsado(conn, id_recuperacion);
    await invalidarVigentes(conn, id_usuario);
    return usuario.correo;
  });
  quitarBloqueo(correo); // los intentos con la contraseña olvidada ya no cuentan
  void enviarAvisoCambio(correo); // en segundo plano: si falla, la contraseña ya cambió igual
  return { mensaje: 'Tu contraseña se actualizó. Ya puedes iniciar sesión.' };
};
