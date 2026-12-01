/**
 * Parámetros operativos globales (MOD-002 · SCRUM-25). Tipos espejo de
 * parametroDtoSchema y parametrosPublicosDtoSchema en backend/src/schemas/api.contracts.ts.
 */
import { apiGet, apiPatch } from './client';

export interface ParametroDTO {
  clave: string;
  valor: string;
  descripcion: string | null;
}

/** Lo que cualquier pantalla puede leer sin sesión para validar en el navegador. */
export interface ParametrosPublicosDTO {
  asistencia_minima: number;
  tamano_maximo_mb: number;
}

/** GET /parametros (Administrador). */
export const listarParametros = (): Promise<ParametroDTO[]> => apiGet<ParametroDTO[]>('/parametros');

/** PATCH /parametros/:clave (Administrador). El servidor valida el valor según la clave. */
export const actualizarParametro = (clave: string, valor: string): Promise<ParametroDTO> =>
  apiPatch<ParametroDTO>(`/parametros/${encodeURIComponent(clave)}`, { valor });

/**
 * GET /parametros/publicos (sin sesión). Úsalo en lugar de escribir "80 %" o
 * "5 MB" en el código, p. ej. antes de subir un archivo:
 *   const { tamano_maximo_mb } = await obtenerParametrosPublicos();
 *   if (archivo.size > tamano_maximo_mb * 1024 * 1024) …
 */
export const obtenerParametrosPublicos = (): Promise<ParametrosPublicosDTO> =>
  apiGet<ParametrosPublicosDTO>('/parametros/publicos');
