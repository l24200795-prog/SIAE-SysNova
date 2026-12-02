/**
 * Gestión del grupo de un taller (MOD-001 · SCRUM-28), dentro del detalle SCR-003.
 *
 * Solo se muestra a Administrador, Personal o al docente responsable:
 *  - Consultar los alumnos inscritos (y, opcionalmente, las bajas).
 *  - Dar de baja a un alumno, con confirmación en dos pasos.
 *  - Cambiar el cupo del taller (nunca menor que los inscritos activos).
 * El servidor vuelve a validar permisos, periodo activo y cupo; aquí solo se
 * muestra y se traducen sus respuestas.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { cambiarCupo, type ActividadDTO } from '../../api/actividades';
import { ApiError } from '../../api/client';
import { darDeBajaInscrito, listarInscritos, type InscritoGrupoDTO } from '../../api/inscripciones';
import { AvisoFormulario, Spinner, type Aviso } from '../../components/formulario';

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });

const CLASE_BOTON_SECUNDARIO =
  'h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-fondo disabled:opacity-60';

const ESTILO_ESTADO: Record<InscritoGrupoDTO['estado'], string> = {
  Activa: 'bg-exito/10 text-exito',
  Cancelada: 'bg-slate-100 text-slate-500',
  Evaluada: 'bg-primario/10 text-primario',
};

const mensajeError = (err: unknown, porDefecto: string) => (err instanceof ApiError ? err.message : porDefecto);

/** Cambio de cupo: un campo numérico y "Guardar". */
function CambiarCupo({
  actividad,
  inscritosActivos,
  onGuardado,
}: {
  actividad: ActividadDTO;
  inscritosActivos: number;
  onGuardado: () => void;
}) {
  const [valor, setValor] = useState(String(actividad.cupo_maximo));
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => setValor(String(actividad.cupo_maximo)), [actividad.cupo_maximo]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAviso(null);
    const cupo = Number(valor);
    if (!Number.isInteger(cupo) || cupo <= 0) {
      setError('Escribe un número entero mayor que cero.');
      return;
    }
    if (cupo < inscritosActivos) {
      setError(`No puede ser menor que los ${inscritosActivos} alumnos inscritos.`);
      return;
    }
    setError(null);
    setGuardando(true);
    try {
      const r = await cambiarCupo(actividad.id_actividad, cupo);
      setAviso({
        tipo: 'exito',
        texto: `Cupo actualizado a ${r.cupo_maximo}. ${
          r.lugares_disponibles > 0 ? `Quedan ${r.lugares_disponibles} lugares.` : 'El taller quedó lleno.'
        }`,
      });
      onGuardado();
    } catch (err) {
      setError(err instanceof ApiError && err.campos.cupo_maximo ? err.campos.cupo_maximo : null);
      setAviso({ tipo: 'error', texto: mensajeError(err, 'No se pudo cambiar el cupo. Intenta de nuevo.') });
    } finally {
      setGuardando(false);
    }
  };

  const sinCambios = Number(valor) === actividad.cupo_maximo;

  return (
    <form onSubmit={handleSubmit} noValidate className="border-b border-slate-200/80 px-5 py-4 sm:px-6">
      <AvisoFormulario aviso={aviso} />
      <label htmlFor="cupo" className="mb-1.5 block text-sm font-medium text-slate-700">Cupo máximo</label>
      <div className="flex flex-wrap items-start gap-3">
        <input
          id="cupo"
          type="number"
          inputMode="numeric"
          min={Math.max(1, inscritosActivos)}
          step={1}
          value={valor}
          onChange={(e) => {
            setValor(e.target.value);
            setError(null);
          }}
          disabled={guardando}
          aria-invalid={error ? true : undefined}
          aria-describedby="cupo-ayuda"
          className={`h-9 w-28 rounded-lg border bg-white px-3 text-sm text-texto shadow-sm focus:outline-none focus-visible:ring-4 focus-visible:ring-primario/20 ${
            error ? 'border-error' : 'border-slate-300'
          }`}
        />
        <button
          type="submit"
          disabled={guardando || sinCambios}
          className="flex h-9 items-center gap-2 rounded-lg bg-primario px-4 text-sm font-semibold text-white transition hover:bg-institucional disabled:opacity-60"
        >
          {guardando && <Spinner className="h-4 w-4" />}
          Guardar cupo
        </button>
      </div>
      <p id="cupo-ayuda" className={`mt-1.5 text-xs ${error ? 'text-error' : 'text-slate-500'}`} role={error ? 'alert' : undefined}>
        {error ?? `Mínimo ${Math.max(1, inscritosActivos)} (alumnos inscritos actualmente).`}
      </p>
    </form>
  );
}

export default function GestionGrupo({ actividad, onCambio }: { actividad: ActividadDTO; onCambio: () => void }) {
  const [inscritos, setInscritos] = useState<InscritoGrupoDTO[] | null>(null);
  const [errorLista, setErrorLista] = useState<string | null>(null);
  const [mostrarBajas, setMostrarBajas] = useState(false);
  const [confirmando, setConfirmando] = useState<number | null>(null);
  const [procesando, setProcesando] = useState<number | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);

  const cargar = useCallback(async () => {
    try {
      setInscritos(await listarInscritos(actividad.id_actividad));
      setErrorLista(null);
    } catch (err) {
      setErrorLista(mensajeError(err, 'No se pudo cargar la lista de alumnos.'));
    }
  }, [actividad.id_actividad]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const activos = inscritos?.filter((i) => i.estado === 'Activa') ?? [];
  const visibles = mostrarBajas ? inscritos ?? [] : activos;
  const totalBajas = (inscritos?.length ?? 0) - activos.length;

  const darDeBaja = async (alumno: InscritoGrupoDTO) => {
    setProcesando(alumno.id_inscripcion);
    setAviso(null);
    try {
      const r = await darDeBajaInscrito(actividad.id_actividad, alumno.id_inscripcion);
      setAviso({
        tipo: 'exito',
        texto: `${alumno.nombre} fue dado de baja. Lugares disponibles: ${r.lugares_disponibles}.`,
      });
      setConfirmando(null);
      await cargar();
      onCambio();
    } catch (err) {
      setConfirmando(null);
      setAviso({ tipo: 'error', texto: mensajeError(err, 'No se pudo dar de baja al alumno. Intenta de nuevo.') });
    } finally {
      setProcesando(null);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-superficie shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-lg font-semibold text-texto">Alumnos inscritos</h2>
          <p className="text-sm text-slate-500">
            {inscritos ? `${activos.length} de ${actividad.cupo_maximo} lugares ocupados` : 'Cargando…'}
          </p>
        </div>
        {totalBajas > 0 && (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={mostrarBajas} onChange={(e) => setMostrarBajas(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-primario focus:ring-primario/30" />
            Mostrar bajas y evaluados ({totalBajas})
          </label>
        )}
      </div>

      <CambiarCupo actividad={actividad} inscritosActivos={activos.length} onGuardado={onCambio} />

      {aviso && <div className="px-5 pt-4 sm:px-6"><AvisoFormulario aviso={aviso} /></div>}

      {errorLista ? (
        <p className="px-6 py-8 text-center text-sm text-error" role="alert">{errorLista}</p>
      ) : inscritos === null ? (
        <div className="flex justify-center py-10 text-primario" role="status">
          <Spinner />
          <span className="sr-only">Cargando alumnos…</span>
        </div>
      ) : visibles.length === 0 ? (
        <p className="px-6 py-10 text-center text-sm text-slate-500">Aún no hay alumnos inscritos en este taller.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {visibles.map((a) => (
            <li key={a.id_inscripcion} className="px-5 py-3.5 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-texto">
                    {a.nombre}
                    <span className={`ml-2 rounded-md px-2 py-0.5 text-[11px] font-bold ${ESTILO_ESTADO[a.estado]}`}>{a.estado}</span>
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {a.matricula} · {a.correo} · inscrito el {fecha(a.fecha_registro)}
                    {a.fecha_cancelacion && ` · baja el ${fecha(a.fecha_cancelacion)}`}
                  </p>
                </div>
                {a.estado === 'Activa' && confirmando !== a.id_inscripcion && (
                  <button type="button" onClick={() => setConfirmando(a.id_inscripcion)} disabled={procesando !== null}
                    className="h-9 shrink-0 rounded-lg border border-error/30 px-3 text-sm font-semibold text-error transition hover:bg-error/5 disabled:opacity-60">
                    Dar de baja
                  </button>
                )}
              </div>

              {confirmando === a.id_inscripcion && (
                <div className="mt-3 rounded-xl border border-error/25 bg-error/5 p-4" role="alertdialog" aria-labelledby={`baja-${a.id_inscripcion}`}>
                  <p id={`baja-${a.id_inscripcion}`} className="text-sm text-texto">
                    ¿Dar de baja a <strong>{a.nombre}</strong> ({a.matricula}) de <strong>{actividad.nombre}</strong>?
                    Su lugar quedará libre para otro alumno.
                  </p>
                  <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <button type="button" onClick={() => setConfirmando(null)} disabled={procesando !== null} className={CLASE_BOTON_SECUNDARIO}>
                      Cancelar
                    </button>
                    <button type="button" onClick={() => void darDeBaja(a)} disabled={procesando !== null}
                      className="flex h-9 items-center justify-center gap-2 rounded-lg bg-error px-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60">
                      {procesando === a.id_inscripcion && <Spinner className="h-4 w-4" />}
                      Sí, dar de baja
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
