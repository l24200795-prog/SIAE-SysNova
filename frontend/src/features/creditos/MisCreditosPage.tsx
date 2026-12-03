/**
 * Mis créditos (SCRUM-32 · RN-006). Solo Alumno: el servidor toma la matrícula
 * del JWT, así que aquí no se puede pedir el expediente de nadie más.
 * Muestra el avance hacia la liberación, el historial y, si existe, la constancia.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { obtenerMiExpediente, type ExpedienteDTO } from '../../api/expedientes';
import { Spinner } from '../../components/formulario';
import { Expediente } from '../expedientes/ExpedientesPage';
import PanelLayout from '../panel/PanelLayout';

export default function MisCreditosPage() {
  const [datos, setDatos] = useState<ExpedienteDTO | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    obtenerMiExpediente()
      .then(setDatos)
      .catch((err: unknown) => setError(err instanceof ApiError ? err.message : 'No se pudo cargar tu expediente.'));
  }, []);

  return (
    <PanelLayout titulo="Mis créditos" descripcion="Tu avance en créditos complementarios y el historial de tus talleres.">
      <Link to="/alumno" className="-mt-4 mb-6 inline-flex text-sm font-medium text-primario hover:text-institucional">
        ← Volver al panel
      </Link>
      {error ? (
        <p className="rounded-2xl border border-error/25 bg-error/10 px-5 py-4 text-sm text-error" role="alert">{error}</p>
      ) : !datos ? (
        <div className="flex justify-center py-16 text-primario"><Spinner className="h-8 w-8" /></div>
      ) : (
        <Expediente datos={datos} />
      )}
    </PanelLayout>
  );
}
