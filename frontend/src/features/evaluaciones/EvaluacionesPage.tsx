/**
 * Evaluaciones pendientes (MOD-003 · SCRUM-35 · HU-005A). Solo Administrador y Personal.
 *
 * Bandeja con TODAS las inscripciones que esperan la evaluación oficial, de
 * todos los talleres, para no tener que abrir taller por taller. La captura de
 * asistencia/evidencia sigue en el detalle del taller (CapturaAvance); aquí solo
 * se evalúa con lo ya guardado. El resultado lo decide el servidor con
 * PARAMETRO_SISTEMA.asistencia_minima; la vista previa es solo informativa.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { evaluarInscripcion, listarPendientesEvaluacion, type PendienteEvaluacionDTO } from '../../api/evaluador';
import { obtenerParametrosPublicos } from '../../api/parametros';
import { AvisoFormulario, Spinner, type Aviso } from '../../components/formulario';
import { COLOR_CREDITO, Insignia } from '../inscripciones/MisInscripcionesPage';
import PanelLayout from '../panel/PanelLayout';

const CLASE_BOTON_SECUNDARIO =
  'flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-fondo disabled:opacity-60';

const mensajeError = (err: unknown, porDefecto: string) => (err instanceof ApiError ? err.message : porDefecto);

interface Grupo {
  id_actividad: number;
  actividad: string;
  periodo: string;
  periodo_estado: string;
  alumnos: PendienteEvaluacionDTO[];
}

/** Agrupa por taller conservando el orden del servidor (periodo, taller, alumno). */
const agrupar = (lista: PendienteEvaluacionDTO[]): Grupo[] => {
  const grupos = new Map<number, Grupo>();
  for (const p of lista) {
    let g = grupos.get(p.id_actividad);
    if (!g) {
      g = { id_actividad: p.id_actividad, actividad: p.actividad, periodo: p.periodo, periodo_estado: p.periodo_estado, alumnos: [] };
      grupos.set(p.id_actividad, g);
    }
    g.alumnos.push(p);
  }
  return [...grupos.values()];
};

export default function EvaluacionesPage() {
  const [pendientes, setPendientes] = useState<PendienteEvaluacionDTO[] | null>(null);
  const [asistenciaMinima, setAsistenciaMinima] = useState<number | null>(null);
  const [errorLista, setErrorLista] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [filtro, setFiltro] = useState('');
  const [confirmando, setConfirmando] = useState<number | null>(null);
  const [evaluando, setEvaluando] = useState<number | null>(null);

  const cargar = useCallback(async () => {
    try {
      setPendientes(await listarPendientesEvaluacion());
      setErrorLista(null);
    } catch (err) {
      setErrorLista(mensajeError(err, 'No se pudieron cargar las evaluaciones pendientes.'));
    }
  }, []);

  useEffect(() => {
    void cargar();
    obtenerParametrosPublicos()
      .then((p) => setAsistenciaMinima(p.asistencia_minima))
      .catch(() => setAsistenciaMinima(null));
  }, [cargar]);

  const grupos = useMemo(() => {
    const q = filtro.trim().toLowerCase();
    const lista = (pendientes ?? []).filter(
      (p) => !q || p.nombre.toLowerCase().includes(q) || p.matricula.includes(q) || p.actividad.toLowerCase().includes(q),
    );
    return agrupar(lista);
  }, [pendientes, filtro]);

  const previa = (p: PendienteEvaluacionDTO) =>
    asistenciaMinima === null
      ? null
      : p.porcentaje_asistencia >= asistenciaMinima && p.evidencia_cumplida
        ? 'Acreditado'
        : 'No acreditado';

  const evaluar = async (p: PendienteEvaluacionDTO) => {
    setEvaluando(p.id_inscripcion);
    setAviso(null);
    try {
      const r = await evaluarInscripcion(p.id_inscripcion);
      const liberado = r.liberado ? ' ¡Quedó liberado! Ya se puede emitir su constancia en Expedientes.' : '';
      setAviso({
        tipo: 'exito',
        texto: `${p.nombre} (${p.actividad}): ${r.avance.estatus_credito}. Lleva ${r.creditos_acumulados} de ${r.creditos_requeridos} créditos.${liberado}`,
      });
      await cargar();
    } catch (err) {
      setAviso({ tipo: 'error', texto: mensajeError(err, 'No se pudo realizar la evaluación.') });
    } finally {
      setEvaluando(null);
      setConfirmando(null);
    }
  };

  return (
    <PanelLayout
      titulo="Evaluaciones pendientes"
      descripcion="Inscripciones de todos los talleres que esperan la evaluación oficial. El dictamen es definitivo."
    >
      <Link to="/catalogo" className="-mt-4 mb-6 inline-flex text-sm font-medium text-primario hover:text-institucional">
        ← Ir al catálogo de talleres
      </Link>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          {asistenciaMinima !== null && (
            <>Para acreditar se necesita <strong>{asistenciaMinima} %</strong> de asistencia y evidencia cumplida. </>
          )}
          La asistencia y la evidencia se capturan en el detalle de cada taller.
        </p>
        <input
          type="search"
          value={filtro}
          onChange={(e) => setFiltro(e.target.value)}
          placeholder="Buscar alumno, número de control o taller"
          aria-label="Buscar en evaluaciones pendientes"
          className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-primario focus:outline-none focus:ring-4 focus:ring-primario/15 sm:w-80"
        />
      </div>

      <AvisoFormulario aviso={aviso} />

      {errorLista ? (
        <p className="rounded-2xl border border-error/25 bg-error/10 px-5 py-4 text-sm text-error" role="alert">{errorLista}</p>
      ) : pendientes === null ? (
        <div className="flex justify-center py-16 text-primario"><Spinner className="h-8 w-8" /></div>
      ) : grupos.length === 0 ? (
        <p className="rounded-2xl border border-slate-200/80 bg-superficie px-6 py-10 text-center text-sm text-slate-500">
          {pendientes.length === 0 ? 'No hay inscripciones pendientes de evaluación.' : 'Ningún resultado coincide con la búsqueda.'}
        </p>
      ) : (
        <div className="space-y-6">
          {grupos.map((g) => (
            <section key={g.id_actividad} className="rounded-2xl border border-slate-200/80 bg-superficie shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                <div>
                  <h2 className="text-lg font-semibold text-texto">{g.actividad}</h2>
                  <p className="text-xs text-slate-500">
                    {g.periodo} · periodo {g.periodo_estado.toLowerCase()} · {g.alumnos.length} pendiente{g.alumnos.length === 1 ? '' : 's'}
                  </p>
                </div>
                <Link to={`/catalogo/${g.id_actividad}`} className={CLASE_BOTON_SECUNDARIO}>
                  Capturar avance
                </Link>
              </div>

              <ul className="divide-y divide-slate-100">
                {g.alumnos.map((p) => {
                  const resultado = previa(p);
                  return (
                    <li key={p.id_inscripcion} className="px-5 py-4 sm:px-6">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium text-texto">{p.nombre}</p>
                          <p className="text-xs text-slate-500">
                            {p.matricula} · Asistencia {p.porcentaje_asistencia} % · Evidencia {p.evidencia_cumplida ? 'cumplida' : 'no cumplida'}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          {resultado && <Insignia clase={COLOR_CREDITO[resultado]}>{`Saldría: ${resultado}`}</Insignia>}
                          {confirmando !== p.id_inscripcion && (
                            <button
                              type="button"
                              onClick={() => setConfirmando(p.id_inscripcion)}
                              className="h-9 rounded-lg bg-primario px-3 text-sm font-semibold text-white transition hover:bg-institucional"
                            >
                              Evaluar
                            </button>
                          )}
                        </div>
                      </div>

                      {confirmando === p.id_inscripcion && (
                        <div className="animate-aparecer mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                          <p>
                            <strong>¿Evaluar oficialmente a {p.nombre} en {p.actividad}?</strong> Con {p.porcentaje_asistencia} % de
                            asistencia y evidencia {p.evidencia_cumplida ? 'cumplida' : 'NO cumplida'}, el resultado será{' '}
                            <strong>{resultado ?? 'el que calcule el servidor'}</strong>. El dictamen no se puede cambiar después.
                          </p>
                          <div className="mt-3 flex gap-2">
                            <button
                              type="button"
                              disabled={evaluando === p.id_inscripcion}
                              onClick={() => void evaluar(p)}
                              className="flex h-9 items-center gap-2 rounded-lg bg-amber-600 px-3 text-sm font-semibold text-white transition hover:bg-amber-700 disabled:opacity-60"
                            >
                              {evaluando === p.id_inscripcion && <Spinner className="h-4 w-4" />}
                              Sí, evaluar
                            </button>
                            <button type="button" onClick={() => setConfirmando(null)} className={CLASE_BOTON_SECUNDARIO}>No</button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </PanelLayout>
  );
}
