/**
 * MOD-005 · Identidad — Correo de bienvenida al crear una cuenta (autorregistro o
 * alta por un Administrador).
 * Usa el mismo transporte SMTP (Nodemailer) que la recuperación de contraseña:
 * se configura con las variables SMTP_* de backend/.env.
 *
 * El envío NUNCA afecta al registro: la cuenta ya está guardada en MySQL cuando se
 * llama, el error solo se registra en consola y la respuesta HTTP no lo espera.
 */
import { env } from '../../config/env';
import type { UsuarioDTO } from '../../schemas/api.contracts';
import { correoConfigurado, remitente, transporte } from './recuperacion.correo';

/** Escapa el texto que el usuario escribió (su nombre) antes de meterlo en el HTML. */
const escaparHtml = (texto: string): string =>
  texto.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

/** Quién creó la cuenta: el propio alumno o un Administrador desde el panel. */
export type OrigenCuenta = 'registro' | 'administrador';

const plantilla = (usuario: UsuarioDTO, origen: OrigenCuenta) => {
  const urlLogin = `${env.PUBLIC_APP_URL.replace(/\/+$/, '')}/login`;
  const nombre = escaparHtml(usuario.nombre);
  const correo = escaparHtml(usuario.correo);
  const aviso =
    origen === 'administrador'
      ? `Un administrador de SIAE creó tu cuenta con el rol ${usuario.rol}. Pide tu contraseña temporal al administrador y cámbiala al entrar.`
      : 'Tu cuenta en SIAE se creó correctamente.';
  const pie =
    origen === 'administrador'
      ? 'Si no esperabas este correo, avisa al personal de SIAE.'
      : 'Si no creaste esta cuenta, avisa al personal de SIAE.';
  return {
    subject: 'Tu cuenta en SIAE fue creada',
    text: [
      'SIAE · Instituto Tecnológico de Pachuca',
      '',
      `Hola, ${usuario.nombre}:`,
      '',
      aviso,
      `Correo: ${usuario.correo}`,
      ...(usuario.matricula ? [`Número de control: ${usuario.matricula}`] : []),
      '',
      `Inicia sesión en: ${urlLogin}`,
      '',
      pie,
    ].join('\n'),
    html: `<div style="margin:0;padding:24px;background:#F8FAFC;font-family:Arial,Helvetica,sans-serif;color:#0F172A">
  <div style="max-width:480px;margin:0 auto;padding:32px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px">
    <p style="margin:0;font-size:18px;font-weight:bold;color:#1D4ED8">SIAE</p>
    <p style="margin:0 0 24px;font-size:12px;color:#64748B">Instituto Tecnológico de Pachuca</p>
    <p style="margin:0 0 16px;font-size:15px">Hola, <strong>${nombre}</strong>:</p>
    <p style="margin:0 0 16px;font-size:15px">${escaparHtml(aviso)}</p>
    <p style="margin:0 0 24px;padding:16px;background:#EFF6FF;border-radius:8px;font-size:14px">
      Correo: <strong>${correo}</strong>${usuario.matricula ? `<br>Número de control: <strong>${escaparHtml(usuario.matricula)}</strong>` : ''}
    </p>
    <p style="margin:0 0 24px;text-align:center">
      <a href="${urlLogin}" style="display:inline-block;padding:12px 24px;background:#1D4ED8;color:#FFFFFF;border-radius:8px;font-size:14px;font-weight:bold;text-decoration:none">Iniciar sesión</a>
    </p>
    <p style="margin:0;padding-top:16px;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B">${pie}</p>
  </div>
</div>`,
  };
};

/**
 * Envía el correo de bienvenida sin lanzar errores (se llama sin await).
 * Sin SMTP configurado no hace nada: el registro funciona igual.
 */
export const enviarBienvenida = async (usuario: UsuarioDTO, origen: OrigenCuenta = 'registro'): Promise<void> => {
  if (!correoConfigurado()) return;
  try {
    await transporte.sendMail({ from: remitente(), to: usuario.correo, ...plantilla(usuario, origen) });
  } catch (err) {
    console.error('[SIAE] No se pudo enviar el correo de bienvenida:', err instanceof Error ? err.message : err);
  }
};
