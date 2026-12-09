/**
 * Recuperación de contraseña por correo (SCRUM-16 / HU-008B).
 *
 * Flujo (todo en /recuperar-contrasena):
 *  1. Correo institucional  → POST /auth/forgot-password (respuesta genérica:
 *     no dice si la cuenta existe).
 *  2. Código de 6 dígitos   → POST /auth/verify-reset-code → token.
 *  3. Nueva contraseña      → POST /auth/reset-password.
 *  4. Confirmación y regreso al login.
 *
 * El token vive solo en memoria: al recargar la página se empieza de nuevo.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { restablecerContrasena, solicitarRecuperacion, verificarCodigo } from '../../api/auth';
import { ApiError } from '../../api/client';
import AuthLayout from '../../components/AuthLayout';
import {
  AvisoFormulario,
  CLASE_BOTON_PRIMARIO,
  Campo,
  Spinner,
  ariaProps,
  claseControl,
  type Aviso,
} from '../../components/formulario';
import { aCorreo, validarCampoLogin } from '../login/validarLogin';
import { DOMINIO_INSTITUCIONAL, validarCampo, type RegistroForm } from '../registro/validarRegistro';

type Paso = 'correo' | 'codigo' | 'contrasena' | 'exito';
type Campos = 'correo' | 'codigo' | 'contrasena' | 'confirmacion';
type Errores = Partial<Record<Campos, string>>;

/** Misma espera que aplica el backend entre un código y otro. */
const ESPERA_REENVIO_S = 60;

const CLASE_ENLACE =
  'font-semibold text-primario underline-offset-4 transition hover:text-institucional hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline';

const TITULOS: Record<Paso, { titulo: string; subtitulo: string }> = {
  correo: {
    titulo: 'Recuperar contraseña',
    subtitulo: 'Escribe tu correo institucional y te enviaremos un código.',
  },
  codigo: { titulo: 'Escribe el código', subtitulo: 'Tiene 6 dígitos y vence en 10 minutos.' },
  contrasena: { titulo: 'Nueva contraseña', subtitulo: 'Elige la contraseña con la que entrarás a SIAE.' },
  exito: { titulo: 'Contraseña actualizada', subtitulo: 'Ya puedes entrar con tu nueva contraseña.' },
};

/** Mismo criterio que el login: cualquier correo, o solo el usuario (se completa con el dominio institucional). */
const validarCorreo = (valor: string) => validarCampoLogin('identificador', { identificador: valor, contrasena: '' });

/** Mismas reglas que la contraseña del registro. */
const validarContrasenas = (contrasena: string, confirmacion: string): Errores => {
  const form = { contrasena, confirmacion } as RegistroForm;
  const errores: Errores = {};
  const errContrasena = validarCampo('contrasena', form);
  const errConfirmacion = validarCampo('confirmacion', form);
  if (errContrasena) errores.contrasena = errContrasena;
  if (errConfirmacion) errores.confirmacion = errConfirmacion;
  return errores;
};

export default function RecuperarContrasenaPage() {
  const [paso, setPaso] = useState<Paso>('correo');
  const [identificador, setIdentificador] = useState('');
  /** Correo ya normalizado al que se pidió el código. */
  const [correo, setCorreo] = useState('');
  const [codigo, setCodigo] = useState('');
  const [token, setToken] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [errores, setErrores] = useState<Errores>({});
  const [aviso, setAviso] = useState<Aviso>(null);
  const [enviando, setEnviando] = useState(false);
  const [espera, setEspera] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (espera <= 0) return;
    const id = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [espera]);

  const enfocar = (errs: Errores) => {
    const campo = Object.keys(errs)[0];
    if (campo) formRef.current?.querySelector<HTMLElement>(`[name="${campo}"]`)?.focus();
  };

  const irA = (siguiente: Paso, nuevoAviso: Aviso = null) => {
    setErrores({});
    setAviso(nuevoAviso);
    setPaso(siguiente);
  };

  const empezarDeNuevo = (nuevoAviso: Aviso = null) => {
    setCodigo('');
    setToken('');
    setContrasena('');
    setConfirmacion('');
    irA('correo', nuevoAviso);
  };

  /** Ejecuta una petición con estado de carga y traduce los errores de la API. */
  const ejecutar = async (accion: () => Promise<void>, alFallar?: (err: ApiError) => boolean) => {
    setAviso(null);
    setEnviando(true);
    try {
      await accion();
    } catch (err) {
      if (!(err instanceof ApiError)) {
        setAviso({ tipo: 'error', texto: 'Ocurrió un error inesperado. Intenta de nuevo.' });
      } else if (!alFallar?.(err)) {
        const { correo: errCorreo, codigo: errCodigo, contrasena_nueva, confirmacion: errConfirmacion } = err.campos;
        const errs: Errores = {};
        if (errCorreo) errs.correo = errCorreo;
        if (errCodigo) errs.codigo = errCodigo;
        if (contrasena_nueva) errs.contrasena = contrasena_nueva;
        if (errConfirmacion) errs.confirmacion = errConfirmacion;
        setErrores(errs);
        setAviso({ tipo: 'error', texto: err.message });
        enfocar(errs);
      }
    } finally {
      setEnviando(false);
    }
  };

  const pedirCodigo = (destino: string) =>
    ejecutar(async () => {
      const { mensaje } = await solicitarRecuperacion({ correo: destino });
      setCorreo(destino);
      setCodigo('');
      setEspera(ESPERA_REENVIO_S);
      irA('codigo', { tipo: 'exito', texto: mensaje });
    });

  const handleCorreo = (e: FormEvent) => {
    e.preventDefault();
    const err = validarCorreo(identificador);
    setErrores(err ? { correo: err } : {});
    if (err) {
      enfocar({ correo: err });
      return;
    }
    void pedirCodigo(aCorreo(identificador));
  };

  const handleCodigo = (e: FormEvent) => {
    e.preventDefault();
    const err = /^\d{6}$/.test(codigo) ? undefined : 'Escribe los 6 dígitos del código';
    setErrores(err ? { codigo: err } : {});
    if (err) {
      enfocar({ codigo: err });
      return;
    }
    void ejecutar(async () => {
      const { token: recibido } = await verificarCodigo({ correo, codigo });
      setToken(recibido);
      irA('contrasena');
    });
  };

  const handleContrasena = (e: FormEvent) => {
    e.preventDefault();
    const errs = validarContrasenas(contrasena, confirmacion);
    setErrores(errs);
    if (Object.keys(errs).length > 0) {
      enfocar(errs);
      return;
    }
    void ejecutar(
      async () => {
        await restablecerContrasena({ token, contrasena_nueva: contrasena, confirmacion });
        setToken('');
        setContrasena('');
        setConfirmacion('');
        irA('exito');
      },
      (err) => {
        // Sin error de campo, un 400 significa que el token venció o ya se usó.
        if (err.status !== 400 || Object.keys(err.campos).length > 0) return false;
        empezarDeNuevo({ tipo: 'error', texto: err.message });
        return true;
      },
    );
  };

  return (
    <AuthLayout ancho="normal" {...TITULOS[paso]}>
      <AvisoFormulario aviso={aviso} />

      {paso === 'correo' && (
        <form ref={formRef} onSubmit={handleCorreo} noValidate className="space-y-5">
          <Campo
            id="correo"
            etiqueta="Correo o usuario"
            error={errores.correo}
            ayuda={`Ej. l24200824@${DOMINIO_INSTITUCIONAL}, solo l24200824 o el correo con el que entras`}
          >
            <input
              id="correo"
              name="correo"
              type="text"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              placeholder="usuario o correo electrónico"
              maxLength={150}
              value={identificador}
              onChange={(e) => {
                setIdentificador(e.target.value);
                if (errores.correo) setErrores({ correo: validarCorreo(e.target.value) });
              }}
              className={claseControl(errores.correo)}
              {...ariaProps('correo', errores.correo, true)}
            />
          </Campo>
          <Boton enviando={enviando} texto="Enviar código" cargando="Enviando…" />
        </form>
      )}

      {paso === 'codigo' && (
        <form ref={formRef} onSubmit={handleCodigo} noValidate className="space-y-5">
          <p className="text-sm text-slate-600">
            Código solicitado para <span className="font-semibold break-all text-texto">{correo}</span>
          </p>
          <Campo id="codigo" etiqueta="Código de verificación" error={errores.codigo}>
            <input
              id="codigo"
              name="codigo"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              placeholder="000000"
              value={codigo}
              onChange={(e) => {
                setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6));
                setErrores({});
              }}
              className={`${claseControl(errores.codigo)} text-center text-lg font-semibold tracking-[0.4em]`}
              {...ariaProps('codigo', errores.codigo)}
            />
          </Campo>
          <Boton enviando={enviando} texto="Verificar código" cargando="Verificando…" />
          <p className="text-center text-sm text-slate-600">
            ¿No llegó?{' '}
            <button
              type="button"
              disabled={enviando || espera > 0}
              onClick={() => void pedirCodigo(correo)}
              className={CLASE_ENLACE}
            >
              {espera > 0 ? `Reenviar en ${espera} s` : 'Reenviar código'}
            </button>
            {' · '}
            <button type="button" disabled={enviando} onClick={() => empezarDeNuevo()} className={CLASE_ENLACE}>
              Usar otro correo
            </button>
          </p>
        </form>
      )}

      {paso === 'contrasena' && (
        <form ref={formRef} onSubmit={handleContrasena} noValidate className="space-y-5">
          <Campo id="contrasena" etiqueta="Nueva contraseña" error={errores.contrasena} ayuda="Mínimo 8 caracteres.">
            <input
              id="contrasena"
              name="contrasena"
              type="password"
              autoComplete="new-password"
              autoFocus
              maxLength={72}
              value={contrasena}
              onChange={(e) => {
                setContrasena(e.target.value);
                setErrores({});
              }}
              className={claseControl(errores.contrasena)}
              {...ariaProps('contrasena', errores.contrasena, true)}
            />
          </Campo>
          <Campo id="confirmacion" etiqueta="Confirmar contraseña" error={errores.confirmacion}>
            <input
              id="confirmacion"
              name="confirmacion"
              type="password"
              autoComplete="new-password"
              maxLength={72}
              value={confirmacion}
              onChange={(e) => {
                setConfirmacion(e.target.value);
                setErrores({});
              }}
              className={claseControl(errores.confirmacion)}
              {...ariaProps('confirmacion', errores.confirmacion)}
            />
          </Campo>
          <Boton enviando={enviando} texto="Guardar contraseña" cargando="Guardando…" />
        </form>
      )}

      {paso === 'exito' ? (
        <>
          <AvisoFormulario aviso={{ tipo: 'exito', texto: 'Tu contraseña se actualizó correctamente.' }} />
          <Link to="/login" className={CLASE_BOTON_PRIMARIO}>
            Iniciar sesión
          </Link>
        </>
      ) : (
        <p className="mt-5 text-center text-sm text-slate-600">
          <Link to="/login" className={CLASE_ENLACE}>
            Volver a iniciar sesión
          </Link>
        </p>
      )}
    </AuthLayout>
  );
}

function Boton({ enviando, texto, cargando }: { enviando: boolean; texto: string; cargando: string }) {
  return (
    <button type="submit" disabled={enviando} className={CLASE_BOTON_PRIMARIO}>
      {enviando && <Spinner />}
      {enviando ? cargando : texto}
    </button>
  );
}
