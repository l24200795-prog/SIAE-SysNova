/**
 * Gestión de talleres (SCR-006 · SCRUM-24). Administrador y Personal.
 *
 *  - Alta: se guarda como 'Borrador' o ya publicado ('Activa').
 *  - Edición: solo se envían los campos que cambiaron.
 *  - Desactivar: baja lógica (RN-007), con confirmación. Nada se borra.
 * El servidor vuelve a validar todo (permisos, horario, referencias y cupo).
 */
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  actualizarActividad,
  cambiarEstadoActividad,
  crearActividad,
  listarActividades,
  obtenerOpcionesActividad,
  type ActividadDTO,
  type ActualizarActividadRequest,
  type CrearActividadRequest,
  type OpcionesActividadDTO,
} from '../../api/actividades';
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
import { COLOR_ESTADO, DIAS } from '../catalogo/CatalogoPage';
import PanelLayout from '../panel/PanelLayout';

interface FormTaller {
  nombre: string;
  descripcion: string;
  dias: string[];
  hora_inicio: string;
  hora_fin: string;
  cupo_maximo: string;
  id_periodo: string;
  id_aula: string;
  id_responsable: string;
  estado: CrearActividadRequest['estado'];
}
type CampoTaller = keyof FormTaller;
type Errores = Partial<Record<CampoTaller, string>>;

const FORM_INICIAL: FormTaller = {
  nombre: '',
  descripcion: '',
  dias: [],
  hora_inicio: '',
  hora_fin: '',
  cupo_maximo: '',
  id_periodo: '',
  id_aula: '',
  id_responsable: '',
  estado: 'Borrador',
};

const CLASE_BOTON_SECUNDARIO =
  'h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-fondo disabled:opacity-60';

const hora = (h: string) => h.slice(0, 5);
const inscritosDe = (a: ActividadDTO) => a.cupo_maximo - a.lugares_disponibles;
const mensajeError = (err: unknown, porDefecto: string) => (err instanceof ApiError ? err.message : porDefecto);

const aFormulario = (a: ActividadDTO): FormTaller => ({
  nombre: a.nombre,
  descripcion: a.descripcion ?? '',
  dias: DIAS.filter((d) => a.dias.split(',').some((x) => x.trim() === d)),
  hora_inicio: hora(a.hora_inicio),
  hora_fin: hora(a.hora_fin),
  cupo_maximo: String(a.cupo_maximo),
  id_periodo: String(a.id_periodo),
  id_aula: String(a.aula.id_aula),
  id_responsable: a.responsable ? String(a.responsable.id_usuario) : '',
  estado: 'Borrador', // no se usa al editar
});

const validar = (f: FormTaller, editando: ActividadDTO | null): Errores => {
  const e: Errores = {};
  if (!f.nombre.trim()) e.nombre = 'El nombre del taller es obligatorio';
  if (f.dias.length === 0) e.dias = 'Selecciona al menos un día';
  if (!f.hora_inicio) e.hora_inicio = 'La hora de inicio es obligatoria';
  if (!f.hora_fin) e.hora_fin = 'La hora final es obligatoria';
  else if (f.hora_inicio && f.hora_fin <= f.hora_inicio) e.hora_fin = 'La hora final debe ser posterior a la hora de inicio';
  const cupo = Number(f.cupo_maximo);
  if (!Number.isInteger(cupo) || cupo <= 0) e.cupo_maximo = 'El cupo debe ser un entero mayor que cero';
  else if (editando && cupo < inscritosDe(editando)) {
    e.cupo_maximo = `No puede ser menor que los ${inscritosDe(editando)} alumnos inscritos`;
  }
  if (!f.id_periodo) e.id_periodo = 'Selecciona el periodo';
  if (!f.id_aula) e.id_aula = 'Selecciona el aula';
  // Un taller que ya existe sin docente puede seguir así (lo solicita un docente, SCRUM-33).
  if (!f.id_responsable && !(editando && !editando.responsable)) e.id_responsable = 'Selecciona al responsable';
  return e;
};

const aDatos = (f: FormTaller): Omit<CrearActividadRequest, 'estado'> => ({
  nombre: f.nombre.trim(),
  descripcion: f.descripcion.trim() || null,
  dias: f.dias.join(', '),
  hora_inicio: f.hora_inicio,
  hora_fin: f.hora_fin,
  cupo_maximo: Number(f.cupo_maximo),
  id_periodo: Number(f.id_periodo),
  id_aula: Number(f.id_aula),
  id_responsable: Number(f.id_responsable),
});

/** Solo lo que cambió: así no se pisa lo que otra persona editó mientras tanto. */
const soloCambios = (f: FormTaller, original: ActividadDTO): ActualizarActividadRequest => {
  const antes = aDatos(aFormulario(original));
  const ahora = aDatos(f);
  return Object.fromEntries(
    Object.entries(ahora).filter(([campo, valor]) => valor !== antes[campo as keyof typeof antes]),
  ) as ActualizarActividadRequest;
};

export default function TalleresPage() {
  const { usuario } = useSesion();
  const [talleres, setTalleres] = useState<ActividadDTO[]>([]);
  const [opciones, setOpciones] = useState<OpcionesActividadDTO | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const [editando, setEditando] = useState<ActividadDTO | null>(null);
  const [form, setForm] = useState<FormTaller>(FORM_INICIAL);
  const [errores, setErrores] = useState<Errores>({});
  const [aviso, setAviso] = useState<Aviso>(null);
  const [enviando, setEnviando] = useState(false);

  const [avisoLista, setAvisoLista] = useState<Aviso>(null);
  const [confirmando, setConfirmando] = useState<number | null>(null);
  const [procesando, setProcesando] = useState<number | null>(null);
  const formRef = useRef<HTMLElement>(null);

  const cargar = useCallback(async () => {
    setErrorCarga(null);
    try {
      const [lista, op] = await Promise.all([listarActividades(), obtenerOpcionesActividad()]);
      setTalleres(lista);
      setOpciones(op);
    } catch (err) {
      setErrorCarga(mensajeError(err, 'No se pudieron cargar los talleres.'));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrores((prev) => ({ ...prev, [name]: undefined }));
  };

  const alternarDia = (dia: string) => {
    setForm((prev) => ({
      ...prev,
      dias: DIAS.filter((d) => (d === dia ? !prev.dias.includes(d) : prev.dias.includes(d))),
    }));
    setErrores((prev) => ({ ...prev, dias: undefined }));
  };

  const abrirFormulario = (taller: ActividadDTO | null) => {
    setEditando(taller);
    setForm(taller ? aFormulario(taller) : FORM_INICIAL);
    setErrores({});
    setAviso(null);
    if (taller) formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAviso(null);
    const errs = validar(form, editando);
    setErrores(errs);
    if (Object.keys(errs).length > 0) {
      setAviso({ tipo: 'error', texto: 'Revisa los campos marcados.' });
      return;
    }

    const cambios = editando ? soloCambios(form, editando) : null;
    if (cambios && Object.keys(cambios).length === 0) {
      setAviso({ tipo: 'error', texto: 'No hay cambios que guardar.' });
      return;
    }

    setEnviando(true);
    try {
      const guardado =
        editando && cambios
          ? await actualizarActividad(editando.id_actividad, cambios)
          : await crearActividad({ ...aDatos(form), estado: form.estado });
      abrirFormulario(null);
      setAviso({
        tipo: 'exito',
        texto: editando
          ? `Taller actualizado: ${guardado.nombre}.`
          : guardado.estado === 'Borrador'
            ? `Taller guardado como borrador: ${guardado.nombre}. Aún no es visible para los alumnos.`
            : `Taller publicado: ${guardado.nombre}.`,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        const errsServidor: Errores = {};
        for (const c of Object.keys(FORM_INICIAL) as CampoTaller[]) if (err.campos[c]) errsServidor[c] = err.campos[c];
        setErrores(errsServidor);
      }
      setAviso({ tipo: 'error', texto: mensajeError(err, 'Ocurrió un error inesperado. Intenta de nuevo.') });
    } finally {
      setEnviando(false);
      void cargar(); // también tras un error: el número de inscritos pudo cambiar
    }
  };

  const cambiarEstado = async (taller: ActividadDTO, estado: 'Activa' | 'Inactiva') => {
    setProcesando(taller.id_actividad);
    setAvisoLista(null);
    try {
      await cambiarEstadoActividad(taller.id_actividad, estado);
      setAvisoLista({
        tipo: 'exito',
        texto:
          estado === 'Inactiva'
            ? `${taller.nombre} fue desactivado. Sus inscripciones e historial se conservan.`
            : `${taller.nombre} ahora es visible en el catálogo de alumnos.`,
      });
      if (editando?.id_actividad === taller.id_actividad) abrirFormulario(null);
    } catch (err) {
      setAvisoLista({ tipo: 'error', texto: mensajeError(err, 'No se pudo cambiar el estado del taller.') });
    } finally {
      setProcesando(null);
      setConfirmando(null);
      void cargar();
    }
  };

  const nombrePeriodo = (id: number) => opciones?.periodos.find((p) => p.id_periodo === id)?.nombre ?? '';
  // El responsable actual puede no estar en la lista (p. ej. cuenta desactivada): se agrega para no perderlo.
  const responsableExtra =
    editando?.responsable && !opciones?.responsables.some((r) => r.id_usuario === editando.responsable?.id_usuario)
      ? editando.responsable
      : null;

  return (
    <PanelLayout titulo="Gestión de talleres" descripcion="Crea, edita y desactiva los talleres extraescolares del semestre.">
      {usuario && (
        <Link to={INICIO_POR_ROL[usuario.rol]} className="-mt-4 mb-6 inline-flex text-sm font-medium text-primario hover:text-institucional">
          ← Volver al panel
        </Link>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {/* Alta / edición */}
        <section ref={formRef} className="scroll-mt-20 rounded-2xl border border-slate-200/80 bg-superficie p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-semibold text-texto">{editando ? 'Editar taller' : 'Crear taller'}</h2>
          <p className="mt-1 mb-5 text-sm text-slate-600">
            {editando ? editando.nombre : 'Un borrador no es visible para los alumnos hasta que se publica.'}
          </p>
          <AvisoFormulario aviso={aviso} />
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <Campo id="t-nombre" etiqueta="Nombre del taller" error={errores.nombre}>
              <input id="t-nombre" name="nombre" maxLength={100} value={form.nombre} onChange={handleChange}
                className={claseControl(errores.nombre)} {...ariaProps('t-nombre', errores.nombre)} />
            </Campo>
            <Campo id="t-descripcion" etiqueta="Descripción (opcional)" error={errores.descripcion}>
              <textarea id="t-descripcion" name="descripcion" maxLength={500} rows={2} value={form.descripcion} onChange={handleChange}
                className={`${claseControl(errores.descripcion)} h-auto py-2.5`} {...ariaProps('t-descripcion', errores.descripcion)} />
            </Campo>

            <fieldset aria-describedby={errores.dias ? 't-dias-error' : undefined}>
              <legend className="mb-1.5 text-sm font-medium text-slate-700">Días de la semana</legend>
              <div className="flex flex-wrap gap-2">
                {DIAS.map((d) => (
                  <label key={d} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition ${
                    form.dias.includes(d) ? 'border-primario bg-primario/10 font-medium text-primario' : 'border-slate-300 text-slate-700 hover:border-slate-400'
                  }`}>
                    <input type="checkbox" checked={form.dias.includes(d)} onChange={() => alternarDia(d)} className="h-4 w-4 accent-primario" />
                    {d}
                  </label>
                ))}
              </div>
              {errores.dias && <p id="t-dias-error" className="mt-1.5 text-sm text-error">{errores.dias}</p>}
            </fieldset>

            <div className="grid grid-cols-2 gap-4">
              <Campo id="t-inicio" etiqueta="Hora de inicio" error={errores.hora_inicio}>
                <input id="t-inicio" name="hora_inicio" type="time" value={form.hora_inicio} onChange={handleChange}
                  className={claseControl(errores.hora_inicio)} {...ariaProps('t-inicio', errores.hora_inicio)} />
              </Campo>
              <Campo id="t-fin" etiqueta="Hora final" error={errores.hora_fin}>
                <input id="t-fin" name="hora_fin" type="time" value={form.hora_fin} onChange={handleChange}
                  className={claseControl(errores.hora_fin)} {...ariaProps('t-fin', errores.hora_fin)} />
              </Campo>
            </div>

            <Campo id="t-cupo" etiqueta="Cupo máximo" error={errores.cupo_maximo}
              ayuda={editando ? `Mínimo ${Math.max(1, inscritosDe(editando))} (alumnos inscritos actualmente).` : undefined}>
              <input id="t-cupo" name="cupo_maximo" type="number" inputMode="numeric" min={1} step={1} value={form.cupo_maximo} onChange={handleChange}
                className={claseControl(errores.cupo_maximo)} {...ariaProps('t-cupo', errores.cupo_maximo, Boolean(editando))} />
            </Campo>

            <Campo id="t-periodo" etiqueta="Periodo académico" error={errores.id_periodo}>
              <select id="t-periodo" name="id_periodo" value={form.id_periodo} onChange={handleChange}
                className={`${claseControl(errores.id_periodo)} cursor-pointer`} {...ariaProps('t-periodo', errores.id_periodo)}>
                <option value="">Selecciona…</option>
                {opciones?.periodos
                  .filter((p) => p.estado !== 'Cerrado' || p.id_periodo === editando?.id_periodo)
                  .map((p) => <option key={p.id_periodo} value={p.id_periodo}>{p.nombre} ({p.estado})</option>)}
              </select>
            </Campo>

            <Campo id="t-aula" etiqueta="Aula" error={errores.id_aula}>
              <select id="t-aula" name="id_aula" value={form.id_aula} onChange={handleChange}
                className={`${claseControl(errores.id_aula)} cursor-pointer`} {...ariaProps('t-aula', errores.id_aula)}>
                <option value="">Selecciona…</option>
                {opciones?.aulas.map((a) => <option key={a.id_aula} value={a.id_aula}>{a.nombre} (capacidad {a.capacidad})</option>)}
              </select>
            </Campo>

            <Campo id="t-responsable" etiqueta="Responsable" error={errores.id_responsable}>
              <select id="t-responsable" name="id_responsable" value={form.id_responsable} onChange={handleChange}
                className={`${claseControl(errores.id_responsable)} cursor-pointer`} {...ariaProps('t-responsable', errores.id_responsable)}>
                <option value="">{editando && !editando.responsable ? 'Sin docente asignado' : 'Selecciona…'}</option>
                {responsableExtra && <option value={responsableExtra.id_usuario}>{responsableExtra.nombre} (actual)</option>}
                {opciones?.responsables.map((r) => <option key={r.id_usuario} value={r.id_usuario}>{r.nombre} ({r.rol})</option>)}
              </select>
            </Campo>

            {editando ? (
              <p className="text-sm text-slate-600">
                Estado actual: <strong className="text-texto">{editando.estado}</strong>. Se cambia con los botones de la lista.
              </p>
            ) : (
              <Campo id="t-estado" etiqueta="Estado" error={errores.estado}>
                <select id="t-estado" name="estado" value={form.estado} onChange={handleChange}
                  className={`${claseControl(errores.estado)} cursor-pointer`} {...ariaProps('t-estado', errores.estado)}>
                  <option value="Borrador">Borrador (no visible para alumnos)</option>
                  <option value="Activa">Activa (publicada en el catálogo)</option>
                </select>
              </Campo>
            )}

            <button type="submit" disabled={enviando || !opciones} className={CLASE_BOTON_PRIMARIO}>
              {enviando && <Spinner />}
              {enviando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Crear taller'}
            </button>
            {editando && (
              <button type="button" onClick={() => abrirFormulario(null)} disabled={enviando} className={`${CLASE_BOTON_SECUNDARIO} w-full`}>
                Cancelar edición
              </button>
            )}
          </form>
        </section>

        {/* Lista */}
        <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-superficie shadow-sm">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4 sm:px-6">
            <h2 className="text-lg font-semibold text-texto">Talleres</h2>
            <span className="text-sm text-slate-500">{cargando ? 'Cargando…' : `${talleres.length} mostrados`}</span>
          </div>
          {avisoLista && <div className="px-5 pt-4 sm:px-6"><AvisoFormulario aviso={avisoLista} /></div>}
          {errorCarga ? (
            <div className="px-6 py-8 text-sm text-error" role="alert">
              <p>{errorCarga}</p>
              <button type="button" onClick={() => void cargar()} className="mt-3 font-semibold underline underline-offset-2">
                Intentar de nuevo
              </button>
            </div>
          ) : cargando ? (
            <div className="flex justify-center py-12 text-primario"><Spinner className="h-7 w-7" /></div>
          ) : talleres.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-slate-500">Aún no hay talleres registrados.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {talleres.map((t) => {
                const ocupado = procesando === t.id_actividad;
                return (
                  <li key={t.id_actividad} className="px-5 py-4 sm:px-6">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-texto">{t.nombre}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {t.dias} · {hora(t.hora_inicio)} – {hora(t.hora_fin)} · {t.aula.nombre}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {nombrePeriodo(t.id_periodo)} · {t.responsable?.nombre ?? 'Sin docente asignado'} · {inscritosDe(t)}/{t.cupo_maximo} inscritos
                        </p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${COLOR_ESTADO[t.estado]}`}>
                        {t.estado}
                      </span>
                    </div>

                    {confirmando === t.id_actividad ? (
                      <div className="mt-3 rounded-xl border border-error/25 bg-error/5 p-4" role="alertdialog" aria-labelledby={`desactivar-${t.id_actividad}`}>
                        <p id={`desactivar-${t.id_actividad}`} className="text-sm text-texto">
                          ¿Desactivar <strong>{t.nombre}</strong>? Dejará de aparecer en el catálogo de alumnos.
                          {inscritosDe(t) > 0 && ` Sus ${inscritosDe(t)} inscripciones activas se conservan.`}
                        </p>
                        <div className="mt-3 flex justify-end gap-2">
                          <button type="button" onClick={() => setConfirmando(null)} disabled={ocupado} className={CLASE_BOTON_SECUNDARIO}>
                            Cancelar
                          </button>
                          <button type="button" onClick={() => void cambiarEstado(t, 'Inactiva')} disabled={ocupado}
                            className="flex h-9 items-center gap-2 rounded-lg bg-error px-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60">
                            {ocupado && <Spinner className="h-4 w-4" />}
                            Sí, desactivar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" onClick={() => abrirFormulario(t)} disabled={ocupado || enviando} className={CLASE_BOTON_SECUNDARIO}>
                          Editar
                        </button>
                        {(t.estado === 'Borrador' || t.estado === 'Cerrada' || t.estado === 'Inactiva') && (
                          <button type="button" onClick={() => void cambiarEstado(t, 'Activa')} disabled={procesando !== null}
                            className="flex h-9 items-center gap-2 rounded-lg bg-primario px-3 text-sm font-semibold text-white transition hover:bg-institucional disabled:opacity-60">
                            {ocupado && <Spinner className="h-4 w-4" />}
                            {t.estado === 'Borrador' ? 'Publicar' : 'Reactivar'}
                          </button>
                        )}
                        {t.estado !== 'Inactiva' && (
                          <button type="button" onClick={() => setConfirmando(t.id_actividad)} disabled={procesando !== null}
                            className="h-9 rounded-lg border border-error/30 px-3 text-sm font-semibold text-error transition hover:bg-error/5 disabled:opacity-60">
                            Desactivar
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </PanelLayout>
  );
}
