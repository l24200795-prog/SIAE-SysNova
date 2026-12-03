/**
 * Verificación pública de constancias (SCRUM-38 · RN-005). Sin sesión.
 * El QR del PDF apunta aquí: /verificar/:folio?h=<código>. Sin el código
 * correcto el servidor responde 404, así no se pueden enumerar folios.
 */
import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { verificarConstancia, type VerificacionConstanciaDTO } from '../../api/evaluador';
import { IconoAlerta, IconoCheck, Logo, Spinner } from '../../components/formulario';

type Estado = { tipo: 'cargando' } | { tipo: 'valida'; datos: VerificacionConstanciaDTO } | { tipo: 'invalida'; mensaje: string };

export default function VerificarConstanciaPage() {
  const { folio = '' } = useParams();
  const [params] = useSearchParams();
  const h = params.get('h') ?? '';
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });

  useEffect(() => {
    if (!folio || !h) {
      setEstado({ tipo: 'invalida', mensaje: 'El enlace de verificación está incompleto.' });
      return;
    }
    verificarConstancia(folio, h)
      .then((datos) => setEstado({ tipo: 'valida', datos }))
      .catch((err: unknown) =>
        setEstado({
          tipo: 'invalida',
          mensaje:
            err instanceof ApiError && (err.status === 404 || err.status === 400)
              ? 'No existe una constancia válida con estos datos.'
              : 'No se pudo verificar en este momento. Intenta más tarde.',
        }),
      );
  }, [folio, h]);

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <main className="animate-aparecer w-full max-w-lg rounded-2xl border border-slate-200/80 bg-superficie p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <Logo />
          <div>
            <p className="text-sm font-bold tracking-wide text-institucional">SIAE · ITP</p>
            <p className="text-xs text-slate-500">Verificación de constancias</p>
          </div>
        </div>

        {estado.tipo === 'cargando' && (
          <div className="flex items-center justify-center gap-3 py-10 text-primario" role="status">
            <Spinner className="h-7 w-7" />
            <span className="text-sm">Verificando…</span>
          </div>
        )}

        {estado.tipo === 'invalida' && (
          <div role="alert" className="flex items-start gap-3 rounded-xl border border-error/25 bg-error/10 px-4 py-4 text-error">
            <IconoAlerta />
            <div>
              <p className="font-semibold">Constancia no válida</p>
              <p className="mt-1 text-sm">{estado.mensaje}</p>
            </div>
          </div>
        )}

        {estado.tipo === 'valida' && (
          <>
            <div role="status" className="flex items-start gap-3 rounded-xl border border-exito/25 bg-exito/10 px-4 py-4 text-exito">
              <IconoCheck />
              <div>
                <p className="font-semibold">Constancia auténtica</p>
                <p className="mt-1 text-sm">Fue emitida por {estado.datos.institucion}.</p>
              </div>
            </div>
            <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
              <dt className="text-slate-500">Folio</dt>
              <dd className="font-mono font-semibold text-texto">{estado.datos.folio}</dd>
              <dt className="text-slate-500">Alumno</dt>
              <dd className="text-texto">{estado.datos.alumno_nombre}</dd>
              <dt className="text-slate-500">Número de control</dt>
              <dd className="font-mono text-texto">{estado.datos.matricula}</dd>
              <dt className="text-slate-500">Créditos</dt>
              <dd className="text-texto">{estado.datos.creditos_acumulados}</dd>
              <dt className="text-slate-500">Emisión</dt>
              <dd className="text-texto">
                {new Date(estado.datos.fecha_emision).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}
              </dd>
            </dl>
          </>
        )}
      </main>
    </div>
  );
}
