/**
 * Mis talleres (Docente · SCRUM-28/34). Talleres de los que es responsable;
 * cada uno lleva a su detalle, donde están la lista del grupo, la captura de
 * avance y los materiales. El servidor vuelve a verificar que sea el responsable.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listarActividades, type ActividadDTO } from '../../api/actividades';
import { ApiError } from '../../api/client';
import { useSesion } from '../../auth/SesionContext';
import { Spinner } from '../../components/formulario';
import { COLOR_ESTADO } from '../catalogo/CatalogoPage';
import PanelLayout from '../panel/PanelLayout';

export default function MisTalleresPage() {
  const { usuario } = useSesion();
  const [talleres, setTalleres] = useState<ActividadDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listarActividades()
      .then((lista) => setTalleres(lista.filter((a) => a.responsable?.id_usuario === usuario?.id_usuario)))
      .catch((err: unknown) => setError(err instanceof ApiError ? err.message : 'No se pudieron cargar tus talleres.'));
  }, [usuario?.id_usuario]);

  return (
    <PanelLayout titulo="Mis talleres" descripcion="Talleres de los que eres responsable. Abre uno para ver tu grupo, capturar avance y subir materiales.">
      <Link to="/docente" className="-mt-4 mb-6 inline-flex text-sm font-medium text-primario hover:text-institucional">
        ← Volver al panel
      </Link>
      {error ? (
        <p className="rounded-2xl border border-error/25 bg-error/10 px-5 py-4 text-sm text-error" role="alert">{error}</p>
      ) : !talleres ? (
        <div className="flex justify-center py-16 text-primario"><Spinner className="h-8 w-8" /></div>
      ) : talleres.length === 0 ? (
        <section className="rounded-2xl border border-slate-200/80 bg-superficie px-6 py-10 text-center shadow-sm">
          <p className="text-sm text-slate-600">Aún no eres responsable de ningún taller.</p>
          <Link to="/catalogo" className="mt-3 inline-flex text-sm font-semibold text-primario hover:text-institucional">
            Ver talleres sin docente en el catálogo →
          </Link>
        </section>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {talleres.map((t) => (
            <Link key={t.id_actividad} to={`/catalogo/${t.id_actividad}`}
              className="group block rounded-2xl border border-slate-200/80 bg-superficie p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-primario/30 hover:shadow-md focus:outline-none focus-visible:ring-4 focus-visible:ring-primario/20">
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-semibold text-texto group-hover:text-primario">{t.nombre}</h2>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${COLOR_ESTADO[t.estado]}`}>
                  {t.estado}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-600">{t.dias} · {t.hora_inicio.slice(0, 5)}–{t.hora_fin.slice(0, 5)}</p>
              <p className="mt-1 text-sm text-slate-600">{t.aula.nombre}</p>
              <p className="mt-4 text-xs text-slate-500">{t.cupo_maximo - t.lugares_disponibles} de {t.cupo_maximo} inscritos</p>
            </Link>
          ))}
        </div>
      )}
    </PanelLayout>
  );
}
