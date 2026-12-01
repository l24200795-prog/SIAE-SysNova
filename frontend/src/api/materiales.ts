/**
 * Materiales por taller (MOD-004 · SCRUM-33). Tipos espejo de materialDtoSchema
 * en backend/src/schemas/api.contracts.ts.
 *
 * La validación de aquí es solo para avisar rápido: el backend vuelve a validar
 * tamaño, extensión, tipo MIME y el contenido real del archivo.
 */
import { apiDescargar, apiGet, apiSubirArchivo } from './client';

export interface MaterialDTO {
  id_material: number;
  id_actividad: number;
  nombre_original: string;
  tipo_mime: string;
  tamano_bytes: number;
  fecha_carga: string;
  cargado_por: { id_usuario: number; nombre: string };
  url_descarga: string;
}

/** Extensión → tipo MIME permitido (MIME_PERMITIDOS del contrato). */
const FORMATOS: Record<string, { mime: string; etiqueta: string }> = {
  '.pdf': { mime: 'application/pdf', etiqueta: 'PDF' },
  '.docx': { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', etiqueta: 'DOCX' },
  '.jpg': { mime: 'image/jpeg', etiqueta: 'JPG' },
  '.jpeg': { mime: 'image/jpeg', etiqueta: 'JPG' },
  '.png': { mime: 'image/png', etiqueta: 'PNG' },
};

/** Valor para <input accept>. */
export const ACCEPT_MATERIALES = Object.entries(FORMATOS)
  .map(([ext, f]) => `${ext},${f.mime}`)
  .join(',');

export const MENSAJE_FORMATO = 'Formato de archivo no válido. Solo se permiten archivos PDF, DOCX, JPG o PNG.';
export const mensajeTamano = (mb: number) => `El archivo es demasiado grande. El máximo permitido es ${mb} MB.`;

const extension = (nombre: string) => {
  const i = nombre.lastIndexOf('.');
  return i >= 0 ? nombre.slice(i).toLowerCase() : '';
};

/** Etiqueta corta para mostrar ("PDF", "DOCX"...). */
export const etiquetaFormato = (m: Pick<MaterialDTO, 'nombre_original' | 'tipo_mime'>): string =>
  FORMATOS[extension(m.nombre_original)]?.etiqueta ??
  Object.values(FORMATOS).find((f) => f.mime === m.tipo_mime)?.etiqueta ??
  'Archivo';

export const tamanoLegible = (bytes: number): string =>
  bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Devuelve el mensaje de error, o null si el archivo se puede enviar. */
export const validarArchivo = (archivo: File, maxMb: number): string | null => {
  const formato = FORMATOS[extension(archivo.name)];
  // Algunos navegadores no informan el MIME de .docx: en ese caso basta la extensión.
  if (!formato || (archivo.type !== '' && archivo.type !== formato.mime)) return MENSAJE_FORMATO;
  if (archivo.size > maxMb * 1024 * 1024) return mensajeTamano(maxMb);
  if (archivo.size === 0) return 'El archivo está vacío.';
  return null;
};

/** GET /actividades/:id/materiales */
export const listarMateriales = (id_actividad: number): Promise<MaterialDTO[]> =>
  apiGet<MaterialDTO[]>(`/actividades/${id_actividad}/materiales`);

/** POST /actividades/:id/materiales (multipart, campo "archivo") con avance 0-100. */
export const subirMaterial = (id_actividad: number, archivo: File, alAvanzar?: (p: number) => void): Promise<MaterialDTO> =>
  apiSubirArchivo<MaterialDTO>(`/actividades/${id_actividad}/materiales`, 'archivo', archivo, alAvanzar);

/** GET /materiales/:id/descarga */
export const descargarMaterial = (m: MaterialDTO): Promise<void> =>
  apiDescargar(`/materiales/${m.id_material}/descarga`, m.nombre_original);
