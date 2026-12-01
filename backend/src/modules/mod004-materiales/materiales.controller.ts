/**
 * MOD-004 · Materiales — Controladores HTTP (SCRUM-33).
 */
import type { NextFunction, Request, Response } from 'express';
import { AppError, ok } from '../../types/http.types';
import { consultarMateriales, prepararDescarga, registrarMaterial, verificarPuedeSubir } from './materiales.service';

const idDe = (req: Request) => (req.params as unknown as { id: number }).id;

/** Middleware previo a Multer: 404/403 antes de aceptar un solo byte del archivo. */
export const autorizarSubida = async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.usuario) throw AppError.unauthenticated();
    await verificarPuedeSubir(req.usuario, idDe(req));
    next();
  } catch (err) {
    next(err);
  }
};

/** POST /api/v1/actividades/:id/materiales → 201 MaterialDTO. */
export const subir = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.usuario) throw AppError.unauthenticated();
    res.status(201).json(ok(await registrarMaterial(req.usuario, idDe(req), req.file)));
  } catch (err) {
    next(err);
  }
};

/** GET /api/v1/actividades/:id/materiales → MaterialDTO[]. */
export const listar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.usuario) throw AppError.unauthenticated();
    res.status(200).json(ok(await consultarMateriales(req.usuario, idDe(req))));
  } catch (err) {
    next(err);
  }
};

/** GET /api/v1/materiales/:id/descarga → el archivo como adjunto. */
export const descargar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.usuario) throw AppError.unauthenticated();
    const { ruta, nombre, mime } = await prepararDescarga(req.usuario, idDe(req));
    res.download(ruta, nombre, { headers: { 'Content-Type': mime, 'Cache-Control': 'private, no-store' } }, (err) => {
      if (err && !res.headersSent) next(err);
    });
  } catch (err) {
    next(err);
  }
};
