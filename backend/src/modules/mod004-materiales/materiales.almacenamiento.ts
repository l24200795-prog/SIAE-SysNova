/**
 * MOD-004 · Materiales — Almacenamiento y validación de archivos (SCRUM-33).
 *
 * Multer guarda en disco, en <UPLOADS_DIR>/materiales/, con un nombre
 * aleatorio (UUID + extensión validada). Nunca se usa el nombre que mandó el
 * usuario para escribir en disco, así que no hay forma de salir de la carpeta.
 *
 * Validación en tres capas (el frontend no puede saltarse ninguna):
 *   1. Tamaño: limits.fileSize = PARAMETRO_SISTEMA.tamano_maximo_mb (Multer corta
 *      el stream y borra el archivo parcial) → 413.
 *   2. Formato declarado: extensión Y tipo MIME deben estar permitidos y
 *      corresponderse (.pdf ↔ application/pdf, ...) → 415. Un .exe o .zip no pasa.
 *   3. Contenido real: ya guardado, se revisa la firma de los primeros bytes
 *      (un .exe renombrado a .pdf se rechaza y se borra) → 415.
 */
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { RequestHandler } from 'express';
import multer from 'multer';
import { env } from '../../config/env';
import { MIME_PERMITIDOS } from '../../schemas/api.contracts';
import { AppError } from '../../types/http.types';
import { consultarParametrosPublicos } from '../mod002-configuracion/parametros.service';

type MimePermitido = (typeof MIME_PERMITIDOS)[number];

/** Carpeta absoluta de materiales; todo archivo servido debe estar dentro. */
export const DIR_MATERIALES = path.resolve(process.cwd(), env.UPLOADS_DIR, 'materiales');
fs.mkdirSync(DIR_MATERIALES, { recursive: true });

const EXTENSIONES: Record<MimePermitido, readonly string[]> = {
  'application/pdf': ['.pdf'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
};

export const MENSAJE_FORMATO = 'Formato de archivo no válido. Solo se permiten archivos PDF, DOCX, JPG o PNG.';
export const mensajeTamano = (mb: number) => `El archivo es demasiado grande. El máximo permitido es ${mb} MB.`;

const extension = (nombre: string) => path.extname(nombre).toLowerCase();

const esMimePermitido = (mime: string): mime is MimePermitido => (MIME_PERMITIDOS as readonly string[]).includes(mime);

/** Extensión y MIME permitidos y coherentes entre sí. */
export const formatoPermitido = (nombre: string, mime: string): mime is MimePermitido =>
  esMimePermitido(mime) && EXTENSIONES[mime].includes(extension(nombre));

const FIRMA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const FIRMA_ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

/** Revisa que los bytes del archivo correspondan al formato declarado. */
export const contenidoCoincide = async (ruta: string, mime: MimePermitido): Promise<boolean> => {
  const datos = await fs.promises.readFile(ruta); // máximo tamano_maximo_mb
  switch (mime) {
    case 'application/pdf':
      return datos.subarray(0, 5).toString('latin1') === '%PDF-';
    case 'image/png':
      return datos.subarray(0, 8).equals(FIRMA_PNG);
    case 'image/jpeg':
      return datos[0] === 0xff && datos[1] === 0xd8 && datos[2] === 0xff;
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      // Un DOCX es un ZIP que contiene word/document.xml; un .zip cualquiera no.
      return datos.subarray(0, 4).equals(FIRMA_ZIP) && datos.includes('word/document.xml');
  }
};

/** Nombre original apto para guardar en BD y mostrar: sin rutas ni caracteres de control. */
export const limpiarNombre = (nombre: string): string =>
  path.basename(nombre.replace(/\\/g, '/')).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 255) || 'archivo';

/**
 * Middleware: recibe UN archivo en el campo "archivo". El límite de tamaño se
 * lee de PARAMETRO_SISTEMA en cada petición, así un cambio del Administrador
 * aplica de inmediato.
 */
export const recibirArchivo: RequestHandler = async (req, res, next) => {
  try {
    const { tamano_maximo_mb } = await consultarParametrosPublicos();
    const subida = multer({
      storage: multer.diskStorage({
        destination: DIR_MATERIALES,
        filename: (_req, file, cb) => cb(null, `${randomUUID()}${extension(file.originalname)}`),
      }),
      defParamCharset: 'utf8', // nombres con acentos ("Guía.pdf")
      limits: { fileSize: tamano_maximo_mb * 1024 * 1024, files: 1, fields: 0 },
      fileFilter: (_req, file, cb) => {
        if (formatoPermitido(file.originalname, file.mimetype)) cb(null, true);
        else cb(new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', MENSAJE_FORMATO));
      },
    }).single('archivo');

    subida(req, res, (err: unknown) => {
      if (!err) {
        next();
        return;
      }
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          next(new AppError(413, 'PAYLOAD_TOO_LARGE', mensajeTamano(tamano_maximo_mb)));
          return;
        }
        next(AppError.badRequest('Envía un solo archivo en el campo "archivo"', { codigo: err.code }));
        return;
      }
      next(err);
    });
  } catch (err) {
    next(err);
  }
};
