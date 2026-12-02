'use client';

/**
 * C5 · Registro o ingreso: contacto, código y datos (diseno/cweb/f1/C5-1440*.html, C5-390.html).
 * A 1440 los tres pasos viven en una página de arriba a abajo; en celular se ve un paso a la vez
 * con «Paso N de 3». Lo usa C5 (dentro de la compra) y /ingresar (sin los pasos de compra).
 */
import { useEffect, useId, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react';
import {
  ErrorDatos,
  formatoCelular,
  limpiarCelular,
  validarCelular,
  validarCorreo,
  type TipoDocumento,
} from '@clover/datos-compradores';
import { Icono } from '@/locales';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Aviso } from './comun';
import { PasosMovil } from './compra';

export type PasoIngreso = 'contacto' | 'codigo' | 'datos';

const TIPOS: { id: TipoDocumento; texto: string }[] = [
  { id: 'CC', texto: 'Cédula de ciudadanía' },
  { id: 'CE', texto: 'Cédula de extranjería' },
  { id: 'PPT', texto: 'Permiso por Protección Temporal' },
  { id: 'PA', texto: 'Pasaporte' },
];

const ERRORES = {
  celular: 'Escribe un celular de 10 cifras que empiece por 3.',
  correo: 'Escribe un correo válido, por ejemplo nombre@correo.com.',
  codigo: (quedan: number) => `El código no es correcto. Te quedan ${quedan} ${quedan === 1 ? 'intento' : 'intentos'}.`,
  vencido: 'Este código venció. Pide uno nuevo.',
  intentos: 'Hiciste demasiados intentos. Espera 10 minutos o usa tu correo.',
  nombres: 'Escribe tus nombres como aparecen en tu documento.',
  apellidos: 'Escribe tus apellidos como aparecen en tu documento.',
  documento: 'Escribe solo números, sin puntos ni espacios.',
  documentoRegistrado: 'Este documento ya tiene una cuenta. Ingresa con el celular o el correo de esa cuenta.',
  mayor: 'Para comprar debes ser mayor de 18 años.',
  autorizacion: 'Necesitamos tu autorización para crear la cuenta.',
  conexion: 'No pudimos enviar el código. Revisa tu conexión e inténtalo de nuevo.',
};

export interface DatosFormulario {
  nombre: string;
  apellido: string;
  tipo: TipoDocumento;
  documento: string;
  mayor: boolean;
  terminos: boolean;
  datos: boolean;
}

/** Valida los datos con los textos de comp/f1.md. Devuelve los errores por campo. */
export function validarDatos(d: DatosFormulario): Partial<Record<keyof DatosFormulario, string>> {
  const e: Partial<Record<keyof DatosFormulario, string>> = {};
  if (!d.nombre.trim() || /\d/.test(d.nombre)) e.nombre = ERRORES.nombres;
  if (!d.apellido.trim() || /\d/.test(d.apellido)) e.apellido = ERRORES.apellidos;
  if (!d.documento.trim() || (d.tipo === 'CC' ? !/^\d{6,10}$/.test(d.documento) : !/^[A-Za-z0-9]{5,15}$/.test(d.documento))) e.documento = ERRORES.documento;
  if (!d.mayor) e.mayor = ERRORES.mayor;
  if (!d.terminos) e.terminos = ERRORES.autorizacion;
  if (!d.datos) e.datos = ERRORES.autorizacion;
  return e;
}

export function datosCompletos(d: DatosFormulario): boolean {
  return Boolean(d.nombre.trim() && d.apellido.trim() && d.documento.trim() && d.mayor && d.terminos && d.datos);
}

function ErrorCampo({ id, texto }: { id: string; texto?: string }) {
  if (!texto) return null;
  return (
    <p className="cl-campo__error" id={id}>
      <Icono nombre="alerta" tam={16} />
      {texto}
    </p>
  );
}

/** Campo de código (OTP): 6 casillas, un solo campo lógico; avance automático y pegado completo. */
export function CampoCodigo({
  valor,
  alCambiar,
  error,
  idError,
  deshabilitado,
}: {
  valor: string;
  alCambiar: (v: string) => void;
  error?: boolean;
  idError?: string;
  deshabilitado?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const cifras = valor.padEnd(6, ' ').slice(0, 6).split('');
  const poner = (i: number, c: string) => {
    const arr = valor.padEnd(6, ' ').slice(0, 6).split('');
    arr[i] = c || ' ';
    alCambiar(arr.join('').replace(/\s+$/, ''));
  };
  useEffect(() => {
    refs.current[0]?.focus();
  }, []);
  const pegar = (e: ClipboardEvent<HTMLInputElement>) => {
    const d = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!d) return;
    e.preventDefault();
    alCambiar(d);
    refs.current[Math.min(5, d.length)]?.focus();
  };
  const tecla = (i: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !(cifras[i] ?? '').trim() && i > 0) {
      e.preventDefault();
      poner(i - 1, '');
      refs.current[i - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && i > 0) refs.current[i - 1]?.focus();
    else if (e.key === 'ArrowRight' && i < 5) refs.current[i + 1]?.focus();
  };
  return (
    <div className={`cw-f1-otp${error ? ' is-error' : ''}`} role="group" aria-label="Código de 6 cifras" aria-describedby={error ? idError : undefined}>
      {cifras.map((c, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={i === 0 ? 6 : 1}
          aria-label={`Cifra ${i + 1}`}
          aria-invalid={error || undefined}
          disabled={deshabilitado}
          value={c.trim()}
          onPaste={pegar}
          onKeyDown={tecla(i)}
          onChange={(e) => {
            const d = e.target.value.replace(/\D/g, '');
            if (d.length > 1) {
              // autocompletado del sistema en la primera casilla
              alCambiar(d.slice(0, 6));
              refs.current[Math.min(5, d.length)]?.focus();
              return;
            }
            poner(i, d);
            if (d && i < 5) refs.current[i + 1]?.focus();
          }}
        />
      ))}
    </div>
  );
}

/**
 * Formulario de ingreso. `alTerminar` recibe si la cuenta ya existía.
 * `accionDatos` es dónde va el botón final del paso de datos en escritorio (el resumen lateral en C5);
 * si no se pasa, el botón va al final del formulario.
 */
export function FormularioIngreso({
  pasoInicial = 'contacto',
  paso: pasoControlado,
  alTerminar,
  alCambiarPaso,
  textoFinal,
  idFormDatos,
  alCambiarDatos,
  enCompra,
  bajoTitulo,
  alCuentaNueva,
}: {
  pasoInicial?: PasoIngreso;
  /** Paso controlado desde fuera (el atrás del encabezado de celular). */
  paso?: PasoIngreso;
  alTerminar: (existia: boolean) => void;
  alCambiarPaso?: (p: PasoIngreso) => void;
  textoFinal: string;
  idFormDatos: string;
  alCambiarDatos?: (d: DatosFormulario) => void;
  enCompra?: boolean;
  bajoTitulo?: ReactNode;
  /**
   * Cuenta nueva (el código se confirmó y no hay cuenta con datos): en la compra, nombre y documento salen
   * de «Completa tu registro» y no se piden aquí. Sin esto, sigue el paso de datos.
   */
  alCuentaNueva?: (contacto: string) => void;
}) {
  const repo = useRepositorio();
  const { marcarIngreso } = useSesion();
  const uid = useId();
  const [pasoInterno, setPaso] = useState<PasoIngreso>(pasoInicial);
  const paso = pasoControlado ?? pasoInterno;
  const [medio, setMedio] = useState<'celular' | 'correo'>('celular');
  const [celular, setCelular] = useState(pasoInicial === 'contacto' ? '' : '300 000 0000');
  const [correo, setCorreo] = useState('');
  const [errorContacto, setErrorContacto] = useState<string | undefined>();
  const [enviando, setEnviando] = useState(false);
  const [errorRed, setErrorRed] = useState<string | null>(null);
  const [codigo, setCodigo] = useState('');
  const [errorCodigo, setErrorCodigo] = useState<string | undefined>();
  const [intentos, setIntentos] = useState(3);
  const [reenviar, setReenviar] = useState(45);
  // Minutos que sirve el código, según la fuente (`expira_en` de la API); null si no lo dice.
  const [minutosCodigo, setMinutosCodigo] = useState<number | null>(null);
  const [datos, setDatos] = useState<DatosFormulario>(() =>
    pasoInicial === 'datos'
      ? { nombre: 'Laura', apellido: 'Restrepo', tipo: 'CC', documento: '1000004821', mayor: true, terminos: false, datos: false }
      : { nombre: '', apellido: '', tipo: 'CC', documento: '', mayor: false, terminos: false, datos: false },
  );
  const [erroresDatos, setErroresDatos] = useState<Partial<Record<keyof DatosFormulario, string>>>({});

  const contacto = medio === 'celular' ? limpiarCelular(celular) : correo.trim();
  const contactoVisible = medio === 'celular' ? formatoCelular(celular) : correo.trim();

  const cambiarPaso = (p: PasoIngreso) => {
    setPaso(p);
    alCambiarPaso?.(p);
  };
  const cambiarDatos = (d: DatosFormulario) => {
    setDatos(d);
    alCambiarDatos?.(d);
  };

  useEffect(() => {
    if (paso !== 'codigo' || reenviar <= 0) return;
    const t = window.setTimeout(() => setReenviar((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [paso, reenviar]);

  const irA = (p: PasoIngreso) => {
    cambiarPaso(p);
    window.setTimeout(() => document.getElementById(`${uid}-titulo-${p}`)?.focus(), 0);
  };

  const enviarCodigo = async () => {
    const invalido = medio === 'celular' ? validarCelular(celular) : validarCorreo(correo);
    if (invalido) {
      setErrorContacto(medio === 'celular' ? ERRORES.celular : ERRORES.correo);
      document.getElementById(`${uid}-contacto`)?.focus();
      return;
    }
    setErrorContacto(undefined);
    setErrorRed(null);
    setEnviando(true);
    try {
      const enviado = await repo.enviarCodigo(contacto);
      const t = Date.now();
      setCodigo('');
      setErrorCodigo(undefined);
      setIntentos(3);
      // Plazos de la fuente (`reenviar_desde`, `expira_en`), no escritos a mano.
      setReenviar(enviado.reenviarDesde ? Math.max(1, Math.ceil((Date.parse(enviado.reenviarDesde) - t) / 1000)) : 45);
      setMinutosCodigo(enviado.expiraEn ? Math.max(1, Math.round((Date.parse(enviado.expiraEn) - t) / 60000)) : null);
      irA('codigo');
    } catch (e) {
      if (e instanceof ErrorDatos && e.codigo === 'desconocido' && e.message) setErrorContacto(medio === 'celular' ? ERRORES.celular : ERRORES.correo);
      else setErrorRed(ERRORES.conexion);
    } finally {
      setEnviando(false);
    }
  };

  const confirmar = async (valor = codigo) => {
    if (valor.replace(/\D/g, '').length !== 6 || intentos <= 0) return;
    setEnviando(true);
    setErrorCodigo(undefined);
    setErrorRed(null);
    try {
      const { existe } = await repo.verificarCodigo(contacto, valor);
      if (existe) {
        await marcarIngreso();
        alTerminar(true);
      } else if (alCuentaNueva) alCuentaNueva(contacto);
      else irA('datos');
    } catch (e) {
      if (e instanceof ErrorDatos && e.codigo === 'codigo_invalido') {
        const quedan = intentos - 1;
        setIntentos(quedan);
        setErrorCodigo(quedan <= 0 ? ERRORES.intentos : ERRORES.codigo(quedan));
      } else if (e instanceof ErrorDatos && e.codigo === 'reserva_vencida') {
        setErrorCodigo(ERRORES.vencido);
      } else setErrorRed(ERRORES.conexion);
    } finally {
      setEnviando(false);
    }
  };

  const enviarDatos = async () => {
    const errores = validarDatos(datos);
    setErroresDatos(errores);
    const primero = (Object.keys(errores) as (keyof DatosFormulario)[])[0];
    if (primero) {
      document.getElementById(`${uid}-${primero}`)?.focus();
      return;
    }
    setEnviando(true);
    setErrorRed(null);
    try {
      await repo.registrar({
        contacto,
        nombre: datos.nombre.trim(),
        apellido: datos.apellido.trim(),
        tipoDocumento: datos.tipo,
        documento: datos.documento,
        mayorDeEdad: datos.mayor,
        aceptaTerminos: datos.terminos && datos.datos,
      });
      await marcarIngreso();
      alTerminar(false);
    } catch (e) {
      if (e instanceof ErrorDatos && /documento/i.test(e.message)) setErroresDatos({ documento: ERRORES.documentoRegistrado });
      else setErrorRed(ERRORES.conexion);
    } finally {
      setEnviando(false);
    }
  };

  const numeroPaso = paso === 'contacto' ? 1 : paso === 'codigo' ? 2 : 3;
  const boton = (texto: string, al: () => void, deshabilitado: boolean, escritorio: 'secundario' | 'oculto') => (
    <>
      {escritorio === 'secundario' && (
        <button className="cl-btn cl-btn--secundario cw-f1-m16 cw-f1-btn-160 cw-solo-escritorio" type="button" disabled={deshabilitado || enviando} onClick={al}>
          {enviando ? 'Enviando…' : texto}
        </button>
      )}
      <div className="cw-f1-accion-movil cw-f1-solo-movil">
        <button className="cl-btn cl-btn--bloque" type="button" disabled={deshabilitado || enviando} onClick={al}>
          {enviando ? 'Enviando…' : texto}
        </button>
      </div>
    </>
  );

  // En la compra, lo que sigue es «Completa tu registro» (norma §3.3.2.1), no el paso de datos.
  const atenuado = alCuentaNueva ? (
    <div className="cw-f1-col cw-f1-datos-atenuado cw-solo-escritorio">
      <h2 className="cl-h3 cw-f1-atenuado">Completa tu registro</h2>
      <p className="cl-cuerpo cl-texto-2 cw-f1-m8">Estos datos los exige la norma de rifas de Colombia. Se piden una sola vez.</p>
    </div>
  ) : (
    <div className="cw-f1-col cw-f1-datos-atenuado cw-solo-escritorio">
      <h2 className="cl-h3 cw-f1-atenuado">Completa tus datos</h2>
      <p className="cl-cuerpo cl-texto-2 cw-f1-m8">El boleto queda a tu nombre. Usa los datos de tu documento: los pedimos si ganas.</p>
    </div>
  );

  const casilla = (clave: 'mayor' | 'terminos' | 'datos', texto: ReactNode) => (
    <div className="cw-f1-col">
      <label className={`cl-casilla${erroresDatos[clave] ? ' is-error' : ''}`}>
        <input
          id={`${uid}-${clave}`}
          type="checkbox"
          checked={datos[clave]}
          disabled={enviando}
          aria-describedby={erroresDatos[clave] ? `${uid}-${clave}-error` : undefined}
          aria-invalid={erroresDatos[clave] ? true : undefined}
          onChange={(e) => cambiarDatos({ ...datos, [clave]: e.target.checked })}
        />
        <span className="cl-casilla__texto">{texto}</span>
      </label>
      <ErrorCampo id={`${uid}-${clave}-error`} texto={erroresDatos[clave]} />
    </div>
  );

  return (
    <div className={`cw-f1-form cw-f1-col cw-f1-ingreso is-${paso}`}>
      {bajoTitulo}
      <PasosMovil paso={numeroPaso} />
      <h1 className={`cl-h2 cw-f1-titulo-ingreso${paso !== 'contacto' ? ' cw-solo-escritorio' : ''}`} id={`${uid}-titulo-contacto`} tabIndex={-1}>
        Ingresa o crea tu cuenta
      </h1>
      <p className={`cl-cuerpo cl-texto-2 cw-f1-m8${paso !== 'contacto' ? ' cw-solo-escritorio' : ''}`}>
        Te enviamos un código para confirmar que eres tú. No necesitas contraseña.
      </p>

      {paso === 'contacto' && (
        <>
          <div className="cl-segmentado cw-f1-m24 cw-f1-segmentado" role="tablist" aria-label="Cómo te enviamos el código">
            {(['celular', 'correo'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={medio === m}
                onClick={() => {
                  setMedio(m);
                  setErrorContacto(undefined);
                }}
              >
                {m === 'celular' ? 'Celular' : 'Correo'}
              </button>
            ))}
          </div>
          <form
            className={`cl-campo cw-f1-m16${errorContacto ? ' is-error' : ''}`}
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void enviarCodigo();
            }}
          >
            <label className="cl-campo__etiqueta" htmlFor={`${uid}-contacto`}>
              {medio === 'celular' ? 'Número de celular' : 'Correo electrónico'}
            </label>
            <div className={`cl-entrada${medio === 'celular' ? ' cl-entrada--mono' : ''}`}>
              {medio === 'celular' && <span className="cl-entrada__prefijo">+57</span>}
              <input
                id={`${uid}-contacto`}
                type={medio === 'celular' ? 'tel' : 'email'}
                inputMode={medio === 'celular' ? 'tel' : 'email'}
                autoComplete={medio === 'celular' ? 'tel-national' : 'email'}
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder={medio === 'celular' ? '300 000 0000' : 'laura@ejemplo.com'}
                value={medio === 'celular' ? celular : correo}
                disabled={enviando}
                aria-invalid={errorContacto ? true : undefined}
                aria-describedby={`${uid}-contacto-nota`}
                onChange={(e) => (medio === 'celular' ? setCelular(e.target.value) : setCorreo(e.target.value))}
              />
            </div>
            {errorContacto ? (
              <ErrorCampo id={`${uid}-contacto-nota`} texto={errorContacto} />
            ) : (
              <p className="cl-campo__ayuda" id={`${uid}-contacto-nota`}>
                {medio === 'celular' ? 'Te enviamos un SMS con un código de 6 cifras.' : 'Te enviamos un correo con un código de 6 cifras.'}
              </p>
            )}
          </form>
          {errorRed && (
            <Aviso tipo="error" className="cw-f1-m16">
              {errorRed}
            </Aviso>
          )}
          {boton('Enviar código', () => void enviarCodigo(), false, 'secundario')}
          {enCompra && atenuado}
        </>
      )}

      {paso === 'codigo' && (
        <>
          <h2 className="cl-h3 cw-f1-sub" id={`${uid}-titulo-codigo`} tabIndex={-1}>
            Escribe el código
          </h2>
          <p className="cl-cuerpo cl-texto-2 cw-f1-m8 cw-f1-fila cw-f1-envuelve" style={{ gap: 4 }}>
            {medio === 'celular' ? `Lo enviamos por SMS al ${contactoVisible}.` : `Lo enviamos por correo a ${contactoVisible}.`}
            <button className="cl-btn cl-btn--texto cw-f1-btn-corto" type="button" onClick={() => irA('contacto')}>
              {medio === 'celular' ? 'Cambiar número' : 'Cambiar correo'}
            </button>
          </p>
          <p className="cl-campo__etiqueta cw-f1-m16" id={`${uid}-codigo-rotulo`}>
            Código de 6 cifras
          </p>
          <div className="cw-f1-m8">
            <CampoCodigo
              valor={codigo}
              error={Boolean(errorCodigo)}
              idError={`${uid}-codigo-error`}
              deshabilitado={enviando || intentos <= 0}
              alCambiar={(v) => {
                setCodigo(v);
                setErrorCodigo(undefined);
                if (v.replace(/\D/g, '').length === 6) void confirmar(v);
              }}
            />
          </div>
          {errorCodigo ? (
            <div className="cw-f1-m12">
              <ErrorCampo id={`${uid}-codigo-error`} texto={errorCodigo} />
            </div>
          ) : (
            <p className="cl-pie cl-texto-2 cw-f1-m12">
              {minutosCodigo ? `El código sirve por ${minutosCodigo} ${minutosCodigo === 1 ? 'minuto' : 'minutos'}.` : 'El código sirve por unos minutos.'}
            </p>
          )}
          <div className="cw-f1-fila cw-f1-m8 cw-f1-envuelve cw-f1-reenviar">
            <button
              className="cl-btn cl-btn--texto cw-f1-btn-corto"
              type="button"
              disabled={reenviar > 0 && errorCodigo !== ERRORES.vencido}
              onClick={() => void enviarCodigo()}
            >
              {reenviar > 0 && errorCodigo !== ERRORES.vencido
                ? `Reenviar código en ${String(Math.floor(reenviar / 60)).padStart(2, '0')}:${String(reenviar % 60).padStart(2, '0')}`
                : 'Reenviar código'}
            </button>
            {medio === 'celular' && (
              <button
                className="cl-btn cl-btn--texto cw-f1-btn-corto"
                type="button"
                onClick={() => {
                  setMedio('correo');
                  irA('contacto');
                }}
              >
                Prefiero recibirlo por correo
              </button>
            )}
          </div>
          {errorRed && (
            <Aviso tipo="error" className="cw-f1-m16">
              {errorRed}
            </Aviso>
          )}
          {boton('Confirmar', () => void confirmar(), codigo.replace(/\D/g, '').length !== 6 || intentos <= 0, 'secundario')}
          {enCompra && <div className="cw-f1-m48">{atenuado}</div>}
        </>
      )}

      {paso === 'datos' && (
        <form
          id={idFormDatos}
          className="cw-f1-col"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void enviarDatos();
          }}
        >
          <div className="cw-f1-contacto cw-f1-m24 cw-solo-escritorio">
            <Icono nombre="check-circulo" />
            <span className="cl-dato">{medio === 'celular' ? `+57 ${contactoVisible}` : contactoVisible}</span>
            <button className="cl-btn cl-btn--texto" type="button" onClick={() => irA('contacto')}>
              {medio === 'celular' ? 'Cambiar número' : 'Cambiar correo'}
            </button>
          </div>
          <h2 className="cl-h3 cw-f1-sub cw-f1-sub-datos" id={`${uid}-titulo-datos`} tabIndex={-1}>
            Completa tus datos
          </h2>
          <p className="cl-cuerpo cl-texto-2 cw-f1-m8">El boleto queda a tu nombre. Usa los datos de tu documento: los pedimos si ganas.</p>
          <div className="cw-f1-dos cw-f1-m24">
            <div className={`cl-campo${erroresDatos.nombre ? ' is-error' : ''}`}>
              <label className="cl-campo__etiqueta" htmlFor={`${uid}-nombre`}>
                Nombres
              </label>
              <div className="cl-entrada">
                <input
                  id={`${uid}-nombre`}
                  type="text"
                  autoComplete="given-name"
                  value={datos.nombre}
                  disabled={enviando}
                  aria-invalid={erroresDatos.nombre ? true : undefined}
                  aria-describedby={erroresDatos.nombre ? `${uid}-nombre-error` : undefined}
                  onChange={(e) => cambiarDatos({ ...datos, nombre: e.target.value })}
                />
              </div>
              <ErrorCampo id={`${uid}-nombre-error`} texto={erroresDatos.nombre} />
            </div>
            <div className={`cl-campo${erroresDatos.apellido ? ' is-error' : ''}`}>
              <label className="cl-campo__etiqueta" htmlFor={`${uid}-apellido`}>
                Apellidos
              </label>
              <div className="cl-entrada">
                <input
                  id={`${uid}-apellido`}
                  type="text"
                  autoComplete="family-name"
                  value={datos.apellido}
                  disabled={enviando}
                  aria-invalid={erroresDatos.apellido ? true : undefined}
                  aria-describedby={erroresDatos.apellido ? `${uid}-apellido-error` : undefined}
                  onChange={(e) => cambiarDatos({ ...datos, apellido: e.target.value })}
                />
              </div>
              <ErrorCampo id={`${uid}-apellido-error`} texto={erroresDatos.apellido} />
            </div>
          </div>
          <div className="cw-f1-dos cw-f1-m24" style={{ alignItems: 'start' }}>
            <div className="cl-campo">
              <label className="cl-campo__etiqueta" htmlFor={`${uid}-tipo`}>
                Tipo de documento
              </label>
              <div className="cl-entrada cw-f1-campo-select">
                <select id={`${uid}-tipo`} value={datos.tipo} disabled={enviando} onChange={(e) => cambiarDatos({ ...datos, tipo: e.target.value as TipoDocumento })}>
                  {TIPOS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.texto}
                    </option>
                  ))}
                </select>
                <Icono nombre="abajo" />
              </div>
            </div>
            <div className={`cl-campo${erroresDatos.documento ? ' is-error' : ''}`}>
              <label className="cl-campo__etiqueta" htmlFor={`${uid}-documento`}>
                Número de documento
              </label>
              <div className="cl-entrada cl-entrada--mono">
                <input
                  id={`${uid}-documento`}
                  type="text"
                  inputMode={datos.tipo === 'CC' || datos.tipo === 'CE' ? 'numeric' : 'text'}
                  value={datos.documento}
                  disabled={enviando}
                  aria-invalid={erroresDatos.documento ? true : undefined}
                  aria-describedby={`${uid}-documento-nota`}
                  onChange={(e) => cambiarDatos({ ...datos, documento: e.target.value })}
                />
              </div>
              {erroresDatos.documento ? (
                <ErrorCampo id={`${uid}-documento-nota`} texto={erroresDatos.documento} />
              ) : (
                <p className="cl-campo__ayuda" id={`${uid}-documento-nota`}>
                  Sin puntos ni espacios.
                </p>
              )}
            </div>
          </div>
          <div className="cw-f1-m16 cw-f1-col cw-f1-casillas">
            {casilla('mayor', 'Declaro que soy mayor de 18 años.')}
            {casilla(
              'terminos',
              <>
                Acepto los{' '}
                <a className="cl-enlace" href="/perfil/cuenta#terminos" target="_blank" rel="noreferrer">
                  Términos y condiciones
                </a>
                .
              </>,
            )}
            {casilla(
              'datos',
              <>
                Autorizo el tratamiento de mis datos personales según la{' '}
                <a className="cl-enlace" href="/perfil/cuenta#datos" target="_blank" rel="noreferrer">
                  Política de tratamiento de datos
                </a>
                .
              </>,
            )}
          </div>
          {errorRed && (
            <Aviso tipo="error" className="cw-f1-m16">
              {errorRed}
            </Aviso>
          )}
          <div className={enCompra ? 'cw-f1-solo-movil cw-f1-final-movil' : 'cw-f1-final-movil'}>
            <button className="cl-btn cl-btn--bloque cw-f1-m24" type="submit" disabled={!datosCompletos(datos) || enviando}>
              {enviando ? 'Enviando…' : textoFinal}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
