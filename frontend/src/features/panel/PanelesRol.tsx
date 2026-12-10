/**
 * Paneles provisionales de Alumno, Docente y Personal. Muestran los módulos
 * que llegarán en sus tickets; no inventan datos.
 */
import { useSesion } from '../../auth/SesionContext';
import PanelLayout, { TarjetaModulo } from './PanelLayout';

type Modulo = { titulo: string; descripcion: string; ticket: string; to?: string };

function Panel({ titulo, descripcion, modulos }: { titulo: string; descripcion: string; modulos: Modulo[] }) {
  return (
    <PanelLayout titulo={titulo} descripcion={descripcion}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {modulos.map((m) => (
          <TarjetaModulo key={m.titulo} {...m} />
        ))}
      </div>
    </PanelLayout>
  );
}

const primerNombre = (nombre?: string) => nombre?.split(' ')[0] ?? '';

export function PanelAlumno() {
  const { usuario, actividadesResponsable } = useSesion();
  return (
    <Panel
      titulo={`Hola, ${primerNombre(usuario?.nombre)}`}
      descripcion={`Número de control ${usuario?.matricula ?? '—'} · Panel del alumno`}
      modulos={[
        { titulo: 'Mis créditos', descripcion: 'Consulta tu avance y créditos complementarios acreditados.', ticket: 'SCRUM-32', to: '/alumno/creditos' },
        { titulo: 'Catálogo de actividades', descripcion: 'Talleres disponibles en el periodo vigente.', ticket: 'SCRUM-29', to: '/catalogo' },
        { titulo: 'Mis inscripciones', descripcion: 'Consulta tus talleres del periodo o date de baja.', ticket: 'SCRUM-31', to: '/alumno/inscripciones' },
        // RN-008: solo aparece si el alumno es promotor (responsable de algún taller).
        ...(actividadesResponsable.length > 0
          ? [{ titulo: 'Mis grupos', descripcion: 'Talleres de los que eres promotor y su lista de inscritos (solo lectura).', ticket: 'SCRUM-28', to: '/alumno/grupos' }]
          : []),
      ]}
    />
  );
}

export function PanelDocente() {
  const { usuario } = useSesion();
  return (
    <Panel
      titulo={`Hola, ${primerNombre(usuario?.nombre)}`}
      descripcion="Panel del docente"
      modulos={[
        { titulo: 'Catálogo de actividades', descripcion: 'Todos los talleres con su horario, aula y cupo.', ticket: 'SCRUM-29', to: '/catalogo' },
        { titulo: 'Mis talleres', descripcion: 'Actividades donde eres responsable y su lista de inscritos.', ticket: 'SCRUM-28', to: '/docente/talleres' },
        { titulo: 'Captura de avance', descripcion: 'Abre uno de tus talleres y registra asistencia y evidencias.', ticket: 'SCRUM-34', to: '/docente/talleres' },
        { titulo: 'Materiales', descripcion: 'Abre uno de tus talleres para compartir archivos con tus alumnos.', ticket: 'SCRUM-33', to: '/docente/talleres' },
      ]}
    />
  );
}

export function PanelPersonal() {
  const { usuario } = useSesion();
  return (
    <Panel
      titulo={`Hola, ${primerNombre(usuario?.nombre)}`}
      descripcion="Panel del personal de Actividades Extraescolares"
      modulos={[
        { titulo: 'Catálogo de actividades', descripcion: 'Todos los talleres con su horario, aula y cupo.', ticket: 'SCRUM-29', to: '/catalogo' },
        { titulo: 'Expedientes', descripcion: 'Busca el expediente de un alumno por número de control.', ticket: 'SCRUM-27', to: '/expedientes' },
        { titulo: 'Evaluación oficial', descripcion: 'Bandeja con todas las inscripciones pendientes de evaluar, de todos los talleres.', ticket: 'SCRUM-35', to: '/evaluaciones' },
        { titulo: 'Constancias', descripcion: 'Busca al alumno liberado en Expedientes y emite su constancia con folio y QR.', ticket: 'SCRUM-37', to: '/expedientes' },
        { titulo: 'Gestión de talleres', descripcion: 'Crea, edita y desactiva los talleres del semestre.', ticket: 'SCRUM-24', to: '/talleres' },
        { titulo: 'Aulas', descripcion: 'Administra el catálogo de aulas.', ticket: 'SCRUM-19', to: '/aulas' },
      ]}
    />
  );
}
