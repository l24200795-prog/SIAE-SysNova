/**
 * MOD-005 · Identidad — Correos de la recuperación de contraseña (SCRUM-16):
 * el código de verificación y el aviso de que la contraseña cambió.
 * Se envía por SMTP (Gmail) con Nodemailer. Las credenciales viven solo en backend/.env.
 */
import nodemailer from 'nodemailer';
import { env } from '../../config/env';

export const correoConfigurado = (): boolean =>
  env.SMTP_HOST !== '' && env.SMTP_USER !== '' && env.SMTP_PASSWORD !== '';

/** Transporte SMTP compartido: lo usan este correo y el de bienvenida (bienvenida.correo.ts). */
export const transporte = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE,
  requireTLS: !env.SMTP_SECURE, // en el puerto 587 se exige STARTTLS: nunca viaja sin cifrar
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 20_000,
});

/** Remitente de los correos de SIAE: SMTP_FROM o, si está vacío, SMTP_USER. */
export const remitente = () => env.SMTP_FROM || { name: 'SIAE ITP', address: env.SMTP_USER };

const plantilla = (codigo: string, minutos: number) => ({
  subject: 'Código para recuperar tu contraseña · SIAE',
  text: [
    'SIAE · Instituto Tecnológico de Pachuca',
    '',
    `Tu código para recuperar la contraseña es: ${codigo}`,
    `Vence en ${minutos} minutos y solo puede usarse una vez.`,
    '',
    'Si no lo solicitaste, ignora este correo: tu contraseña no cambiará.',
    'No compartas este código con nadie. El personal de SIAE nunca te lo pedirá.',
  ].join('\n'),
  html: `<div style="margin:0;padding:24px;background:#F8FAFC;font-family:Arial,Helvetica,sans-serif;color:#0F172A">
  <div style="max-width:480px;margin:0 auto;padding:32px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px">
    <p style="margin:0;font-size:18px;font-weight:bold;color:#1D4ED8">SIAE</p>
    <p style="margin:0 0 24px;font-size:12px;color:#64748B">Instituto Tecnológico de Pachuca</p>
    <p style="margin:0 0 16px;font-size:15px">Recibimos una solicitud para recuperar tu contraseña. Escribe este código en SIAE:</p>
    <p style="margin:0 0 16px;padding:16px;background:#EFF6FF;border-radius:8px;text-align:center;font-size:32px;font-weight:bold;letter-spacing:8px">${codigo}</p>
    <p style="margin:0 0 24px;font-size:14px">Vence en <strong>${minutos} minutos</strong> y solo puede usarse una vez.</p>
    <p style="margin:0;padding-top:16px;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B">Si no lo solicitaste, ignora este correo: tu contraseña no cambiará. No compartas este código con nadie; el personal de SIAE nunca te lo pedirá.</p>
  </div>
</div>`,
});

/** Lanza un error si el servidor SMTP no acepta el correo. */
export const enviarCodigo = async (correo: string, codigo: string, minutos: number): Promise<void> => {
  await transporte.sendMail({
    from: remitente(),
    to: correo,
    ...plantilla(codigo, minutos),
  });
};

const plantillaCambio = (fecha: string, urlLogin: string) => ({
  subject: 'Tu contraseña de SIAE fue cambiada',
  text: [
    'SIAE · Instituto Tecnológico de Pachuca',
    '',
    `La contraseña de tu cuenta se cambió el ${fecha}.`,
    `Ya puedes iniciar sesión con tu nueva contraseña: ${urlLogin}`,
    '',
    'Si NO fuiste tú, recupera tu cuenta de inmediato con "¿Olvidaste tu contraseña?" y avisa al personal de SIAE.',
  ].join('\n'),
  html: `<div style="margin:0;padding:24px;background:#F8FAFC;font-family:Arial,Helvetica,sans-serif;color:#0F172A">
  <div style="max-width:480px;margin:0 auto;padding:32px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px">
    <p style="margin:0;font-size:18px;font-weight:bold;color:#1D4ED8">SIAE</p>
    <p style="margin:0 0 24px;font-size:12px;color:#64748B">Instituto Tecnológico de Pachuca</p>
    <p style="margin:0 0 16px;font-size:15px">La contraseña de tu cuenta se cambió correctamente el <strong>${fecha}</strong>.</p>
    <p style="margin:0 0 24px;text-align:center">
      <a href="${urlLogin}" style="display:inline-block;padding:12px 24px;background:#1D4ED8;color:#FFFFFF;border-radius:8px;font-size:14px;font-weight:bold;text-decoration:none">Iniciar sesión</a>
    </p>
    <p style="margin:0;padding-top:16px;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B"><strong>¿No fuiste tú?</strong> Recupera tu cuenta de inmediato con "¿Olvidaste tu contraseña?" y avisa al personal de SIAE.</p>
  </div>
</div>`,
});

/**
 * Aviso de que la contraseña cambió. Nunca incluye la contraseña (ni la nueva ni la anterior).
 * No lanza errores: la contraseña ya quedó guardada cuando se llama.
 */
export const enviarAvisoCambio = async (correo: string): Promise<void> => {
  if (!correoConfigurado()) return;
  const fecha = new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'America/Mexico_City',
  }).format(new Date());
  const urlLogin = `${env.PUBLIC_APP_URL.replace(/\/+$/, '')}/login`;
  try {
    await transporte.sendMail({ from: remitente(), to: correo, ...plantillaCambio(fecha, urlLogin) });
  } catch (err) {
    console.error('[SIAE] No se pudo enviar el aviso de cambio de contraseña:', err instanceof Error ? err.message : err);
  }
};
