/**
 * Envío de correos de SIAE con Resend (API por HTTPS, puerto 443).
 * Funciona en Render Free, que bloquea las conexiones SMTP salientes.
 *
 * Todos los correos del sistema pasan por enviarCorreo(): las plantillas viven en
 * cada módulo (recuperacion.correo.ts, bienvenida.correo.ts) y solo arman
 * { to, subject, text, html }.
 *
 * Los registros de error NUNCA incluyen la API key, el contenido del correo
 * (códigos de verificación) ni el destinatario completo.
 */
import { Resend } from 'resend';
import { env } from './env';

/** Sin RESEND_API_KEY el servidor arranca, pero no envía correos. */
export const correoConfigurado = (): boolean => env.RESEND_API_KEY !== '';

const resend = correoConfigurado() ? new Resend(env.RESEND_API_KEY) : null;

export interface Correo {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Qué correo es; solo se usa en los registros de error. */
export type TipoCorreo = 'codigo-recuperacion' | 'aviso-cambio-contrasena' | 'bienvenida' | 'prueba';

/** Error de envío ya registrado en consola; su mensaje es seguro de mostrar. */
export class ErrorCorreo extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ErrorCorreo';
  }
}

/** "alumno@itpachuca.edu.mx" → "al***@itpachuca.edu.mx": identifica el caso sin exponer la dirección. */
const enmascarar = (correo: string): string => {
  const [usuario = '', dominio = ''] = correo.split('@');
  return `${usuario.slice(0, 2)}***@${dominio}`;
};

/**
 * Envía un correo. Lanza ErrorCorreo si Resend no lo acepta o no responde; el
 * error ya quedó registrado, así que quien llama solo decide si propagarlo.
 */
export const enviarCorreo = async (tipo: TipoCorreo, correo: Correo): Promise<void> => {
  const fallo = (detalle: string): ErrorCorreo => {
    // eslint-disable-next-line no-console
    console.error(`[SIAE] Correo "${tipo}" a ${enmascarar(correo.to)} no enviado: ${detalle}`);
    return new ErrorCorreo(`No se pudo enviar el correo (${tipo}).`);
  };

  if (!resend) throw fallo('falta RESEND_API_KEY');

  let respuesta: Awaited<ReturnType<Resend['emails']['send']>>;
  try {
    respuesta = await resend.emails.send({ from: env.EMAIL_FROM, ...correo });
  } catch (err) {
    // Red caída o Resend inaccesible. El mensaje del SDK no contiene la API key.
    throw fallo(err instanceof Error ? err.message : 'error desconocido');
  }
  // Resend no lanza: devuelve { error } (p. ej. validation_error, invalid_api_key, rate_limit_exceeded).
  if (respuesta.error) throw fallo(`${respuesta.error.name}: ${respuesta.error.message}`);
};
