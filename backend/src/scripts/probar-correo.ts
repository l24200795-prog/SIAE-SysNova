/**
 * Prueba de envío: npm run correo:prueba -- tu@correo.com
 * Usa BREVO_API_KEY o RESEND_API_KEY y EMAIL_FROM de backend/.env. No toca la base de datos.
 */
import { correoConfigurado, enviarCorreo, proveedorCorreo } from '../config/correo';
import { env } from '../config/env';

const destino = process.argv[2];

const main = async () => {
  if (!destino || !destino.includes('@')) {
    console.error('Uso: npm run correo:prueba -- tu@correo.com');
    process.exit(1);
  }
  if (!correoConfigurado()) {
    console.error('Falta BREVO_API_KEY o RESEND_API_KEY en backend/.env');
    process.exit(1);
  }
  await enviarCorreo('prueba', {
    to: destino,
    subject: 'Prueba de correo · SIAE',
    text: `Si lees esto, el envío con ${proveedorCorreo()} funciona. Remitente: ${env.EMAIL_FROM}`,
    html: `<p>Si lees esto, <strong>el envío con ${proveedorCorreo()} funciona</strong>.</p><p>Remitente: ${env.EMAIL_FROM.replace(/</g, '&lt;')}</p>`,
  });
  console.log(`Correo de prueba aceptado por ${proveedorCorreo()}. Revisa la bandeja (y spam) de ${destino}.`);
};

main().catch(() => process.exit(1)); // el detalle ya se registró en enviarCorreo
