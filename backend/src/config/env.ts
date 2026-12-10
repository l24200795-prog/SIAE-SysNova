/**
 * SIAE - Configuración de entorno tipada (SCRUM-14).
 *
 * Solo contiene configuración de INFRAESTRUCTURA (puertos, credenciales, orígenes).
 * Los límites de negocio (asistencia mínima, tamaño máximo de archivo, folios, etc.)
 * NO van aquí: se leen en tiempo de ejecución desde PARAMETRO_SISTEMA (RIES-DIS-003).
 */
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';

/**
 * Respaldo para JWT_SECRET y COOKIE_SECRET: si NO están definidas (o están
 * vacías), se genera una clave aleatoria segura (64 bytes) para que el servidor
 * arranque. Limitación: esa clave vive solo en memoria, así que cada reinicio
 * o despliegue cierra las sesiones abiertas (los usuarios vuelven a iniciar
 * sesión). Para sesiones estables, define ambas variables en el entorno.
 * Si están definidas pero son cortas (< 32), se sigue rechazando: es un error.
 */
for (const clave of ['JWT_SECRET', 'COOKIE_SECRET'] as const) {
  if (!process.env[clave]?.trim()) {
    process.env[clave] = randomBytes(64).toString('hex');
    // eslint-disable-next-line no-console
    console.warn(
      `[SIAE] ${clave} no está definida: se generó una clave temporal. ` +
        'Las sesiones se cerrarán en cada reinicio. Defínela en las variables de entorno.',
    );
  }
}

/**
 * En producción, si no se definen, el frontend publicado es https://sysnova-iota.vercel.app
 * (CORS y QR de las constancias). En desarrollo se sigue usando localhost:5173.
 * Una variable definida en el entorno (Render) siempre tiene prioridad.
 */
const URL_FRONTEND_PRODUCCION = 'https://sysnova-iota.vercel.app';
if (process.env.NODE_ENV === 'production') {
  for (const clave of ['CORS_ORIGIN', 'PUBLIC_APP_URL'] as const) {
    if (!process.env[clave]?.trim()) process.env[clave] = URL_FRONTEND_PRODUCCION;
  }
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  API_PREFIX: z.string().default('/api/v1'),

  /** Orígenes permitidos para CORS, separados por coma (ej. https://siae.itpachuca.edu.mx). */
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  /** URL pública del frontend; el QR de las constancias apunta a <PUBLIC_APP_URL>/verificar/... (SCRUM-38). */
  PUBLIC_APP_URL: z.string().url().default('http://localhost:5173'),

  /** Dominio institucional aceptado en el correo de inicio de sesión (Tabla 40). */
  CORREO_DOMINIO_INSTITUCIONAL: z.string().min(3).default('pachuca.tecnm.mx'),

  // MySQL 8 (driver nativo mysql2)
  DB_HOST: z.string().min(1).default('localhost'),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_USER: z.string().min(1).default('siae_app'),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: z.string().min(1).default('siae'),
  DB_CONNECTION_LIMIT: z.coerce.number().int().positive().default(10),

  // JWT en cookie HttpOnly/Secure
  JWT_SECRET: z.string().min(32, 'JWT_SECRET debe tener al menos 32 caracteres'),
  JWT_EXPIRES_IN: z.string().default('2h'),
  COOKIE_NAME: z.string().default('siae_session'),
  COOKIE_SECRET: z.string().min(32, 'COOKIE_SECRET debe tener al menos 32 caracteres'),

  BCRYPT_COST: z.coerce.number().int().min(10, 'BCrypt requiere costo >= 10 (CA-008-1)').default(12),

  // Correo por API HTTPS (Render Free bloquea SMTP): recuperación de contraseña
  // (SCRUM-16) y bienvenida. Se usa Brevo si hay BREVO_API_KEY; si no, Resend si hay
  // RESEND_API_KEY. Sin ninguna el servidor arranca, pero POST /auth/forgot-password
  // responde 503 y no se envía la bienvenida.
  BREVO_API_KEY: z
    .string()
    .trim()
    .default('')
    .refine((v) => v === '' || v.startsWith('xkeysib-'), 'BREVO_API_KEY debe empezar con "xkeysib-"'),
  RESEND_API_KEY: z
    .string()
    .trim()
    .default('')
    .refine((v) => v === '' || v.startsWith('re_'), 'RESEND_API_KEY debe empezar con "re_"'),
  /**
   * Remitente: "Nombre <correo>" o solo el correo.
   * Brevo: un remitente verificado en Brevo (p. ej. el Gmail de SIAE).
   * Resend sin dominio verificado: onboarding@resend.dev (solo entrega al correo de la cuenta).
   */
  EMAIL_FROM: z.string().trim().min(1).default('SIAE ITP <onboarding@resend.dev>'),

  UPLOADS_DIR: z.string().default('uploads'),

  /**
   * Contraseña temporal del administrador inicial. SOLO la lee el seed
   * (npm run seed:admin); el servidor no la usa. Vive únicamente en backend/.env.
   */
  SEED_ADMIN_PASSWORD: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // Falla rápido: no arrancar el servidor con configuración inválida.
  // eslint-disable-next-line no-console
  console.error('[SIAE] Variables de entorno inválidas:', parsed.error.flatten().fieldErrors);
  throw new Error('Configuración de entorno inválida. Revisa backend/.env contra .env.example');
}

export const env: Readonly<Env> = Object.freeze(parsed.data);

export const isProduction = env.NODE_ENV === 'production';

export const corsOrigins: string[] = env.CORS_ORIGIN.split(',')
  .map((o) => o.trim())
  .filter(Boolean);
