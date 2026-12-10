import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { RedireccionInicial, RutaProtegida, SoloInvitados } from './auth/RutaProtegida';
import { SesionProvider } from './auth/SesionContext';
import AulasPage from './features/aulas/AulasPage';
import ActividadDetallePage from './features/catalogo/ActividadDetallePage';
import CatalogoPage from './features/catalogo/CatalogoPage';
import MisCreditosPage from './features/creditos/MisCreditosPage';
import EvaluacionesPage from './features/evaluaciones/EvaluacionesPage';
import ExpedientesPage from './features/expedientes/ExpedientesPage';
import MisInscripcionesPage from './features/inscripciones/MisInscripcionesPage';
import LoginPage from './features/login/LoginPage';
import RecuperarContrasenaPage from './features/recuperacion/RecuperarContrasenaPage';
import PanelAdmin from './features/panel/PanelAdmin';
import { PanelAlumno, PanelDocente, PanelPersonal } from './features/panel/PanelesRol';
import ParametrosPage from './features/parametros/ParametrosPage';
import PeriodosPage from './features/periodos/PeriodosPage';
import RegisterPage from './features/registro/RegisterPage';
import MisGruposPage from './features/talleres/MisGruposPage';
import MisTalleresPage from './features/talleres/MisTalleresPage';
import TalleresPage from './features/talleres/TalleresPage';
import VerificarConstanciaPage from './features/verificacion/VerificarConstanciaPage';

/**
 * Rutas de la SPA. Cada panel solo se muestra al rol indicado; si otro rol
 * entra por URL se le regresa a su propio panel. La API aplica el mismo RBAC.
 */
export default function App() {
  return (
    <SesionProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RedireccionInicial />} />
          <Route path="/login" element={<SoloInvitados><LoginPage /></SoloInvitados>} />
          {/* El personal también da de alta expedientes desde la ventanilla (SCRUM-27). */}
          <Route path="/registro" element={<SoloInvitados excepto={['Administrador', 'Personal']}><RegisterPage /></SoloInvitados>} />
          {/* Público, con o sin sesión: el QR de la constancia apunta aquí (SCRUM-38). */}
          <Route path="/verificar/:folio" element={<VerificarConstanciaPage />} />
          <Route path="/recuperar-contrasena" element={<SoloInvitados><RecuperarContrasenaPage /></SoloInvitados>} />

          <Route path="/admin" element={<RutaProtegida roles={['Administrador']}><PanelAdmin /></RutaProtegida>} />
          <Route path="/admin/parametros" element={<RutaProtegida roles={['Administrador']}><ParametrosPage /></RutaProtegida>} />
          <Route path="/admin/periodos" element={<RutaProtegida roles={['Administrador']}><PeriodosPage /></RutaProtegida>} />
          <Route path="/aulas" element={<RutaProtegida roles={['Administrador', 'Personal']}><AulasPage /></RutaProtegida>} />
          <Route path="/alumno"element={<RutaProtegida roles={['Alumno']}><PanelAlumno /></RutaProtegida>} />
          <Route path="/alumno/inscripciones" element={<RutaProtegida roles={['Alumno']}><MisInscripcionesPage /></RutaProtegida>} />
          <Route path="/alumno/creditos" element={<RutaProtegida roles={['Alumno']}><MisCreditosPage /></RutaProtegida>} />
          <Route path="/alumno/grupos" element={<RutaProtegida roles={['Alumno']}><MisGruposPage /></RutaProtegida>} />
          <Route path="/docente/talleres" element={<RutaProtegida roles={['Docente']}><MisTalleresPage /></RutaProtegida>} />
          <Route path="/docente"element={<RutaProtegida roles={['Docente']}><PanelDocente /></RutaProtegida>} />
          <Route path="/personal" element={<RutaProtegida roles={['Personal']}><PanelPersonal /></RutaProtegida>} />
          <Route path="/evaluaciones" element={<RutaProtegida roles={['Administrador', 'Personal']}><EvaluacionesPage /></RutaProtegida>} />
          <Route path="/expedientes" element={<RutaProtegida roles={['Administrador', 'Personal']}><ExpedientesPage /></RutaProtegida>} />

          <Route path="/talleres" element={<RutaProtegida roles={['Administrador', 'Personal']}><TalleresPage /></RutaProtegida>} />

          <Route path="/catalogo" element={<RutaProtegida roles={['Alumno', 'Docente', 'Personal', 'Administrador']}><CatalogoPage /></RutaProtegida>} />
          <Route path="/catalogo/:id" element={<RutaProtegida roles={['Alumno', 'Docente', 'Personal', 'Administrador']}><ActividadDetallePage /></RutaProtegida>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </SesionProvider>
  );
}
