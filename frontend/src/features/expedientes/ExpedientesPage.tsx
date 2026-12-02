/**
 * Búsqueda de expediente en ventanilla (SCRUM-27). Administrador y Personal.
 *
 * El número de control se valida aquí antes de llamar a la API. El campo no
 * recorta lo escrito: un número con dígitos de más se rechaza en vez de
 * convertirse en el de otro alumno.
 */
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { buscarExpediente, type ExpedienteDTO } from '../../api/expedientes';
import { INICIO_POR_ROL, useSesion } from '../../auth/SesionContext';
import { AvisoFormulario, CLASE_BOTON_PRIMARIO, Campo, Spinner, ariaProps, claseControl } from '../../components/formulario';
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

function Expediente({ datos }: { datos: ExpedienteDTO }) {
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
      {resultado?.tipo === 'expediente' && <Expediente datos={resultado.datos} />}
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
