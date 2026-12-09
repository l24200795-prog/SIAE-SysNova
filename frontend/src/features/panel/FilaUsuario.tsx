/**
 * Fila de la lista de usuarios del Administrador (SCRUM-17): edición en línea
 * (nombre, correo y rol), baja/reactivación lógica y eliminación definitiva,
 * ambas con confirmación. Eliminar solo funciona si la cuenta no tiene historial.
 * El servidor vuelve a validar todo; aquí se evita lo que ya sabemos que rechazará:
 *  - El rol Alumno no se asigna ni se quita (la matrícula es inmutable).
 *  - El administrador no puede cambiar su propio rol ni darse de baja.
 */
import { useState, type FormEvent } from 'react';
import type { Rol, UsuarioDTO } from '../../api/auth';
import { ApiError } from '../../api/client';
import { actualizarUsuario, cambiarEstadoUsuario, eliminarUsuario } from '../../api/usuarios';
import { AvisoFormulario, Spinner, ariaProps, claseControl, type Aviso } from '../../components/formulario';
import { DOMINIO_INSTITUCIONAL } from '../registro/validarRegistro';
import { InsigniaRol } from './PanelLayout';

const ROLES_PERSONAL: Rol[] = ['Docente', 'Personal', 'Administrador'];

const CLASE_BOTON_SECUNDARIO =
  'flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-fondo disabled:opacity-60';

type Errores = Partial<Record<'nombre' | 'correo' | 'rol', string>>;

export default function FilaUsuario({
  usuario: u,
  esYo,
  onCambio,
  onEliminado,
}: {
  usuario: UsuarioDTO;
  esYo: boolean;
  onCambio: (u: UsuarioDTO) => void;
  onEliminado: (id_usuario: number) => void;
}) {
  const [editando, setEditando] = useState(false);
  const [form, setForm] = useState({ nombre: u.nombre, correo: u.correo, rol: u.rol });
  const [errores, setErrores] = useState<Errores>({});
  const [aviso, setAviso] = useState<Aviso>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [confirmandoEliminar, setConfirmandoEliminar] = useState(false);
  const [trabajando, setTrabajando] = useState(false);

  const abrir = () => {
    setForm({ nombre: u.nombre, correo: u.correo, rol: u.rol });
    setErrores({});
    setAviso(null);
    setEditando(true);
  };

  const guardar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const errs: Errores = {};
    const nombre = form.nombre.trim();
    const correo = form.correo.trim().toLowerCase();
    if (!nombre) errs.nombre = 'El nombre es obligatorio';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) errs.correo = 'Escribe un correo válido';
    // Solo el Alumno está obligado al dominio institucional.
    else if (form.rol === 'Alumno' && !correo.endsWith(`@${DOMINIO_INSTITUCIONAL}`)) {
      errs.correo = `El correo del Alumno debe ser @${DOMINIO_INSTITUCIONAL}`;
    }
    setErrores(errs);
    if (Object.keys(errs).length > 0) return;

    const cambios: Partial<Pick<UsuarioDTO, 'nombre' | 'correo' | 'rol'>> = {};
    if (nombre !== u.nombre) cambios.nombre = nombre;
    if (correo !== u.correo) cambios.correo = correo;
    if (form.rol !== u.rol) cambios.rol = form.rol;
    if (Object.keys(cambios).length === 0) {
      setEditando(false);
      return;
    }

    setTrabajando(true);
    setAviso(null);
    try {
      onCambio(await actualizarUsuario(u.id_usuario, cambios));
      setEditando(false);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrores({ nombre: err.campos.nombre, correo: err.campos.correo, rol: err.campos.rol });
        setAviso({ tipo: 'error', texto: err.message });
      } else {
        setAviso({ tipo: 'error', texto: 'No se pudieron guardar los cambios.' });
      }
    } finally {
      setTrabajando(false);
    }
  };

  const cambiarEstado = async () => {
    setTrabajando(true);
    setAviso(null);
    try {
      onCambio(await cambiarEstadoUsuario(u.id_usuario, !u.activo));
      setConfirmando(false);
    } catch (err) {
      setAviso({ tipo: 'error', texto: err instanceof ApiError ? err.message : 'No se pudo cambiar el estado.' });
    } finally {
      setTrabajando(false);
    }
  };

  const eliminar = async () => {
    setTrabajando(true);
    setAviso(null);
    try {
      await eliminarUsuario(u.id_usuario);
      onEliminado(u.id_usuario);
    } catch (err) {
      setConfirmandoEliminar(false);
      setAviso({ tipo: 'error', texto: err instanceof ApiError ? err.message : 'No se pudo eliminar la cuenta.' });
      setTrabajando(false);
    }
  };

  return (
    <li className={`px-5 py-3.5 transition sm:px-6 ${editando ? 'bg-fondo' : 'hover:bg-fondo'}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-texto">
            {u.nombre}
            {esYo && <span className="ml-2 text-xs font-normal text-slate-500">(tú)</span>}
            {!u.activo && <span className="ml-2 text-xs font-normal text-error">(inactivo)</span>}
          </p>
          <p className="truncate text-xs text-slate-500">
            {u.correo}
            {u.matricula && ` · ${u.matricula}`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <InsigniaRol rol={u.rol} />
          {!editando && !confirmando && !confirmandoEliminar && (
            <>
              <button type="button" onClick={abrir} className={CLASE_BOTON_SECUNDARIO}>Editar</button>
              {!esYo && (
                <button type="button" onClick={() => setConfirmando(true)}
                  className={`${CLASE_BOTON_SECUNDARIO} ${u.activo ? 'hover:border-error/40 hover:text-error' : 'hover:border-exito/40 hover:text-exito'}`}>
                  {u.activo ? 'Dar de baja' : 'Reactivar'}
                </button>
              )}
              {!esYo && (
                <button type="button" onClick={() => { setAviso(null); setConfirmandoEliminar(true); }}
                  className={`${CLASE_BOTON_SECUNDARIO} hover:border-error/40 hover:text-error`}>
                  Eliminar
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {aviso && <div className="mt-3"><AvisoFormulario aviso={aviso} /></div>}

      {confirmando && (
        <div className="animate-aparecer mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p>
            {u.activo ? (
              <><strong>¿Dar de baja a {u.nombre}?</strong> No podrá iniciar sesión y su sesión actual se cerrará. Su historial se conserva y puedes reactivarlo después.</>
            ) : (
              <><strong>¿Reactivar a {u.nombre}?</strong> Podrá volver a iniciar sesión con su contraseña.</>
            )}
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={trabajando} onClick={() => void cambiarEstado()}
              className="flex h-8 items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:opacity-60">
              {trabajando && <Spinner className="h-3.5 w-3.5" />}
              Sí, {u.activo ? 'dar de baja' : 'reactivar'}
            </button>
            <button type="button" onClick={() => setConfirmando(false)} className={CLASE_BOTON_SECUNDARIO}>No</button>
          </div>
        </div>
      )}

      {confirmandoEliminar && (
        <div className="animate-aparecer mt-3 rounded-xl border border-error/30 bg-red-50 px-4 py-3 text-sm text-red-900">
          <p>
            <strong>¿Eliminar definitivamente a {u.nombre}?</strong> La cuenta se borrará y no se puede deshacer.
            Si tiene inscripciones, constancias u otro historial no se eliminará: en ese caso dale de baja.
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={trabajando} onClick={() => void eliminar()}
              className="flex h-8 items-center gap-1.5 rounded-lg bg-error px-3 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-60">
              {trabajando && <Spinner className="h-3.5 w-3.5" />}
              Sí, eliminar
            </button>
            <button type="button" onClick={() => setConfirmandoEliminar(false)} className={CLASE_BOTON_SECUNDARIO}>No</button>
          </div>
        </div>
      )}

      {editando && (
        <form onSubmit={guardar} noValidate className="animate-aparecer mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`eu-nombre-${u.id_usuario}`} className="mb-1 block text-xs font-medium text-slate-700">Nombre</label>
            <input id={`eu-nombre-${u.id_usuario}`} value={form.nombre} maxLength={150}
              onChange={(e) => setForm((f) => ({ ...f, nombre: e.target.value }))}
              className={`${claseControl(errores.nombre)} h-9`} {...ariaProps(`eu-nombre-${u.id_usuario}`, errores.nombre)} />
            {errores.nombre && <p id={`eu-nombre-${u.id_usuario}-error`} className="mt-1 text-xs text-error">{errores.nombre}</p>}
          </div>
          <div>
            <label htmlFor={`eu-correo-${u.id_usuario}`} className="mb-1 block text-xs font-medium text-slate-700">Correo</label>
            <input id={`eu-correo-${u.id_usuario}`} type="email" value={form.correo} maxLength={150}
              onChange={(e) => setForm((f) => ({ ...f, correo: e.target.value }))}
              className={`${claseControl(errores.correo)} h-9`} {...ariaProps(`eu-correo-${u.id_usuario}`, errores.correo)} />
            {errores.correo && <p id={`eu-correo-${u.id_usuario}-error`} className="mt-1 text-xs text-error">{errores.correo}</p>}
          </div>
          <div>
            <label htmlFor={`eu-rol-${u.id_usuario}`} className="mb-1 block text-xs font-medium text-slate-700">Rol</label>
            <select id={`eu-rol-${u.id_usuario}`} value={form.rol} disabled={u.rol === 'Alumno' || esYo}
              onChange={(e) => setForm((f) => ({ ...f, rol: e.target.value as Rol }))}
              className={`${claseControl(errores.rol)} h-9 cursor-pointer disabled:cursor-not-allowed disabled:bg-fondo`}>
              {(u.rol === 'Alumno' ? ['Alumno' as Rol] : ROLES_PERSONAL).map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <p className="mt-1 text-xs text-slate-500">
              {u.rol === 'Alumno'
                ? 'El número de control es inmutable: un alumno no cambia de rol.'
                : esYo ? 'No puedes cambiar tu propio rol.' : errores.rol ?? ''}
            </p>
          </div>
          <div className="flex items-end gap-2">
            <button type="submit" disabled={trabajando}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-primario px-3 text-sm font-semibold text-white transition hover:bg-institucional disabled:opacity-60">
              {trabajando && <Spinner className="h-4 w-4" />}
              Guardar
            </button>
            <button type="button" onClick={() => setEditando(false)} className={`${CLASE_BOTON_SECUNDARIO} h-9 text-sm`}>Cancelar</button>
          </div>
        </form>
      )}
    </li>
  );
}
