'use client';

/**
 * C5 · Ingreso: contacto, código y datos, un paso a la vez (tableros Ingreso, Codigo, CodigoError, Datos,
 * IngresoSolo, IngresoError y CodigoSolo). Lo usa C5 (dentro de la compra) y /ingresar (sin los pasos de compra).
 */
import { useEffect, useId, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react';
import {
  ErrorDatos,
  formatoCelular,
  limpiarCelular,
  validarCelular,
  validarCorreo,
  type Comprador,
  type TipoDocumento,
} from '@clover/datos-compradores';
import { BarraPasos, Campo, Casilla, Entrada, Icono, Segmentado } from '@clover/ui-web';
import { EnlaceDocumento } from '@/datos/documentos';
import { useIngresoCelular } from '@/datos/ingreso-celular';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { AvisoLinea, Boton, Enlace, TituloGrande } from '@/locales/cuenta-celular/piezas';
import { Aviso, useMedia } from './comun';

export type PasoIngreso = 'contacto' | 'codigo' | 'datos';

const TIPOS: { id: TipoDocumento; texto: string }[] = [
  { id: 'CC', texto: 'Cédula de ciudadanía' },
  { id: 'CE', texto: 'Cédula de extranjería' },
  { id: 'PPT', texto: 'Permiso por Protección Temporal' },
  { id: 'PA', texto: 'Pasaporte' },
];

/** «Hoy ya te enviamos muchos códigos» o «espera un momento» no son la conexión: se dice lo que respondió el servidor. */
const motivo = (e: unknown): string =>
  e instanceof ErrorDatos && (e.codigo === 'demasiadas_consultas' || e.codigo === 'codigo_no_enviado') && e.message ? e.message : ERRORES.conexion;

const ERRORES = {
  celular: 'Escribe un celular de 10 cifras que empiece por 3.',
  celularCorto: 'Escribe las 10 cifras de tu celular.',
  correo: 'Escribe un correo válido, por ejemplo nombre@correo.com.',
  codigo: (quedan: number) => `Ese no es. ${quedan === 1 ? 'Te queda 1 intento' : `Te quedan ${quedan} intentos`}.`,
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
    <div className="cl-codigo" role="group" aria-label="Código de 6 cifras" aria-describedby={error ? idError : undefined}>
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
 * Formulario de ingreso. `alTerminar` recibe si la cuenta ya existía. Fuera de la compra pide además declarar
 * la mayoría de edad antes de enviar el código.
 */
export function FormularioIngreso({
  pasoInicial = 'contacto',
  paso: pasoControlado,
  alTerminar,
  alCambiarPaso,
  textoFinal,
  enCompra,
  alCuentaNueva,
  medioInicial,
  retomada,
  arriba,
}: {
  pasoInicial?: PasoIngreso;
  /** Paso controlado desde fuera (el atrás del encabezado de celular). */
  paso?: PasoIngreso;
  alTerminar: (existia: boolean) => void;
  alCambiarPaso?: (p: PasoIngreso) => void;
  textoFinal: string;
  enCompra?: boolean;
  /**
   * Cuenta nueva (el código se confirmó y no hay cuenta con datos): en la compra, nombre y documento salen
   * de «Completa tu registro» y no se piden aquí. Sin esto, sigue el paso de datos.
   */
  alCuentaNueva?: (contacto: string) => void;
  /** El que ya escogió en la pantalla anterior. */
  medioInicial?: 'celular' | 'correo';
  /** Ya confirmó su código otra vez y le faltaron los datos: no se le pide de nuevo. */
  retomada?: Pick<Comprador, 'correo' | 'celular'>;
  /** En celular, encima de los pasos: el tiempo que le queda a la reserva. */
  arriba?: ReactNode;
}) {
  const movil = useMedia('(max-width: 767px)');
  const repo = useRepositorio();
  const { marcarIngreso, refrescar } = useSesion();
  const uid = useId();
  const [pasoInterno, setPaso] = useState<PasoIngreso>(retomada ? 'datos' : pasoInicial);
  const paso = pasoControlado ?? pasoInterno;
  const conCelular = useIngresoCelular();
  const [elegido, setMedio] = useState<'celular' | 'correo' | null>(retomada ? (retomada.correo ? 'correo' : 'celular') : (medioInicial ?? null));
  const [celular, setCelular] = useState(retomada ? retomada.celular : pasoInicial === 'contacto' ? '' : '300 000 0000');
  const [correo, setCorreo] = useState(retomada?.correo ?? '');
  const medio = !conCelular ? 'correo' : (elegido ?? (correo ? 'correo' : 'celular'));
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
      setErrorContacto(medio !== 'celular' ? ERRORES.correo : contacto.length < 10 ? ERRORES.celularCorto : ERRORES.celular);
      document.getElementById(`${uid}-contacto`)?.focus();
      return;
    }
    setErrorContacto(undefined);
    // En celular, como en la app, la mayoría de edad se declara al crear la cuenta.
    if (!enCompra && !movil && !datos.mayor) {
      setErroresDatos({ mayor: ERRORES.mayor });
      document.getElementById(`${uid}-mayor`)?.focus();
      return;
    }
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
      else setErrorRed(motivo(e));
    } finally {
      setEnviando(false);
    }
  };

  const confirmar = async (valor = codigo) => {
    if (valor.replace(/\D/g, '').length !== 6 || intentos <= 0) return;
    setEnviando(true);
    setErrorCodigo(undefined);
    setErrorRed(null);
    // Si ya entró, el botón sigue quieto hasta que abra la página siguiente: el código no sirve dos veces.
    let sale = false;
    try {
      const { existe } = await repo.verificarCodigo(contacto, valor);
      if (existe) {
        await marcarIngreso();
        sale = true;
        alTerminar(true);
      } else if (alCuentaNueva) {
        sale = true;
        alCuentaNueva(contacto);
      } else {
        // Si sale ahora, la web sabe que quedó a medias y no lo toma por una cuenta.
        void refrescar();
        irA('datos');
      }
    } catch (e) {
      if (e instanceof ErrorDatos && e.codigo === 'codigo_invalido') {
        const quedan = intentos - 1;
        setIntentos(quedan);
        setErrorCodigo(quedan <= 0 ? ERRORES.intentos : movil ? ERRORES.codigo(quedan).replace('Ese no es.', 'El código no es correcto.') : ERRORES.codigo(quedan));
      } else if (e instanceof ErrorDatos && e.codigo === 'reserva_vencida') {
        setErrorCodigo(ERRORES.vencido);
      } else setErrorRed(motivo(e));
    } finally {
      if (!sale) setEnviando(false);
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
      else setErrorRed(motivo(e));
    } finally {
      setEnviando(false);
    }
  };

  const numeroPaso = paso === 'contacto' ? 1 : paso === 'codigo' ? 2 : 3;
  const titulo = (p: PasoIngreso, texto: string, apoyo: string) => movil ? (
    <div id={`${uid}-titulo-${p}`} tabIndex={-1} className="ca-ingreso__titulo">
      <TituloGrande nivel={2} detalle={apoyo}>
        {texto}
      </TituloGrande>
    </div>
  ) : (
    <>
      <h1 id={`${uid}-titulo-${p}`} tabIndex={-1}>
        {texto}
      </h1>
      <p className="cw-com__apoyo">{apoyo}</p>
    </>
  );
  const avisoRed = errorRed && (movil ? <AvisoLinea tono="alerta" icono="alerta">{errorRed}</AvisoLinea> : <Aviso tipo="error">{errorRed}</Aviso>);
  const casilla = (clave: 'mayor' | 'terminos' | 'datos', texto: ReactNode) => (
    <Casilla
      id={`${uid}-${clave}`}
      marcada={datos[clave]}
      deshabilitado={enviando}
      alCambiar={(v) => {
        setDatos({ ...datos, [clave]: v });
        if (v && erroresDatos[clave]) setErroresDatos(Object.fromEntries(Object.entries(erroresDatos).filter(([k]) => k !== clave)));
      }}
      {...(erroresDatos[clave] ? { error: erroresDatos[clave] } : {})}
    >
      {texto}
    </Casilla>
  );
  const campo = (clave: 'nombre' | 'apellido' | 'documento', etiqueta: string, resto: { autoComplete?: string; mono?: boolean; inputMode?: 'numeric' | 'text'; ayuda?: string; placeholder?: string } = {}) => {
    const { ayuda, ...entrada } = resto;
    const error = erroresDatos[clave];
    return (
      <Campo etiqueta={etiqueta} idControl={`${uid}-${clave}`} deshabilitado={enviando} {...(error ? { error } : ayuda ? { ayuda } : {})}>
        <Entrada valor={datos[clave]} alCambiar={(v) => setDatos({ ...datos, [clave]: v })} {...entrada} />
      </Campo>
    );
  };
  const cambiarContacto = medio === 'celular' ? 'Cambiar número' : 'Cambiar correo';
  const reloj = `${String(Math.floor(reenviar / 60)).padStart(2, '0')}:${String(reenviar % 60).padStart(2, '0')}`;
  const puedeReenviar = reenviar <= 0 || errorCodigo === ERRORES.vencido;
  const porCorreo = () => {
    setMedio('correo');
    irA('contacto');
  };
  /** El botón del paso: en su sitio o, en celular, en la bandeja de abajo. */
  const acciones = (texto: string, apagado: boolean, mas?: ReactNode) => (
    <div className={movil ? 'cc-dock cl-vidrio cl-vidrio--claro' : 'cw-com__acciones'}>
      <button className="cl-btn" type="submit" disabled={enviando || apagado}>
        {enviando ? 'Enviando…' : texto}
      </button>
      {mas}
    </div>
  );

  return (
    <div className={movil ? 'ca-ingreso' : `cw-ingreso${enCompra ? '' : ' cw-ingreso--solo'}`}>
      {movil && (
        <div className="ca-pasos">
          {arriba}
          <BarraPasos actual={numeroPaso} total={3} />
        </div>
      )}

      {paso === 'contacto' && (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void enviarCodigo();
          }}
        >
          {enCompra || movil
            ? titulo('contacto', '¿A dónde te enviamos el código?', 'Sirve para ingresar o crear tu cuenta. No necesitas contraseña.')
            : titulo('contacto', 'Ingresa o crea tu cuenta', 'Te enviamos un código. No necesitas contraseña.')}
          {conCelular && movil ? (
            <Segmentado
              etiqueta="Cómo quieres recibir el código"
              opciones={[
                { clave: 'celular', etiqueta: 'Celular' },
                { clave: 'correo', etiqueta: 'Correo' },
              ]}
              activa={medio}
              alCambiar={(m) => {
                setMedio(m);
                setErrorContacto(undefined);
              }}
            />
          ) : conCelular ? (
            <div className="cw-ingreso__medio" role="tablist" aria-label="Cómo te enviamos el código">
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
          ) : null}
          <Campo
            className="cw-ingreso__campo"
            idControl={`${uid}-contacto`}
            etiqueta={medio === 'celular' ? 'Número de celular' : 'Correo electrónico'}
            deshabilitado={enviando}
            {...(errorContacto ? { error: errorContacto } : {
                  ayuda: movil
                    ? medio === 'celular'
                      ? 'Te enviamos un SMS con un código de 6 cifras.'
                      : 'Te enviamos un correo con un código de 6 cifras.'
                    : medio === 'celular'
                      ? 'Te llega un SMS con seis cifras.'
                      : 'Te llega un correo con seis cifras.',
                })}
          >
            <Entrada
              key={medio}
              tipo={medio === 'celular' ? 'telefono' : 'correo'}
              autoComplete={medio === 'celular' ? 'tel-national' : 'email'}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder={medio === 'celular' ? '300 000 0000' : 'laura@ejemplo.com'}
              valor={medio === 'celular' ? celular : correo}
              alCambiar={medio === 'celular' ? setCelular : setCorreo}
              {...(medio === 'celular' ? { prefijo: '+57', ...(movil ? { mono: true } : {}) } : {})}
            />
          </Campo>
          {avisoRed}
          {acciones('Enviar código', false, !enCompra && !movil && casilla('mayor', 'Tengo 18 años o más.'))}
        </form>
      )}

      {paso === 'codigo' && (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void confirmar();
          }}
        >
          {titulo(
            'codigo',
            'Escribe el código',
            `Lo enviamos ${medio === 'celular' ? 'por SMS al' : movil ? 'al correo' : 'por correo a'} ${contactoVisible}. Sirve por ${minutosCodigo ? `${minutosCodigo} ${minutosCodigo === 1 ? 'minuto' : 'minutos'}` : 'unos minutos'}.`,
          )}
          {movil && (
            <p className="cl-campo__etiqueta" aria-hidden="true">
              Código de 6 cifras
            </p>
          )}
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
          {errorCodigo && (
            <p className="cw-ingreso__error" id={`${uid}-codigo-error`} role="alert">
              <Icono nombre="alerta" tamano={20} />
              {errorCodigo}
            </p>
          )}
          {!puedeReenviar && <p className="cw-ingreso__espera">Reenviar en {reloj}</p>}
          {movil ? (
            <>
              {puedeReenviar && (
                <Boton variante="secundario" deshabilitado={enviando} alTocar={() => void enviarCodigo()}>
                  Reenviar código
                </Boton>
              )}
              <Enlace alTocar={() => irA('contacto')}>{cambiarContacto}</Enlace>
              {medio === 'celular' && <Enlace alTocar={porCorreo}>Prefiero recibirlo por correo</Enlace>}
            </>
          ) : (
            <div className="cw-ingreso__enlaces">
              <button className="cl-enlace" type="button" onClick={() => irA('contacto')}>
                {cambiarContacto}
              </button>
              {medio === 'celular' && (
                <button className="cl-enlace" type="button" onClick={porCorreo}>
                  {enCompra ? 'Prefiero recibirlo por correo' : 'Usar mi correo'}
                </button>
              )}
            </div>
          )}
          {avisoRed}
          {acciones(
            'Confirmar',
            codigo.replace(/\D/g, '').length !== 6 || intentos <= 0,
            puedeReenviar && !movil && (
              <button className="cl-btn cl-btn--secundario" type="button" disabled={enviando} onClick={() => void enviarCodigo()}>
                Reenviar código
              </button>
            ),
          )}
        </form>
      )}

      {paso === 'datos' && (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void enviarDatos();
          }}
        >
          {enCompra
            ? titulo('datos', '¿A nombre de quién?', 'El boleto queda a tu nombre. Usa los datos de tu documento: los pedimos si ganas.')
            : titulo('datos', 'Crea tu cuenta', 'Usa los datos de tu documento: los pedimos si ganas.')}
          {!movil && (
            <p className="cw-ingreso__contacto">
              <Icono nombre="check-circulo" tamano={20} />
              {medio === 'celular' ? `+57 ${contactoVisible}` : contactoVisible}
              <button className="cl-btn cl-btn--texto cl-btn--compacto" type="button" onClick={() => irA('contacto')}>
                {cambiarContacto}
              </button>
            </p>
          )}
          <div className="cw-ingreso__datos">
            {campo('nombre', 'Nombres', { autoComplete: 'given-name', ...(movil ? { placeholder: 'Laura' } : {}) })}
            {campo('apellido', 'Apellidos', { autoComplete: 'family-name', ...(movil ? { placeholder: 'Restrepo' } : {}) })}
            <Campo etiqueta="Tipo de documento" idControl={`${uid}-tipo`} deshabilitado={enviando}>
              <span className="cl-entrada cw-selector">
                <select id={`${uid}-tipo`} value={datos.tipo} disabled={enviando} onChange={(e) => setDatos({ ...datos, tipo: e.target.value as TipoDocumento })}>
                  {TIPOS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.texto}
                    </option>
                  ))}
                </select>
                <Icono nombre="abajo" tamano={20} />
              </span>
            </Campo>
            {campo('documento', 'Número de documento', {
              mono: true,
              ...(movil ? { placeholder: '1000004821' } : {}),
              inputMode: datos.tipo === 'CC' || datos.tipo === 'CE' ? 'numeric' : 'text',
              ayuda: 'Sin puntos ni espacios.',
            })}
          </div>
          <div className="cw-ingreso__casillas">
            {casilla('mayor', 'Declaro que soy mayor de 18 años.')}
            {casilla(
              'terminos',
              <>
                Acepto los{' '}
                {/* Quien se registra todavía no tiene cuenta: las dos salen sin pedirla, y el formulario sigue abierto. */}
                <a className="cl-enlace" href="/perfil/cuenta/terminos" target="_blank" rel="noreferrer">
                  Términos y condiciones
                </a>
                .
              </>,
            )}
            {casilla(
              'datos',
              <>
                Autorizo el tratamiento de mis datos según la{' '}
                <EnlaceDocumento className="cl-enlace" ejemplo="/ejemplo/tratamiento-de-datos.pdf" api="/legales/politica-datos.pdf">
                  Política de datos
                </EnlaceDocumento>
                .
              </>,
            )}
          </div>
          {avisoRed}
          {acciones(movil && !enCompra ? 'Crear mi cuenta' : textoFinal, !movil && !datosCompletos(datos))}
        </form>
      )}
    </div>
  );
}
