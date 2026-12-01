/**
 * MOD-002 · Configuración — Controladores de solicitudes de responsable (SCRUM-33).
 * Docente y Administrador salen de req.usuario (JWT), nunca del body.
 */
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { EstadoSolicitud, UsuarioDTO } from '../../schemas/api.contracts';
import { AppError, ok } from '../../types/http.types';
import {
  aprobarSolicitud,
  consultarMisSolicitudes,
  consultarSolicitudes,
  rechazarSolicitud,
  solicitarTaller,
} from './solicitudes.service';

const idDe = (req: Request) => (req.params as unknown as { id: number }).id;

/** Envuelve un manejador: exige sesión y pasa los errores al middleware global. */
const conUsuario =
  (fn: (usuario: UsuarioDTO, req: Request, res: Response) => Promise<void>): RequestHandler =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.usuario) throw AppError.unauthenticated();
      await fn(req.usuario, req, res);
    } catch (err) {
      next(err);
    }
  };

/** POST /api/v1/actividades/:id/solicitud-responsable → 201 SolicitudResponsableDTO. */
export const solicitar = conUsuario(async (u, req, res) => {
  res.status(201).json(ok(await solicitarTaller(u.id_usuario, idDe(req))));
});

/** GET /api/v1/solicitudes-responsable/me → solicitudes del docente. */
export const mias = conUsuario(async (u, _req, res) => {
  res.status(200).json(ok(await consultarMisSolicitudes(u.id_usuario)));
});

/** GET /api/v1/solicitudes-responsable?estado= → todas (Administrador). */
export const listar = conUsuario(async (_u, req, res) => {
  const { estado } = req.query as unknown as { estado?: EstadoSolicitud };
  res.status(200).json(ok(await consultarSolicitudes(estado)));
});

/** PATCH /api/v1/solicitudes-responsable/:id/aprobar */
export const aprobar = conUsuario(async (u, req, res) => {
  res.status(200).json(ok(await aprobarSolicitud(u.id_usuario, idDe(req))));
});

/** PATCH /api/v1/solicitudes-responsable/:id/rechazar */
export const rechazar = conUsuario(async (u, req, res) => {
  res.status(200).json(ok(await rechazarSolicitud(u.id_usuario, idDe(req))));
});
