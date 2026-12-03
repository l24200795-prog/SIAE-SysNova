/**
 * Detalle de una actividad (SCR-003) con sus materiales (MOD-004 · SCRUM-33).
 *
 *  - Alumno inscrito, staff o docente responsable: ve la lista y descarga.
 *  - Administrador, Personal o docente responsable: además sube archivos
 *    (SCR-004) con barra de progreso.
 *  - Alumno no inscrito: el servidor responde 403 y se le invita a inscribirse.
 *  - Administrador, Personal o docente responsable: también administran el grupo
 *    (lista de alumnos, bajas y cupo · SCRUM-28, ver GestionGrupo).
 * Las reglas reales las aplica el backend; aquí solo se decide qué mostrar.
 */
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { obtenerActividad, type ActividadDTO } from '../../api/actividades';
import { ApiError } from '../../api/client';
import { inscribirse, listarMisInscripciones } from '../../api/inscripciones';
import {
  ACCEPT_MATERIALES,
  descargarMaterial,
  etiquetaFormato,
  listarMateriales,
  subirMaterial,
  tamanoLegible,
  validarArchivo,
  type MaterialDTO,
} from '../../api/materiales';
import { obtenerParametrosPublicos } from '../../api/parametros';
import { misSolicitudes, solicitarTaller, type SolicitudResponsableDTO } from '../../api/solicitudes';
import { useSesion } from '../../auth/SesionContext';
import { AvisoFormulario, CLASE_BOTON_PRIMARIO, Spinner, type Aviso } from '../../components/formulario';
import PanelLayout from '../panel/PanelLayout';
import CapturaAvance from './CapturaAvance';
import GestionGrupo from './GestionGrupo';

const hora = (h: string) => h.slice(0, 5);
const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });

/** Formulario de subida (SCR-004). */
function SubirMaterial({ id_actividad, onSubido }: { id_actividad: number; onSubido: () => void }) {
  const [maxMb, setMaxMb] = useState<number | null>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [progreso, setProgreso] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // El límite sale de PARAMETRO_SISTEMA (SCRUM-25), no está escrito en el código.
    obtenerParametrosPublicos()
      .then((p) => setMaxMb(p.tamano_maximo_mb))
      .catch(() => setMaxMb(5)); // si falla, el backend sigue validando con el valor real
  }, []);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const elegido = e.target.files?.[0] ?? null;
    setAviso(null);
    setArchivo(elegido);
    setError(elegido && maxMb !== null ? validarArchivo(elegido, maxMb) : null);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAviso(null);
    if (!archivo) {
      setError('Selecciona un archivo.');
      return;
    }
    const errorLocal = validarArchivo(archivo, maxMb ?? 5);
    if (errorLocal) {
      setError(errorLocal);
      return;
    }
    setProgreso(0);
    try {
      const creado = await subirMaterial(id_actividad, archivo, setProgreso);
      setAviso({ tipo: 'exito', texto: `Se subió "${creado.nombre_original}".` });
      setArchivo(null);
      if (inputRef.current) inputRef.current.value = '';
      onSubido();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo subir el archivo. Intenta de nuevo.');
    } finally {
      setProgreso(null);
    }
  };

  const subiendo = progreso !== null;

  return (
    <form onSubmit={handleSubmit} noValidate className="rounded-2xl border border-slate-200/80 bg-superficie p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold text-texto">Subir material</h2>
      <p className="mt-1 mb-5 text-sm text-slate-600">
        PDF, DOCX, JPG o PNG · máximo {maxMb ?? '…'} MB. Solo lo verán los alumnos inscritos.
      </p>
      <AvisoFormulario aviso={aviso} />

      <label htmlFor="archivo" className="mb-1.5 block text-sm font-medium text-slate-700">Archivo</label>
      <input
        ref={inputRef}
        id="archivo"
        type="file"
        accept={ACCEPT_MATERIALES}
        onChange={handleChange}
        disabled={subiendo}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'archivo-error' : undefined}
        className={`block w-full cursor-pointer rounded-lg border bg-white text-sm text-slate-600 shadow-sm file:mr-3 file:cursor-pointer file:border-0 file:bg-primario/10 file:px-4 file:py-2.5 file:text-sm file:font-semibold file:text-primario hover:file:bg-primario/15 ${
          error ? 'border-error' : 'border-slate-300'
        }`}
      />
      {error && <p id="archivo-error" className="mt-1.5 text-sm text-error" role="alert">{error}</p>}
      {archivo && !error && <p className="mt-1.5 text-xs text-slate-500">{archivo.name} · {tamanoLegible(archivo.size)}</p>}

      {subiendo && (
        <div className="mt-4">
          <div className="mb-1 flex justify-between text-xs text-slate-500">
            <span>Subiendo…</span>
            <span className="font-semibold text-texto">{progreso} %</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Avance de la subida"
            aria-valuenow={progreso} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-primario transition-all" style={{ width: `${progreso}%` }} />
          </div>
        </div>
      )}

      <button type="submit" disabled={subiendo || !archivo || !!error} className={`${CLASE_BOTON_PRIMARIO} mt-5`}>
        {subiendo && <Spinner />}
        {subiendo ? 'Subiendo…' : 'Subir archivo'}
      </button>
    </form>
  );
}

/**
 * Alumno: inscribirse al taller (SCRUM-30) con confirmación en dos pasos.
 * El servidor decide (periodo activo, cupo, duplicados); aquí solo se
 * muestra el botón cuando tiene sentido y se traduce la respuesta.
 */
function Inscribirse({ actividad, onInscrito }: { actividad: ActividadDTO; onInscrito: () => void }) {
  const [inscrito, setInscrito] = useState<boolean | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<Aviso>(null);

  useEffect(() => {
    listarMisInscripciones()
      .then((mias) =>
        setInscrito(mias.some((i) => i.id_actividad === actividad.id_actividad && (i.estado === 'Activa' || i.estado === 'Evaluada'))),
      )
      .catch(() => setInscrito(false)); // si falla, el servidor igual rechaza el duplicado
  }, [actividad.id_actividad]);

  const enviar = async () => {
    setEnviando(true);
    setAviso(null);
    try {
      const r = await inscribirse(actividad.id_actividad);
      setInscrito(true);
      setConfirmando(false);
      setAviso({
        tipo: 'exito',
        texto: `¡Listo! Quedaste inscrito en ${r.inscripcion.actividad_nombre}. ${
          r.actividad_llena ? 'Ocupaste el último lugar.' : `Quedan ${r.lugares_disponibles} lugares.`
        }`,
      });
      onInscrito();
    } catch (err) {
      setConfirmando(false);
      if (err instanceof ApiError && err.code === 'CONFLICT' && err.message.startsWith('Ya estás inscrito')) setInscrito(true);
      setAviso({ tipo: 'error', texto: err instanceof ApiError ? err.message : 'No se pudo completar la inscripción. Intenta de nuevo.' });
      if (err instanceof ApiError && err.code === 'CUPO_AGOTADO') onInscrito(); // refresca los lugares mostrados
    } finally {
      setEnviando(false);
    }
  };

  const abierta = actividad.estado === 'Activa' && actividad.lugares_disponibles > 0;

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-superficie p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold text-texto">Inscripción</h2>
      <p className="mt-1 mb-5 text-sm text-slate-600">
        {actividad.lugares_disponibles} de {actividad.cupo_maximo} lugares disponibles.
      </p>
      <AvisoFormulario aviso={aviso} />

      {inscrito === null ? (
        <div className="flex justify-center text-primario"><Spinner /></div>
      ) : inscrito ? (
        <Link to="/alumno/inscripciones" className="inline-flex text-sm font-semibold text-primario hover:text-institucional">
          Ya estás inscrito · Ver mis inscripciones →
        </Link>
      ) : !abierta ? (
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
          {actividad.estado === 'Llena' || actividad.lugares_disponibles <= 0
            ? 'Cupo agotado: este taller ya no tiene lugares.'
            : 'Este taller no está abierto a inscripciones.'}
        </p>
      ) : !confirmando ? (
        <button type="button" onClick={() => setConfirmando(true)} className={CLASE_BOTON_PRIMARIO}>
          Inscribirme
        </button>
      ) : (
        <div className="rounded-xl border border-primario/25 bg-primario/5 p-4" role="alertdialog" aria-labelledby="inscribir-titulo">
          <p id="inscribir-titulo" className="text-sm text-texto">
            Te inscribirás en <strong>{actividad.nombre}</strong> ({actividad.dias}, {hora(actividad.hora_inicio)} – {hora(actividad.hora_fin)}). ¿Continuar?
          </p>
          <div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setConfirmando(false)} disabled={enviando}
              className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-fondo disabled:opacity-60">
              Cancelar
            </button>
            <button type="button" onClick={() => void enviar()} disabled={enviando}
              className="flex h-10 items-center justify-center gap-2 rounded-lg bg-primario px-4 text-sm font-semibold text-white transition hover:bg-institucional disabled:opacity-60">
              {enviando && <Spinner className="h-4 w-4" />}
              Sí, inscribirme
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * Docente frente a un taller SIN docente: solicita ser responsable (dos pasos).
 * No queda asignado hasta que el Administrador apruebe la solicitud.
 */
function SolicitarTaller({ actividad }: { actividad: ActividadDTO }) {
  const [solicitudes, setSolicitudes] = useState<SolicitudResponsableDTO[] | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    misSolicitudes()
      .then((todas) => setSolicitudes(todas.filter((s) => s.id_actividad === actividad.id_actividad)))
      .catch(() => setSolicitudes([]));
  }, [actividad.id_actividad]);

  const pendiente = solicitudes?.find((s) => s.estado === 'Pendiente');
  const ultimaRechazada = !pendiente && solicitudes?.find((s) => s.estado === 'Rechazada');

  const enviar = async () => {
    setEnviando(true);
    setError(null);
    try {
      const creada = await solicitarTaller(actividad.id_actividad);
      setSolicitudes((prev) => [creada, ...(prev ?? [])]);
      setConfirmando(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo enviar la solicitud. Intenta de nuevo.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-superficie p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold text-texto">¿Impartes este taller?</h2>
      <p className="mt-1 text-sm text-slate-600">
        Este taller aún no tiene docente. Solicita ser el responsable; el Administrador revisará tu solicitud y,
        cuando la apruebe, podrás subir materiales.
      </p>
      {error && <p className="mt-4 rounded-lg border border-error/25 bg-error/10 px-3.5 py-2.5 text-sm text-error" role="alert">{error}</p>}

      {solicitudes === null ? (
        <div className="mt-5 flex justify-center text-primario"><Spinner /></div>
      ) : pendiente ? (
        <p className="mt-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
          Tu solicitud está <strong>pendiente de aprobación</strong> del Administrador (enviada el {fecha(pendiente.fecha_solicitud)}).
        </p>
      ) : (
        <>
          {ultimaRechazada && (
            <p className="mt-4 text-sm text-slate-500">Tu solicitud anterior fue rechazada. Puedes enviar una nueva.</p>
          )}
          {!confirmando ? (
            <button type="button" onClick={() => setConfirmando(true)} className={`${CLASE_BOTON_PRIMARIO} mt-5`}>
              Solicitar ser responsable
            </button>
          ) : (
            <div className="mt-5 rounded-xl border border-primario/25 bg-primario/5 p-4" role="alertdialog" aria-labelledby="solicitar-titulo">
              <p id="solicitar-titulo" className="text-sm text-texto">
                Se enviará tu solicitud para ser responsable de <strong>{actividad.nombre}</strong>. ¿Continuar?
              </p>
              <div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => setConfirmando(false)} disabled={enviando}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-fondo disabled:opacity-60">
                  Cancelar
                </button>
                <button type="button" onClick={() => void enviar()} disabled={enviando}
                  className="flex h-10 items-center justify-center gap-2 rounded-lg bg-primario px-4 text-sm font-semibold text-white transition hover:bg-institucional disabled:opacity-60">
                  {enviando && <Spinner className="h-4 w-4" />}
                  Sí, enviar solicitud
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default function ActividadDetallePage() {
  const { id } = useParams();
  const id_actividad = Number(id);
  const { usuario } = useSesion();

  const [actividad, setActividad] = useState<ActividadDTO | null>(null);
  const [errorActividad, setErrorActividad] = useState<string | null>(null);
  const [materiales, setMateriales] = useState<MaterialDTO[]>([]);
  const [errorMateriales, setErrorMateriales] = useState<ApiError | null>(null);
  const [cargando, setCargando] = useState(true);
  const [descargando, setDescargando] = useState<number | null>(null);
  const [errorDescarga, setErrorDescarga] = useState<string | null>(null);

  const cargarMateriales = useCallback(async () => {
    try {
      setMateriales(await listarMateriales(id_actividad));
      setErrorMateriales(null);
    } catch (err) {
      setErrorMateriales(err instanceof ApiError ? err : new ApiError(0, 'ERROR', 'No se pudieron cargar los materiales.'));
    }
  }, [id_actividad]);

  useEffect(() => {
    if (!Number.isInteger(id_actividad) || id_actividad <= 0) {
      setErrorActividad('La actividad no existe.');
      setCargando(false);
      return;
    }
    Promise.all([
      obtenerActividad(id_actividad).then(setActividad),
      cargarMateriales(),
    ])
      .catch((err) => setErrorActividad(err instanceof ApiError ? err.message : 'No se pudo cargar la actividad.'))
      .finally(() => setCargando(false));
  }, [id_actividad, cargarMateriales]);

  const puedeSubir =
    !!usuario &&
    !!actividad &&
    (usuario.rol === 'Administrador' ||
      usuario.rol === 'Personal' ||
      (usuario.rol === 'Docente' && actividad.responsable?.id_usuario === usuario.id_usuario));
  // Solo talleres SIN docente se pueden solicitar: nadie le quita el taller a otro.
  const puedeSolicitar =
    !!actividad && usuario?.rol === 'Docente' && actividad.responsable === null && actividad.estado !== 'Inactiva';
  const esAlumno = usuario?.rol === 'Alumno';

  /** Tras inscribirse: lugares actualizados y, ya inscrito, acceso a los materiales. */
  const alInscribirse = () => {
    obtenerActividad(id_actividad).then(setActividad).catch(() => undefined);
    void cargarMateriales();
  };

  const descargar = async (m: MaterialDTO) => {
    setDescargando(m.id_material);
    setErrorDescarga(null);
    try {
      await descargarMaterial(m);
    } catch (err) {
      setErrorDescarga(err instanceof ApiError ? err.message : 'No se pudo descargar el archivo.');
    } finally {
      setDescargando(null);
    }
  };

  return (
    <PanelLayout
      titulo={actividad?.nombre ?? 'Detalle de actividad'}
      descripcion={actividad?.descripcion ?? 'Horario, aula y materiales del taller.'}
    >
      <Link to="/catalogo" className="-mt-4 mb-6 inline-flex text-sm font-medium text-primario hover:text-institucional">
        ← Volver al catálogo
      </Link>

      {cargando ? (
        <div className="flex justify-center py-16 text-primario" role="status">
          <Spinner className="h-7 w-7" />
          <span className="sr-only">Cargando…</span>
        </div>
      ) : errorActividad || !actividad ? (
        <p className="rounded-2xl border border-error/20 bg-error/5 px-5 py-6 text-sm text-error" role="alert">
          {errorActividad ?? 'La actividad no existe.'}
        </p>
      ) : (
        <div className={`grid gap-6 ${puedeSubir || puedeSolicitar || esAlumno ? 'lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : ''}`}>
          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200/80 bg-superficie p-5 shadow-sm sm:p-6">
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-slate-500">Días</dt>
                <dd className="text-texto">{actividad.dias}</dd>
                <dt className="text-slate-500">Horario</dt>
                <dd className="text-texto">{hora(actividad.hora_inicio)} – {hora(actividad.hora_fin)}</dd>
                <dt className="text-slate-500">Aula</dt>
                <dd className="text-texto">
                  {actividad.aula.nombre}
                  {actividad.aula.ubicacion && <span className="text-slate-500"> · {actividad.aula.ubicacion}</span>}
                </dd>
                <dt className="text-slate-500">Responsable</dt>
                <dd className={actividad.responsable ? 'text-texto' : 'italic text-slate-500'}>
                  {actividad.responsable?.nombre ?? 'Sin docente asignado'}
                </dd>
                <dt className="text-slate-500">Lugares</dt>
                <dd className="text-texto">{actividad.lugares_disponibles} de {actividad.cupo_maximo} disponibles</dd>
              </dl>
            </section>

            <section className="rounded-2xl border border-slate-200/80 bg-superficie shadow-sm">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4 sm:px-6">
                <h2 className="text-lg font-semibold text-texto">Materiales</h2>
                {!errorMateriales && <span className="text-sm text-slate-500">{materiales.length} archivo(s)</span>}
              </div>

              {errorDescarga && <p className="px-6 pt-4 text-sm text-error" role="alert">{errorDescarga}</p>}

              {errorMateriales ? (
                <div className="px-6 py-8 text-center text-sm text-slate-600">
                  <p>{errorMateriales.status === 403 ? 'Inscríbete en este taller para ver y descargar sus materiales.' : errorMateriales.message}</p>
                  {errorMateriales.status === 403 && usuario?.rol === 'Alumno' && (
                    <Link to="/alumno/inscripciones" className="mt-3 inline-flex font-semibold text-primario hover:text-institucional">
                      Ver mis inscripciones →
                    </Link>
                  )}
                </div>
              ) : materiales.length === 0 ? (
                <p className="px-6 py-10 text-center text-sm text-slate-500">Este taller aún no tiene materiales.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {materiales.map((m) => (
                    <li key={m.id_material} className="flex items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-fondo sm:px-6">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="shrink-0 rounded-md bg-primario/10 px-2 py-1 text-[11px] font-bold text-primario">
                          {etiquetaFormato(m)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-texto">{m.nombre_original}</p>
                          <p className="truncate text-xs text-slate-500">
                            {tamanoLegible(m.tamano_bytes)} · {fecha(m.fecha_carga)} · {m.cargado_por.nombre}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void descargar(m)}
                        disabled={descargando === m.id_material}
                        className="flex h-9 shrink-0 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 transition hover:border-primario/40 hover:text-primario focus:outline-none focus-visible:ring-4 focus-visible:ring-primario/20 disabled:opacity-60"
                      >
                        {descargando === m.id_material && <Spinner className="h-4 w-4" />}
                        Descargar
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {puedeSubir && (
              <GestionGrupo
                actividad={actividad}
                onCambio={() => void obtenerActividad(id_actividad).then(setActividad).catch(() => undefined)}
              />
            )}
            {puedeSubir && (
              <CapturaAvance
                actividad={actividad}
                puedeEvaluar={usuario?.rol === 'Administrador' || usuario?.rol === 'Personal'}
              />
            )}
          </div>

          {puedeSubir && <SubirMaterial id_actividad={actividad.id_actividad} onSubido={() => void cargarMateriales()} />}
          {puedeSolicitar && <SolicitarTaller actividad={actividad} />}
          {esAlumno && <Inscribirse actividad={actividad} onInscrito={alInscribirse} />}
        </div>
      )}
    </PanelLayout>
  );
}
