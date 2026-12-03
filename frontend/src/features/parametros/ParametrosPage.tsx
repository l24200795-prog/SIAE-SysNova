/**
 * Parámetros operativos globales (SCRUM-25 · RIES-DIS-003). Solo Administrador.
 *
 * Edita PARAMETRO_SISTEMA sin tocar código: asistencia mínima, tamaño máximo
 * de archivo, prefijo y consecutivo de folios, y datos de firma de constancias.
 * Al guardar se envía un PATCH por cada campo que cambió; el servidor valida
 * cada valor (y que el consecutivo sea mayor que el último folio emitido).
 * Esta validación local es solo para dar aviso inmediato.
 */
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api/client';
import {
  actualizarParametro,
  listarParametros,
  obtenerParametrosPublicos,
  type ParametrosPublicosDTO,
} from '../../api/parametros';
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

/** Claves editables, en el orden en que se guardan. */
const CLAVES = [
  'asistencia_minima',
  'tamano_maximo_mb',
  'folio_prefijo',
  'folio_consecutivo',
  'firma_nombre',
  'firma_cargo',
  'creditos_requeridos',
] as const;
type Clave = (typeof CLAVES)[number];
type Formulario = Record<Clave, string>;
type Errores = Partial<Record<Clave, string>>;

const VACIO: Formulario = {
  asistencia_minima: '',
  tamano_maximo_mb: '',
  folio_prefijo: '',
  folio_consecutivo: '',
  firma_nombre: '',
  firma_cargo: '',
  creditos_requeridos: '',
};

const ETIQUETA: Record<Clave, string> = {
  asistencia_minima: 'Asistencia mínima',
  tamano_maximo_mb: 'Tamaño máximo de archivo',
  folio_prefijo: 'Prefijo de folios',
  folio_consecutivo: 'Consecutivo de la próxima constancia',
  firma_nombre: 'Nombre de quien firma',
  firma_cargo: 'Cargo de quien firma',
  creditos_requeridos: 'Créditos para liberar',
};

const enteroEntre = (v: string, min: number, max: number): boolean =>
  /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max;

const validar = (f: Formulario, ultimoEmitido: number): Errores => {
  const e: Errores = {};
  if (!enteroEntre(f.asistencia_minima, 0, 100)) e.asistencia_minima = 'Escribe un entero entre 0 y 100';
  if (!enteroEntre(f.tamano_maximo_mb, 1, 50)) e.tamano_maximo_mb = 'Escribe un entero entre 1 y 50';
  if (!/^[A-Za-z0-9-]{1,30}$/.test(f.folio_prefijo)) e.folio_prefijo = 'Solo letras, números y guiones (máx. 30)';
  if (!/^\d+$/.test(f.folio_consecutivo) || Number(f.folio_consecutivo) < 1) {
    e.folio_consecutivo = 'Escribe un entero mayor que cero';
  } else if (Number(f.folio_consecutivo) <= ultimoEmitido) {
    e.folio_consecutivo = `Debe ser mayor que el último folio emitido (${ultimoEmitido}). Mínimo: ${ultimoEmitido + 1}`;
  }
  if (f.firma_nombre.trim().length < 3) e.firma_nombre = 'Mínimo 3 caracteres';
  if (f.firma_cargo.trim().length < 3) e.firma_cargo = 'Mínimo 3 caracteres';
  if (!enteroEntre(f.creditos_requeridos, 1, 20)) e.creditos_requeridos = 'Escribe un entero entre 1 y 20';
  return e;
};

function Seccion(props: { titulo: string; descripcion: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-superficie p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold text-texto">{props.titulo}</h2>
      <p className="mt-1 mb-5 text-sm text-slate-600">{props.descripcion}</p>
      <div className="space-y-4">{props.children}</div>
    </section>
  );
}

/** Control con una unidad fija a la derecha ("%", "MB"). */
function ConUnidad({ unidad, children }: { unidad: string; children: ReactNode }) {
  return (
    <div className="relative">
      {children}
      <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-sm text-slate-500">
        {unidad}
      </span>
    </div>
  );
}

export default function ParametrosPage() {
  const [form, setForm] = useState<Formulario>(VACIO);
  const [guardado, setGuardado] = useState<Formulario>(VACIO);
  const [ultimoEmitido, setUltimoEmitido] = useState(0);
  const [publicos, setPublicos] = useState<ParametrosPublicosDTO | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [errores, setErrores] = useState<Errores>({});
  const [aviso, setAviso] = useState<Aviso>(null);
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    setErrorCarga(null);
    try {
      const [lista, pub] = await Promise.all([listarParametros(), obtenerParametrosPublicos()]);
      const valores = new Map(lista.map((p) => [p.clave, p.valor]));
      const datos = { ...VACIO };
      for (const c of CLAVES) datos[c] = valores.get(c) ?? '';
      setForm(datos);
      setGuardado(datos);
      setUltimoEmitido(Number(valores.get('folio_ultimo_emitido') ?? 0));
      setPublicos(pub);
    } catch (err) {
      setErrorCarga(err instanceof ApiError ? err.message : 'No se pudieron cargar los parámetros.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const clave = e.target.name as Clave;
    setForm((prev) => ({ ...prev, [clave]: e.target.value }));
    setErrores((prev) => ({ ...prev, [clave]: undefined }));
  };

  const cambiados = CLAVES.filter((c) => form[c].trim() !== guardado[c]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAviso(null);
    const errs = validar(form, ultimoEmitido);
    setErrores(errs);
    if (Object.keys(errs).length > 0) return;
    if (cambiados.length === 0) {
      setAviso({ tipo: 'exito', texto: 'No hay cambios por guardar.' });
      return;
    }

    setGuardando(true);
    const hechos: Clave[] = [];
    try {
      for (const clave of cambiados) {
        await actualizarParametro(clave, form[clave].trim());
        hechos.push(clave);
      }
      setAviso({ tipo: 'exito', texto: `Cambios guardados (${hechos.map((c) => ETIQUETA[c]).join(', ')}).` });
      await cargar(); // vuelve a leer de la BD: lo que se ve es lo que quedó guardado
    } catch (err) {
      const fallo = cambiados[hechos.length];
      const mensaje = err instanceof ApiError ? err.campos.valor ?? err.message : 'Ocurrió un error inesperado.';
      setErrores({ [fallo]: mensaje });
      const parcial = hechos.length > 0 ? ` Sí se guardó: ${hechos.map((c) => ETIQUETA[c]).join(', ')}.` : '';
      setAviso({ tipo: 'error', texto: `No se guardó "${ETIQUETA[fallo]}": ${mensaje}.${parcial}` });
      if (hechos.length > 0) {
        // Refleja lo que sí quedó en la BD sin perder lo que el usuario sigue editando.
        setGuardado((prev) => {
          const nuevo = { ...prev };
          for (const c of hechos) nuevo[c] = form[c].trim();
          return nuevo;
        });
      }
    } finally {
      setGuardando(false);
    }
  };

  const ejemploFolio =
    form.folio_prefijo && /^\d+$/.test(form.folio_consecutivo)
      ? `${form.folio_prefijo.toUpperCase()}-${form.folio_consecutivo.padStart(6, '0')}`
      : '—';

  const control = (clave: Clave, extra: Record<string, unknown> = {}, ayuda = false) => (
    <input
      id={`p-${clave}`}
      name={clave}
      value={form[clave]}
      onChange={handleChange}
      className={claseControl(errores[clave])}
      {...ariaProps(`p-${clave}`, errores[clave], ayuda)}
      {...extra}
    />
  );

  return (
    <PanelLayout
      titulo="Parámetros del sistema"
      descripcion="Reglas globales de SIAE. Los cambios aplican de inmediato, sin modificar el código."
    >
      <Link to="/admin" className="-mt-4 mb-6 inline-flex text-sm font-medium text-primario hover:text-institucional">
        ← Volver al panel
      </Link>

      {cargando ? (
        <div className="flex justify-center py-16 text-primario"><Spinner className="h-8 w-8" /></div>
      ) : errorCarga ? (
        <p className="rounded-2xl border border-error/25 bg-error/10 px-5 py-4 text-sm text-error" role="alert">{errorCarga}</p>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          <AvisoFormulario aviso={aviso} />

          <div className="grid gap-6 lg:grid-cols-2">
            <Seccion titulo="Evaluación y archivos" descripcion="Se usan para acreditar talleres y al subir materiales.">
              <Campo id="p-asistencia_minima" etiqueta={ETIQUETA.asistencia_minima} error={errores.asistencia_minima}
                ayuda="Porcentaje que un alumno necesita para acreditar (0-100).">
                <ConUnidad unidad="%">{control('asistencia_minima', { inputMode: 'numeric', maxLength: 3 }, true)}</ConUnidad>
              </Campo>
              <Campo id="p-tamano_maximo_mb" etiqueta={ETIQUETA.tamano_maximo_mb} error={errores.tamano_maximo_mb}
                ayuda="Límite por archivo en megabytes (1-50).">
                <ConUnidad unidad="MB">{control('tamano_maximo_mb', { inputMode: 'numeric', maxLength: 2 }, true)}</ConUnidad>
              </Campo>
              <Campo id="p-creditos_requeridos" etiqueta={ETIQUETA.creditos_requeridos} error={errores.creditos_requeridos}
                ayuda="Talleres acreditados que necesita un alumno para quedar Liberado (1-20).">
                <ConUnidad unidad="talleres">{control('creditos_requeridos', { inputMode: 'numeric', maxLength: 2 }, true)}</ConUnidad>
              </Campo>
            </Seccion>

            <Seccion titulo="Folios de constancias" descripcion="Cada constancia lleva un folio único y consecutivo.">
              <Campo id="p-folio_prefijo" etiqueta={ETIQUETA.folio_prefijo} error={errores.folio_prefijo}
                ayuda="Letras, números y guiones. Se guarda en mayúsculas.">
                {control('folio_prefijo', { maxLength: 30, autoComplete: 'off', spellCheck: false, className: `${claseControl(errores.folio_prefijo)} font-mono uppercase` }, true)}
              </Campo>
              <Campo id="p-folio_consecutivo" etiqueta={ETIQUETA.folio_consecutivo} error={errores.folio_consecutivo}
                ayuda={`Último folio emitido: ${ultimoEmitido}. Mínimo permitido: ${ultimoEmitido + 1}.`}>
                {control('folio_consecutivo', { inputMode: 'numeric', maxLength: 9, className: `${claseControl(errores.folio_consecutivo)} font-mono` }, true)}
              </Campo>
              <p className="rounded-lg bg-fondo px-3.5 py-2.5 text-sm text-slate-600">
                Ejemplo del próximo folio: <span className="font-mono font-semibold text-texto">{ejemploFolio}</span>
              </p>
            </Seccion>

            <Seccion titulo="Firma de constancias" descripcion="Persona responsable que aparece al pie de cada constancia.">
              <Campo id="p-firma_nombre" etiqueta={ETIQUETA.firma_nombre} error={errores.firma_nombre}>
                {control('firma_nombre', { maxLength: 100, autoComplete: 'off' })}
              </Campo>
              <Campo id="p-firma_cargo" etiqueta={ETIQUETA.firma_cargo} error={errores.firma_cargo}>
                {control('firma_cargo', { maxLength: 100, autoComplete: 'off' })}
              </Campo>
            </Seccion>

            <Seccion titulo="Valores vigentes" descripcion="Lo que hoy lee el sistema en GET /parametros/publicos.">
              <dl className="grid grid-cols-2 gap-4">
                <div className="rounded-xl bg-fondo px-4 py-3">
                  <dt className="text-xs text-slate-500">Asistencia mínima</dt>
                  <dd className="mt-1 text-2xl font-bold text-texto">{publicos?.asistencia_minima ?? '—'} %</dd>
                </div>
                <div className="rounded-xl bg-fondo px-4 py-3">
                  <dt className="text-xs text-slate-500">Archivo máximo</dt>
                  <dd className="mt-1 text-2xl font-bold text-texto">{publicos?.tamano_maximo_mb ?? '—'} MB</dd>
                </div>
              </dl>
            </Seccion>
          </div>

          <div className="mt-6 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-end">
            <span className="text-sm text-slate-500">
              {cambiados.length === 0 ? 'Sin cambios' : `${cambiados.length} cambio(s) sin guardar`}
            </span>
            <button type="submit" disabled={guardando || cambiados.length === 0} className={`${CLASE_BOTON_PRIMARIO} sm:w-56`}>
              {guardando && <Spinner />}
              {guardando ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      )}
    </PanelLayout>
  );
}
