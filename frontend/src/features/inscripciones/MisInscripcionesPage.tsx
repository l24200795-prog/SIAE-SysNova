/**
 * Mis inscripciones (SCR-005 · WF-005) y baja voluntaria en dos pasos (WF-006).
 * SCRUM-31 · solo Alumno.
 *
 * Paso 1: "Dar de baja" abre un modal preventivo.
 * Paso 2: "Sí, dar de baja" envía { confirmacion: true }. El servidor valida
 * que la inscripción sea del alumno y que el periodo siga activo, y en una
 * transacción la cancela y libera el lugar.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api/client';
import {
  cancelarInscripcion,
  listarMisInscripciones,
  type EstatusCredito,
  type EstadoInscripcion,
  type MiInscripcionDTO,
} from '../../api/inscripciones';
import { AvisoFormulario, CLASE_BOTON_PRIMARIO, IconoAlerta, Spinner, type Aviso } from '../../components/formulario';
import PanelLayout from '../panel/PanelLayout';

export const COLOR_CREDITO: Record<EstatusCredito, string> = {
  Pendiente: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  Acreditado: 'bg-emerald-100 text-emerald-800 ring-emerald-600/20',
  'No acreditado': 'bg-error/10 text-error ring-error/20',
};

export const COLOR_ESTADO: Record<EstadoInscripcion, string> = {
  Activa: 'bg-primario/10 text-primario ring-primario/20',
  Evaluada: 'bg-institucional/10 text-institucional ring-institucional/20',
  Cancelada: 'bg-slate-200 text-slate-600 ring-slate-500/20',
};

const hora = (h: string) => h.slice(0, 5);

export function Insignia({ clase, children }: { clase: string; children: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${clase}`}>
      {children}
    </span>
  );
}

function TarjetaInscripcion(props: { inscripcion: MiInscripcionDTO; onBaja: () => void }) {
  const { inscripcion: i, onBaja } = props;
  const asistencia = Math.min(100, Math.max(0, i.porcentaje_asistencia));
  return (
    <article className="animate-aparecer flex flex-col rounded-2xl border border-slate-200/80 bg-superficie p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-semibold text-texto">{i.actividad_nombre}</h2>
        <Insignia clase={COLOR_ESTADO[i.estado]}>{i.estado}</Insignia>
      </div>

      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
        <dt className="text-slate-500">Aula</dt>
        <dd className="text-texto">{i.aula_nombre}</dd>
        <dt className="text-slate-500">Horario</dt>
        <dd className="text-texto">
          {i.dias} · {hora(i.hora_inicio)} – {hora(i.hora_fin)}
        </dd>
        <dt className="text-slate-500">Crédito</dt>
        <dd><Insignia clase={COLOR_CREDITO[i.estatus_credito]}>{i.estatus_credito}</Insignia></dd>
      </dl>

      <div className="mt-4">
        <div className="mb-1 flex justify-between text-xs text-slate-500">
          <span>Asistencia</span>
          <span className="font-semibold text-texto">{asistencia.toFixed(asistencia % 1 ? 2 : 0)} %</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Asistencia"
          aria-valuenow={asistencia} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-primario transition-all" style={{ width: `${asistencia}%` }} />
        </div>
      </div>

      <Link to={`/catalogo/${i.id_actividad}`} className="mt-4 inline-flex text-sm font-semibold text-primario hover:text-institucional">
        Ver materiales →
      </Link>

      {i.estado === 'Activa' && (
        <button
          type="button"
          onClick={onBaja}
          className="mt-5 h-10 rounded-lg border border-error/30 px-3 text-sm font-semibold text-error transition hover:bg-error/5 focus:outline-none focus-visible:ring-4 focus-visible:ring-error/20"
        >
          Dar de baja
        </button>
      )}
    </article>
  );
}

/** Modal preventivo (paso 2). Escape o "No, conservarla" lo cierran sin hacer nada. */
function ModalBaja(props: {
  inscripcion: MiInscripcionDTO;
  procesando: boolean;
  error: string | null;
  onConfirmar: () => void;
  onCerrar: () => void;
}) {
  const { inscripcion, procesando, error, onConfirmar, onCerrar } = props;
  const cancelarRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelarRef.current?.focus(); // el foco inicia en la opción segura
    const alTeclear = (e: KeyboardEvent) => e.key === 'Escape' && !procesando && onCerrar();
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [procesando, onCerrar]);

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-900/40 p-4" onClick={() => !procesando && onCerrar()}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="baja-titulo"
        aria-describedby="baja-texto"
        onClick={(e) => e.stopPropagation()}
        className="animate-aparecer w-full max-w-md rounded-2xl bg-superficie p-6 shadow-xl"
      >
        <div className="flex items-start gap-3 text-error">
          <IconoAlerta />
          <h2 id="baja-titulo" className="text-lg font-semibold text-texto">¿Darte de baja de {inscripcion.actividad_nombre}?</h2>
        </div>
        <p id="baja-texto" className="mt-3 text-sm leading-relaxed text-slate-600">
          Perderás tu lugar en el taller y se liberará para otro alumno. Esta acción no se puede deshacer: si cambias de
          opinión tendrás que volver a inscribirte y solo podrás hacerlo si todavía hay cupo.
        </p>

        {error && (
          <p className="mt-4 rounded-lg border border-error/25 bg-error/10 px-3.5 py-2.5 text-sm text-error" role="alert">{error}</p>
        )}

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            ref={cancelarRef}
            type="button"
            onClick={onCerrar}
            disabled={procesando}
            className="h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition hover:bg-fondo focus:outline-none focus-visible:ring-4 focus-visible:ring-primario/20 disabled:opacity-60"
          >
            No, conservarla
          </button>
          <button
            type="button"
            onClick={onConfirmar}
            disabled={procesando}
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-error px-4 text-sm font-semibold text-white shadow-md transition hover:opacity-90 focus:outline-none focus-visible:ring-4 focus-visible:ring-error/30 disabled:opacity-60"
          >
            {procesando && <Spinner className="h-4 w-4" />}
            {procesando ? 'Dando de baja…' : 'Sí, dar de baja'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function MisInscripcionesPage() {
  const [inscripciones, setInscripciones] = useState<MiInscripcionDTO[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);

  const [seleccionada, setSeleccionada] = useState<MiInscripcionDTO | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [errorBaja, setErrorBaja] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setErrorCarga(null);
    try {
      setInscripciones(await listarMisInscripciones());
    } catch (err) {
      setErrorCarga(err instanceof ApiError ? err.message : 'No se pudieron cargar tus inscripciones.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const cerrarModal = useCallback(() => {
    setSeleccionada(null);
    setErrorBaja(null);
  }, []);

  const confirmarBaja = async () => {
    if (!seleccionada) return;
    setProcesando(true);
    setErrorBaja(null);
    try {
      const { inscripcion } = await cancelarInscripcion(seleccionada.id_inscripcion);
      setAviso({ tipo: 'exito', texto: `Cancelaste tu inscripción en ${inscripcion.actividad_nombre}. El lugar quedó disponible.` });
      setSeleccionada(null);
      await cargar();
    } catch (err) {
      // Se queda en el modal para que el alumno lea el motivo (p. ej. periodo cerrado, 409).
      setErrorBaja(err instanceof ApiError ? err.message : 'Ocurrió un error inesperado. Intenta de nuevo.');
    } finally {
      setProcesando(false);
    }
  };

  // Las canceladas no cuentan como "inscrito": no se listan.
  const vigentes = inscripciones.filter((i) => i.estado !== 'Cancelada');
  const periodo = inscripciones[0];

  return (
    <PanelLayout
      titulo="Mis inscripciones"
      descripcion={
        periodo
          ? `Periodo ${periodo.periodo_nombre}${periodo.periodo_estado === 'Activo' ? '' : ` (${periodo.periodo_estado.toLowerCase()})`}`
          : 'Talleres en los que estás inscrito en el periodo actual.'
      }
    >
      <Link to="/alumno" className="-mt-4 mb-6 inline-flex text-sm font-medium text-primario hover:text-institucional">
        ← Volver al panel
      </Link>

      <AvisoFormulario aviso={aviso} />

      {cargando ? (
        <div className="flex justify-center py-16 text-primario" role="status">
          <Spinner className="h-7 w-7" />
          <span className="sr-only">Cargando inscripciones…</span>
        </div>
      ) : errorCarga ? (
        <div className="rounded-2xl border border-error/20 bg-error/5 px-5 py-6 text-sm text-error" role="alert">
          <p>{errorCarga}</p>
          <button type="button" onClick={() => { setCargando(true); void cargar(); }} className="mt-3 font-semibold underline underline-offset-2">
            Intentar de nuevo
          </button>
        </div>
      ) : vigentes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 px-5 py-12 text-center">
          <p className="text-sm text-slate-600">Aún no estás inscrito en ninguna actividad.</p>
          <Link to="/catalogo" className={`${CLASE_BOTON_PRIMARIO} mx-auto mt-5 sm:w-56`}>
            Ir al catálogo
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {vigentes.map((i) => (
            <TarjetaInscripcion key={i.id_inscripcion} inscripcion={i} onBaja={() => setSeleccionada(i)} />
          ))}
        </div>
      )}

      {seleccionada && (
        <ModalBaja
          inscripcion={seleccionada}
          procesando={procesando}
          error={errorBaja}
          onConfirmar={() => void confirmarBaja()}
          onCerrar={cerrarModal}
        />
      )}
    </PanelLayout>
  );
}
