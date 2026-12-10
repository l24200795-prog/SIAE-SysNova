/**
 * Barra lateral de navegación de todas las pantallas con sesión iniciada.
 *
 * Cada rol ve solo las secciones que le corresponden y cada opción lleva a su
 * pantalla. Es solo navegación: el servidor vuelve a validar los permisos en
 * cada petición (RBAC → 403).
 *  - Pantallas grandes (lg): fija a la izquierda.
 *  - Celular y tableta: se abre con el botón ☰ de la barra superior.
 */
import { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import type { Rol } from '../../api/auth';

export interface ItemMenu {
  etiqueta: string;
  to: string;
  /** Solo se marca como activa en esa ruta exacta (las páginas de inicio). */
  exacta?: boolean;
}

export interface GrupoMenu {
  titulo: string;
  items: ItemMenu[];
}

const MENU_POR_ROL: Record<Rol, GrupoMenu[]> = {
  Administrador: [
    {
      titulo: 'General',
      items: [
        { etiqueta: 'Inicio y cuentas', to: '/admin', exacta: true },
        { etiqueta: 'Catálogo de actividades', to: '/catalogo' },
        { etiqueta: 'Expedientes y constancias', to: '/expedientes' },
        { etiqueta: 'Evaluaciones pendientes', to: '/evaluaciones' },
      ],
    },
    {
      titulo: 'Configuración',
      items: [
        { etiqueta: 'Gestión de talleres', to: '/talleres' },
        { etiqueta: 'Periodos', to: '/admin/periodos' },
        { etiqueta: 'Aulas', to: '/aulas' },
        { etiqueta: 'Parámetros del sistema', to: '/admin/parametros' },
      ],
    },
  ],
  Personal: [
    {
      titulo: 'General',
      items: [
        { etiqueta: 'Inicio', to: '/personal', exacta: true },
        { etiqueta: 'Catálogo de actividades', to: '/catalogo' },
        { etiqueta: 'Expedientes y constancias', to: '/expedientes' },
        { etiqueta: 'Evaluación oficial', to: '/evaluaciones' },
      ],
    },
    {
      titulo: 'Configuración',
      items: [
        { etiqueta: 'Gestión de talleres', to: '/talleres' },
        { etiqueta: 'Aulas', to: '/aulas' },
      ],
    },
  ],
  Docente: [
    {
      titulo: 'General',
      items: [
        { etiqueta: 'Inicio', to: '/docente', exacta: true },
        { etiqueta: 'Catálogo de actividades', to: '/catalogo' },
        { etiqueta: 'Mis talleres', to: '/docente/talleres' },
      ],
    },
  ],
  Alumno: [
    {
      titulo: 'General',
      items: [
        { etiqueta: 'Inicio', to: '/alumno', exacta: true },
        { etiqueta: 'Catálogo de actividades', to: '/catalogo' },
        { etiqueta: 'Mis inscripciones', to: '/alumno/inscripciones' },
        { etiqueta: 'Mis créditos', to: '/alumno/creditos' },
      ],
    },
  ],
};

/** RN-008: el alumno promotor ve además la lista de sus grupos. */
const GRUPO_PROMOTOR: GrupoMenu = {
  titulo: 'Promotor',
  items: [{ etiqueta: 'Mis grupos', to: '/alumno/grupos' }],
};

export const menuPorRol = (rol: Rol, esPromotor: boolean): GrupoMenu[] =>
  rol === 'Alumno' && esPromotor ? [...MENU_POR_ROL.Alumno, GRUPO_PROMOTOR] : MENU_POR_ROL[rol];

const CLASE_FOCO = 'focus:outline-none focus-visible:ring-4 focus-visible:ring-primario/20';

function Enlaces({ grupos, onNavegar }: { grupos: GrupoMenu[]; onNavegar?: () => void }) {
  return (
    <nav aria-label="Menú principal" className="space-y-6">
      {grupos.map((grupo) => (
        <div key={grupo.titulo}>
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{grupo.titulo}</p>
          <ul className="mt-2 space-y-1">
            {grupo.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.exacta}
                  onClick={onNavegar}
                  className={({ isActive }: { isActive: boolean }) =>
                    `block rounded-lg px-3 py-2 text-sm font-medium transition ${CLASE_FOCO} ${
                      isActive ? 'bg-primario/10 text-primario' : 'text-slate-700 hover:bg-fondo hover:text-texto'
                    }`
                  }
                >
                  {item.etiqueta}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export default function BarraLateral(props: { grupos: GrupoMenu[]; abierta: boolean; onCerrar: () => void }) {
  const { grupos, abierta, onCerrar } = props;

  // En celular, la tecla Escape cierra el menú.
  useEffect(() => {
    if (!abierta) return;
    const alPresionar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', alPresionar);
    return () => window.removeEventListener('keydown', alPresionar);
  }, [abierta, onCerrar]);

  return (
    <>
      {/* Pantallas grandes: fija a la izquierda, debajo de la barra superior */}
      <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-64 shrink-0 overflow-y-auto border-r border-slate-200/80 px-3 py-8 lg:block">
        <Enlaces grupos={grupos} />
      </aside>

      {/* Celular y tableta: panel que se abre encima del contenido */}
      {abierta && (
        <div className="fixed inset-0 z-30 lg:hidden" role="dialog" aria-modal="true" aria-label="Menú">
          <button type="button" aria-label="Cerrar menú" onClick={onCerrar} className="absolute inset-0 bg-slate-900/40" />
          <aside
            id="menu-lateral"
            className="absolute inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto bg-superficie px-3 py-6 shadow-xl"
          >
            <div className="mb-6 flex items-center justify-between px-3">
              <p className="text-sm font-bold tracking-wide text-institucional">Menú</p>
              <button
                type="button"
                onClick={onCerrar}
                aria-label="Cerrar menú"
                className={`rounded-lg p-2 text-slate-500 hover:bg-fondo hover:text-texto ${CLASE_FOCO}`}
              >
                ✕
              </button>
            </div>
            <Enlaces grupos={grupos} onNavegar={onCerrar} />
          </aside>
        </div>
      )}
    </>
  );
}
