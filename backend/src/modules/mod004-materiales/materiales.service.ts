/**
 * MOD-004 · Materiales — Reglas (SCRUM-33). La identidad SIEMPRE viene del JWT.
 *
 * Subir:     Administrador y Personal en cualquier taller; Docente solo en los
 *            talleres de los que es responsable (ACTIVIDAD.id_responsable).
 * Ver/bajar: lo anterior + Alumno inscrito en el taller (Activa o Evaluada).
 *            Otro alumno, o un docente ajeno → 403.
 */
import fs from 'node:fs';
import path from 'node:path';
import { archivoSubidoSchema, type MaterialDTO, type UsuarioDTO } from '../../schemas/api.contracts';
import { AppError } from '../../types/http.types';
import {
  DIR_MATERIALES,
  MENSAJE_FORMATO,
  contenidoCoincide,
  formatoPermitido,
  limpiarNombre,
} from './materiales.almacenamiento';
import { alumnoInscrito, buscarActividad, buscarMaterial, insertarMaterial, listarPorActividad } from './materiales.repository';

const esStaff = (u: UsuarioDTO) => u.rol === 'Administrador' || u.rol === 'Personal';

const actividadOError = async (id_actividad: number) => {
  const actividad = await buscarActividad(id_actividad);
  if (!actividad) throw AppError.notFound('La actividad no existe');
  return actividad;
};

/** Se llama ANTES de Multer: si no tiene permiso, el archivo ni siquiera se guarda. */
export const verificarPuedeSubir = async (usuario: UsuarioDTO, id_actividad: number): Promise<void> => {
  const actividad = await actividadOError(id_actividad);
  if (esStaff(usuario)) return;
  if (usuario.rol === 'Docente' && actividad.id_responsable === usuario.id_usuario) return;
  throw AppError.forbidden('Solo el docente responsable o el personal autorizado pueden subir materiales a este taller');
};

const verificarPuedeVer = async (usuario: UsuarioDTO, id_actividad: number): Promise<void> => {
  const actividad = await actividadOError(id_actividad);
  if (esStaff(usuario)) return;
  if (usuario.rol === 'Docente' && actividad.id_responsable === usuario.id_usuario) return;
  if (usuario.rol === 'Alumno' && (await alumnoInscrito(usuario.id_usuario, id_actividad))) return;
  throw AppError.forbidden('Debes estar inscrito en el taller para ver y descargar sus materiales');
};

export const registrarMaterial = async (
  usuario: UsuarioDTO,
  id_actividad: number,
  archivo: Express.Multer.File | undefined,
): Promise<MaterialDTO> => {
  if (!archivo) throw AppError.badRequest('Selecciona un archivo para subir (campo "archivo")');
  try {
    // Segunda revisión del formato + firma real del contenido (no confiamos en el navegador).
    if (!formatoPermitido(archivo.originalname, archivo.mimetype)) {
      throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', MENSAJE_FORMATO);
    }
    if (!(await contenidoCoincide(archivo.path, archivo.mimetype))) {
      throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', `${MENSAJE_FORMATO} El contenido no corresponde a su extensión.`);
    }
    const datos = archivoSubidoSchema.parse({
      originalname: limpiarNombre(archivo.originalname),
      mimetype: archivo.mimetype,
      size: archivo.size,
      filename: archivo.filename,
    });

    const id_material = await insertarMaterial({
      id_actividad,
      id_usuario_carga: usuario.id_usuario,
      nombre_original: datos.originalname,
      tipo_mime: datos.mimetype,
      tamano_bytes: datos.size,
      ruta_archivo: datos.filename,
    });
    const creado = await buscarMaterial(id_material);
    if (!creado) throw new Error('El material recién guardado no se encontró');
    return creado.dto;
  } catch (err) {
    await fs.promises.rm(archivo.path, { force: true }); // nada huérfano en disco
    throw err;
  }
};

export const consultarMateriales = async (usuario: UsuarioDTO, id_actividad: number): Promise<MaterialDTO[]> => {
  await verificarPuedeVer(usuario, id_actividad);
  return listarPorActividad(id_actividad);
};

/** Devuelve la ruta física SOLO al controlador, tras autorizar; nunca va en la respuesta JSON. */
export const prepararDescarga = async (
  usuario: UsuarioDTO,
  id_material: number,
): Promise<{ ruta: string; nombre: string; mime: string }> => {
  const material = await buscarMaterial(id_material);
  if (!material) throw AppError.notFound('El material no existe');
  await verificarPuedeVer(usuario, material.dto.id_actividad);

  // basename + comprobación de prefijo: aunque la BD tuviera "../algo", no se sale de la carpeta.
  const ruta = path.resolve(DIR_MATERIALES, path.basename(material.ruta_archivo));
  if (!ruta.startsWith(DIR_MATERIALES + path.sep) || !fs.existsSync(ruta)) {
    throw AppError.notFound('El archivo ya no está disponible');
  }
  return { ruta, nombre: material.dto.nombre_original, mime: material.dto.tipo_mime };
};
