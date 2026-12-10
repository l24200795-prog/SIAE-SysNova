/**
 * Envío de correos de SIAE por API HTTPS (puerto 443), compatible con Render Free,
 * que bloquea las conexiones SMTP salientes.
 *
 * Proveedor: Brevo si hay BREVO_API_KEY (remitente verificado, sin dominio propio);
 * si no, Resend si hay RESEND_API_KEY (requiere dominio verificado para enviar a
 * cualquiera). Cambiar de proveedor es solo cambiar variables de entorno.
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

export type ProveedorCorreo = 'brevo' | 'resend';

export const proveedorCorreo = (): ProveedorCorreo | null =>
  env.BREVO_API_KEY ? 'brevo' : env.RESEND_API_KEY ? 'resend' : null;

/** Sin clave de ningún proveedor el servidor arranca, pero no envía correos. */
export const correoConfigurado = (): boolean => proveedorCorreo() !== null;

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

/** "SIAE ITP <siae@gmail.com>" → { name: 'SIAE ITP', email: 'siae@gmail.com' }. */
const remitente = (): { name?: string; email: string } => {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(env.EMAIL_FROM);
  if (!m) return { email: env.EMAIL_FROM };
  return m[1] ? { name: m[1].replace(/^"|"$/g, ''), email: m[2]! } : { email: m[2]! };
};

/** Lanza un Error con un detalle seguro de registrar (sin claves ni contenido). */
type Envio = (correo: Correo) => Promise<void>;

/** Brevo · POST /v3/smtp/email (https://developers.brevo.com/reference/sendtransacemail). */
const enviarBrevo: Envio = async (correo) => {
  const { email } = remitente();
  if (email.endsWith('@resend.dev')) {
    throw new Error('EMAIL_FROM usa onboarding@resend.dev; con Brevo debe ser un remitente verificado en Brevo');
  }
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: remitente(),
      to: [{ email: correo.to }],
      subject: correo.subject,
      htmlContent: correo.html,
      textContent: correo.text,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    // Cuerpo de error de Brevo: { code, message }. No contiene la API key.
    const cuerpo = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
    throw new Error(`HTTP ${res.status} ${cuerpo.code ?? ''}: ${cuerpo.message ?? res.statusText}`.trim());
  }
};

let clienteResend: Resend | null = null;

/** Resend · SDK oficial. No lanza: devuelve { error }. */
const enviarResend: Envio = async (correo) => {
  clienteResend ??= new Resend(env.RESEND_API_KEY);
  const { error } = await clienteResend.emails.send({ from: env.EMAIL_FROM, ...correo });
  if (error) throw new Error(`${error.name}: ${error.message}`);
};

const proveedores: Record<ProveedorCorreo, Envio> = { brevo: enviarBrevo, resend: enviarResend };

/**
 * Envía un correo. Lanza ErrorCorreo si el proveedor no lo acepta o no responde;
 * el error ya quedó registrado, así que quien llama solo decide si propagarlo.
 */
export const enviarCorreo = async (tipo: TipoCorreo, correo: Correo): Promise<void> => {
  const proveedor = proveedorCorreo();
  const fallo = (detalle: string): ErrorCorreo => {
    // eslint-disable-next-line no-console
    console.error(`[SIAE] Correo "${tipo}" a ${enmascarar(correo.to)} no enviado (${proveedor ?? 'sin proveedor'}): ${detalle}`);
    return new ErrorCorreo(`No se pudo enviar el correo (${tipo}).`);
  };

  if (!proveedor) throw fallo('falta BREVO_API_KEY o RESEND_API_KEY');
  try {
    await proveedores[proveedor](correo);
  } catch (err) {
    throw fallo(err instanceof Error ? err.message : 'error desconocido');
  }
};
