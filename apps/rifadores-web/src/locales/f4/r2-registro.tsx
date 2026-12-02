'use client';

/**
 * R2 · Registro y R2.1 · Código de verificación (diseno/rweb/src/R2-*.html).
 * Escribe con `registrar`, `verificarCodigo` y `reenviarCodigo`. En el repositorio de ejemplo
 * cualquier código de 6 dígitos sirve salvo 000000.
 */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { textoArchivosPermitidos, validarCedula, validarCelular, validarCodigo, validarCorreo, validarNit, type Rifador, type TipoPersona } from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEntrada } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { BarraAlta, BotonBarra, InvitaApp, MarcaAlta, PasosBarra, YaTienesCuenta, memoriaAlta, minutosSegundos, useArchivoLocal, useCuentaRegresiva, type ArchivoLocal } from './comun';

/** Correo de ejemplo de rifa/f4.md §R2 (el repositorio no trae el del representante). */
export const CORREO_EJEMPLO = 'andres.gomez@ejemplo.com';
/** Certificado de ejemplo de rifa/f4.md §R2 zona 6. */
const CERTIFICADO_EJEMPLO = { nombre: 'certificado-camara.pdf', nota: 'Expedido 27/02/2025' };

type Campo =
  | 'correo'
  | 'celular'
  | 'tipo'
  | 'razon'
  | 'nit'
  | 'representante'
  | 'cedulaRep'
  | 'nombre'
  | 'cedula'
  | 'certificado'
  | 'mayor'
  | 'terminos'
  | 'datos';

const NOMBRE_CAMPO: Record<Campo, string> = {
  correo: 'Correo electrónico',
  celular: 'Número de celular',
  tipo: '¿A nombre de quién vas a rifar?',
  razon: 'Razón social',
  nit: 'NIT',
  representante: 'Nombre del representante legal',
  cedulaRep: 'Cédula del representante legal',
  nombre: 'Nombre completo',
  cedula: 'Número de cédula',
  certificado: 'Certificado de existencia y representación legal',
  mayor: 'Soy mayor de edad',
  terminos: 'Términos y condiciones para rifadores',
  datos: 'Política de tratamiento de datos',
};

interface Certificado {
  nombre: string;
  nota: string;
  bytes?: number;
  /** Se sube con `POST /archivos` en cuanto haya sesión (al verificar el código). */
  archivo?: File;
}

interface Formulario {
  medio: 'correo' | 'celular';
  correo: string;
  celular: string;
  tipo: TipoPersona | null;
  razon: string;
  nit: string;
  representante: string;
  cedulaRep: string;
  nombre: string;
  cedula: string;
  certificado: Certificado | null;
  mayor: boolean;
  terminos: boolean;
  datos: boolean;
}

type Errores = Partial<Record<Campo, string>>;

const MB = 1024 * 1024;

function peso(bytes: number): string {
  return bytes >= MB ? `${(bytes / MB).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Errores en el orden de la pantalla, con los textos de rifa/f4.md §R2. */
export function validarRegistro(f: Formulario): Errores {
  const e: Errores = {};
  if (f.medio === 'correo') {
    if (validarCorreo(f.correo)) e.correo = 'Revisa el correo. Debe verse así: nombre@empresa.com';
  } else if (validarCelular(f.celular)) e.celular = 'El celular tiene 10 dígitos. Revisa el número.';
  if (!f.tipo) e.tipo = 'Elige si rifas como persona natural o jurídica.';
  if (f.tipo === 'juridica') {
    if (!f.razon.trim()) e.razon = 'Escribe la razón social.';
    if (!f.nit.trim()) e.nit = 'Escribe el NIT.';
    else if (validarNit(f.nit)) e.nit = 'Revisa el NIT: son 9 dígitos y el dígito de verificación, así: 900.000.000-0.';
    if (!f.representante.trim()) e.representante = 'Escribe el nombre del representante legal.';
    if (!f.cedulaRep.trim()) e.cedulaRep = 'Escribe la cédula del representante legal.';
    else {
      const m = validarCedula(f.cedulaRep);
      if (m) e.cedulaRep = m;
    }
    if (!f.certificado) e.certificado = 'Sube el certificado de Cámara de Comercio.';
    else if (!/\.pdf$/i.test(f.certificado.nombre) || (f.certificado.bytes ?? 0) > 10 * MB) e.certificado = 'Sube un PDF de máximo 10 MB.';
  }
  if (f.tipo === 'natural') {
    if (!f.nombre.trim()) e.nombre = 'Escribe tu nombre completo.';
    if (!f.cedula.trim()) e.cedula = 'Escribe tu número de cédula.';
    else {
      const m = validarCedula(f.cedula);
      if (m) e.cedula = m;
    }
  }
  if (!f.mayor) e.mayor = 'Confirma que eres mayor de edad para seguir.';
  if (!f.terminos) e.terminos = 'Acepta los términos para seguir.';
  if (!f.datos) e.datos = 'Autoriza el tratamiento de datos para seguir.';
  return e;
}

function vacio(): Formulario {
  return {
    medio: 'correo',
    correo: '',
    celular: '',
    tipo: null,
    razon: '',
    nit: '',
    representante: '',
    cedulaRep: '',
    nombre: '',
    cedula: '',
    certificado: null,
    mayor: false,
    terminos: false,
    datos: false,
  };
}

/** Persona jurídica llena (mesa R2-1440) con los datos del rifador de ejemplo. */
function lleno(r: Rifador): Formulario {
  return {
    ...vacio(),
    correo: CORREO_EJEMPLO,
    tipo: r.tipoPersona,
    razon: r.tipoPersona === 'juridica' ? r.nombre : '',
    nit: r.nit ?? '',
    representante: r.representante?.nombre ?? '',
    cedulaRep: r.representante?.cedula ?? '',
    nombre: r.tipoPersona === 'natural' ? r.nombre : '',
    certificado: { ...CERTIFICADO_EJEMPLO },
    mayor: true,
    terminos: true,
    datos: true,
  };
}

function ErrorCampo({ id, texto }: { id: string; texto?: string }) {
  if (!texto) return null;
  return (
    <span className="cl-campo__error" id={id}>
      <Icono nombre="error-circulo" tamano={16} />
      {texto}
    </span>
  );
}

function CampoTexto({
  id,
  etiqueta,
  valor,
  alCambiar,
  error,
  ayuda,
  mono,
  tipo = 'text',
  modo,
  marcador,
  prefijo,
  autocompletar,
  deshabilitado,
}: {
  id: string;
  etiqueta: string;
  valor: string;
  alCambiar: (v: string) => void;
  error?: string;
  ayuda?: ReactNode;
  mono?: boolean;
  tipo?: string;
  modo?: 'numeric' | 'email' | 'tel';
  marcador?: string;
  prefijo?: string;
  autocompletar?: string;
  deshabilitado?: boolean;
}) {
  const desc = [error ? `${id}-error` : '', ayuda && !error ? `${id}-ayuda` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`cl-campo${error ? ' is-error' : ''}`}>
      <label className="cl-campo__etiqueta" htmlFor={id}>
        {etiqueta}
      </label>
      <span className={`cl-entrada${mono ? ' cl-entrada--mono' : ''}`}>
        {prefijo ? <span className="cl-entrada__prefijo">{prefijo}</span> : null}
        <input
          id={id}
          type={tipo}
          value={valor}
          inputMode={modo}
          placeholder={marcador}
          autoComplete={autocompletar}
          disabled={deshabilitado}
          onChange={(e) => alCambiar(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={desc}
        />
      </span>
      {error ? (
        <ErrorCampo id={`${id}-error`} texto={error} />
      ) : ayuda ? (
        <span className="cl-campo__ayuda" id={`${id}-ayuda`}>
          {ayuda}
        </span>
      ) : null}
    </div>
  );
}

function FormularioRegistro({ inicial, conErrores }: { inicial: Formulario; conErrores: boolean }) {
  const repo = useRepositorio();
  const router = useRouter();
  // Edad mínima de `GET /parametros` (ley: 18), no escrita a mano.
  const reglas = useDatos((r) => r.obtenerReglas(), []);
  const edadMinima = reglas.estado === 'listo' ? reglas.datos.edadMinima : undefined;
  const [f, setF] = useState<Formulario>(inicial);
  const [errores, setErrores] = useState<Errores>(() => (conErrores ? validarRegistro(inicial) : {}));
  const [resumen, setResumen] = useState(conErrores);
  const [enviando, setEnviando] = useState(false);
  const [errorRed, setErrorRed] = useState(false);
  const refResumen = useRef<HTMLDivElement>(null);
  const archivo = useArchivoLocal('r2-certificado', (a: ArchivoLocal) => cambiar('certificado', { nombre: a.nombre, nota: peso(a.bytes), bytes: a.bytes, ...(a.archivo ? { archivo: a.archivo } : {}) }));

  function cambiar<K extends keyof Formulario>(campo: K, valor: Formulario[K]) {
    setF((v) => ({ ...v, [campo]: valor }));
    const clave = campo === 'medio' ? null : (campo as Campo);
    if (clave) setErrores((e) => (e[clave] ? { ...e, [clave]: undefined } : e));
  }

  const lista = (Object.keys(errores) as Campo[]).filter((c) => errores[c]);
  const deshabilitado = enviando;

  async function continuar(e?: FormEvent) {
    e?.preventDefault();
    const nuevos = validarRegistro(f);
    setErrores(nuevos);
    setErrorRed(false);
    if (Object.keys(nuevos).length > 0) {
      setResumen(true);
      requestAnimationFrame(() => refResumen.current?.focus());
      return;
    }
    setResumen(false);
    setEnviando(true);
    try {
      const contacto = f.medio === 'correo' ? f.correo.trim() : f.celular.replace(/\D/g, '');
      const juridicaEnvio = f.tipo === 'juridica';
      const res = await repo.registrar({
        tipoPersona: f.tipo ?? 'natural',
        contacto,
        medio: f.medio,
        persona: {
          ...(juridicaEnvio
            ? { razonSocial: f.razon.trim(), nit: f.nit.trim(), representante: f.representante.trim(), cedulaRepresentante: f.cedulaRep, ...(f.certificado ? { certificado: f.certificado.nombre, ...(f.certificado.archivo ? { certificadoArchivo: f.certificado.archivo } : {}) } : {}) }
            : { nombre: f.nombre.trim(), cedula: f.cedula }),
          mayorDeEdad: f.mayor,
          aceptaTerminos: f.terminos,
          autorizaDatos: f.datos,
        },
      });
      memoriaAlta.guardar('contacto', res.codigoEnviadoA);
      memoriaAlta.guardar('medio', f.medio);
      memoriaAlta.guardar('reenvio', String(res.segundosParaReenviar));
      router.push('/registro?paso=codigo');
    } catch {
      setErrorRed(true);
      setEnviando(false);
    }
  }

  const juridica = f.tipo === 'juridica';
  const textoBoton = enviando ? 'Enviando código…' : 'Continuar';

  const opcion = (valor: TipoPersona, titulo: string, texto: string) => (
    <label className={`w4-opcion r4-opcion${f.tipo === valor ? ' is-elegida' : ''}`}>
      <input
        className="cl-oculto"
        type="radio"
        name="tipo-persona"
        value={valor}
        checked={f.tipo === valor}
        disabled={deshabilitado}
        onChange={() => cambiar('tipo', valor)}
        aria-describedby={errores.tipo ? 'r2-tipo-error' : undefined}
      />
      <span className="w4-opcion__radio" aria-hidden="true" />
      <span>
        <span className="w4-opcion__titulo">{titulo}</span>
        <span className="w4-opcion__texto" style={{ display: 'block' }}>
          {texto}
        </span>
      </span>
    </label>
  );

  const casilla = (campo: 'mayor' | 'terminos' | 'datos', id: string, texto: ReactNode) => (
    <label className={`cl-casilla${errores[campo] ? ' is-error' : ''}`}>
      <input
        id={id}
        type="checkbox"
        checked={f[campo]}
        disabled={deshabilitado}
        onChange={(e) => cambiar(campo, e.target.checked)}
        aria-invalid={errores[campo] ? true : undefined}
        aria-describedby={errores[campo] ? `${id}-error` : undefined}
      />
      <span className="cl-casilla__texto">
        {texto}
        {errores[campo] ? (
          <span className="cl-campo__error" id={`${id}-error`} style={{ marginTop: 4 }}>
            <Icono nombre="error-circulo" tamano={16} />
            {errores[campo]}
          </span>
        ) : null}
      </span>
    </label>
  );

  const idDe: Record<Campo, string> = {
    correo: 'r2-correo',
    celular: 'r2-celular',
    tipo: 'r2-tipo',
    razon: 'r2-razon',
    nit: 'r2-nit',
    representante: 'r2-representante',
    cedulaRep: 'r2-cedula-rep',
    nombre: 'r2-nombre',
    cedula: 'r2-cedula',
    certificado: 'r2-certificado',
    mayor: 'r2-mayor',
    terminos: 'r2-terminos',
    datos: 'r2-datos',
  };

  return (
    <form className="w4-cuerpo r4-registro" onSubmit={continuar} noValidate>
      <PasosBarra paso={1} nombre="Tu cuenta" />
      {resumen && lista.length > 0 ? (
        <div className="cl-aviso w4-aviso-error w4-resumen-error r4-resumen" role="alert" tabIndex={-1} ref={refResumen}>
          <Icono nombre="error-circulo" />
          <div>
            <p className="cl-cuerpo-fuerte">
              Revisa <span className="w4-n">{lista.length}</span> {lista.length === 1 ? 'dato' : 'datos'} para seguir.
            </p>
            <p className="w4-resumen-error__enlaces">
              {lista.map((c) => (
                <a key={c} className="w4-enlace" href={`#${idDe[c]}`}>
                  {NOMBRE_CAMPO[c]}
                </a>
              ))}
            </p>
          </div>
        </div>
      ) : null}

      <div className={`w4-encabezado${resumen && lista.length > 0 ? ' r4-mt32' : ' r4-mt0'}`}>
        <h2 className="cl-h2">Crea tu cuenta de rifador</h2>
        <p className="cl-cuerpo cl-texto-2">Te enviamos un código para confirmar que eres tú. No necesitas contraseña.</p>
      </div>

      <div className="w4-grupo r4-mt40">
        <p className="w4-grupo__titulo" id="r2-medio">
          ¿Cómo quieres entrar?
        </p>
        <div className="cl-segmentado w4-seg r4-seg" role="radiogroup" aria-labelledby="r2-medio">
          {(['correo', 'celular'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={f.medio === m}
              disabled={deshabilitado}
              onClick={() => cambiar('medio', m)}
            >
              {m === 'correo' ? 'Correo' : 'Celular'}
            </button>
          ))}
        </div>
        <div style={{ marginTop: 8 }}>
          {f.medio === 'correo' ? (
            <CampoTexto
              id="r2-correo"
              etiqueta="Correo electrónico"
              tipo="email"
              modo="email"
              valor={f.correo}
              marcador="nombre@empresa.com"
              autocompletar="email"
              alCambiar={(v) => cambiar('correo', v)}
              error={errores.correo}
              ayuda="Aquí te llega el código y los avisos de tus rifas."
              deshabilitado={deshabilitado}
            />
          ) : (
            <CampoTexto
              id="r2-celular"
              etiqueta="Número de celular"
              tipo="tel"
              modo="tel"
              mono
              prefijo="+57"
              valor={f.celular}
              marcador="300 000 0000"
              autocompletar="tel-national"
              alCambiar={(v) => cambiar('celular', v)}
              error={errores.celular}
              ayuda="Te enviamos el código por SMS."
              deshabilitado={deshabilitado}
            />
          )}
        </div>
      </div>

      <div className="w4-grupo r4-mt40" id="r2-tipo" tabIndex={-1}>
        <p className="w4-grupo__titulo" id="r2-tipo-titulo">
          ¿A nombre de quién vas a rifar?
        </p>
        <div className="w4-opciones r4-opciones" role="radiogroup" aria-labelledby="r2-tipo-titulo">
          {opcion('natural', 'Persona natural', 'Las rifas van a tu nombre, con tu cédula.')}
          {opcion('juridica', 'Persona jurídica', 'Las rifas van a nombre de tu empresa, con NIT y representante legal.')}
        </div>
        <ErrorCampo id="r2-tipo-error" texto={errores.tipo} />
      </div>

      {juridica ? (
        <>
          <div className="w4-dos r4-dos" style={{ marginTop: 24 }}>
            <CampoTexto id="r2-razon" etiqueta="Razón social" valor={f.razon} alCambiar={(v) => cambiar('razon', v)} error={errores.razon} ayuda="Tal como aparece en la Cámara de Comercio." deshabilitado={deshabilitado} autocompletar="organization" />
            <CampoTexto id="r2-nit" etiqueta="NIT" mono modo="numeric" valor={f.nit} alCambiar={(v) => cambiar('nit', v)} error={errores.nit} ayuda="Con el dígito de verificación." deshabilitado={deshabilitado} />
            <CampoTexto id="r2-representante" etiqueta="Nombre del representante legal" valor={f.representante} alCambiar={(v) => cambiar('representante', v)} error={errores.representante} deshabilitado={deshabilitado} autocompletar="name" />
            <CampoTexto id="r2-cedula-rep" etiqueta="Cédula del representante legal" mono modo="numeric" valor={f.cedulaRep} alCambiar={(v) => cambiar('cedulaRep', v)} error={errores.cedulaRep} deshabilitado={deshabilitado} />
          </div>

          <div className={`cl-campo r4-mt16${errores.certificado ? ' is-error' : ''}`}>
            <span className="cl-campo__etiqueta" id="r2-certificado-etiqueta">
              Certificado de existencia y representación legal
            </span>
            <span className="cl-campo__ayuda" id="r2-certificado-ayuda">
              De la Cámara de Comercio, expedido hace menos de <span className="w4-n">30</span> días. {textoArchivosPermitidos('certificado_camara')}
            </span>
            <input
              id="r2-certificado"
              className="cl-oculto"
              type="file"
              accept="application/pdf,.pdf,image/jpeg,image/png"
              onChange={archivo.alCambiar}
              aria-labelledby="r2-certificado-etiqueta"
              aria-describedby={errores.certificado ? 'r2-certificado-error' : 'r2-certificado-ayuda'}
              tabIndex={-1}
            />
            {f.certificado ? (
              <div className={`cl-archivo${errores.certificado ? ' w4-archivo-error' : ''}`} style={{ marginTop: 4 }} {...archivo.soltar}>
                <span className="cl-icono-caja">
                  <Icono nombre="documento" />
                </span>
                <div style={{ minWidth: 0 }}>
                  <p className="cl-archivo__nombre">{f.certificado.nombre}</p>
                  <p className="cl-dato cl-texto-2" style={{ fontSize: 12, lineHeight: '17px' }}>
                    {f.certificado.nota}
                  </p>
                </div>
                <button className="w4-archivo-cambiar r4-boton-enlace" type="button" onClick={archivo.abrir} disabled={deshabilitado} aria-label="Cambiar el certificado">
                  Cambiar
                </button>
              </div>
            ) : (
              <div className={`cl-carga r4-carga-fila${archivo.encima ? ' is-encima' : ''}`} style={{ marginTop: 4 }} {...archivo.soltar}>
                <Icono nombre="subir" tamano={32} className="r4-negro" />
                <strong className="r4-solo-escritorio-texto">Arrastra el archivo aquí</strong>
                <button className="cl-btn cl-btn--secundario" type="button" onClick={archivo.abrir} disabled={deshabilitado}>
                  <span className="r4-escritorio">Elegir archivo</span>
                  <span className="r4-movil">Subir archivo</span>
                </button>
              </div>
            )}
            <ErrorCampo id="r2-certificado-error" texto={errores.certificado} />
          </div>

          <div className="cl-aviso r4-mt16">
            <Icono nombre="info" />
            <p>
              En el paso <span className="w4-n">2</span>, el representante legal se verifica con su cédula y una selfie. Si no eres tú, ten a esa persona cerca.
            </p>
          </div>
        </>
      ) : null}

      {f.tipo === 'natural' ? (
        <div className="w4-dos r4-dos" style={{ marginTop: 24 }}>
          <CampoTexto id="r2-nombre" etiqueta="Nombre completo" valor={f.nombre} alCambiar={(v) => cambiar('nombre', v)} error={errores.nombre} ayuda="Como aparece en tu cédula." deshabilitado={deshabilitado} autocompletar="name" />
          <CampoTexto id="r2-cedula" etiqueta="Número de cédula" mono modo="numeric" valor={f.cedula} alCambiar={(v) => cambiar('cedula', v)} error={errores.cedula} deshabilitado={deshabilitado} />
        </div>
      ) : null}

      <div className="w4-casillas r4-mt32">
        {casilla(
          'mayor',
          'r2-mayor',
          <>
            {edadMinima !== undefined ? (
              <>
                Soy mayor de <span className="w4-n">{edadMinima}</span> años
              </>
            ) : (
              'Soy mayor de edad'
            )}
            {juridica ? ' y puedo actuar en nombre de esta empresa.' : '.'}
          </>,
        )}
        {casilla(
          'terminos',
          'r2-terminos',
          <>
            Acepto los{' '}
            <a className="w4-enlace" href="#terminos">
              Términos y condiciones para rifadores
            </a>
            .
          </>,
        )}
        {casilla(
          'datos',
          'r2-datos',
          <>
            Autorizo el tratamiento de mis datos personales según la{' '}
            <a className="w4-enlace" href="#politica-datos">
              Política de tratamiento de datos
            </a>
            .
          </>,
        )}
      </div>

      {errorRed ? (
        <div className="cl-aviso r4-mt16" role="alert">
          <Icono nombre="alerta" />
          <p>No pudimos enviar el código. Revisa tu conexión e inténtalo de nuevo.</p>
        </div>
      ) : null}

      <InvitaApp estilo={{ marginTop: 24 }} />

      <div className="w4-accion r4-escritorio" style={{ marginTop: 32 }}>
        <button className="cl-btn" type="submit" disabled={enviando} aria-busy={enviando || undefined}>
          {textoBoton}
        </button>
        <YaTienesCuenta />
      </div>
      <div className="w4-franja r4-movil r4-franja-fija">
        <button className="cl-btn" type="submit" disabled={enviando} aria-busy={enviando || undefined}>
          {textoBoton}
        </button>
        <YaTienesCuenta />
      </div>
    </form>
  );
}

function CabeceraMovilAlta({ titulo, alVolver }: { titulo: string; alVolver: () => void }) {
  return (
    <header className="w-cabecera-movil r4-movil r4-cabecera-alta">
      <BotonBarra icono="atras" etiqueta="Volver" alPulsar={alVolver} />
      <p className="w4-barra__titulo">{titulo}</p>
    </header>
  );
}

const MARCA_PASO1 = <MarcaAlta paso={1} estados={['actual', 'pendiente', 'pendiente']} />;

function PasoFormulario() {
  const router = useRouter();
  const repo = useRepositorio();
  const variante = useVariante();
  const rifador = useDatos((r) => r.obtenerRifador(), []);

  let contenido: ReactNode;
  if (rifador.estado === 'cargando') contenido = <div className="w4-cuerpo"><Cargando /></div>;
  else if (rifador.estado === 'error') contenido = <div className="w4-cuerpo"><ErrorCarga reintentar={rifador.recargar} /></div>;
  else {
    let inicial = repo.origen === 'ejemplo' ? lleno(rifador.datos) : vacio();
    if (variante === 'errores') {
      // Mesa R2-1440-errores: correo sin dominio, NIT sin dígito de verificación y términos sin aceptar.
      inicial = { ...lleno(rifador.datos), correo: 'andres.gomez@ejemplo', nit: (rifador.datos.nit ?? '').replace(/-\d$/, ''), terminos: false };
    }
    contenido = <FormularioRegistro inicial={inicial} conErrores={variante === 'errores'} />;
  }

  return (
    <MarcoEntrada marca={MARCA_PASO1} claseTrabajo="w4-trabajo r4-trabajo">
      <BarraAlta titulo="Crear cuenta" izquierda={<BotonBarra icono="atras" etiqueta="Volver" alPulsar={() => router.push('/bienvenida')} />} />
      <CabeceraMovilAlta titulo="Crear cuenta" alVolver={() => router.push('/bienvenida')} />
      {contenido}
    </MarcoEntrada>
  );
}

// ---------------------------------------------------------------- R2.1 · Código

const DIGITOS = 6;

function PasoCodigo() {
  const router = useRouter();
  const repo = useRepositorio();
  const variante = useVariante();
  const incorrecto = variante === 'codigo-incorrecto';
  const ejemplo = repo.origen === 'ejemplo';

  const [contacto] = useState(() => memoriaAlta.leer('contacto') ?? CORREO_EJEMPLO);
  const [medio] = useState(() => (memoriaAlta.leer('medio') === 'celular' ? 'celular' : 'correo'));
  const [codigo, setCodigo] = useState<string>(() => (incorrecto ? '481072' : ejemplo ? '481027' : ''));
  const [error, setError] = useState<string | null>(() => (incorrecto ? 'incorrecto' : null));
  const [intentos, setIntentos] = useState(incorrecto ? 2 : 3);
  const [validando, setValidando] = useState(false);
  const [exito, setExito] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [segundos, reiniciar] = useCuentaRegresiva(incorrecto ? 32 : Number(memoriaAlta.leer('reenvio') ?? 45) || 45);
  const [bloqueo, reiniciarBloqueo] = useCuentaRegresiva(0);
  const casillas = useRef<(HTMLInputElement | null)[]>([]);

  const bloqueado = intentos <= 0 && bloqueo > 0;

  useEffect(() => {
    if (!aviso) return undefined;
    const t = setTimeout(() => setAviso(null), 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  async function verificar(valor: string) {
    const formato = validarCodigo(valor);
    if (formato) {
      setError(formato);
      return;
    }
    setValidando(true);
    setError(null);
    try {
      const { valido } = await repo.verificarCodigo(valor);
      if (valido) {
        setExito(true);
        setTimeout(() => router.replace('/identidad'), 400);
        return;
      }
      const quedan = intentos - 1;
      setIntentos(quedan);
      if (quedan <= 0) reiniciarBloqueo(600);
      setError('incorrecto');
      setValidando(false);
      requestAnimationFrame(() => casillas.current[0]?.focus());
    } catch {
      setError('No pudimos verificar el código. Revisa tu conexión e inténtalo de nuevo.');
      setValidando(false);
    }
  }

  function escribir(i: number, texto: string) {
    const solo = texto.replace(/\D/g, '');
    // Tras un error, al escribir las casillas se vacían y se empieza de nuevo.
    const base = error === 'incorrecto' ? '' : codigo;
    if (error) setError(null);
    let nuevo: string;
    if (solo.length > 1) nuevo = solo.slice(0, DIGITOS);
    else {
      const arr = base.padEnd(DIGITOS, ' ').split('');
      arr[error === 'incorrecto' ? 0 : i] = solo || ' ';
      nuevo = arr.join('').trimEnd();
    }
    setCodigo(nuevo);
    const siguiente = Math.min(nuevo.replace(/ /g, '').length, DIGITOS - 1);
    casillas.current[solo ? siguiente : i]?.focus();
    if (/^\d{6}$/.test(nuevo)) void verificar(nuevo);
  }

  function tecla(i: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !(codigo[i] ?? '').trim() && i > 0) {
      casillas.current[i - 1]?.focus();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      void verificar(codigo.replace(/ /g, ''));
    }
  }

  async function reenviar() {
    try {
      const r = await repo.reenviarCodigo();
      reiniciar(r.segundosParaReenviar);
      setAviso('Te enviamos un código nuevo.');
      setCodigo('');
      setError(null);
      if (intentos <= 0) setIntentos(3);
      casillas.current[0]?.focus();
    } catch {
      setAviso('No pudimos enviar el código. Revisa tu conexión e inténtalo de nuevo.');
    }
  }

  const conError = error === 'incorrecto';
  const textoError = conError ? (
    intentos > 0 ? (
      <>
        El código no coincide. Te quedan <span className="w4-n">{intentos}</span> {intentos === 1 ? 'intento' : 'intentos'}.
      </>
    ) : (
      <>
        Superaste los intentos. Pide un código nuevo en <span className="w4-n">{minutosSegundos(bloqueo)}</span>.
      </>
    )
  ) : (
    error
  );
  const textoBoton = validando ? 'Verificando…' : 'Continuar';
  const volver = () => router.push('/registro');

  return (
    <MarcoEntrada marca={MARCA_PASO1} claseTrabajo="w4-trabajo r4-trabajo">
      <BarraAlta titulo="Crear cuenta" izquierda={<BotonBarra icono="atras" etiqueta="Volver" alPulsar={volver} />} />
      <CabeceraMovilAlta titulo="Crear cuenta" alVolver={volver} />
      <div className="w4-cuerpo w4-cuerpo--centro r4-codigo-cuerpo">
        <PasosBarra paso={1} nombre="Tu cuenta" />
        <div className="w4-bloque480 r4-bloque-codigo">
          <h2 className="cl-h2">Escribe el código</h2>
          <p className="cl-cuerpo cl-texto-2" style={{ marginTop: 8 }}>
            {medio === 'celular' ? 'Lo enviamos por SMS al ' : 'Lo enviamos a '}
            <span className="w4-n w4-n--parte">{medio === 'celular' ? `+57 ${contacto.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3')}` : contacto}</span>.
          </p>
          <a className="w4-enlace" href="/registro" style={{ marginTop: 8, alignSelf: 'flex-start' }}>
            {medio === 'celular' ? 'Cambiar celular' : 'Cambiar correo'}
          </a>

          <div className="cl-campo" style={{ marginTop: 24 }}>
            <span className="cl-campo__etiqueta cl-oculto" id="r2-codigo-etiqueta">
              Código de verificación
            </span>
            <div className={`cl-codigo w4-codigo r4-codigo${conError ? ' is-error' : ''}${exito ? ' r4-codigo--exito' : ''}`} role="group" aria-labelledby="r2-codigo-etiqueta">
              {Array.from({ length: DIGITOS }, (_, i) => (
                <input
                  key={i}
                  ref={(el) => {
                    casillas.current[i] = el;
                  }}
                  value={(codigo[i] ?? '').trim()}
                  inputMode="numeric"
                  autoComplete={i === 0 ? 'one-time-code' : 'off'}
                  maxLength={i === 0 ? DIGITOS : 1}
                  aria-label={`Dígito ${i + 1}`}
                  aria-invalid={conError ? true : undefined}
                  aria-describedby={error ? 'r2-codigo-error' : undefined}
                  disabled={validando || bloqueado || exito}
                  onChange={(e) => escribir(i, e.target.value)}
                  onKeyDown={(e) => tecla(i, e)}
                  onFocus={(e) => e.target.select()}
                />
              ))}
            </div>
          </div>
          {textoError ? (
            <p className="w4-error" id="r2-codigo-error" role="alert" style={{ marginTop: 12 }}>
              <Icono nombre="error-circulo" />
              <span>{textoError}</span>
            </p>
          ) : null}
          {exito ? (
            <p className="r4-exito-codigo" role="status">
              <Icono nombre="check" tamano={16} />
              <span className="cl-oculto">Código correcto</span>
            </p>
          ) : null}

          {segundos > 0 ? (
            <p className="cl-cuenta cl-texto-2" style={{ marginTop: 16 }}>
              Puedes pedir otro código en {minutosSegundos(segundos)}
            </p>
          ) : (
            <button className="w4-enlace r4-boton-enlace" type="button" style={{ marginTop: 16, alignSelf: 'flex-start' }} onClick={() => void reenviar()}>
              Reenviar código
            </button>
          )}
          <p className="w4-pie cl-texto-2" style={{ marginTop: 4 }}>
            El código vence en <span className="w4-n">10</span> minutos.
          </p>
          <p className="cl-oculto" aria-live="polite">
            {aviso ?? ''}
          </p>
          {aviso ? (
            <div className="cl-aviso" style={{ marginTop: 16 }}>
              <Icono nombre="info" />
              <p>{aviso}</p>
            </div>
          ) : null}

          <button className="cl-btn cl-btn--bloque r4-escritorio" type="button" style={{ marginTop: 32 }} disabled={validando || bloqueado} onClick={() => void verificar(codigo.replace(/ /g, ''))}>
            {textoBoton}
          </button>
          <InvitaApp estilo={{ marginTop: 'auto' }} />
        </div>
        <div className="w4-franja w4-franja--sola r4-movil r4-franja-fija">
          <button className="cl-btn" type="button" disabled={validando || bloqueado} onClick={() => void verificar(codigo.replace(/ /g, ''))}>
            {textoBoton}
          </button>
        </div>
      </div>
    </MarcoEntrada>
  );
}

const nada = () => () => undefined;

/** true solo en el navegador (el código lee el contacto guardado en sessionStorage). */
export function useMontado(): boolean {
  return useSyncExternalStore(nada, () => true, () => false);
}

export function Registro({ paso }: { paso: string | null }) {
  const montado = useMontado();
  if (paso !== 'codigo') return <PasoFormulario />;
  return montado ? <PasoCodigo /> : null;
}
