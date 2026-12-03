/**
 * MOD-003 · Evaluador — Controladores HTTP de constancias (SCRUM-37, 38).
 */
import type { NextFunction, Request, Response } from 'express';
import { AppError, ok } from '../../types/http.types';
import { emitirConstancia, pdfConstancia, verificarConstancia } from './constancias.service';

/** POST /api/v1/evaluador/constancias/:id_alumno → 201 nueva · 200 si ya existía. */
export const emitir = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.usuario) throw AppError.unauthenticated();
    const { id_alumno } = req.params as unknown as { id_alumno: number };
    const { constancia, nueva } = await emitirConstancia(req.usuario, id_alumno);
    res.status(nueva ? 201 : 200).json(ok(constancia));
  } catch (err) {
    next(err);
  }
};

/** GET /api/v1/evaluador/constancias/:folio/pdf → application/pdf (descarga autenticada). */
export const descargarPdf = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.usuario) throw AppError.unauthenticated();
    const { folio } = req.params as { folio: string };
    const { pdf } = await pdfConstancia(req.usuario, folio);
    res
      .status(200)
      .set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="constancia-${folio}.pdf"`,
        'Cache-Control': 'private, no-store',
      })
      .send(pdf);
  } catch (err) {
    next(err);
  }
};

/** GET /api/v1/public/constancias/verificar/:folio?h=... (público) → VerificacionConstanciaDTO. */
export const verificar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { folio } = req.params as { folio: string };
    const { h } = req.query as { h: string };
    res.status(200).json(ok(await verificarConstancia(folio, h)));
  } catch (err) {
    next(err);
  }
};
