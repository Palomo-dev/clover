'use client';

/**
 * R2 · Registro, en tres partes (contacto, datos, aceptar), y R2.1 · Código. `?paso=ingresar` pide solo el contacto
 * a quien ya tiene cuenta. Escribe con `registrar`, `verificarCodigo` y `reenviarCodigo`. En el repositorio de
 * ejemplo cualquier código de 6 dígitos sirve salvo 000000.
 */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { ErrorRepositorio, textoArchivosPermitidos, validarArchivo, validarCedula, validarCelular, validarCodigo, validarCorreo, validarNit, type DatosRegistro, type Rifador, type TipoPersona } from '@clover/datos-rifadores';
import { Boton, Campo as CampoForma, Casilla, CodigoVerificacion, ElementoLista, Entrada, Icono, Lista, Segmentado } from '@clover/ui-web';
import { useIngresoCelular } from '@/datos/ingreso-celular';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { EstadoErrorCarga, useCelular } from '@/locales/kit';
import { DialogoDatosPersonales, DialogoTerminos, EnlaceSalida, MarcoPasos, PASOS_ALTA } from '@/locales/marcos';
import { useReglas } from '@/locales/reglas';
import { useVariante } from '@/locales/variante';
import { cedulaEscrita, celularEscrito, celularTapado, digitoNitBien, errorEnCelular, nitEscrito } from './alta-celular';
import { mensajeServidor } from './codigo';
import { memoriaAlta, minutosSegundos, pesoArchivo, useArchivoLocal, useCuentaRegresiva, type ArchivoLocal } from './comun';
import { AccionesAlta, AvisoFlotante, AvisoRed, CargandoAlta, EnlaceAlta, ErrorAlta, HojaOrigen, NOTA_AUTORIZACION, NotaAlta, SIN_OPERADOR, TarjetaArchivo, TenAMano, TituloAlta } from './piezas-alta';

/** Correo de ejemplo de rifa/f4.md §R2 (el repositorio no trae el del representante). */
export const CORREO_EJEMPLO = 'andres.gomez@ejemplo.com';
/** Certificado de ejemplo de rifa/f4.md §R2 zona 6. */
const CERTIFICADO_EJEMPLO = { nombre: 'certificado-camara.pdf', nota: 'PDF · expedido el 05/11/2026' };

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
  correo: 'Correo',
  celular: 'Celular',
  tipo: '¿A nombre de quién vas a rifar?',
  razon: 'Razón social',
  nit: 'NIT',
  representante: 'Representante legal',
  cedulaRep: 'Cédula del representante',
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
    else {
      const malo = f.certificado.bytes === undefined ? null : validarArchivo('certificado_camara', { nombre: f.certificado.nombre, tamano: f.certificado.bytes });
      if (malo) e.certificado = malo.mensaje;
    }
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
    medio: 'celular',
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
    medio: 'correo',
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

/** El primero que se corrige: el de más arriba en la pantalla. */
const ORDEN_EN_CELULAR: readonly Campo[] = ['correo', 'celular', 'tipo', 'certificado', 'razon', 'nit', 'representante', 'cedulaRep', 'nombre', 'cedula', 'mayor', 'terminos', 'datos'];

type Parte = 1 | 2 | 3;

/** Qué se pregunta en cada parte. */
const PARTE_DE: Record<Campo, Parte> = { correo: 1, celular: 1, tipo: 1, razon: 2, nit: 2, representante: 2, cedulaRep: 2, nombre: 2, cedula: 2, certificado: 2, mayor: 3, terminos: 3, datos: 3 };

function erroresDe(f: Formulario, parte: Parte): Errores {
  const todos = validarRegistro(f);
  return Object.fromEntries((Object.keys(todos) as Campo[]).filter((c) => PARTE_DE[c] === parte).map((c) => [c, todos[c]]));
}

const ID: Record<Campo, string> = {
  correo: 'r2-correo',
  celular: 'r2-celular',
  tipo: 'r2-tipo',
  razon: 'r2-razon',
  nit: 'r2-nit',
  representante: 'r2-representante',
  cedulaRep: 'r2-cedula-rep',
  nombre: 'r2-nombre',
  cedula: 'r2-cedula',
  certificado: 'r2-archivo',
  mayor: 'r2-mayor',
  terminos: 'r2-terminos',
  datos: 'r2-datos',
};

/** Correo o celular, sin borrar el que no se está usando. Lo comparten el registro e «Ingresar». */
function Contacto({ f, conCelular, cambiar, error, ayudas, deshabilitado }: { conCelular: boolean; f: Pick<Formulario, 'medio' | 'correo' | 'celular'>; cambiar: (campo: 'medio' | 'correo' | 'celular', valor: string) => void; error?: string | undefined; ayudas?: boolean; deshabilitado?: boolean }) {
  return (
    <>
      {conCelular ? (
        <Segmentado
          etiqueta="Cómo te enviamos el código"
          opciones={[
            { clave: 'celular', etiqueta: 'Celular' },
            { clave: 'correo', etiqueta: 'Correo' },
          ]}
          activa={f.medio}
          alCambiar={(m) => (deshabilitado ? undefined : cambiar('medio', m))}
        />
      ) : null}
      {f.medio === 'correo' ? (
        <CampoForma key="correo" etiqueta="Correo" idControl={ID.correo} {...(error ? { error } : ayudas ? { ayuda: 'Ahí te avisamos de tus ventas y revisiones.' } : {})}>
          <Entrada tipo="correo" valor={f.correo} alCambiar={(v) => cambiar('correo', v)} placeholder="nombre@empresa.com" autoComplete="email" deshabilitado={!!deshabilitado} />
        </CampoForma>
      ) : (
        <CampoForma key="celular" etiqueta="Celular" idControl={ID.celular} {...(error ? { error } : { ayuda: 'Te llega por SMS.' })}>
          <Entrada tipo="telefono" mono prefijo="+57" valor={f.celular} alCambiar={(v) => cambiar('celular', v)} placeholder="300 000 0000" autoComplete="tel-national" deshabilitado={!!deshabilitado} />
        </CampoForma>
      )}
    </>
  );
}

const TIPOS: readonly { valor: TipoPersona; icono: NombreIcono; titulo: string; detalle: string }[] = [
  { valor: 'juridica', icono: 'empresa', titulo: 'Una empresa', detalle: 'Con NIT y certificado de Cámara' },
  { valor: 'natural', icono: 'perfil', titulo: 'A mi nombre', detalle: 'Con tu cédula' },
];

/** Así responde el servidor cuando no puede crear la cuenta: no dice por qué, a propósito. */
const NO_DISPONIBLE = {
  texto: 'Con estos datos no podemos crear una cuenta nueva. Revísalos, ingresa con la cuenta que ya tienes o escríbenos.',
  aviso: 'Si ya tienes cuenta, el código te lleva a ella.',
};

function FormularioRegistro({ inicial, parteInicial, conErrores, sinRed, noDisponible }: { inicial: Formulario; parteInicial: Parte; conErrores: boolean; sinRed: boolean; noDisponible: boolean }) {
  const repo = useRepositorio();
  const router = useRouter();
  // Edad mínima de `GET /parametros` (ley: 18), no escrita a mano.
  const edadMinima = useReglas()?.edadMinima;
  const [parte, setParte] = useState<Parte>(parteInicial);
  const conCelular = useIngresoCelular();
  const celular = useCelular();
  const [hoja, setHoja] = useState(false);
  const [escrito, setF] = useState<Formulario>(inicial);
  const f: Formulario = conCelular ? escrito : { ...escrito, medio: 'correo' };
  const [errores, setErrores] = useState<Errores>(() => (conErrores ? erroresDe(inicial, parteInicial) : {}));
  const [enviando, setEnviando] = useState(false);
  const [errorRed, setErrorRed] = useState(sinRed);
  // Lo que respondió el servidor al revisar los datos y que no es de un solo campo.
  const [motivo, setMotivo] = useState<{ texto: string; aviso?: string } | null>(noDisponible ? NO_DISPONIBLE : null);
  const [legal, setLegal] = useState<'terminos' | 'datos' | null>(null);
  const refResumen = useRef<HTMLDivElement>(null);
  const archivo = useArchivoLocal(ID.certificado, (a: ArchivoLocal) => {
    const nuevo: Certificado = { nombre: a.nombre, nota: pesoArchivo(a.bytes), bytes: a.bytes, ...(a.archivo ? { archivo: a.archivo } : {}) };
    cambiar('certificado', nuevo);
    const malo = validarArchivo('certificado_camara', { nombre: a.nombre, tipo: a.tipo, tamano: a.bytes });
    if (malo) setErrores((e) => ({ ...e, certificado: malo.mensaje }));
  });

  function cambiar<K extends keyof Formulario>(campo: K, valor: Formulario[K]) {
    setF((v) => ({ ...v, [campo]: valor }));
    setErrores((e) => {
      const { [campo as Campo]: _quitado, ...queda } = e;
      return queda;
    });
  }

  const conError = (Object.keys(errores) as Campo[]).filter((c) => errores[c]);
  /** El error de un campo, con las palabras de la app en celular. */
  const dice = (c: Campo): string | undefined => (errores[c] && celular ? errorEnCelular(errores[c]) : errores[c]);
  /** Lleva a lo que hay que corregir: en celular, como en la app, el error se ve en el campo y no en un resumen arriba. */
  const irAlError = (e: Errores) =>
    requestAnimationFrame(() => {
      const primero = ORDEN_EN_CELULAR.find((c) => e[c]);
      if (!celular) refResumen.current?.focus();
      else if (primero) document.getElementById(ID[primero])?.focus();
    });
  const juridica = f.tipo === 'juridica';
  const pedirArchivo = () => (celular ? setHoja(true) : archivo.abrir());

  function ir(a: Parte) {
    setErrores({});
    setErrorRed(false);
    setMotivo(null);
    setParte(a);
    window.scrollTo?.({ top: 0 });
  }

  async function enviar() {
    setEnviando(true);
    try {
      const contacto = f.medio === 'correo' ? f.correo.trim() : f.celular.replace(/\D/g, '');
      const datos: DatosRegistro = {
        tipoPersona: f.tipo ?? 'natural',
        contacto,
        medio: f.medio,
        persona: {
          ...(juridica
            ? {
                razonSocial: f.razon.trim(),
                nit: f.nit.trim(),
                representante: f.representante.trim(),
                cedulaRepresentante: f.cedulaRep,
                ...(f.certificado ? { certificado: f.certificado.nombre, ...(f.certificado.archivo ? { certificadoArchivo: f.certificado.archivo } : {}) } : {}),
              }
            : { nombre: f.nombre.trim(), cedula: f.cedula }),
          mayorDeEdad: f.mayor,
          aceptaTerminos: f.terminos,
          autorizaDatos: f.datos,
        },
      };
      // Primero se revisan los datos: si algo no sirve se corrige aquí, sin gastar un código ni perder lo escrito.
      const revision = await repo.revisarRegistro(datos);
      if (!revision.puedeSeguir) {
        const propios: Errores = {};
        for (const c of revision.campos) {
          const campo: Campo | null = c.campo === 'nit' ? 'nit' : c.campo === 'cedula' ? (juridica ? 'cedulaRep' : 'cedula') : c.campo === 'destino' ? f.medio : null;
          if (campo) propios[campo] = c.mensaje;
        }
        const general = revision.campos.find((c) => c.campo === 'datos');
        if (Object.keys(propios).length) {
          setParte(propios.correo || propios.celular ? 1 : 2);
          setErrores(propios);
          irAlError(propios);
        }
        if (general) setMotivo({ texto: general.mensaje, aviso: revision.aviso });
        setEnviando(false);
        return;
      }
      memoriaAlta.guardar('aviso', revision.aviso);
      recordarCodigo(await repo.registrar(datos), f.medio, 'registro');
      router.push('/registro?paso=codigo');
    } catch (e) {
      const mensaje = mensajeServidor(e);
      if (mensaje) setMotivo({ texto: mensaje });
      else setErrorRed(true);
      setEnviando(false);
    }
  }

  function continuar(e: FormEvent) {
    e.preventDefault();
    const nuevos = erroresDe(f, parte);
    if (celular && f.tipo === 'juridica' && parte === 2 && !nuevos.nit && !digitoNitBien(f.nit)) nuevos.nit = 'El dígito de verificación no coincide.';
    setErrores(nuevos);
    setErrorRed(false);
    setMotivo(null);
    if (Object.keys(nuevos).length > 0) {
      irAlError(nuevos);
      return;
    }
    if (parte < 3) ir((parte + 1) as Parte);
    else void enviar();
  }

  const texto = (campo: 'razon' | 'nit' | 'representante' | 'cedulaRep' | 'nombre' | 'cedula', extra: { ayuda?: string; marcador?: string; cifras?: boolean; completar?: string } = {}) => {
    const error = dice(campo);
    return (
      <CampoForma etiqueta={NOMBRE_CAMPO[campo]} idControl={ID[campo]} {...(error ? { error } : extra.ayuda ? { ayuda: extra.ayuda } : {})}>
        <Entrada tipo={extra.cifras ? 'numero' : 'texto'} mono={!!extra.cifras} valor={f[campo]} alCambiar={(v) => cambiar(campo, celular && extra.cifras ? (campo === 'nit' ? nitEscrito(v) : cedulaEscrita(v)) : v)} {...(extra.marcador ? { placeholder: extra.marcador } : {})} autoComplete={extra.completar ?? 'off'} />
      </CampoForma>
    );
  };

  const casilla = (campo: 'mayor' | 'terminos' | 'datos', contenido: ReactNode) => (
    <Casilla id={ID[campo]} marcada={f[campo]} alCambiar={(v) => cambiar(campo, v)} deshabilitado={enviando} {...(errores[campo] && !celular ? { error: errores[campo] } : {})}>
      {contenido}
    </Casilla>
  );

  return (
    <MarcoPasos
      pasos={PASOS_ALTA}
      actual={1}
      ancho="angosto"
      inicio={{ href: '/bienvenida', etiqueta: 'Clover, ir a la bienvenida' }}
      atras={{ etiqueta: 'Volver', alPresionar: () => (parte > 1 ? ir((parte - 1) as Parte) : router.push('/bienvenida')) }}
      salida={<EnlaceSalida href="/bienvenida">Salir</EnlaceSalida>}
      lateral={<TenAMano />}
      etiquetaLateral="Ten a mano"
      className="rw-alta"
      celular={{ titulo: 'Crear cuenta', paso: { actual: 1, total: 3, nombre: 'Tu cuenta' } }}
      nota={celular ? `${parte} de 3` : undefined}
      capas={
        <>
          <HojaOrigen
            abierto={hoja}
            alCerrar={() => setHoja(false)}
            titulo="Sube el certificado"
            detalle={`De la Cámara de Comercio, expedido hace menos de 30 días. ${textoArchivosPermitidos('certificado_camara')}`}
            alElegir={archivo.abrir}
          />
          <DialogoTerminos abierto={legal === 'terminos'} alCerrar={() => setLegal(null)} />
          <DialogoDatosPersonales abierto={legal === 'datos'} alCerrar={() => setLegal(null)} />
        </>
      }
    >
      <form onSubmit={continuar} noValidate>
        {parte === 1 ? (
          <TituloAlta apoyo="Te enviamos un código para confirmar que eres tú.">
            Crea tu cuenta <br className="rw-solo-celular" />
            de rifador
          </TituloAlta>
        ) : parte === 2 ? (
          juridica ? (
            <TituloAlta>
              Los datos de <br className="rw-solo-celular" />
              tu empresa
            </TituloAlta>
          ) : (
            <TituloAlta apoyo="Como aparecen en tu cédula.">Tus datos</TituloAlta>
          )
        ) : (
          <TituloAlta>Revisa y acepta</TituloAlta>
        )}

        <div className="rw-al-pila">
          {conError.length > 0 && !celular ? (
            <div className="rw-al-resumen" role="alert" tabIndex={-1} ref={refResumen}>
              <p>
                Revisa {conError.length} {conError.length === 1 ? 'dato' : 'datos'} para seguir.
              </p>
              <p>
                {conError.map((c) => (
                  <a key={c} className="rw-al-enlace" href={`#${ID[c]}`}>
                    {NOMBRE_CAMPO[c]}
                  </a>
                ))}
              </p>
            </div>
          ) : null}

          {parte === 1 ? (
            <>
              <Contacto conCelular={conCelular} f={f} cambiar={(campo, v) => cambiar(campo, (celular && campo === 'celular' ? celularEscrito(v) : v) as never)} error={errores[f.medio]} ayudas />
              <fieldset className="rw-al-tipo" id={ID.tipo} tabIndex={-1} aria-describedby={errores.tipo ? 'r2-tipo-error' : undefined}>
                <legend>{NOMBRE_CAMPO.tipo}</legend>
                <div className="rw-al-tarjeta">
                  {TIPOS.map((t) => (
                    <label key={t.valor}>
                      <span className="rw-al-caja">
                        <Icono nombre={t.icono} tamano={20} />
                      </span>
                      <span className="rw-al-tipo__texto">
                        {t.titulo}
                        <small>{t.detalle}</small>
                      </span>
                      <input className="rw-radio" type="radio" name="tipo-persona" value={t.valor} checked={f.tipo === t.valor} onChange={() => cambiar('tipo', t.valor)} />
                    </label>
                  ))}
                </div>
                {errores.tipo ? (
                  <p className={celular ? 'rw-al-error' : 'cl-campo__error'} id="r2-tipo-error">
                    <Icono nombre="alerta" tamano={celular ? 20 : 16} />
                    {dice('tipo')}
                  </p>
                ) : null}
              </fieldset>
              {celular ? <EnlaceAlta href="/registro?paso=ingresar">¿Ya tienes cuenta? Ingresar</EnlaceAlta> : null}
            </>
          ) : null}

          {parte === 2 && juridica ? (
            <>
              <div className={`rw-al-suelta${archivo.encima ? ' is-encima' : ''}`} {...archivo.soltar}>
                <input id={ID.certificado} className="cl-solo-lector" type="file" accept="application/pdf,.pdf" onChange={archivo.alCambiar} aria-label={NOMBRE_CAMPO.certificado} tabIndex={-1} />
                {errores.certificado ? (
                  <TarjetaArchivo
                    estado="alerta"
                    titulo={f.certificado ? (celular ? 'Certificado de existencia' : f.certificado.nombre) : 'Falta el certificado'}
                    detalle={f.certificado ? errores.certificado : textoArchivosPermitidos('certificado_camara')}
                    accion={
                      <EnlaceAlta alPresionar={pedirArchivo} etiqueta={celular && f.certificado ? 'Cambiar el certificado' : 'Subir el certificado'}>
                        {celular && f.certificado ? 'Cambiar' : 'Subir'}
                      </EnlaceAlta>
                    }
                  />
                ) : f.certificado ? (
                  <TarjetaArchivo
                    estado="lista"
                    titulo="Certificado de existencia"
                    detalle={f.certificado.bytes === undefined ? f.certificado.nota : celular ? `PDF · ${f.certificado.nota}` : `${f.certificado.nombre} · ${f.certificado.nota}`}
                    accion={
                      <EnlaceAlta alPresionar={pedirArchivo} etiqueta="Cambiar el certificado">
                        Cambiar
                      </EnlaceAlta>
                    }
                  />
                ) : celular ? (
                  <TarjetaArchivo
                    icono="mas"
                    titulo="Certificado de existencia"
                    detalle={`De la Cámara de Comercio. ${textoArchivosPermitidos('certificado_camara')}`}
                    alPresionar={pedirArchivo}
                  />
                ) : (
                  <TarjetaArchivo
                    icono="subir"
                    titulo="Sube el certificado de existencia"
                    detalle={`De la Cámara de Comercio, de menos de 30 días. ${textoArchivosPermitidos('certificado_camara')}`}
                    accion={
                      <EnlaceAlta alPresionar={archivo.abrir} etiqueta="Subir el certificado">
                        Subir
                      </EnlaceAlta>
                    }
                  />
                )}
              </div>
              {texto('razon', { completar: 'organization' })}
              {texto('nit', { ayuda: 'Con el dígito de verificación.', cifras: true, ...(celular ? { marcador: '900.000.000-0' } : {}) })}
              {texto('representante', { marcador: 'Nombre completo', completar: 'name' })}
              {texto('cedulaRep', { cifras: true })}
              <NotaAlta>En el paso {celular ? 2 : 3}, el representante legal se verifica con su cédula y una selfie. Si no eres tú, ten a esa persona cerca.</NotaAlta>
            </>
          ) : null}

          {parte === 2 && !juridica ? (
            <>
              {texto('nombre', { completar: 'name' })}
              {texto('cedula', { ayuda: `La verificamos en el paso ${celular ? 2 : 3}.`, cifras: true })}
            </>
          ) : null}

          {parte === 3 ? (
            <>
              {celular && errorRed ? <AvisoRed>No pudimos enviar el código. Tus datos siguen aquí.</AvisoRed> : null}
              {celular && motivo ? <ErrorAlta>{motivo.texto}</ErrorAlta> : null}
              <Lista className="rw-al-tarjeta" sinLineaFinal>
                <ElementoLista
                  icono={celular ? 'mensajes' : f.medio === 'correo' ? 'correo' : 'celular'}
                  titulo={f.medio === 'correo' ? 'Correo' : 'Celular'}
                  detalle={f.medio === 'correo' ? celular ? f.correo.trim().replace('@', '@\u200b') : f.correo.replace('@', '\u200b@') : `+57 ${celularPartido(f.celular)}`}
                  final={
                    <EnlaceAlta alPresionar={() => ir(1)} etiqueta={f.medio === 'correo' ? 'Cambiar el correo' : 'Cambiar el celular'}>
                      Cambiar
                    </EnlaceAlta>
                  }
                />
                <ElementoLista
                  icono={juridica ? 'empresa' : 'perfil'}
                  titulo={juridica ? f.razon : f.nombre}
                  detalle={juridica ? `NIT ${f.nit}` : `C.C. ${f.cedula}`}
                  final={
                    <EnlaceAlta alPresionar={() => ir(2)} etiqueta="Cambiar los datos">
                      Cambiar
                    </EnlaceAlta>
                  }
                />
              </Lista>
              <div className="rw-al-casillas">
                {casilla('mayor', `${edadMinima === undefined ? 'Soy mayor de edad' : `Tengo más de ${edadMinima} años`}${juridica ? (celular ? ' y poder para actuar por la empresa.' : ' y puedo actuar por la empresa.') : '.'}`)}
                {casilla('terminos', 'Acepto los Términos y condiciones para rifadores.')}
                <EnlaceAlta alPresionar={() => setLegal('terminos')}>Leer los términos</EnlaceAlta>
                {casilla('datos', 'Acepto la Política de tratamiento de datos.')}
                <EnlaceAlta alPresionar={() => setLegal('datos')}>Leer la política</EnlaceAlta>
              </div>
              {motivo && !celular ? (
                <div className="rw-al-resumen" role="alert">
                  <p>{motivo.texto}</p>
                  {motivo.aviso ? <p>{motivo.aviso}</p> : null}
                  <p>
                    <EnlaceAlta href="/registro?paso=ingresar">Ingresar</EnlaceAlta>
                  </p>
                </div>
              ) : null}
              {celular ? (
                conError[0] ? (
                  <ErrorAlta>{dice(conError[0])}</ErrorAlta>
                ) : (
                  <NotaAlta>{NOTA_AUTORIZACION}</NotaAlta>
                )
              ) : errorRed ? (
                <AvisoRed>No pudimos enviar el código. Tus datos siguen aquí.</AvisoRed>
              ) : (
                <NotaAlta>{SIN_OPERADOR}</NotaAlta>
              )}
            </>
          ) : null}
        </div>

        <AccionesAlta>
          <Boton variante="compra" type="submit" deshabilitado={enviando} aria-busy={enviando || undefined}>
            {enviando ? 'Enviando código…' : errorRed ? 'Reintentar' : 'Continuar'}
          </Boton>
          {parte > 1 ? (
            <Boton className="rw-al-volver" variante="secundario" onClick={() => ir((parte - 1) as Parte)} deshabilitado={enviando}>
              Volver
            </Boton>
          ) : celular ? null : (
            <p className="rw-al-otra">
              ¿Ya tienes cuenta? <EnlaceAlta href="/registro?paso=ingresar">Ingresar</EnlaceAlta>
            </p>
          )}
        </AccionesAlta>
      </form>
    </MarcoPasos>
  );
}

function celularPartido(n: string): string {
  return n.replace(/\D/g, '').replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3');
}

/** Lo que la pantalla del código necesita saber de la anterior. */
function recordarCodigo(r: { codigoEnviadoA: string; segundosParaReenviar: number }, medio: 'correo' | 'celular', desde: 'registro' | 'ingresar') {
  memoriaAlta.guardar('contacto', r.codigoEnviadoA);
  memoriaAlta.guardar('medio', medio);
  memoriaAlta.guardar('reenvio', String(r.segundosParaReenviar));
  memoriaAlta.guardar('desde', desde);
}

/** Qué se ve en cada `?estado=` del formulario. */
function preparar(variante: string, base: Formulario, r: Rifador): { inicial: Formulario; parte: Parte; conErrores: boolean } {
  const natural = { ...lleno(r), tipo: 'natural' as const, nombre: r.representante?.nombre ?? r.nombre, cedula: r.representante?.cedula ?? '' };
  switch (variante) {
    case 'errores':
      return { inicial: { ...lleno(r), nit: (r.nit ?? '').replace(/-\d$/, ''), representante: '', cedulaRep: '10000', certificado: null }, parte: 2, conErrores: true };
    case 'correo':
      return { inicial: { ...lleno(r), correo: 'andres.gomez@ejemplo' }, parte: 1, conErrores: true };
    case 'celular':
      return { inicial: { ...natural, medio: 'celular', celular: '300 000 0000' }, parte: 1, conErrores: false };
    case 'empresa':
      return { inicial: lleno(r), parte: 2, conErrores: false };
    case 'empresa-vacia':
      return { inicial: { ...vacio(), tipo: 'juridica' }, parte: 2, conErrores: false };
    case 'natural':
      return { inicial: natural, parte: 2, conErrores: false };
    case 'no-disponible':
    case 'aceptar':
    case 'sin-red':
      return { inicial: lleno(r), parte: 3, conErrores: false };
    case 'sin-marcar':
      return { inicial: { ...lleno(r), datos: false }, parte: 3, conErrores: true };
    default:
      return { inicial: base, parte: 1, conErrores: false };
  }
}

function PasoFormulario() {
  // Quien se registra todavía no tiene cuenta: con el servidor no se pide ningún perfil.
  return useRepositorio().origen === 'ejemplo' ? <FormularioDeEjemplo /> : <FormularioRegistro inicial={vacio()} parteInicial={1} conErrores={false} sinRed={false} noDisponible={false} />;
}

function FormularioDeEjemplo() {
  const variante = useVariante();
  const celular = useCelular();
  const rifador = useDatos((r) => r.obtenerRifador(), []);

  if (rifador.estado !== 'listo') {
    return (
      <MarcoPasos pasos={PASOS_ALTA} actual={1} ancho="angosto" inicio={{ href: '/bienvenida', etiqueta: 'Clover, ir a la bienvenida' }} salida={<EnlaceSalida href="/bienvenida">Salir</EnlaceSalida>} className="rw-alta" celular={{ titulo: 'Crear cuenta', paso: { actual: 1, total: 3, nombre: 'Tu cuenta' } }}>
        {rifador.estado === 'cargando' ? <CargandoAlta /> : <EstadoErrorCarga alReintentar={rifador.recargar} />}
      </MarcoPasos>
    );
  }
  const { inicial, parte, conErrores } = preparar(variante, celular ? vacio() : lleno(rifador.datos), rifador.datos);
  return <FormularioRegistro key={celular ? 'celular' : 'escritorio'} inicial={inicial} parteInicial={parte} conErrores={conErrores} sinRed={variante === 'sin-red'} noDisponible={variante === 'no-disponible'} />;
}

// ---------------------------------------------------------------- Ingresar

function PasoIngresar({ vacia }: { vacia: boolean }) {
  const repo = useRepositorio();
  const celular = useCelular();
  const router = useRouter();
  const conCelular = useIngresoCelular();
  const [escrito, setF] = useState<Pick<Formulario, 'medio' | 'correo' | 'celular'>>(() => ({ medio: vacia ? 'celular' : 'correo', correo: vacia ? '' : CORREO_EJEMPLO, celular: '' }));
  const f: typeof escrito = conCelular ? escrito : { ...escrito, medio: 'correo' };
  const [error, setError] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const [errorRed, setErrorRed] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const malo = validarRegistro({ ...vacio(), ...f })[f.medio];
    setError(malo);
    setErrorRed(false);
    if (malo) {
      document.getElementById(ID[f.medio])?.focus();
      return;
    }
    setEnviando(true);
    try {
      const contacto = f.medio === 'correo' ? f.correo.trim() : f.celular.replace(/\D/g, '');
      recordarCodigo(await repo.registrar({ tipoPersona: 'natural', contacto, medio: f.medio }), f.medio, 'ingresar');
      router.push('/registro?paso=codigo');
    } catch (err) {
      // «Hoy ya te enviamos muchos códigos» no es la conexión: se dice lo que respondió el servidor.
      const mensaje = mensajeServidor(err);
      if (mensaje) setError(mensaje);
      else setErrorRed(true);
      setEnviando(false);
    }
  }

  return (
    <MarcoPasos
      pasos={PASOS_ALTA}
      actual={1}
      ancho="angosto"
      inicio={{ href: '/bienvenida', etiqueta: 'Clover, ir a la bienvenida' }}
      atras={{ etiqueta: 'Volver', alPresionar: () => router.push('/bienvenida') }}
      salida={<EnlaceSalida href="/bienvenida">Salir</EnlaceSalida>}
      lateral={<TenAMano />}
      etiquetaLateral="Ten a mano"
      className="rw-alta"
      celular={{ titulo: '' }}
    >
      <form onSubmit={(e) => void enviar(e)} noValidate>
        <TituloAlta apoyo="Te enviamos un código. No necesitas contraseña.">Ingresa a tu cuenta</TituloAlta>
        <div className="rw-al-pila">
          <Contacto conCelular={conCelular}
            f={f}
            error={error}
            deshabilitado={enviando}
            cambiar={(campo, v) => {
              setF((x) => ({ ...x, [campo]: celular && campo === 'celular' ? celularEscrito(v) : v }));
              setError(undefined);
              // Como en la app: al cambiar de medio se puede escribir de una vez.
              if (celular && campo === 'medio') requestAnimationFrame(() => document.getElementById(ID[v === 'correo' ? 'correo' : 'celular'])?.focus());
            }}
          />
          {errorRed ? <AvisoRed>No pudimos enviar el código. {celular ? 'Lo que escribiste sigue aquí.' : 'Revisa tu conexión.'}</AvisoRed> : null}
        </div>
        <AccionesAlta>
          <Boton variante="compra" type="submit" deshabilitado={enviando} aria-busy={enviando || undefined}>
            {enviando ? 'Enviando código…' : errorRed ? 'Reintentar' : 'Enviar código'}
          </Boton>
          {celular ? (
            <EnlaceAlta href="/registro">¿No tienes cuenta? Crear cuenta</EnlaceAlta>
          ) : (
            <p className="rw-al-otra">
              ¿Aún no tienes cuenta? <EnlaceAlta href="/registro">Crear cuenta</EnlaceAlta>
            </p>
          )}
        </AccionesAlta>
      </form>
    </MarcoPasos>
  );
}

// ---------------------------------------------------------------- R2.1 · Código

type FalloCodigo = { tipo: 'no-coincide' | 'agotado' | 'vencido' | 'red' | 'sin-cuenta' | 'otro'; texto?: string };

/** Lo que cada `?estado=` deja armado. */
const CODIGOS: Record<string, { codigo: string; fallo?: FalloCodigo; intentos?: number; bloqueo?: number; segundos?: number }> = {
  'codigo-incorrecto': { codigo: '482931', fallo: { tipo: 'no-coincide' }, intentos: 2, segundos: 0 },
  'codigo-agotado': { codigo: '', fallo: { tipo: 'agotado' }, intentos: 0, bloqueo: 598 },
  'codigo-vencido': { codigo: '482913', fallo: { tipo: 'vencido' }, segundos: 0 },
  'codigo-red': { codigo: '482913', fallo: { tipo: 'red' } },
  'codigo-bien': { codigo: '482913' },
  'codigo-reenviado': { codigo: '', segundos: 59 },
  'codigo-sms': { codigo: '' },
};
const INTENTOS = 3;

function PasoCodigo() {
  const router = useRouter();
  const repo = useRepositorio();
  const celular = useCelular();
  const variante = useVariante();
  const armado = CODIGOS[variante];

  const [contacto] = useState(() => (variante === 'codigo-sms' ? '3000000000' : (memoriaAlta.leer('contacto') ?? CORREO_EJEMPLO)));
  const [medio] = useState(() => (variante === 'codigo-sms' || memoriaAlta.leer('medio') === 'celular' ? 'celular' : 'correo'));
  const [ingresa] = useState(() => memoriaAlta.leer('desde') === 'ingresar');
  const [codigo, setCodigo] = useState(armado?.codigo ?? '');
  const [fallo, setFallo] = useState<FalloCodigo | null>(armado?.fallo ?? null);
  const [intentos, setIntentos] = useState(armado?.intentos ?? INTENTOS);
  const [validando, setValidando] = useState(false);
  const [exito, setExito] = useState(variante === 'codigo-bien');
  const [aviso, setAviso] = useState<{ texto: string; bien: boolean } | null>(variante === 'codigo-reenviado' ? { texto: 'Te enviamos un código nuevo.', bien: true } : null);
  const [segundos, reiniciar] = useCuentaRegresiva(armado?.segundos ?? (Number(memoriaAlta.leer('reenvio') ?? 45) || 45));
  const [bloqueo, reiniciarBloqueo] = useCuentaRegresiva(armado?.bloqueo ?? 0);
  const caja = useRef<HTMLDivElement>(null);

  const agotado = fallo?.tipo === 'agotado';
  const primera = () => requestAnimationFrame(() => caja.current?.querySelector('input')?.focus());

  useEffect(() => {
    if (!aviso) return undefined;
    const t = setTimeout(() => setAviso(null), 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  async function verificar(valor: string) {
    if (validando || exito) return;
    const formato = validarCodigo(valor);
    if (formato) {
      setFallo({ tipo: 'otro', texto: formato });
      return;
    }
    setValidando(true);
    setFallo(null);
    try {
      const { valido } = await repo.verificarCodigo(valor);
      if (valido) {
        setExito(true);
        setTimeout(() => router.replace(ingresa ? '/inicio' : '/identidad'), 400);
        return;
      }
      const quedan = intentos - 1;
      setIntentos(quedan);
      if (quedan <= 0) reiniciarBloqueo(600);
      setFallo({ tipo: quedan > 0 ? 'no-coincide' : 'agotado' });
      if (quedan <= 0) setCodigo('');
      setValidando(false);
      primera();
    } catch (err) {
      if (!(err instanceof ErrorRepositorio) || err.codigo === 'red') setFallo({ tipo: 'red' });
      else if (/venc|expir/i.test(`${err.codigoApi} ${err.message}`)) setFallo({ tipo: 'vencido' });
      // El código sirvió, pero ese contacto no tiene cuenta: la API pide los datos del registro.
      else if (ingresa && /REQUERID/.test(err.codigoApi)) setFallo({ tipo: 'sin-cuenta' });
      else setFallo({ tipo: 'otro', texto: err.message });
      setValidando(false);
    }
  }

  function escribir(valor: string) {
    setCodigo(valor);
    if (fallo && !agotado) setFallo(null);
  }

  async function reenviar() {
    try {
      const r = await repo.reenviarCodigo();
      reiniciar(r.segundosParaReenviar);
      setAviso({ texto: 'Te enviamos un código nuevo.', bien: true });
      setCodigo('');
      setFallo(null);
      setIntentos(INTENTOS);
      primera();
    } catch (e) {
      setAviso({ texto: mensajeServidor(e) ?? 'No pudimos enviar el código. Revisa tu conexión e inténtalo de nuevo.', bien: false });
    }
  }

  const textoFallo =
    fallo === null
      ? null
      : fallo.tipo === 'no-coincide'
        ? `El código no coincide. ${intentos === 1 ? 'Te queda 1 intento' : `Te quedan ${intentos} intentos`}.`
        : fallo.tipo === 'agotado'
          ? bloqueo > 0
            ? `Superaste los intentos. Pide un código nuevo en ${minutosSegundos(bloqueo)}.`
            : 'Superaste los intentos. Pide un código nuevo.'
          : fallo.tipo === 'vencido'
            ? 'Este código venció. Pide uno nuevo.'
            : fallo.tipo === 'red'
              ? 'No pudimos verificar el código. Revisa tu conexión: sigue escrito.'
              : fallo.tipo === 'sin-cuenta'
                ? `Aún no hay una cuenta de rifador con ${medio === 'celular' ? 'este celular' : 'este correo'}.`
                : (fallo.texto ?? 'Revisa el código.');
  const pideOtro = agotado || fallo?.tipo === 'vencido';
  const volver = ingresa ? '/registro?paso=ingresar' : '/registro';

  return (
    <MarcoPasos
      pasos={PASOS_ALTA}
      actual={2}
      ancho="angosto"
      inicio={{ href: '/bienvenida', etiqueta: 'Clover, ir a la bienvenida' }}
      atras={{ etiqueta: 'Volver', alPresionar: () => router.push(volver) }}
      salida={<EnlaceSalida href="/bienvenida">Salir</EnlaceSalida>}
      lateral={<TenAMano />}
      etiquetaLateral="Ten a mano"
      className="rw-alta"
      celular={{ titulo: '' }}
      capas={celular && aviso?.bien ? <AvisoFlotante>{aviso.texto}</AvisoFlotante> : null}
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void verificar(codigo);
        }}
      >
        <TituloAlta apoyo={celular && medio === 'celular' ? `Lo enviamos a ${celularTapado(contacto)}` : medio === 'celular' ? `Lo enviamos por SMS al +57 ${celularPartido(contacto)}` : `Lo enviamos a ${contacto}`}>Escribe el código</TituloAlta>
        <p className="rw-al-junto">
          <EnlaceAlta href={volver}>{medio === 'celular' ? 'Cambiar celular' : 'Cambiar correo'}</EnlaceAlta>
        </p>
        <div ref={caja} className={`rw-al-codigo${exito ? ' is-bien' : ''}`}>
          <CodigoVerificacion
            valor={codigo}
            alCambiar={escribir}
            alCompletar={(v) => void verificar(v)}
            error={fallo?.tipo === 'no-coincide' || agotado || fallo?.tipo === 'vencido'}
            deshabilitado={validando || agotado || exito}
            aria-label="Código de verificación"
          />
        </div>
        <div className="rw-al-debajo">
          {celular && fallo?.tipo === 'red' ? (
            <AvisoRed>{textoFallo}</AvisoRed>
          ) : textoFallo ? (
            <p className="rw-al-error" role="alert">
              <Icono nombre={fallo?.tipo === 'red' ? 'sin-red' : 'alerta'} tamano={20} />
              {textoFallo}
            </p>
          ) : exito ? (
            <p className="rw-al-bien" role="status">
              <Icono nombre="check" tamano={20} />
              Listo, eres tú.
            </p>
          ) : (
            <>
              {celular && !ingresa && !validando && memoriaAlta.leer('aviso') ? <p className="rw-al-pie">{memoriaAlta.leer('aviso')}</p> : null}
              <p className="rw-al-codigo__tiempo">{celular && validando ? 'Verificando…' : `El código vence en 10 minutos.${ingresa || celular ? '' : ` ${memoriaAlta.leer('aviso') ?? ''}`}`}</p>
            </>
          )}
          {exito || pideOtro || (celular && (validando || fallo?.tipo === 'red' || fallo?.tipo === 'sin-cuenta')) ? null : segundos > 0 ? (
            <p className={celular ? 'rw-al-pie' : 'rw-al-codigo__tiempo'}>Puedes pedir otro en {minutosSegundos(segundos)}</p>
          ) : (
            <EnlaceAlta alPresionar={() => void reenviar()}>Reenviar código</EnlaceAlta>
          )}
          <div aria-live="polite">
            {aviso && celular ? (
              aviso.bien ? null : <AvisoRed>{aviso.texto}</AvisoRed>
            ) : aviso ? (
              <p className="rw-al-tinta">
                <Icono nombre={aviso.bien ? 'check' : 'sin-red'} tamano={20} />
                {aviso.texto}
              </p>
            ) : null}
          </div>
        </div>
        <AccionesAlta>
          {fallo?.tipo === 'sin-cuenta' ? (
            <Boton {...(celular ? { variante: 'compra' as const } : {})} onClick={() => router.push('/registro')}>
              {celular ? 'Crear mi cuenta' : 'Crear cuenta'}
            </Boton>
          ) : pideOtro ? (
            <>
              <Boton variante={celular && !agotado ? 'compra' : 'secundario'} onClick={() => void reenviar()} deshabilitado={agotado && bloqueo > 0}>
                Pedir un código nuevo
              </Boton>
              {celular && agotado ? <EnlaceAlta href="/historial?seccion=soporte">Hablar con soporte</EnlaceAlta> : null}
            </>
          ) : (
            <Boton variante={celular && validando ? 'secundario' : 'compra'} type="submit" deshabilitado={validando || (celular && !exito && (codigo.length < 6 || fallo?.tipo === 'no-coincide'))} aria-busy={validando || undefined}>
              {validando ? 'Verificando…' : fallo?.tipo === 'red' ? 'Reintentar' : 'Continuar'}
            </Boton>
          )}
        </AccionesAlta>
      </form>
    </MarcoPasos>
  );
}

const nada = () => () => undefined;

/** true solo en el navegador (el código lee el contacto guardado en sessionStorage). */
export function useMontado(): boolean {
  return useSyncExternalStore(nada, () => true, () => false);
}

export function Registro({ paso }: { paso: string | null }) {
  const montado = useMontado();
  // La app empieza vacía; con los datos de ejemplo, en computador el correo ya viene escrito.
  const celular = useCelular();
  const deEjemplo = useRepositorio().origen === 'ejemplo';
  const vacia = celular || !deEjemplo;
  if (paso === 'ingresar') return <PasoIngresar key={vacia ? 'vacia' : 'ejemplo'} vacia={vacia} />;
  if (paso !== 'codigo') return <PasoFormulario />;
  return montado ? <PasoCodigo /> : null;
}
