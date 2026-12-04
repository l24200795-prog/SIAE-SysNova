/**
 * SIAE - Aplicación Express (SCRUM-14).
 *
 * Monolito modular: cada módulo (MOD-001 a MOD-005) expondrá su propio Router
 * y se montará bajo env.API_PREFIX (/api/v1) en los tickets correspondientes.
 */
import cookieParser from 'cookie-parser';
import cors, { type CorsOptions } from 'cors';
import express, { type Express, type Request, type Response } from 'express';
import helmet from 'helmet';
import { corsOrigins, env } from './config/env';
import { errorHandler, notFoundHandler } from './middlewares/error.middleware';
import { grupoActividadRouter } from './modules/mod001-inscripciones/grupo.routes';
import { inscripcionesRouter } from './modules/mod001-inscripciones/inscripciones.routes';
import { actividadesRouter } from './modules/mod002-configuracion/actividades.routes';
import { aulasRouter } from './modules/mod002-configuracion/aulas.routes';
import { parametrosRouter } from './modules/mod002-configuracion/parametros.routes';
import { periodosRouter } from './modules/mod002-configuracion/periodos.routes';
import { solicitudActividadRouter, solicitudesRouter } from './modules/mod002-configuracion/solicitudes.routes';
import { avanceActividadRouter, avanceInscripcionRouter, pendientesRouter } from './modules/mod003-evaluador/avance.routes';
import { constanciasRouter, verificacionRouter } from './modules/mod003-evaluador/constancias.routes';
import { expedientesRouter } from './modules/mod003-evaluador/expedientes.routes';
import { materialesActividadRouter, materialesRouter } from './modules/mod004-materiales/materiales.routes';
import { identidadRouter, usuariosRouter } from './modules/mod005-identidad/identidad.routes';
import type { HealthResponse } from './schemas/api.contracts';
import { ok } from './types/http.types';

export const createApp = (): Express => {
  const app = express();

  // Nginx actúa como proxy inverso HTTPS (necesario para cookies Secure e IP real).
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet());

  const corsOptions: CorsOptions = {
    origin: (origin, callback) => {
      // Peticiones sin Origin (curl, healthchecks de Docker) se permiten.
      if (!origin || corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true, // obligatorio para enviar la cookie HttpOnly con el JWT
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Accept'],
  };
  app.use(cors(corsOptions));

  // Los archivos (MOD-004) van por multipart/Multer; el JSON se limita a 1 MB.
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser(env.COOKIE_SECRET));

  // Healthcheck para Docker Compose / Nginx
  app.get('/api/health', (_req: Request, res: Response) => {
    const body: HealthResponse = {
      status: 'ok',
      service: 'siae-backend',
      environment: env.NODE_ENV,
      uptime_s: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
    res.status(200).json(ok(body));
  });

  // --- Montaje de módulos (se habilitan en sus tickets) ---
  app.use(`${env.API_PREFIX}/auth`, identidadRouter); // MOD-005 · SCRUM-11 (registro), 15 (login)
  app.use(`${env.API_PREFIX}/usuarios`, usuariosRouter); // MOD-005 · SCRUM-17 (solo Administrador)
  app.use(`${env.API_PREFIX}/periodos`, periodosRouter); // MOD-002 · SCRUM-18 (un solo periodo Activo, RN-001)
  app.use(`${env.API_PREFIX}/aulas`, aulasRouter); // MOD-002 · SCRUM-19
  // /actividades/:id/materiales (MOD-004) va ANTES que el router de actividades.
  app.use(`${env.API_PREFIX}/actividades`, avanceActividadRouter); // MOD-003 · SCRUM-34 (GET /:id/avance)
  app.use(`${env.API_PREFIX}/actividades`, grupoActividadRouter); // MOD-001 · SCRUM-28 (lista del grupo, baja de alumnos, cupo)
  app.use(`${env.API_PREFIX}/actividades`, materialesActividadRouter); // MOD-004 · SCRUM-33
  app.use(`${env.API_PREFIX}/actividades`, solicitudActividadRouter); // MOD-002 · SCRUM-33 (solicitar taller)
  app.use(`${env.API_PREFIX}/solicitudes-responsable`, solicitudesRouter); // MOD-002 · SCRUM-33 (aprobación Admin)
  app.use(`${env.API_PREFIX}/actividades`, actividadesRouter); // MOD-002 · SCRUM-29 (catálogo), SCRUM-24 (alta, edición, baja lógica)
  app.use(`${env.API_PREFIX}/parametros`, parametrosRouter); // MOD-002 · SCRUM-25 (GET /publicos sin sesión)
  // Antes que inscripcionesRouter: ese router exige rol Alumno a todo lo que recibe.
  app.use(`${env.API_PREFIX}/inscripciones`, avanceInscripcionRouter); // MOD-003 · SCRUM-34 (avance), SCRUM-35 (evaluar)
  app.use(`${env.API_PREFIX}/inscripciones`, inscripcionesRouter); // MOD-001 · SCRUM-30 (alta), SCRUM-31 (mis inscripciones, baja)
  app.use(`${env.API_PREFIX}/expedientes`, expedientesRouter); // MOD-003 · SCRUM-27 (ventanilla), SCRUM-32 (/me)
  app.use(`${env.API_PREFIX}/evaluador/pendientes`, pendientesRouter); // MOD-003 · SCRUM-35 (bandeja de evaluación, HU-005A)
  app.use(`${env.API_PREFIX}/evaluador/constancias`, constanciasRouter); // MOD-003 · SCRUM-37 (emisión y PDF)
  app.use(`${env.API_PREFIX}/public/constancias`, verificacionRouter); // MOD-003 · SCRUM-38 (verificación del QR, público)
  app.use(`${env.API_PREFIX}/materiales`, materialesRouter); // MOD-004 · SCRUM-33 (descarga autenticada)

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
};
