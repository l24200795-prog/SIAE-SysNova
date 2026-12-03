/**
 * Catálogo de aulas (SCRUM-19). Administrador y Personal.
 * Alta y edición; no hay borrado porque los talleres guardan la referencia (RN-007).
 * El servidor vuelve a validar todo (nombre único, capacidad > 0).
 */
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { actualizarAula, crearAula, listarAulas, type AulaDTO, type DatosAula } from '../../api/aulas';
import { ApiError } from '../../api/client';
import { INICIO_POR_ROL, useSesion } from '../../auth/SesionContext';
import {
  AvisoFormulario,
  CLASE_BOTON_PRIMARIO,
  Campo,
  Spinner,
  ariaProps,
  claseControl,
  type Aviso,
} from '../../components/formulario';
import PanelLayout from '../panel/PanelLayout';

interface Form {
  nombre: string;
  ubicacion: string;
  capacidad: string;
}
type Errores = Partial<Record<keyof Form, string>>;

const VACIO: Form = { nombre: '', ubicacion: '', capacidad: '' };

const CLASE_BOTON_SECUNDARIO =
  'h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-fondo disabled:opacity-60';

const validar = (f: Form): Errores => {
  const e: Errores = {};
  if (!f.nombre.trim()) e.nombre = 'El nombre es obligatorio';
  const n = Number(f.capacidad);
  if (!/^\d+$/.test(f.capacidad) || n <= 0) e.capacidad = 'La capacidad debe ser un entero mayor que cero';
  return e;
};

const aDatos = (f: Form): DatosAula => ({
  nombre: f.nombre.trim(),
  ubicacion: f.ubicacion.trim() || null,
  capacidad: Number(f.capacidad),
});

export default function AulasPage() {
  const { usuario } = useSesion();
  const [aulas, setAulas] = useState<AulaDTO[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const [editando, setEditando] = useState<AulaDTO | null>(null);
  const [form, setForm] = useState<Form>(VACIO);
  const [errores, setErrores] = useState<Errores>({});
  const [aviso, setAviso] = useState<Aviso>(null);
  const [enviando, setEnviando] = useState(false);
  const formRef = useRef<HTMLElement>(null);

  const cargar = useCallback(async () => {
    setErrorCarga(null);
    try {
      setAulas(await listarAulas());
    } catch (err) {
      setErrorCarga(err instanceof ApiError ? err.message : 'No se pudieron cargar las aulas.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const campo = e.target.name as keyof Form;
    setForm((prev) => ({ ...prev, [campo]: e.target.value }));
    setErrores((prev) => ({ ...prev, [campo]: undefined }));
  };

  const empezarEdicion = (a: AulaDTO) => {
    setEditando(a);
    setForm({ nombre: a.nombre, ubicacion: a.ubicacion ?? '', capacidad: String(a.capacidad) });
    setErrores({});
    setAviso(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const cancelarEdicion = () => {
    setEditando(null);
    setForm(VACIO);
    setErrores({});
    setAviso(null);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAviso(null);
    const errs = validar(form);
    setErrores(errs);
    if (Object.keys(errs).length > 0) return;

    const datos = aDatos(form);
    setEnviando(true);
    try {
      if (editando) {
        const cambios = Object.fromEntries(
          Object.entries(datos).filter(([k, v]) => v !== editando[k as keyof DatosAula]),
        ) as Partial<DatosAula>;
        if (Object.keys(cambios).length === 0) {
          setAviso({ tipo: 'exito', texto: 'No hay cambios por guardar.' });
          return;
        }
        const a = await actualizarAula(editando.id_aula, cambios);
        setAviso({ tipo: 'exito', texto: `Se guardaron los cambios de "${a.nombre}".` });
        setEditando(null);
      } else {
        const a = await crearAula(datos);
        setAviso({ tipo: 'exito', texto: `Aula "${a.nombre}" registrada.` });
      }
      setForm(VACIO);
      await cargar();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrores({ nombre: err.campos.nombre, ubicacion: err.campos.ubicacion, capacidad: err.campos.capacidad });
        setAviso({ tipo: 'error', texto: err.message });
      } else {
        setAviso({ tipo: 'error', texto: 'Ocurrió un error inesperado.' });
      }
    } finally {
      setEnviando(false);
    }
  };

  return (
    <PanelLayout titulo="Aulas" descripcion="Espacios donde se imparten los talleres. La capacidad es informativa para asignar cupos.">
      {usuario && (
        <Link to={INICIO_POR_ROL[usuario.rol]} className="-mt-4 mb-6 inline-flex text-sm font-medium text-primario hover:text-institucional">
          ← Volver al panel
        </Link>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section ref={formRef} className="h-fit rounded-2xl border border-slate-200/80 bg-superficie p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-semibold text-texto">{editando ? 'Editar aula' : 'Nueva aula'}</h2>
          <p className="mt-1 mb-5 text-sm text-slate-600">
            {editando ? `Editando "${editando.nombre}".` : 'El nombre debe ser único.'}
          </p>
          <AvisoFormulario aviso={aviso} />
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <Campo id="aula-nombre" etiqueta="Nombre" error={errores.nombre}>
              <input id="aula-nombre" name="nombre" value={form.nombre} onChange={handleChange} maxLength={100}
                placeholder="Sala de música" className={claseControl(errores.nombre)} {...ariaProps('aula-nombre', errores.nombre)} />
            </Campo>
            <Campo id="aula-ubicacion" etiqueta="Ubicación (opcional)" error={errores.ubicacion}>
              <input id="aula-ubicacion" name="ubicacion" value={form.ubicacion} onChange={handleChange} maxLength={150}
                placeholder="Edificio K, planta baja" className={claseControl(errores.ubicacion)} {...ariaProps('aula-ubicacion', errores.ubicacion)} />
            </Campo>
            <Campo id="aula-capacidad" etiqueta="Capacidad" error={errores.capacidad}>
              <input id="aula-capacidad" name="capacidad" inputMode="numeric" value={form.capacidad} onChange={handleChange} maxLength={4}
                placeholder="30" className={claseControl(errores.capacidad)} {...ariaProps('aula-capacidad', errores.capacidad)} />
            </Campo>
            <div className="flex flex-col gap-3 pt-2 sm:flex-row">
              <button type="submit" disabled={enviando} className={CLASE_BOTON_PRIMARIO}>
                {enviando && <Spinner />}
                {enviando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Registrar aula'}
              </button>
              {editando && (
                <button type="button" onClick={cancelarEdicion} className={`${CLASE_BOTON_SECUNDARIO} h-12 sm:w-40`}>
                  Cancelar
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-superficie p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold text-texto">Aulas registradas</h2>
            <span className="text-sm text-slate-500">{cargando ? 'Cargando…' : `${aulas.length} en total`}</span>
          </div>
          {cargando ? (
            <div className="flex justify-center py-12 text-primario"><Spinner className="h-8 w-8" /></div>
          ) : errorCarga ? (
            <p className="rounded-xl border border-error/25 bg-error/10 px-4 py-3 text-sm text-error" role="alert">{errorCarga}</p>
          ) : aulas.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">Aún no hay aulas registradas.</p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {aulas.map((a) => (
                <li key={a.id_aula} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div className="min-w-0">
                    <p className="font-medium text-texto">{a.nombre}</p>
                    <p className="text-sm text-slate-600">
                      {a.ubicacion ?? 'Sin ubicación'} · capacidad {a.capacidad}
                    </p>
                  </div>
                  <button type="button" onClick={() => empezarEdicion(a)} className={CLASE_BOTON_SECUNDARIO}>Editar</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </PanelLayout>
  );
}
