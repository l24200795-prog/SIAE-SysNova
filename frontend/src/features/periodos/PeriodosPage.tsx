/**
 * Periodos escolares (SCRUM-18 · RN-001). Solo Administrador.
 *
 *  - Alta: el periodo nace 'Programado'.
 *  - Edición: nombre y fechas, mientras no esté 'Cerrado'.
 *  - Estado: Programado → Activo → Cerrado, con confirmación. Solo puede haber
 *    un periodo 'Activo'; el servidor lo vuelve a validar en una transacción.
 */
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api/client';
import {
  actualizarPeriodo,
  cambiarEstadoPeriodo,
  crearPeriodo,
  listarPeriodos,
  type DatosPeriodo,
  type EstadoPeriodo,
  type PeriodoDTO,
} from '../../api/periodos';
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
  inicio: string; // valor de <input type="datetime-local">, hora local
  fin: string;
}
type Errores = Partial<Record<keyof Form, string>>;

const VACIO: Form = { nombre: '', inicio: '', fin: '' };

export const COLOR_PERIODO: Record<EstadoPeriodo, string> = {
  Programado: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  Activo: 'bg-emerald-100 text-emerald-800 ring-emerald-600/20',
  Cerrado: 'bg-slate-200 text-slate-700 ring-slate-500/20',
};

const CLASE_BOTON_SECUNDARIO =
  'h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-fondo disabled:opacity-60';

/** ISO (UTC) → "AAAA-MM-DDTHH:mm" en la hora local del navegador. */
const aLocal = (iso: string): string => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** Hora local del formulario → ISO (UTC): el servidor la recibe sin ambigüedad de zona. */
const aIso = (local: string): string => new Date(local).toISOString();

export const fechaCorta = (iso: string): string =>
  new Date(iso).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });

const validar = (f: Form): Errores => {
  const e: Errores = {};
  if (!f.nombre.trim()) e.nombre = 'El nombre es obligatorio';
  if (!f.inicio) e.inicio = 'La fecha de inicio es obligatoria';
  if (!f.fin) e.fin = 'La fecha de fin es obligatoria';
  else if (f.inicio && f.fin <= f.inicio) e.fin = 'La fecha de fin debe ser posterior a la de inicio';
  return e;
};

/** Siguiente estado que ofrece cada botón (mismas transiciones que el servidor). */
const ACCIONES: Record<EstadoPeriodo, { estado: EstadoPeriodo; texto: string; aviso: string }[]> = {
  Programado: [
    { estado: 'Activo', texto: 'Activar', aviso: 'Se abrirán inscripciones y bajas para este periodo.' },
    { estado: 'Cerrado', texto: 'Descartar', aviso: 'El periodo quedará cerrado sin haberse abierto. No se puede deshacer.' },
  ],
  Activo: [{ estado: 'Cerrado', texto: 'Cerrar', aviso: 'Terminan inscripciones y bajas. No se puede deshacer.' }],
  Cerrado: [],
};

export default function PeriodosPage() {
  const [periodos, setPeriodos] = useState<PeriodoDTO[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const [editando, setEditando] = useState<PeriodoDTO | null>(null);
  const [form, setForm] = useState<Form>(VACIO);
  const [errores, setErrores] = useState<Errores>({});
  const [aviso, setAviso] = useState<Aviso>(null);
  const [enviando, setEnviando] = useState(false);

  const [avisoLista, setAvisoLista] = useState<Aviso>(null);
  const [confirmando, setConfirmando] = useState<{ id: number; estado: EstadoPeriodo } | null>(null);
  const [procesando, setProcesando] = useState<number | null>(null);
  const formRef = useRef<HTMLElement>(null);

  const cargar = useCallback(async () => {
    setErrorCarga(null);
    try {
      setPeriodos(await listarPeriodos());
    } catch (err) {
      setErrorCarga(err instanceof ApiError ? err.message : 'No se pudieron cargar los periodos.');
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

  const empezarEdicion = (p: PeriodoDTO) => {
    setEditando(p);
    setForm({ nombre: p.nombre, inicio: aLocal(p.fecha_hora_inicio), fin: aLocal(p.fecha_hora_fin) });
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

    const datos: DatosPeriodo = { nombre: form.nombre.trim(), fecha_hora_inicio: aIso(form.inicio), fecha_hora_fin: aIso(form.fin) };
    setEnviando(true);
    try {
      if (editando) {
        const cambios: Partial<DatosPeriodo> = {};
        if (datos.nombre !== editando.nombre) cambios.nombre = datos.nombre;
        if (form.inicio !== aLocal(editando.fecha_hora_inicio)) cambios.fecha_hora_inicio = datos.fecha_hora_inicio;
        if (form.fin !== aLocal(editando.fecha_hora_fin)) cambios.fecha_hora_fin = datos.fecha_hora_fin;
        if (Object.keys(cambios).length === 0) {
          setAviso({ tipo: 'exito', texto: 'No hay cambios por guardar.' });
          return;
        }
        const p = await actualizarPeriodo(editando.id_periodo, cambios);
        setAviso({ tipo: 'exito', texto: `Se guardaron los cambios de "${p.nombre}".` });
        setEditando(null);
      } else {
        const p = await crearPeriodo(datos);
        setAviso({ tipo: 'exito', texto: `Periodo "${p.nombre}" creado como Programado.` });
      }
      setForm(VACIO);
      await cargar();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrores({
          nombre: err.campos.nombre,
          inicio: err.campos.fecha_hora_inicio,
          fin: err.campos.fecha_hora_fin,
        });
        setAviso({ tipo: 'error', texto: err.message });
      } else {
        setAviso({ tipo: 'error', texto: 'Ocurrió un error inesperado.' });
      }
    } finally {
      setEnviando(false);
    }
  };

  const confirmarEstado = async (p: PeriodoDTO, estado: EstadoPeriodo) => {
    setProcesando(p.id_periodo);
    setAvisoLista(null);
    try {
      await cambiarEstadoPeriodo(p.id_periodo, estado);
      setAvisoLista({ tipo: 'exito', texto: `"${p.nombre}" ahora está ${estado === 'Activo' ? 'activo' : 'cerrado'}.` });
      if (editando?.id_periodo === p.id_periodo) cancelarEdicion();
      await cargar();
    } catch (err) {
      setAvisoLista({ tipo: 'error', texto: err instanceof ApiError ? err.message : 'No se pudo cambiar el estado.' });
    } finally {
      setProcesando(null);
      setConfirmando(null);
    }
  };

  const activo = periodos.find((p) => p.estado === 'Activo');

  return (
    <PanelLayout
      titulo="Periodos escolares"
      descripcion="Solo puede haber un periodo activo: es el único en el que se permiten inscripciones y bajas."
    >
      <Link to="/admin" className="-mt-4 mb-6 inline-flex text-sm font-medium text-primario hover:text-institucional">
        ← Volver al panel
      </Link>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section ref={formRef} className="h-fit rounded-2xl border border-slate-200/80 bg-superficie p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-semibold text-texto">{editando ? 'Editar periodo' : 'Nuevo periodo'}</h2>
          <p className="mt-1 mb-5 text-sm text-slate-600">
            {editando ? `Editando "${editando.nombre}" (${editando.estado}).` : 'Se crea como Programado; actívalo cuando inicien las inscripciones.'}
          </p>
          <AvisoFormulario aviso={aviso} />
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <Campo id="per-nombre" etiqueta="Nombre" error={errores.nombre}>
              <input id="per-nombre" name="nombre" value={form.nombre} onChange={handleChange} maxLength={100}
                placeholder="Agosto-Diciembre 2027" className={claseControl(errores.nombre)} {...ariaProps('per-nombre', errores.nombre)} />
            </Campo>
            <Campo id="per-inicio" etiqueta="Inicio" error={errores.inicio}>
              <input id="per-inicio" name="inicio" type="datetime-local" value={form.inicio} onChange={handleChange}
                className={claseControl(errores.inicio)} {...ariaProps('per-inicio', errores.inicio)} />
            </Campo>
            <Campo id="per-fin" etiqueta="Fin" error={errores.fin}>
              <input id="per-fin" name="fin" type="datetime-local" value={form.fin} onChange={handleChange}
                className={claseControl(errores.fin)} {...ariaProps('per-fin', errores.fin)} />
            </Campo>
            <div className="flex flex-col gap-3 pt-2 sm:flex-row">
              <button type="submit" disabled={enviando} className={CLASE_BOTON_PRIMARIO}>
                {enviando && <Spinner />}
                {enviando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Crear periodo'}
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
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold text-texto">Periodos registrados</h2>
            <span className="text-sm text-slate-500">
              {activo ? <>Activo: <strong className="text-texto">{activo.nombre}</strong></> : 'Ningún periodo activo'}
            </span>
          </div>
          <AvisoFormulario aviso={avisoLista} />

          {cargando ? (
            <div className="flex justify-center py-12 text-primario"><Spinner className="h-8 w-8" /></div>
          ) : errorCarga ? (
            <p className="rounded-xl border border-error/25 bg-error/10 px-4 py-3 text-sm text-error" role="alert">{errorCarga}</p>
          ) : periodos.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">Aún no hay periodos. Crea el primero con el formulario.</p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {periodos.map((p) => (
                <li key={p.id_periodo} className="py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-texto">{p.nombre}</p>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${COLOR_PERIODO[p.estado]}`}>
                          {p.estado}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">
                        {fechaCorta(p.fecha_hora_inicio)} – {fechaCorta(p.fecha_hora_fin)}
                      </p>
                    </div>
                    {confirmando?.id === p.id_periodo ? null : (
                      <div className="flex flex-wrap gap-2">
                        {p.estado !== 'Cerrado' && (
                          <button type="button" onClick={() => empezarEdicion(p)} className={CLASE_BOTON_SECUNDARIO}>Editar</button>
                        )}
                        {ACCIONES[p.estado].map((a) => (
                          <button key={a.estado} type="button" onClick={() => setConfirmando({ id: p.id_periodo, estado: a.estado })}
                            className={a.estado === 'Activo'
                              ? 'h-9 rounded-lg bg-primario px-3 text-sm font-semibold text-white transition hover:bg-institucional'
                              : `${CLASE_BOTON_SECUNDARIO} hover:border-error/40 hover:text-error`}>
                            {a.texto}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {confirmando?.id === p.id_periodo && (
                    <div className="animate-aparecer mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                      <p>
                        <strong>¿{ACCIONES[p.estado].find((a) => a.estado === confirmando.estado)?.texto} "{p.nombre}"?</strong>{' '}
                        {ACCIONES[p.estado].find((a) => a.estado === confirmando.estado)?.aviso}
                      </p>
                      <div className="mt-3 flex gap-2">
                        <button type="button" disabled={procesando === p.id_periodo} onClick={() => void confirmarEstado(p, confirmando.estado)}
                          className="flex h-9 items-center gap-2 rounded-lg bg-amber-600 px-3 text-sm font-semibold text-white transition hover:bg-amber-700 disabled:opacity-60">
                          {procesando === p.id_periodo && <Spinner className="h-4 w-4" />}
                          Sí, confirmar
                        </button>
                        <button type="button" onClick={() => setConfirmando(null)} className={CLASE_BOTON_SECUNDARIO}>No</button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </PanelLayout>
  );
}
