/**
 * Búsqueda de expediente en ventanilla (SCRUM-27). Administrador y Personal.
 * Muestra si el alumno está "Liberado" (SCRUM-36) y permite emitir y descargar
 * su constancia con folio y QR (SCRUM-37). El componente Expediente también lo
 * usa "Mis créditos" del alumno (SCRUM-32), sin el botón de emitir.
 *
 * El número de control se valida aquí antes de llamar a la API. El campo no
 * recorta lo escrito: un número con dígitos de más se rechaza en vez de
 * convertirse en el de otro alumno.
 */
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { descargarConstancia, emitirConstancia } from '../../api/evaluador';
import { buscarExpediente, type ExpedienteDTO } from '../../api/expedientes';
import { INICIO_POR_ROL, useSesion } from '../../auth/SesionContext';
import { AvisoFormulario, CLASE_BOTON_PRIMARIO, Campo, Spinner, ariaProps, claseControl, type Aviso } from '../../components/formulario';
import { COLOR_ESTADO as COLOR_TALLER } from '../catalogo/CatalogoPage';
import { COLOR_CREDITO, COLOR_ESTADO as COLOR_INSCRIPCION, Insignia } from '../inscripciones/MisInscripcionesPage';
import PanelLayout from '../panel/PanelLayout';
import { validarNumeroControl } from '../registro/validarRegistro';

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });

type Resultado =
  | { tipo: 'expediente'; datos: ExpedienteDTO }
  | { tipo: 'no-localizado'; mensaje: string; matricula: string }
  | { tipo: 'error'; mensaje: string }
  | null;

/** Créditos, estado "Liberado" y constancia. `puedeEmitir` = ventanilla (Administrador y Personal). */
function Liberacion({ datos, puedeEmitir, onEmitida }: { datos: ExpedienteDTO; puedeEmitir: boolean; onEmitida?: () => void }) {
  const { creditos_acumulados, creditos_requeridos, liberado, constancia } = datos;
  const [aviso, setAviso] = useState<Aviso>(null);
  const [trabajando, setTrabajando] = useState(false);
  const avance = Math.min(100, Math.round((creditos_acumulados / Math.max(1, creditos_requeridos)) * 100));

  const accion = async (fn: () => Promise<unknown>, exito: string | null) => {
    setTrabajando(true);
    setAviso(null);
    try {
      await fn();
      if (exito) setAviso({ tipo: 'exito', texto: exito });
    } catch (err) {
      setAviso({ tipo: 'error', texto: err instanceof ApiError ? err.message : 'No se pudo completar la acción.' });
    } finally {
      setTrabajando(false);
    }
  };

  const emitir = async () => {
    await emitirConstancia(datos.alumno.id_usuario);
    onEmitida?.();
  };

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-superficie p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-texto">Créditos complementarios</h2>
          <p className="mt-1 text-sm text-slate-600">
            {liberado
              ? 'Cumple con los créditos requeridos.'
              : `Faltan ${creditos_requeridos - creditos_acumulados} de ${creditos_requeridos} talleres acreditados.`}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${liberado ? 'bg-exito/10 text-exito' : 'bg-slate-100 text-slate-600'}`}>
          {liberado ? 'Liberado' : 'En curso'}
        </span>
      </div>

      <div className="mt-4" role="progressbar" aria-valuemin={0} aria-valuemax={creditos_requeridos}
        aria-valuenow={creditos_acumulados} aria-label="Créditos acumulados">
        <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
          <div className={`h-full rounded-full transition-all ${liberado ? 'bg-exito' : 'bg-primario'}`} style={{ width: `${avance}%` }} />
        </div>
        <p className="mt-1.5 text-xs text-slate-500">{creditos_acumulados} de {creditos_requeridos} créditos</p>
      </div>

      <div className="mt-5">
        <AvisoFormulario aviso={aviso} />
        {constancia ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-fondo px-4 py-3">
            <div className="text-sm">
              <p className="font-medium text-texto">Constancia <span className="font-mono">{constancia.folio}</span></p>
              <p className="text-xs text-slate-500">Emitida el {fecha(constancia.fecha_emision)}</p>
            </div>
            <button type="button" disabled={trabajando} onClick={() => void accion(() => descargarConstancia(constancia.folio), null)}
              className="flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:border-primario/40 hover:text-primario disabled:opacity-60">
              {trabajando && <Spinner className="h-4 w-4" />}
              Descargar PDF
            </button>
          </div>
        ) : liberado && puedeEmitir ? (
          <button type="button" disabled={trabajando} onClick={() => void accion(emitir, 'Constancia emitida con folio consecutivo.')}
            className={`${CLASE_BOTON_PRIMARIO} sm:w-64`}>
            {trabajando && <Spinner />}
            Emitir constancia
          </button>
        ) : liberado ? (
          <p className="text-sm text-slate-600">Tu constancia aún no se emite. Solicítala en el Departamento de Actividades Extraescolares.</p>
        ) : null}
      </div>
    </section>
  );
}

export function Expediente({ datos, puedeEmitir = false, onEmitida }: { datos: ExpedienteDTO; puedeEmitir?: boolean; onEmitida?: () => void }) {
  const { alumno, creditos_acumulados, historial } = datos;
  return (
    <div className="animate-aparecer space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-slate-200/80 bg-superficie p-5 shadow-sm sm:p-6">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold text-texto">
            {alumno.nombre}
            {!alumno.activo && <span className="ml-2 text-sm font-normal text-error">(cuenta inactiva)</span>}
          </h2>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-slate-500">Número de control</dt>
            <dd className="font-mono text-texto">{alumno.matricula}</dd>
            <dt className="text-slate-500">Correo</dt>
            <dd className="truncate text-texto">{alumno.correo}</dd>
          </dl>
        </div>
        <div className="rounded-xl bg-primario/10 px-6 py-4 text-center">
          <p id="creditos-acumulados" className="text-3xl font-bold text-primario">{creditos_acumulados}</p>
          <p className="text-xs font-medium text-slate-600">Créditos acumulados</p>
        </div>
      </section>

      <Liberacion datos={datos} puedeEmitir={puedeEmitir} onEmitida={onEmitida} />

      <section className="rounded-2xl border border-slate-200/80 bg-superficie shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4 sm:px-6">
          <h2 className="text-lg font-semibold text-texto">Historial de talleres</h2>
          <span className="text-sm text-slate-500">{historial.length} en total</span>
        </div>
        {historial.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-slate-500">El alumno aún no tiene talleres registrados.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-fondo text-xs text-slate-500">
                <tr>
                  {['Periodo', 'Taller', 'Estado del taller', 'Inscripción', 'Crédito', 'Registro'].map((t) => (
                    <th key={t} scope="col" className="px-5 py-3 font-medium whitespace-nowrap">{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {historial.map((h) => (
                  <tr key={h.id_inscripcion}>
                    <td className="px-5 py-3 text-texto">
                      {h.periodo_nombre}
                      <span className="block text-xs text-slate-500">{h.periodo_estado}</span>
                    </td>
                    <td className="px-5 py-3 font-medium text-texto">{h.actividad_nombre}</td>
                    <td className="px-5 py-3"><Insignia clase={COLOR_TALLER[h.actividad_estado]}>{h.actividad_estado}</Insignia></td>
                    <td className="px-5 py-3"><Insignia clase={COLOR_INSCRIPCION[h.estado_inscripcion]}>{h.estado_inscripcion}</Insignia></td>
                    <td className="px-5 py-3">
                      <Insignia clase={COLOR_CREDITO[h.estatus_credito]}>{h.estatus_credito}</Insignia>
                      {h.fecha_evaluacion && <span className="block text-xs text-slate-500">{fecha(h.fecha_evaluacion)}</span>}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap text-slate-600">{fecha(h.fecha_registro)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default function ExpedientesPage() {
  const { usuario } = useSesion();
  const [numero, setNumero] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [buscando, setBuscando] = useState(false);
  const [resultado, setResultado] = useState<Resultado>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (buscando) return;
    setResultado(null); // nunca dejar a la vista el expediente de otra búsqueda
    const invalido = validarNumeroControl(numero);
    setError(invalido);
    if (invalido) return;

    const matricula = numero.trim();
    setBuscando(true);
    try {
      setResultado({ tipo: 'expediente', datos: await buscarExpediente(matricula) });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'NOT_FOUND') {
        setResultado({ tipo: 'no-localizado', mensaje: err.message, matricula });
      } else {
        setResultado({ tipo: 'error', mensaje: err instanceof ApiError ? err.message : 'No se pudo consultar el expediente.' });
      }
    } finally {
      setBuscando(false);
    }
  };

  return (
    <PanelLayout titulo="Expedientes" descripcion="Busca el expediente completo de un alumno por su número de control.">
      {usuario && (
        <Link to={INICIO_POR_ROL[usuario.rol]} className="-mt-4 mb-6 inline-flex text-sm font-medium text-primario hover:text-institucional">
          ← Volver al panel
        </Link>
      )}

      <form onSubmit={handleSubmit} noValidate role="search"
        className="mb-6 grid items-start gap-3 rounded-2xl border border-slate-200/80 bg-superficie p-5 shadow-sm sm:grid-cols-[1fr_10rem]">
        <Campo id="numero-control" etiqueta="Número de control" error={error}>
          <input id="numero-control" type="search" inputMode="numeric" autoComplete="off" autoFocus placeholder="24200824"
            value={numero} readOnly={buscando}
            onChange={(e) => {
              setNumero(e.target.value);
              setError(undefined);
            }}
            className={`${claseControl(error)} font-mono tracking-widest`} {...ariaProps('numero-control', error)} />
        </Campo>
        <button type="submit" disabled={buscando} className={`${CLASE_BOTON_PRIMARIO} sm:mt-6`}>
          {buscando && <Spinner />}
          {buscando ? 'Buscando…' : 'Buscar'}
        </button>
      </form>

      {buscando && (
        <div className="flex items-center justify-center gap-3 py-12 text-primario" role="status">
          <Spinner className="h-7 w-7" />
          <span className="text-sm">Buscando expediente…</span>
        </div>
      )}
      {resultado?.tipo === 'expediente' && (
        <Expediente
          datos={resultado.datos}
          puedeEmitir
          onEmitida={() => {
            const matricula = resultado.datos.alumno.matricula;
            if (!matricula) return;
            buscarExpediente(matricula)
              .then((datos) => setResultado({ tipo: 'expediente', datos }))
              .catch(() => undefined);
          }}
        />
      )}
      {resultado?.tipo === 'error' && <AvisoFormulario aviso={{ tipo: 'error', texto: resultado.mensaje }} />}
      {resultado?.tipo === 'no-localizado' && (
        <section className="animate-aparecer rounded-2xl border border-slate-200/80 bg-superficie px-6 py-10 text-center shadow-sm">
          <p role="alert" className="font-medium text-texto">{resultado.mensaje}</p>
          <Link to="/registro" state={{ matricula: resultado.matricula }}
            className={`${CLASE_BOTON_PRIMARIO} mx-auto mt-5 max-w-xs`}>
            Dar de alta expediente
          </Link>
        </section>
      )}
    </PanelLayout>
  );
}
