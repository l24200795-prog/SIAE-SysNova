/**
 * Catálogo de actividades (SCR-002 · SCRUM-29).
 *
 * Integra la propuesta de la rama SCRUM-29 (tarjetas, buscador, filtro por día
 * y disponibilidad) con el estilo y la API de SIAE. La búsqueda por nombre la
 * resuelve el servidor (q); el filtro por día se aplica en el navegador.
 * El Alumno solo recibe talleres Activa/Llena: lo decide el backend.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { listarActividades, type ActividadDTO, type EstadoActividad } from '../../api/actividades';
import { ApiError } from '../../api/client';
import { INICIO_POR_ROL, useSesion } from '../../auth/SesionContext';
import { Spinner, claseControl } from '../../components/formulario';
import PanelLayout from '../panel/PanelLayout';

export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const ESTADOS: EstadoActividad[] = ['Activa', 'Llena', 'Borrador', 'Cerrada', 'Inactiva'];

export const COLOR_ESTADO: Record<EstadoActividad, string> = {
  Activa: 'bg-emerald-100 text-emerald-800 ring-emerald-600/20',
  Llena: 'bg-amber-100 text-amber-800 ring-amber-600/20',
  Borrador: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  Cerrada: 'bg-slate-200 text-slate-700 ring-slate-500/20',
  Inactiva: 'bg-error/10 text-error ring-error/20',
};

/** Quita acentos y mayúsculas para comparar "Miércoles" con "miercoles". */
const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const hora = (h: string) => h.slice(0, 5);

function TarjetaActividad({ actividad, verEstado }: { actividad: ActividadDTO; verEstado: boolean }) {
  const { nombre, descripcion, dias, hora_inicio, hora_fin, aula, responsable, cupo_maximo, lugares_disponibles, estado } =
    actividad;
  const agotado = estado === 'Llena' || lugares_disponibles <= 0;
  const inscritos = cupo_maximo - lugares_disponibles;
  const porcentaje = Math.min(100, Math.round((inscritos / cupo_maximo) * 100));

  return (
    <article className="animate-aparecer flex flex-col rounded-2xl border border-slate-200/80 bg-superficie p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-primario/30 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-semibold text-texto">{nombre}</h2>
        {verEstado && (
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${COLOR_ESTADO[estado]}`}>
            {estado}
          </span>
        )}
      </div>
      {descripcion && <p className="mt-1.5 text-sm text-slate-600">{descripcion}</p>}

      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
        <dt className="text-slate-500">Días</dt>
        <dd className="text-texto">{dias}</dd>
        <dt className="text-slate-500">Horario</dt>
        <dd className="text-texto">{hora(hora_inicio)} – {hora(hora_fin)}</dd>
        <dt className="text-slate-500">Aula</dt>
        <dd className="text-texto">
          {aula.nombre}
          {aula.ubicacion && <span className="text-slate-500"> · {aula.ubicacion}</span>}
        </dd>
        <dt className="text-slate-500">Responsable</dt>
        <dd className={responsable ? 'text-texto' : 'italic text-slate-500'}>{responsable?.nombre ?? 'Sin docente asignado'}</dd>
      </dl>

      <div className="mt-auto pt-5">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className={agotado ? 'font-semibold text-amber-700' : 'font-medium text-exito'}>
            {agotado ? 'Cupo agotado' : `${lugares_disponibles} lugares disponibles`}
          </span>
          <span className="text-slate-500">{inscritos}/{cupo_maximo} inscritos</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
          <div className={`h-full rounded-full ${agotado ? 'bg-amber-500' : 'bg-primario'}`} style={{ width: `${porcentaje}%` }} />
        </div>
        <Link to={`/catalogo/${actividad.id_actividad}`}
          className="mt-4 inline-flex text-sm font-semibold text-primario hover:text-institucional">
          {verEstado ? 'Ver detalle y materiales →' : 'Ver detalle e inscribirme →'}
        </Link>
      </div>
    </article>
  );
}

export default function CatalogoPage() {
  const { usuario } = useSesion();
  const esAlumno = usuario?.rol === 'Alumno';

  const [actividades, setActividades] = useState<ActividadDTO[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [dia, setDia] = useState('');
  const [estado, setEstado] = useState<EstadoActividad | ''>('');
  const [intento, setIntento] = useState(0);

  // La búsqueda va al servidor con una pequeña espera para no consultar en cada tecla.
  useEffect(() => {
    let vigente = true;
    const t = setTimeout(async () => {
      setCargando(true);
      setError(null);
      try {
        const datos = await listarActividades({ q: busqueda.trim() || undefined, estado: estado || undefined });
        if (vigente) setActividades(datos);
      } catch (err) {
        if (vigente) setError(err instanceof ApiError ? err.message : 'No fue posible cargar el catálogo.');
      } finally {
        if (vigente) setCargando(false);
      }
    }, 300);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [busqueda, estado, intento]);

  const visibles = useMemo(
    () => (dia ? actividades.filter((a) => normalizar(a.dias).includes(normalizar(dia))) : actividades),
    [actividades, dia],
  );

  return (
    <PanelLayout
      titulo="Catálogo de actividades"
      descripcion="Talleres de créditos complementarios del periodo. Consulta horarios, aulas y lugares disponibles."
    >
      {usuario && (
        <Link to={INICIO_POR_ROL[usuario.rol]} className="-mt-4 mb-6 inline-flex text-sm font-medium text-primario hover:text-institucional">
          ← Volver al panel
        </Link>
      )}

      <div className={`mb-6 grid gap-3 rounded-2xl border border-slate-200/80 bg-superficie p-4 shadow-sm ${esAlumno ? 'sm:grid-cols-[2fr_1fr]' : 'sm:grid-cols-[2fr_1fr_1fr]'}`}>
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          maxLength={100}
          placeholder="Buscar por nombre o descripción…"
          aria-label="Buscar actividad"
          className={claseControl()}
        />
        <select value={dia} onChange={(e) => setDia(e.target.value)} aria-label="Filtrar por día" className={`${claseControl()} cursor-pointer`}>
          <option value="">Todos los días</option>
          {DIAS.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
        {!esAlumno && (
          <select value={estado} onChange={(e) => setEstado(e.target.value as EstadoActividad | '')} aria-label="Filtrar por estado"
            className={`${claseControl()} cursor-pointer`}>
            <option value="">Todos los estados</option>
            {ESTADOS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        )}
      </div>

      {error ? (
        <div className="rounded-2xl border border-error/20 bg-error/5 px-5 py-6 text-sm text-error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => setIntento((n) => n + 1)} className="mt-3 font-semibold underline underline-offset-2">
            Intentar de nuevo
          </button>
        </div>
      ) : cargando ? (
        <div className="flex justify-center py-16 text-primario" role="status">
          <Spinner className="h-7 w-7" />
          <span className="sr-only">Cargando actividades…</span>
        </div>
      ) : visibles.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 px-5 py-12 text-center text-sm text-slate-500">
          No se encontraron actividades con esos filtros.
        </p>
      ) : (
        <>
          <p className="mb-3 text-sm text-slate-500" aria-live="polite">
            {visibles.length === 1 ? '1 actividad' : `${visibles.length} actividades`}
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibles.map((a) => (
              <TarjetaActividad key={a.id_actividad} actividad={a} verEstado={!esAlumno} />
            ))}
          </div>
        </>
      )}
    </PanelLayout>
  );
}
