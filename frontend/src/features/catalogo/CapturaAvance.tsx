/**
 * Captura de avance y evaluación oficial (MOD-003 · SCRUM-34, 35), dentro del
 * detalle del taller. Se muestra a Administrador, Personal y al docente responsable.
 *
 *  - Captura: % de asistencia y evidencia por alumno (solo inscripciones 'Activa').
 *  - Evaluación oficial (solo Administrador y Personal): con confirmación. El
 *    resultado NO se elige: el servidor aplica la asistencia mínima de
 *    PARAMETRO_SISTEMA. Aquí solo se muestra una vista previa de lo que saldría.
 */
import { useCallback, useEffect, useState } from 'react';
import type { ActividadDTO } from '../../api/actividades';
import { ApiError } from '../../api/client';
import {
  evaluarInscripcion,
  listarAvanceGrupo,
  registrarAvance,
  type AvanceGrupoItemDTO,
} from '../../api/evaluador';
import type { EstatusCredito } from '../../api/inscripciones';
import { obtenerParametrosPublicos } from '../../api/parametros';
import { AvisoFormulario, Spinner, type Aviso } from '../../components/formulario';
import { COLOR_CREDITO, Insignia } from '../inscripciones/MisInscripcionesPage';

const CLASE_BOTON_SECUNDARIO =
  'flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-fondo disabled:opacity-60';

const mensajeError = (err: unknown, porDefecto: string) => (err instanceof ApiError ? err.message : porDefecto);

interface Borrador {
  porcentaje: string;
  evidencia: boolean;
}

const porcentajeValido = (v: string) => /^\d{1,3}(\.\d{1,2})?$/.test(v) && Number(v) <= 100;

export default function CapturaAvance({ actividad, puedeEvaluar }: { actividad: ActividadDTO; puedeEvaluar: boolean }) {
  const [alumnos, setAlumnos] = useState<AvanceGrupoItemDTO[] | null>(null);
  const [borradores, setBorradores] = useState<Record<number, Borrador>>({});
  const [asistenciaMinima, setAsistenciaMinima] = useState<number | null>(null);
  const [errorLista, setErrorLista] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [guardando, setGuardando] = useState<number | null>(null);
  const [confirmando, setConfirmando] = useState<number | null>(null);
  const [evaluando, setEvaluando] = useState<number | null>(null);

  const cargar = useCallback(async () => {
    try {
      const lista = await listarAvanceGrupo(actividad.id_actividad);
      setAlumnos(lista);
      setBorradores(
        Object.fromEntries(
          lista.map((a) => [a.id_inscripcion, { porcentaje: String(a.porcentaje_asistencia), evidencia: a.evidencia_cumplida }]),
        ),
      );
      setErrorLista(null);
    } catch (err) {
      setErrorLista(mensajeError(err, 'No se pudo cargar el avance del grupo.'));
    }
  }, [actividad.id_actividad]);

  useEffect(() => {
    void cargar();
    obtenerParametrosPublicos()
      .then((p) => setAsistenciaMinima(p.asistencia_minima))
      .catch(() => setAsistenciaMinima(null));
  }, [cargar]);

  const cambiar = (id: number, cambio: Partial<Borrador>) =>
    setBorradores((prev) => ({ ...prev, [id]: { ...prev[id]!, ...cambio } }));

  const guardar = async (a: AvanceGrupoItemDTO) => {
    const b = borradores[a.id_inscripcion]!;
    setAviso(null);
    if (!porcentajeValido(b.porcentaje)) {
      setAviso({ tipo: 'error', texto: `Asistencia de ${a.nombre}: escribe un número entre 0 y 100 (máximo dos decimales).` });
      return;
    }
    setGuardando(a.id_inscripcion);
    try {
      await registrarAvance(a.id_inscripcion, { porcentaje_asistencia: Number(b.porcentaje), evidencia_cumplida: b.evidencia });
      setAviso({ tipo: 'exito', texto: `Avance de ${a.nombre} guardado.` });
      await cargar();
    } catch (err) {
      setAviso({ tipo: 'error', texto: mensajeError(err, 'No se pudo guardar el avance.') });
    } finally {
      setGuardando(null);
    }
  };

  const evaluar = async (a: AvanceGrupoItemDTO) => {
    setEvaluando(a.id_inscripcion);
    setAviso(null);
    try {
      const r = await evaluarInscripcion(a.id_inscripcion);
      const liberado = r.liberado ? ' ¡Quedó liberado! Ya se puede emitir su constancia en Expedientes.' : '';
      setAviso({
        tipo: 'exito',
        texto: `${a.nombre}: ${r.avance.estatus_credito}. Lleva ${r.creditos_acumulados} de ${r.creditos_requeridos} créditos.${liberado}`,
      });
      await cargar();
    } catch (err) {
      setAviso({ tipo: 'error', texto: mensajeError(err, 'No se pudo realizar la evaluación.') });
    } finally {
      setEvaluando(null);
      setConfirmando(null);
    }
  };

  /** Vista previa con lo GUARDADO (lo que usará el servidor), no con lo que se está escribiendo. */
  const previa = (a: AvanceGrupoItemDTO): EstatusCredito | null =>
    asistenciaMinima === null
      ? null
      : a.porcentaje_asistencia >= asistenciaMinima && a.evidencia_cumplida
        ? 'Acreditado'
        : 'No acreditado';

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-superficie shadow-sm">
      <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
        <h2 className="text-lg font-semibold text-texto">Avance y evaluación</h2>
        <p className="mt-1 text-sm text-slate-600">
          Captura la asistencia y la evidencia de cada alumno.{' '}
          {asistenciaMinima !== null && <>Para acreditar se necesita <strong>{asistenciaMinima} %</strong> de asistencia y evidencia cumplida.</>}
          {puedeEvaluar && ' La evaluación oficial es definitiva.'}
        </p>
      </div>

      <div className="px-5 pt-4 sm:px-6">
        <AvisoFormulario aviso={aviso} />
      </div>

      {errorLista ? (
        <p className="mx-5 mb-5 rounded-xl border border-error/25 bg-error/10 px-4 py-3 text-sm text-error sm:mx-6" role="alert">{errorLista}</p>
      ) : alumnos === null ? (
        <div className="flex justify-center py-10 text-primario"><Spinner className="h-7 w-7" /></div>
      ) : alumnos.length === 0 ? (
        <p className="px-6 pb-8 pt-2 text-center text-sm text-slate-500">No hay alumnos inscritos en este taller.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {alumnos.map((a) => {
            const b = borradores[a.id_inscripcion] ?? { porcentaje: '0', evidencia: false };
            const editable = a.estado === 'Activa';
            const cambiado = b.porcentaje !== String(a.porcentaje_asistencia) || b.evidencia !== a.evidencia_cumplida;
            const resultado = previa(a);
            return (
              <li key={a.id_inscripcion} className="px-5 py-4 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-texto">{a.nombre}</p>
                    <p className="text-xs text-slate-500">{a.matricula}</p>
                  </div>
                  <Insignia clase={COLOR_CREDITO[a.estatus_credito]}>{a.estatus_credito}</Insignia>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    Asistencia
                    <span className="relative">
                      <input
                        inputMode="decimal"
                        value={b.porcentaje}
                        disabled={!editable}
                        onChange={(e) => cambiar(a.id_inscripcion, { porcentaje: e.target.value.replace(',', '.') })}
                        aria-label={`Porcentaje de asistencia de ${a.nombre}`}
                        className="h-9 w-24 rounded-lg border border-slate-300 bg-white px-2.5 pr-7 text-sm focus:border-primario focus:outline-none focus:ring-4 focus:ring-primario/15 disabled:bg-fondo disabled:text-slate-500"
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-slate-500">%</span>
                    </span>
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={b.evidencia}
                      disabled={!editable}
                      onChange={(e) => cambiar(a.id_inscripcion, { evidencia: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 text-primario focus:ring-primario/30"
                    />
                    Evidencia cumplida
                  </label>

                  {editable && (
                    <button type="button" disabled={!cambiado || guardando === a.id_inscripcion} onClick={() => void guardar(a)} className={CLASE_BOTON_SECUNDARIO}>
                      {guardando === a.id_inscripcion && <Spinner className="h-4 w-4" />}
                      Guardar
                    </button>
                  )}
                  {editable && puedeEvaluar && confirmando !== a.id_inscripcion && (
                    <button
                      type="button"
                      disabled={cambiado}
                      title={cambiado ? 'Guarda el avance antes de evaluar' : undefined}
                      onClick={() => setConfirmando(a.id_inscripcion)}
                      className="h-9 rounded-lg bg-primario px-3 text-sm font-semibold text-white transition hover:bg-institucional disabled:opacity-50"
                    >
                      Evaluar
                    </button>
                  )}
                  {!editable && a.fecha_evaluacion && (
                    <span className="text-xs text-slate-500">
                      Evaluado el {new Date(a.fecha_evaluacion).toLocaleDateString('es-MX', { dateStyle: 'medium' })}
                    </span>
                  )}
                </div>

                {confirmando === a.id_inscripcion && (
                  <div className="animate-aparecer mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    <p>
                      <strong>¿Evaluar oficialmente a {a.nombre}?</strong> Con {a.porcentaje_asistencia} % de asistencia y
                      evidencia {a.evidencia_cumplida ? 'cumplida' : 'NO cumplida'}, el resultado será{' '}
                      <strong>{resultado ?? 'el que calcule el servidor'}</strong>. El dictamen no se puede cambiar después.
                    </p>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        disabled={evaluando === a.id_inscripcion}
                        onClick={() => void evaluar(a)}
                        className="flex h-9 items-center gap-2 rounded-lg bg-amber-600 px-3 text-sm font-semibold text-white transition hover:bg-amber-700 disabled:opacity-60"
                      >
                        {evaluando === a.id_inscripcion && <Spinner className="h-4 w-4" />}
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
      )}
    </section>
  );
}
