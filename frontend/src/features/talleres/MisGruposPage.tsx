/**
 * Mis grupos (SCR-008 · RN-008 · CA-009-1). Para el alumno promotor: los talleres
 * de los que es responsable y, de cada uno, la lista de inscritos activos en modo
 * lectura (matrícula y nombre) para llevar su control de asistencia presencial.
 * No hay botones de cambio: el servidor tampoco los permite (403) y el alumno
 * conserva su rol Alumno.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listarActividades, type ActividadDTO } from '../../api/actividades';
import { ApiError } from '../../api/client';
import { listarGrupoLectura, type InscritoLecturaDTO } from '../../api/inscripciones';
import { useSesion } from '../../auth/SesionContext';
import { Spinner } from '../../components/formulario';
import PanelLayout from '../panel/PanelLayout';

const mensajeError = (err: unknown, porDefecto: string) => (err instanceof ApiError ? err.message : porDefecto);

/** Un taller con su lista de inscritos activos (solo lectura). */
function ListaGrupo({ taller }: { taller: ActividadDTO }) {
  const [alumnos, setAlumnos] = useState<InscritoLecturaDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listarGrupoLectura(taller.id_actividad)
      .then(setAlumnos)
      .catch((err: unknown) => setError(mensajeError(err, 'No se pudo cargar la lista del grupo.')));
  }, [taller.id_actividad]);

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-superficie p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold text-texto">{taller.nombre}</h2>
          <p className="mt-1 text-sm text-slate-600">
            {taller.dias} · {taller.hora_inicio.slice(0, 5)}–{taller.hora_fin.slice(0, 5)} · {taller.aula.nombre}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-primario/10 px-2 py-0.5 text-[11px] font-semibold text-primario">
          Solo lectura
        </span>
      </div>

      {error ? (
        <p className="mt-4 rounded-xl border border-error/25 bg-error/10 px-4 py-3 text-sm text-error" role="alert">{error}</p>
      ) : !alumnos ? (
        <div className="flex justify-center py-8 text-primario"><Spinner className="h-6 w-6" /></div>
      ) : alumnos.length === 0 ? (
        <p className="mt-4 text-sm text-slate-600">Aún no hay alumnos inscritos en este taller.</p>
      ) : (
        <>
          <table className="mt-4 w-full text-left text-sm">
            <caption className="sr-only">Alumnos inscritos en {taller.nombre}</caption>
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <th scope="col" className="py-2 pr-4 font-semibold">Matrícula</th>
                <th scope="col" className="py-2 font-semibold">Nombre</th>
              </tr>
            </thead>
            <tbody>
              {alumnos.map((a) => (
                <tr key={a.id_inscripcion} className="border-b border-slate-100 last:border-0">
                  <td className="py-2 pr-4 font-mono text-slate-700">{a.matricula}</td>
                  <td className="py-2 text-texto">{a.nombre}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-slate-500">
            {alumnos.length} de {taller.cupo_maximo} lugares ocupados
          </p>
        </>
      )}
    </section>
  );
}

export default function MisGruposPage() {
  const { usuario } = useSesion();
  const [talleres, setTalleres] = useState<ActividadDTO[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listarActividades()
      .then((lista) => setTalleres(lista.filter((a) => a.responsable?.id_usuario === usuario?.id_usuario)))
      .catch((err: unknown) => setError(mensajeError(err, 'No se pudieron cargar tus grupos.')));
  }, [usuario?.id_usuario]);

  return (
    <PanelLayout
      titulo="Mis grupos"
      descripcion="Talleres de los que eres promotor. Consulta la lista de inscritos para llevar tu control de asistencia."
    >
      <Link to="/alumno" className="-mt-4 mb-6 inline-flex text-sm font-medium text-primario hover:text-institucional">
        ← Volver al panel
      </Link>
      {error ? (
        <p className="rounded-2xl border border-error/25 bg-error/10 px-5 py-4 text-sm text-error" role="alert">{error}</p>
      ) : !talleres ? (
        <div className="flex justify-center py-16 text-primario"><Spinner className="h-8 w-8" /></div>
      ) : talleres.length === 0 ? (
        <section className="rounded-2xl border border-slate-200/80 bg-superficie px-6 py-10 text-center shadow-sm">
          <p className="text-sm text-slate-600">No tienes grupos activos en este momento.</p>
        </section>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {talleres.map((t) => (
            <ListaGrupo key={t.id_actividad} taller={t} />
          ))}
        </div>
      )}
    </PanelLayout>
  );
}
