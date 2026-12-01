/**
 * Panel del Administrador · Solicitudes para ser responsable de un taller (SCRUM-33).
 * Aprobar asigna el taller al docente (y rechaza las demás del mismo taller);
 * rechazar deja el taller sin docente. Cada acción pide confirmación.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { resolverSolicitud, solicitudesPendientes, type SolicitudResponsableDTO } from '../../api/solicitudes';
import { AvisoFormulario, Spinner, type Aviso } from '../../components/formulario';

type Decision = 'aprobar' | 'rechazar';

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });

export default function SolicitudesResponsable() {
  const [solicitudes, setSolicitudes] = useState<SolicitudResponsableDTO[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [confirmando, setConfirmando] = useState<{ id: number; decision: Decision } | null>(null);
  const [procesando, setProcesando] = useState<number | null>(null);

  const cargar = useCallback(async () => {
    setError(null);
    try {
      setSolicitudes(await solicitudesPendientes());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudieron cargar las solicitudes.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const resolver = async (s: SolicitudResponsableDTO, decision: Decision) => {
    setProcesando(s.id_solicitud);
    setAviso(null);
    try {
      await resolverSolicitud(s.id_solicitud, decision);
      setAviso({
        tipo: 'exito',
        texto:
          decision === 'aprobar'
            ? `${s.docente.nombre} ahora es responsable de ${s.actividad_nombre}.`
            : `Rechazaste la solicitud de ${s.docente.nombre} para ${s.actividad_nombre}.`,
      });
    } catch (err) {
      setAviso({ tipo: 'error', texto: err instanceof ApiError ? err.message : 'No se pudo procesar la solicitud.' });
    } finally {
      setProcesando(null);
      setConfirmando(null);
      void cargar(); // al aprobar, otras solicitudes del mismo taller desaparecen (rechazadas)
    }
  };

  return (
    <section className="mt-6 min-w-0 rounded-2xl border border-slate-200/80 bg-superficie shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-lg font-semibold text-texto">Solicitudes de docentes</h2>
          <p className="text-sm text-slate-600">Docentes que piden ser responsables de un taller sin docente.</p>
        </div>
        <span className="shrink-0 text-sm text-slate-500">{cargando ? 'Cargando…' : `${solicitudes.length} pendiente(s)`}</span>
      </div>

      {aviso && <div className="px-5 pt-4 sm:px-6"><AvisoFormulario aviso={aviso} /></div>}

      {error ? (
        <p className="px-6 py-8 text-sm text-error" role="alert">{error}</p>
      ) : cargando ? (
        <div className="flex justify-center py-10 text-primario"><Spinner className="h-7 w-7" /></div>
      ) : solicitudes.length === 0 ? (
        <p className="px-6 py-10 text-center text-sm text-slate-500">No hay solicitudes pendientes.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {solicitudes.map((s) => {
            const enConfirmacion = confirmando?.id === s.id_solicitud ? confirmando.decision : null;
            const ocupado = procesando === s.id_solicitud;
            return (
              <li key={s.id_solicitud} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-texto">
                    {s.docente.nombre} →{' '}
                    <Link to={`/catalogo/${s.id_actividad}`} className="text-primario hover:text-institucional">{s.actividad_nombre}</Link>
                  </p>
                  <p className="truncate text-xs text-slate-500">{s.docente.correo} · {fecha(s.fecha_solicitud)}</p>
                </div>

                {enConfirmacion ? (
                  <div className="flex flex-wrap items-center gap-2" role="alertdialog" aria-label="Confirmar decisión">
                    <span className="text-sm text-slate-700">
                      {enConfirmacion === 'aprobar' ? '¿Asignarle el taller?' : '¿Rechazar la solicitud?'}
                    </span>
                    <button type="button" onClick={() => setConfirmando(null)} disabled={ocupado}
                      className="h-9 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 transition hover:bg-fondo disabled:opacity-60">
                      No
                    </button>
                    <button type="button" onClick={() => void resolver(s, enConfirmacion)} disabled={ocupado}
                      className={`flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-white transition disabled:opacity-60 ${
                        enConfirmacion === 'aprobar' ? 'bg-primario hover:bg-institucional' : 'bg-error hover:opacity-90'
                      }`}>
                      {ocupado && <Spinner className="h-4 w-4" />}
                      Sí, {enConfirmacion}
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setConfirmando({ id: s.id_solicitud, decision: 'rechazar' })}
                      className="h-9 rounded-lg border border-error/30 px-3 text-sm font-semibold text-error transition hover:bg-error/5">
                      Rechazar
                    </button>
                    <button type="button" onClick={() => setConfirmando({ id: s.id_solicitud, decision: 'aprobar' })}
                      className="h-9 rounded-lg bg-primario px-3 text-sm font-semibold text-white transition hover:bg-institucional">
                      Aprobar
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
