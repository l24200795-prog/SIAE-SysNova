/**
 * MOD-002 · Configuración — Catálogo de aulas (SCRUM-19). Administrador y Personal.
 * No hay borrado: las actividades guardan la referencia al aula (RN-007).
 */
import type { ActualizarAulaRequest, AulaDTO, CrearAulaRequest } from '../../schemas/api.contracts';
import { AppError } from '../../types/http.types';
import { actualizarAula as actualizarAulaRepo, buscarAula, existeNombre, insertarAula, listarAulas } from './aulas.repository';

const nombreDuplicado = () =>
  AppError.conflict('Ya existe un aula con ese nombre', 'CONFLICT', {
    campos: [{ ruta: 'body.nombre', mensaje: 'Ya existe un aula con ese nombre', codigo: 'duplicado' }],
  });

export const consultarAulas = (): Promise<AulaDTO[]> => listarAulas();

export const crearAula = async (datos: CrearAulaRequest): Promise<AulaDTO> => {
  if (await existeNombre(datos.nombre)) throw nombreDuplicado();
  const nueva = { nombre: datos.nombre, ubicacion: datos.ubicacion || null, capacidad: datos.capacidad };
  const id_aula = await insertarAula(nueva);
  return { id_aula, ...nueva };
};

export const actualizarAula = async (id_aula: number, cambios: ActualizarAulaRequest): Promise<AulaDTO> => {
  const actual = await buscarAula(id_aula);
  if (!actual) throw AppError.notFound('El aula no existe');
  if (cambios.nombre !== undefined && (await existeNombre(cambios.nombre, id_aula))) throw nombreDuplicado();

  const nueva: AulaDTO = {
    id_aula,
    nombre: cambios.nombre ?? actual.nombre,
    ubicacion: cambios.ubicacion !== undefined ? cambios.ubicacion || null : actual.ubicacion,
    capacidad: cambios.capacidad ?? actual.capacidad,
  };
  await actualizarAulaRepo(nueva);
  return nueva;
};
