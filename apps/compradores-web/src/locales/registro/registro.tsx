'use client';

/**
 * «Completa tu registro» (norma de Coljuegos §3.3.2.1): los datos de identidad se piden una sola vez,
 * antes de la primera compra. Primera opción: escanear la cédula (cámara, con explicación previa del
 * permiso) o subir una foto; el lector llena todo y la persona revisa una confirmación agrupada donde solo
 * se resaltan los campos sin leer o con poca confianza. Camino manual en 4 pasos. Nada se guarda sin la
 * confirmación de la persona. También: el recordatorio de cada 12 meses y el resumen de C16.
 *
 * Revisión: `?vista=elegir|camara|negada|leyendo|confirmacion|parcial|ilegible|manual|menor|recordatorio`
 * (y `&paso=1..4` con `manual`).
 */
import { EnlaceDocumento } from '@/datos/documentos';
import Link from 'next/link';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  CAMPOS_LECTURA,
  documentoQueVence,
  GENEROS,
  TIPOS_IDENTIFICACION,
  camposPorRevisar,
  datosDesdeLectura,
  esMayorDeEdad,
  falloDeFoto,
  formatoCelular,
  limpiarCelular,
  REVISA_TU_EDAD,
  validarDatosJugador,
  ErrorDatos,
  type BorradorJugador,
  type CampoLectura,
  type Comprador,
  type DatosJugador,
  type ErroresJugador,
  type EstadoRegistro,
  type FalloFoto,
  type ParametrosCompra,
  type Genero,
  type LecturaDocumento,
  type TipoIdentificacion,
} from '@clover/datos-compradores';
import { Casilla, Icono } from '@clover/ui-web';
import { EstadoCentrado } from '@/locales/kit';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { useParametros } from '@/datos/parametros';
import { Aviso } from '@/locales/f1/comun';
import { VisorCamara } from '@/locales/f2/camara';
import { CampoFecha, CampoFoto, CampoLista, CampoLugar, CampoTexto, fechaCorta } from './campos';
import { SeccionMunicipio } from './municipio';
import { guardarBorrador, leerBorrador } from '@/locales/borrador';

export type Simulacion = 'completa' | 'parcial' | 'ilegible';
/** «Te lo preguntamos cada 12 meses…», con el plazo de los parámetros (`jugador_actualizacion_meses`). */
export function textoRecordatorio(p: ParametrosCompra | null): string {
  return p
    ? `Te lo preguntamos cada ${p.textos.actualizacionJugador} para que tus boletos y premios lleguen bien.`
    : 'Te lo preguntamos cada cierto tiempo para que tus boletos y premios lleguen bien.';
}

/** Lo que se guarda del registro a medio llenar (30 minutos, en la pestaña). */
interface BorradorRegistro {
  pantalla: VistaRegistro;
  datos: BorradorJugador;
  porRevisar: CampoLectura[];
  paso: number;
  leido: boolean;
}
const BORRADOR_MAXIMO_MS = 30 * 60 * 1000;

export type VistaRegistro =
  | 'elegir'
  | 'camara'
  | 'negada'
  | 'reverso'
  | 'subir'
  | 'leyendo'
  | 'ilegible'
  | 'confirmacion'
  | 'parcial'
  | 'manual'
  | 'menor'
  | 'en-uso'
  | 'recordatorio'
  | 'resumen';

/** Línea honesta del registro (texto del usuario). */
export const LINEA_NORMA = 'Estos datos los exige la norma de rifas de Colombia. Se piden una sola vez.';

const T = {
  fotos: 'Usamos las fotos solo para leer tus datos y verificar que eres tú.',
  formato: 'Sube una foto en JPG o PNG.',
  peso: 'Sube una foto de 10 MB o menos.',
  porRevisar: (n: number) => (n === 1 ? 'Un dato no se leyó bien. Los demás ya están listos.' : `${n} datos no se leyeron bien. Los demás ya están listos.`),
  escribir: 'Prefiero escribirlos',
  guardando: 'Guardando…',
  faltan: 'Completa los datos marcados para continuar.',
  errorGuardar: 'No pudimos guardar tus datos. Revisa tu conexión e inténtalo de nuevo.',
  confirmados: (f: string, v: string) => `Los confirmaste el ${f}. Te pediremos revisarlos de nuevo el ${v}.`,
};

/**
 * Solo para revisar el diseño con `?vista=recordatorio` o `?vista=resumen` cuando la sesión todavía no tiene
 * datos guardados (como el paso de datos de C5 con `?paso=datos`).
 */
const DATOS_REVISION: DatosJugador = {
  tipoIdentificacion: 'CC',
  numeroIdentificacion: '1036654821',
  primerNombre: 'Laura',
  segundoNombre: 'Marcela',
  primerApellido: 'Restrepo',
  segundoApellido: 'Gómez',
  genero: 'femenino',
  fechaNacimiento: '1994-03-15',
  lugarNacimiento: { municipio: { codigoDane: '05001', nombre: 'Medellín', departamento: 'Antioquia' }, texto: 'Medellín, Antioquia' },
  fechaExpedicion: '2012-04-10',
  lugarExpedicion: { municipio: { codigoDane: '05001', nombre: 'Medellín', departamento: 'Antioquia' }, texto: 'Medellín, Antioquia' },
  correo: 'laura@ejemplo.com',
  celular: '3001234567',
  municipio: { codigoDane: '05001', nombre: 'Medellín', departamento: 'Antioquia' },
  direccion: 'Calle 10 # 43A-30, apto 502',
  autorizaDatos: true,
};

/** Los cuatro pasos a mano: rótulo de la barra, título y apoyo. */
const PASOS_MANUAL = [
  ['Tu documento', '¿Cuál es tu documento?', 'Cópialo como aparece en la cédula.'],
  ['Tu nombre', '¿Cómo te llamas?', 'Con los mismos nombres y apellidos de la cédula.'],
  ['Tu nacimiento', '¿Cuándo naciste?', 'Para comprar debes ser mayor de edad.'],
  ['Dónde vives', '¿Dónde vives?', 'Así sabemos a dónde llevar tu premio.'],
] as const;

const CAMPOS_PASO: (keyof DatosJugador)[][] = [
  ['tipoIdentificacion', 'numeroIdentificacion', 'vencimientoDocumento', 'fechaExpedicion', 'lugarExpedicion'],
  ['primerNombre', 'segundoNombre', 'primerApellido', 'segundoApellido', 'genero'],
  ['fechaNacimiento', 'lugarNacimiento'],
  ['municipio', 'direccion', 'celular', 'correo', 'autorizaDatos'],
];

const ORDEN: (keyof DatosJugador)[] = CAMPOS_PASO.flat();

const OPCIONES_TIPO = (Object.keys(TIPOS_IDENTIFICACION) as TipoIdentificacion[]).map((v) => ({ valor: v, texto: TIPOS_IDENTIFICACION[v] }));
const OPCIONES_GENERO = (Object.keys(GENEROS) as Genero[]).map((v) => ({ valor: v, texto: GENEROS[v] }));

/** Datos obligatorios vacíos (para no dejar confirmar hasta llenarlos). */
export function camposVacios(d: BorradorJugador, terminos?: boolean): (keyof DatosJugador | 'terminos')[] {
  const faltan: (keyof DatosJugador | 'terminos')[] = [];
  const vacio = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && !v.trim());
  for (const c of ['tipoIdentificacion', 'numeroIdentificacion', 'primerNombre', 'primerApellido', 'genero', 'fechaNacimiento', 'fechaExpedicion', 'correo', 'celular'] as const) {
    if (vacio(d[c])) faltan.push(c);
  }
  if (!d.lugarNacimiento?.texto.trim()) faltan.push('lugarNacimiento');
  if (!d.lugarExpedicion?.texto.trim()) faltan.push('lugarExpedicion');
  if (d.tipoIdentificacion && documentoQueVence(d.tipoIdentificacion) && vacio(d.vencimientoDocumento)) faltan.push('vencimientoDocumento');
  if (!d.municipio) faltan.push('municipio');
  if (vacio(d.direccion)) faltan.push('direccion');
  if (!d.autorizaDatos) faltan.push('autorizaDatos');
  if (terminos === false) faltan.push('terminos');
  return faltan;
}

type Lado = 'frente' | 'respaldo';
/** Un lado de la cédula: la foto elegida, y su referencia cuando el servidor ya dijo que sirve. */
interface FotoLado {
  url: string;
  ref?: string;
  fallo?: FalloFoto;
}
type Fotos = Partial<Record<Lado, FotoLado>>;

/** Imagen de prueba para revisar con `?vista=` (la API exige una imagen real): un JPEG pequeño hecho en un lienzo. */
function imagenDeRevision(): Promise<Blob> {
  return new Promise((resolver) => {
    try {
      const lienzo = document.createElement('canvas');
      lienzo.width = 640;
      lienzo.height = 400;
      const c = lienzo.getContext('2d');
      if (c) {
        c.fillStyle = '#f2f2f2';
        c.fillRect(0, 0, 640, 400);
      }
      lienzo.toBlob((b) => resolver(b ?? new Blob(['ensayo'], { type: 'image/jpeg' })), 'image/jpeg', 0.8);
    } catch {
      resolver(new Blob(['ensayo'], { type: 'image/jpeg' }));
    }
  });
}

/** Lectura sin ningún dato: se trata como documento ilegible. */
function lecturaVacia(l: LecturaDocumento): boolean {
  return CAMPOS_LECTURA.every((c) => (l[c] as { valor: unknown }).valor === null);
}

/** Primer nombre y segundo a partir de «Laura María» (para precargar desde la cuenta). */
function partirNombre(texto: string | undefined): [string, string] {
  const [primero = '', ...resto] = (texto ?? '').trim().split(/\s+/);
  return [primero, resto.join(' ')];
}

function deContacto(contacto?: string): BorradorJugador {
  if (!contacto) return {};
  return contacto.includes('@') ? { correo: contacto } : { celular: formatoCelular(limpiarCelular(contacto)) };
}

/** Lo que se sabe de la cuenta: correo, celular y, si los hay, nombres y apellidos. */
export function baseDesdeCuenta(c: Comprador | null): BorradorJugador {
  if (!c) return {};
  const [primerNombre, segundoNombre] = partirNombre(c.nombre);
  const [primerApellido, segundoApellido] = partirNombre(c.apellido);
  return {
    correo: c.correo || undefined,
    celular: c.celular ? formatoCelular(c.celular) : undefined,
    ...(primerNombre ? { primerNombre, segundoNombre: segundoNombre || undefined } : {}),
    ...(primerApellido ? { primerApellido, segundoApellido: segundoApellido || undefined } : {}),
  };
}

/** Resumen de los datos de registro, agrupado como la confirmación. */
export function ResumenRegistro({ datos }: { datos: DatosJugador }) {
  const grupo = (titulo: string, filas: [string, ReactNode][]) => (
    <section className="cw-tarjeta" aria-label={titulo}>
      <h2>{titulo}</h2>
      <Filas filas={filas} />
    </section>
  );
  return (
    <div className="cw-reg-resumen">
      {grupo('Documento', [
        ['Tipo', TIPOS_IDENTIFICACION[datos.tipoIdentificacion]],
        ['Número', datos.numeroIdentificacion],
        ...(documentoQueVence(datos.tipoIdentificacion) && datos.vencimientoDocumento
          ? ([['Vence', fechaCorta(datos.vencimientoDocumento)]] as [string, ReactNode][])
          : []),
      ])}
      {grupo('Nombre', [
        ['Nombre completo', nombreCompleto(datos)],
        ['Género', GENEROS[datos.genero]],
      ])}
      {grupo('Nacimiento', [
        ['Fecha', fechaCorta(datos.fechaNacimiento)],
        ['Lugar', datos.lugarNacimiento.texto],
      ])}
      {grupo('Expedición', [
        ['Fecha', fechaCorta(datos.fechaExpedicion)],
        ['Lugar', datos.lugarExpedicion.texto],
      ])}
      {grupo('Dónde vives', [
        ['Departamento', datos.municipio.departamento],
        [
          'Municipio',
          <>
            {datos.municipio.nombre} <span className="cw-reg-dane">· {datos.municipio.codigoDane}</span>
          </>,
        ],
        ['Dirección', datos.direccion ?? ''],
      ])}
      {grupo('Contacto', [
        ['Correo', datos.correo],
        ['Celular', formatoCelular(datos.celular)],
      ])}
    </div>
  );
}

function Filas({ filas }: { filas: [string, ReactNode][] }) {
  return (
    <dl className="cw-reg-filas">
      {filas.map(([t, v]) => (
        <div key={t}>
          <dt>{t}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Barra del camino a mano: cuatro tramos rotulados. */
function BarraPasos({ paso }: { paso: number }) {
  return (
    <div className="cw-reg-barra">
      <p className="cl-oculto">
        Paso {paso} de {PASOS_MANUAL.length}
      </p>
      <ol aria-hidden="true">
        {PASOS_MANUAL.map(([rotulo], i) => (
          <li key={rotulo} className={i + 1 === paso ? 'is-actual' : i + 1 < paso ? 'is-hecho' : undefined}>
            {rotulo}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** «Por qué te lo pedimos», al lado del registro cuando no hay una compra en curso. */
function PorQue() {
  return (
    <div className="cw-reg-porque cl-bloque--pino">
      <h2>Por qué te lo pedimos</h2>
      <p>Con tus datos el boleto queda a tu nombre y nadie más puede cobrar tu premio.</p>
      <ul>
        <li>
          <Icono nombre="verificado" tamano={20} />
          Solo mayores de 18
        </li>
        <li>
          <Icono nombre="candado" tamano={20} />
          Tus fotos solo se usan para verificarte
        </li>
        <li>
          <Icono nombre="ojo" tamano={20} />
          El rifador no ve tu documento
        </li>
      </ul>
    </div>
  );
}

export interface PropsRegistro {
  /** «compra»: dentro del flujo de compra; «perfil»: desde C16. */
  contexto: 'compra' | 'perfil';
  comprador: Comprador | null;
  /** Estado del registro (null: cuenta nueva, todavía sin sesión). */
  estado: EstadoRegistro | null;
  /** Cuenta nueva: además se aceptan los términos (antes en C5). */
  cuentaNueva?: boolean;
  /** El correo o el celular con el que acaba de confirmar el código: no se vuelve a escribir. */
  contacto?: string | undefined;
  /** Muestra «Simular lectura» (solo en las vistas de diseño, `?demo=ensayo`). */
  ensayo?: boolean;
  /** Pantalla para revisar el diseño (`?vista=`). */
  vista?: VistaRegistro | null;
  pasoManual?: number;
  /** Antes de guardar (cuenta nueva: crear la cuenta con estos datos). */
  antesDeGuardar?: (d: DatosJugador) => Promise<void>;
  alTerminar: (e: EstadoRegistro) => void;
  /** Al llegar a la pantalla de menor de edad (en compra: liberar la reserva). */
  alMenor?: () => void;
}

/** Su documento ya tiene otra cuenta: entra con esa. Aquí no se dice nada más de ella. */
function DocumentoEnUso({ cedula, alSoltar }: { cedula: boolean; /** La reserva es de esta cuenta y con ella no se puede pagar: queda libre. */ alSoltar?: () => void }) {
  const { comprador, porTerminar, salir } = useSesion();
  return (
    <div role="alert">
      <EstadoCentrado
        tono="vacio"
        nivel={1}
        icono="cedula"
        titulo={cedula ? 'Esta cédula ya tiene cuenta' : 'Este documento ya tiene cuenta'}
        texto="Entra con ella para ver tus boletos y premios. Si no recuerdas el correo, te ayudamos."
        acciones={
          <>
            <Link
              className="cl-btn"
              href="/ingresar"
              onClick={() => {
                alSoltar?.();
                if (comprador || porTerminar) void salir().catch(() => undefined);
              }}
            >
              Entrar a mi cuenta
            </Link>
            <Link className="cl-btn cl-btn--secundario" href={`/perfil/cuenta/reclamo?tipo=cuenta&texto=${encodeURIComponent('No recuerdo el correo de mi otra cuenta.')}`}>
              No recuerdo el correo
            </Link>
          </>
        }
      >
        <p className="cw-apoyo">Por reserva no decimos nada más aquí. El detalle llega al correo de esa cuenta.</p>
      </EstadoCentrado>
    </div>
  );
}

/** El dato que no aceptó el servidor, también si fue al crear la cuenta (ahí el nombre va en una sola pieza). */
function camposDeError(e: ErrorDatos): ErroresJugador {
  const { nombre, apellido, documento, ...suyos } = (e.detalle as { campos?: ErroresJugador & { nombre?: string; apellido?: string; documento?: string } } | undefined)?.campos ?? {};
  return {
    ...suyos,
    ...(nombre ? { primerNombre: nombre } : {}),
    ...(apellido ? { primerApellido: apellido } : {}),
    ...(documento ? { numeroIdentificacion: documento } : {}),
  };
}

export function RegistroJugador({
  contexto,
  comprador,
  estado,
  cuentaNueva,
  contacto,
  ensayo,
  vista,
  pasoManual,
  antesDeGuardar,
  alTerminar,
  alMenor,
}: PropsRegistro) {
  const repo = useRepositorio();
  const parametros = useParametros();
  const uid = useId();
  const base = useMemo(() => ({ ...deContacto(contacto), ...baseDesdeCuenta(comprador) }), [comprador, contacto]);
  const guardados = estado?.datos ?? (vista === 'recordatorio' || vista === 'resumen' ? DATOS_REVISION : undefined);
  const leeAlEntrar = vista === 'confirmacion' || vista === 'parcial' || vista === 'ilegible';
  const inicial: VistaRegistro = leeAlEntrar
    ? 'leyendo'
    : vista ?? (estado?.completo ? (estado.requiereConfirmacion ? 'recordatorio' : contexto === 'perfil' ? 'resumen' : 'recordatorio') : 'elegir');
  // Borrador de la pestaña (sesión única, A-06): si la sesión se cerró a medio llenar, al volver sigue donde iba.
  const claveBorrador = `registro:${contexto}:${comprador?.id ?? 'nuevo'}`;
  const [borrador] = useState(() => (vista ? null : leerBorrador<BorradorRegistro>(claveBorrador, BORRADOR_MAXIMO_MS)));
  const [pantalla, setPantalla] = useState<VistaRegistro>(borrador?.pantalla ?? inicial);
  const [datos, setDatos] = useState<BorradorJugador>(() =>
    borrador ? { ...borrador.datos } : guardados ? { ...guardados } : vista === 'manual' ? { ...base, tipoIdentificacion: 'CC' } : { ...base },
  );
  const [porRevisar, setPorRevisar] = useState<Set<CampoLectura>>(() => new Set(borrador?.porRevisar ?? []));
  const [errores, setErrores] = useState<ErroresJugador>({});
  const [paso, setPaso] = useState(borrador?.paso ?? Math.min(4, Math.max(1, pasoManual ?? 1)));
  const [simular, setSimular] = useState<Simulacion>(vista === 'parcial' ? 'parcial' : vista === 'ilegible' ? 'ilegible' : 'completa');
  const [fotos, setFotos] = useState<Fotos>({});
  const vistaFrente = fotos.frente?.url;
  const [visor, setVisor] = useState<Lado | null>(null);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [fallo, setFallo] = useState<FalloFoto | null>(null);
  const [terminos, setTerminos] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState(false);
  const [leido, setLeido] = useState(borrador?.leido ?? false);
  // Solo se guarda lo que se está llenando (confirmar lo leído o escribirlo a mano); nunca en `?vista=`.
  const llenando = pantalla === 'confirmacion' || pantalla === 'parcial' || pantalla === 'manual';
  useEffect(() => {
    if (vista || !llenando) return;
    guardarBorrador(claveBorrador, { pantalla, datos, porRevisar: [...porRevisar], paso, leido } satisfies BorradorRegistro);
  }, [vista, llenando, claveBorrador, pantalla, datos, porRevisar, paso, leido]);
  const terminar = (e: EstadoRegistro) => {
    guardarBorrador(claveBorrador, null);
    alTerminar(e);
  };
  const titulo = useRef<HTMLHeadingElement>(null);
  const primeraVez = useRef(true);
  const fechaAvisada = useRef<string | null>(null);

  // Al cambiar de pantalla (o de paso), el foco va al título de la pantalla nueva.
  useEffect(() => {
    if (primeraVez.current) {
      primeraVez.current = false;
      return;
    }
    titulo.current?.focus();
  }, [pantalla, paso]);

  const irA = useCallback(
    (p: VistaRegistro) => {
      setErrores({});
      setErrorGuardar(false);
      if (p === 'menor') alMenor?.();
      setPantalla(p);
    },
    [alMenor],
  );

  // Revisión con `?vista=`: las pantallas que dependen de una lectura la hacen al entrar.
  const leerRef = useRef<(f: string | Blob, r?: string) => Promise<void>>(async () => undefined);
  useEffect(() => {
    if (vista === 'confirmacion' || vista === 'parcial' || vista === 'ilegible') {
      void imagenDeRevision().then((imagen) => leerRef.current(imagen));
    }
  }, [vista]);
  useEffect(() => {
    if (vista === 'menor') alMenor?.();
    // Solo al entrar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Las dos fotos ya las aceptó el servidor: aquí se sacan los datos. */
  const leer = async (f: string | Blob, r?: string) => {
    setPantalla('leyendo');
    setFallo(null);
    try {
      const lectura = await repo.leerDocumento({ frente: f, ...(r ? { reverso: r } : {}) }, ensayo || vista ? { simular } : undefined);
      if (lecturaVacia(lectura)) {
        setPantalla('ilegible');
        return;
      }
      // De la cuenta solo el contacto: la identidad sale del documento (lo no leído queda vacío y marcado).
      setDatos(
        datosDesdeLectura(lectura, {
          correo: datos.correo ?? base.correo,
          celular: datos.celular ?? base.celular,
          municipio: datos.municipio,
          autorizaDatos: datos.autorizaDatos,
        }),
      );
      setPorRevisar(new Set(camposPorRevisar(lectura)));
      setLeido(true);
      setErrores({});
      setPantalla('confirmacion');
    } catch (e) {
      setFallo(falloDeFoto(e));
      setPantalla('ilegible');
    }
  };
  useEffect(() => {
    leerRef.current = leer;
  });

  const cambiar = <K extends keyof DatosJugador>(campo: K, valor: DatosJugador[K] | undefined) => {
    setDatos((d) => {
      const n = { ...d, [campo]: valor };
      if (campo === 'tipoIdentificacion' && !documentoQueVence(valor as TipoIdentificacion)) delete n.vencimientoDocumento;
      return n;
    });
    setPorRevisar((s) => {
      if (!s.has(campo as CampoLectura)) return s;
      const n = new Set(s);
      n.delete(campo as CampoLectura);
      return n;
    });
    setErrores((e) => (e[campo] ? (Object.fromEntries(Object.entries(e).filter(([c]) => c !== campo)) as ErroresJugador) : e));
  };

  const enfocarPrimero = (campos: (keyof DatosJugador)[]) => {
    const primero = ORDEN.find((c) => campos.includes(c));
    if (!primero) return;
    // A mano, el dato por corregir puede estar en un paso anterior: se vuelve a ese paso para que se vea.
    const suPaso = CAMPOS_PASO.findIndex((d) => (d as readonly string[]).includes(primero)) + 1;
    if (pantalla === 'manual' && suPaso > 0 && suPaso !== paso) setPaso(suPaso);
    window.setTimeout(() => {
      const el = document.getElementById(`${uid}-${primero}`) ?? document.getElementById(`${uid}-${primero}-titulo`);
      el?.focus();
    }, 0);
  };

  const esMenor = (d: BorradorJugador) => Boolean(d.fechaNacimiento && /^\d{4}-\d{2}-\d{2}$/.test(d.fechaNacimiento) && !esMayorDeEdad(d.fechaNacimiento));

  /** Un año mal escrito no cuesta la reserva: primero se marca la fecha; si la confirma igual, ahí se detiene. */
  const alSerMenor = (fecha: string) => {
    if (fechaAvisada.current === fecha) return irA('menor');
    fechaAvisada.current = fecha;
    setErrores({ fechaNacimiento: REVISA_TU_EDAD });
    enfocarPrimero(['fechaNacimiento']);
  };

  const guardar = async () => {
    const completo = { ...datos, autorizaDatos: datos.autorizaDatos === true } as DatosJugador;
    if (esMenor(completo)) return alSerMenor(completo.fechaNacimiento);
    const e = validarDatosJugador(completo);
    if (Object.keys(e).length) {
      setErrores(e);
      enfocarPrimero(Object.keys(e) as (keyof DatosJugador)[]);
      return;
    }
    setGuardando(true);
    setErrorGuardar(false);
    const listos: DatosJugador = { ...completo, celular: limpiarCelular(completo.celular), correo: completo.correo.trim() };
    try {
      await antesDeGuardar?.(listos);
      const nuevo = await repo.guardarDatosJugador(listos);
      terminar(nuevo);
    } catch (err) {
      const campos = err instanceof ErrorDatos ? camposDeError(err) : {};
      if (err instanceof ErrorDatos && err.codigo === 'menor_de_edad') alSerMenor(listos.fechaNacimiento);
      else if (err instanceof ErrorDatos && err.codigo === 'documento_vencido') {
        setErrores({ vencimientoDocumento: err.message || 'Tu documento está vencido.' });
        enfocarPrimero(['vencimientoDocumento']);
      } else if (err instanceof ErrorDatos && err.codigo === 'documento_en_uso') irA('en-uso');
      else if (err instanceof ErrorDatos && /documento/i.test(err.message)) {
        setErrores({ numeroIdentificacion: err.message });
        enfocarPrimero(['numeroIdentificacion']);
      } else if (Object.keys(campos).length > 0) {
        setErrores(campos);
        enfocarPrimero(Object.keys(campos) as (keyof DatosJugador)[]);
      } else setErrorGuardar(true);
    } finally {
      setGuardando(false);
    }
  };

  const confirmarVigentes = async () => {
    setGuardando(true);
    setErrorGuardar(false);
    try {
      terminar(await repo.confirmarDatosVigentes());
    } catch {
      setErrorGuardar(true);
    } finally {
      setGuardando(false);
    }
  };

  const continuarManual = () => {
    if (paso === 4) return void guardar();
    const completo = { ...datos, autorizaDatos: datos.autorizaDatos === true } as DatosJugador;
    if (paso === 3 && esMenor(completo)) return alSerMenor(completo.fechaNacimiento);
    const todos = validarDatosJugador(completo);
    const delPaso = Object.fromEntries(Object.entries(todos).filter(([c]) => (CAMPOS_PASO[paso - 1] ?? []).includes(c as keyof DatosJugador))) as ErroresJugador;
    if (Object.keys(delPaso).length) {
      setErrores(delPaso);
      enfocarPrimero(Object.keys(delPaso) as (keyof DatosJugador)[]);
      return;
    }
    setErrores({});
    setPaso(paso + 1);
  };

  // ---- Campos ----------------------------------------------------------------------------------
  const marca = (c: keyof DatosJugador) => ({ error: errores[c], revisar: porRevisar.has(c as CampoLectura) });
  const id = (c: string) => `${uid}-${c}`;

  const camposDocumento = (
    <>
      <div className="cw-reg-dos">
        <CampoLista
          id={id('tipoIdentificacion')}
          etiqueta="Tipo de documento"
          valor={datos.tipoIdentificacion ?? ''}
          opciones={OPCIONES_TIPO}
          alCambiar={(v) => cambiar('tipoIdentificacion', v)}
          deshabilitado={guardando}
          {...marca('tipoIdentificacion')}
        />
        <CampoTexto
          id={id('numeroIdentificacion')}
          etiqueta="Número de documento"
          valor={datos.numeroIdentificacion ?? ''}
          alCambiar={(v) => cambiar('numeroIdentificacion', v)}
          mono
          modo={datos.tipoIdentificacion === 'CC' || datos.tipoIdentificacion === 'CE' ? 'numeric' : 'text'}
          ayuda="Sin puntos ni espacios."
          deshabilitado={guardando}
          {...marca('numeroIdentificacion')}
        />
      </div>
      {datos.tipoIdentificacion && documentoQueVence(datos.tipoIdentificacion) && (
        <div className="cw-reg-dos">
          <CampoFecha
            id={id('vencimientoDocumento')}
            etiqueta="Fecha de vencimiento del documento"
            valor={datos.vencimientoDocumento}
            alCambiar={(v) => cambiar('vencimientoDocumento', v || undefined)}
            deshabilitado={guardando}
            {...marca('vencimientoDocumento')}
          />
        </div>
      )}
    </>
  );
  const camposExpedicion = (
    <div className="cw-reg-dos">
      <CampoFecha
        id={id('fechaExpedicion')}
        etiqueta="Fecha de expedición"
        valor={datos.fechaExpedicion}
        alCambiar={(v) => cambiar('fechaExpedicion', v || undefined)}
        deshabilitado={guardando}
        {...marca('fechaExpedicion')}
      />
      <CampoLugar
        id={id('lugarExpedicion')}
        etiqueta="Lugar de expedición"
        valor={datos.lugarExpedicion}
        alCambiar={(v) => cambiar('lugarExpedicion', v)}
        deshabilitado={guardando}
        {...marca('lugarExpedicion')}
      />
    </div>
  );
  const camposNombre = (
    <>
      <div className="cw-reg-dos">
        <CampoTexto
          id={id('primerNombre')}
          etiqueta="Primer nombre"
          valor={datos.primerNombre ?? ''}
          alCambiar={(v) => cambiar('primerNombre', v)}
          autocompletar="given-name"
          deshabilitado={guardando}
          {...marca('primerNombre')}
        />
        <CampoTexto
          id={id('segundoNombre')}
          etiqueta="Segundo nombre (opcional)"
          valor={datos.segundoNombre ?? ''}
          alCambiar={(v) => cambiar('segundoNombre', v || undefined)}
          autocompletar="additional-name"
          deshabilitado={guardando}
          {...marca('segundoNombre')}
        />
      </div>
      <div className="cw-reg-dos">
        <CampoTexto
          id={id('primerApellido')}
          etiqueta="Primer apellido"
          valor={datos.primerApellido ?? ''}
          alCambiar={(v) => cambiar('primerApellido', v)}
          autocompletar="family-name"
          deshabilitado={guardando}
          {...marca('primerApellido')}
        />
        <CampoTexto
          id={id('segundoApellido')}
          etiqueta="Segundo apellido (opcional)"
          valor={datos.segundoApellido ?? ''}
          alCambiar={(v) => cambiar('segundoApellido', v || undefined)}
          deshabilitado={guardando}
          {...marca('segundoApellido')}
        />
      </div>
      <div className="cw-reg-dos">
        <CampoLista
          id={id('genero')}
          etiqueta="Género"
          valor={datos.genero ?? ''}
          opciones={OPCIONES_GENERO}
          alCambiar={(v) => cambiar('genero', v)}
          deshabilitado={guardando}
          {...marca('genero')}
        />
      </div>
    </>
  );
  const camposNacimiento = (
    <div className="cw-reg-dos">
      <CampoFecha
        id={id('fechaNacimiento')}
        etiqueta="Fecha de nacimiento"
        valor={datos.fechaNacimiento}
        alCambiar={(v) => cambiar('fechaNacimiento', v || undefined)}
        deshabilitado={guardando}
        {...marca('fechaNacimiento')}
      />
      <CampoLugar
        id={id('lugarNacimiento')}
        etiqueta="Lugar de nacimiento"
        valor={datos.lugarNacimiento}
        alCambiar={(v) => cambiar('lugarNacimiento', v)}
        deshabilitado={guardando}
        {...marca('lugarNacimiento')}
      />
    </div>
  );
  const correoCuenta = Boolean(comprador?.correo) || Boolean(contacto?.includes('@'));
  const camposContacto = (
    <>
      <div className="cw-reg-dos">
        <SeccionMunicipio
          id={id('municipio')}
          valor={datos.municipio}
          alCambiar={(m) => cambiar('municipio', m)}
          error={errores.municipio}
          deshabilitado={guardando}
        />
        <CampoTexto
          id={id('direccion')}
          etiqueta="Dirección de residencia"
          valor={datos.direccion ?? ''}
          alCambiar={(v) => cambiar('direccion', v)}
          autocompletar="street-address"
          ayuda="Calle o carrera y número, por ejemplo Calle 10 # 43A-30."
          deshabilitado={guardando}
          {...marca('direccion')}
        />
      </div>
      <div className="cw-reg-dos">
        <CampoTexto
          id={id('correo')}
          etiqueta="Correo electrónico"
          valor={datos.correo ?? ''}
          alCambiar={(v) => cambiar('correo', v)}
          tipo="email"
          modo="email"
          autocompletar="email"
          soloLectura={correoCuenta}
          {...(correoCuenta ? { ayuda: 'Es el correo de tu cuenta.' } : {})}
          deshabilitado={guardando}
          {...marca('correo')}
        />
        <CampoTexto
          id={id('celular')}
          etiqueta="Número de celular"
          valor={datos.celular ?? ''}
          alCambiar={(v) => cambiar('celular', v)}
          tipo="tel"
          modo="tel"
          mono
          prefijo="+57"
          autocompletar="tel-national"
          ayuda="10 cifras, empieza por 3."
          deshabilitado={guardando}
          {...marca('celular')}
        />
      </div>
      <div className="cw-ingreso__casillas">
        {cuentaNueva && (
          <Casilla id={id('terminos')} marcada={terminos} deshabilitado={guardando} alCambiar={setTerminos}>
            Acepto los{' '}
            <EnlaceDocumento className="cl-enlace" ejemplo="/ejemplo/terminos.pdf" api="/legales/terminos.pdf">
              Términos y condiciones
            </EnlaceDocumento>
            .
          </Casilla>
        )}
        <Casilla
          id={id('autorizaDatos')}
          marcada={datos.autorizaDatos === true}
          deshabilitado={guardando}
          alCambiar={(v) => cambiar('autorizaDatos', v)}
          {...(errores.autorizaDatos ? { error: errores.autorizaDatos } : {})}
        >
          Autorizo el tratamiento de mis datos personales según la{' '}
          <EnlaceDocumento className="cl-enlace" ejemplo="/ejemplo/tratamiento-de-datos.pdf" api="/legales/politica-datos.pdf">
            Política de tratamiento de datos
          </EnlaceDocumento>
          .
        </Casilla>
      </div>
    </>
  );

  const faltan = camposVacios(datos, cuentaNueva ? terminos : undefined);
  const idFaltan = id('faltan');
  const botonFinal = (texto: string, bloquear: boolean, resto: ReactNode) => (
    <>
      {bloquear && (
        <p className="cw-reg-faltan" id={idFaltan}>
          {T.faltan}
        </p>
      )}
      <div className="cw-com__acciones">
        <button className="cl-btn" type="submit" disabled={bloquear || guardando} aria-describedby={bloquear ? idFaltan : undefined}>
          {guardando ? T.guardando : texto}
        </button>
        {resto}
      </div>
    </>
  );
  const avisoGuardar = errorGuardar && <Aviso tipo="error">{T.errorGuardar}</Aviso>;
  const aMano = () => {
    setPaso(1);
    setDatos((d) => (d.tipoIdentificacion ? d : { ...d, tipoIdentificacion: 'CC' }));
    irA('manual');
  };
  const aSubir = () => {
    setErrorArchivo(null);
    setFotos({});
    irA('subir');
  };
  const urls = useRef<string[]>([]);
  useEffect(() => {
    const abiertas = urls.current;
    return () => abiertas.forEach((u) => URL.revokeObjectURL(u));
  }, []);
  /** El servidor mira la foto apenas se elige. */
  const revisar = async (lado: Lado, archivo: File) => {
    const url = URL.createObjectURL(archivo);
    urls.current.push(url);
    // Si se cambió la foto antes de la respuesta, ya no cuenta.
    const poner = (con: Partial<FotoLado>) => setFotos((f) => (f[lado]?.url === url ? { ...f, [lado]: { url, ...con } } : f));
    setFotos((f) => ({ ...f, [lado]: { url } }));
    try {
      poner({ ref: await repo.revisarCedula(lado, archivo, 'registro') });
    } catch (e) {
      poner({ fallo: falloDeFoto(e) });
    }
  };
  const actualizar = () => {
    setDatos({ ...(guardados ?? base) });
    setPorRevisar(new Set());
    setLeido(false);
    setFotos({});
    irA('confirmacion');
  };
  const encabezado = (texto: string, apoyo?: ReactNode, sobre?: string) => (
    <>
      {sobre && <p className="cw-reg-sobre">{sobre}</p>}
      <h1 ref={titulo} tabIndex={-1}>
        {texto}
      </h1>
      {apoyo && <p className="cw-com__apoyo">{apoyo}</p>}
    </>
  );
  const PASO_1 = 'Paso 1 de 2';
  const miniatura = leido && vistaFrente && (
    <div className="cw-tarjeta cw-reg-miniatura">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={vistaFrente} alt="Foto del frente de tu documento" />
      <p>Compara con tu documento antes de confirmar.</p>
    </div>
  );

  // ---- Pantallas -------------------------------------------------------------------------------
  let cuerpo: ReactNode;
  let lado: ReactNode = <PorQue />;
  switch (pantalla) {
    case 'elegir':
      cuerpo = (
        <>
          {encabezado('Escanea tu cédula', 'La leemos y tú solo confirmas. Se hace una vez.', PASO_1)}
          <div className="cw-reg-modos" role="group" aria-label="Cómo quieres llenar tus datos">
            <div className="cw-tarjeta is-primero">
              <span className="cl-icono-caja">
                <Icono nombre="camara" />
              </span>
              <h2>Con la cámara</h2>
              <p>Pon la cédula frente a la cámara.</p>
              <button type="button" className="cl-btn" onClick={() => irA('camara')}>
                Escanear cédula
              </button>
            </div>
            <div className="cw-tarjeta">
              <span className="cl-icono-caja">
                <Icono nombre="subir" />
              </span>
              <h2>Con una foto</h2>
              <p>Una del frente y otra del respaldo.</p>
              <button type="button" className="cl-btn cl-btn--secundario" onClick={aSubir}>
                Subir una foto
              </button>
            </div>
          </div>
          <div className="cw-com__acciones">
            <button type="button" className="cl-enlace" onClick={aMano}>
              {T.escribir}
            </button>
          </div>
          <p className="cw-reg-nota">{T.fotos}</p>
          <p className="cw-reg-nota">{LINEA_NORMA}</p>
          {ensayo && (
            <fieldset className="cw-reg-simular">
              <legend className="cl-oculto">Simular lectura</legend>
              <span aria-hidden="true">Simular lectura:</span>
              {(['completa', 'parcial', 'ilegible'] as const).map((x) => (
                <label key={x}>
                  <input type="radio" name={id('simular')} checked={simular === x} onChange={() => setSimular(x)} />
                  {x}
                </label>
              ))}
            </fieldset>
          )}
        </>
      );
      break;

    case 'camara':
      cuerpo = (
        <>
          {encabezado(
            'Vamos a usar tu cámara',
            'Tu navegador te va a pedir permiso. Solo la usamos para tomar la foto de tu cédula, por los dos lados.',
            PASO_1,
          )}
          <div className="cw-com__acciones">
            <button
              type="button"
              className="cl-btn"
              onClick={async () => {
                const medios = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
                if (!medios?.getUserMedia) return irA('negada');
                try {
                  const flujo = await medios.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
                  flujo.getTracks().forEach((t) => t.stop());
                  setVisor('frente');
                } catch {
                  irA('negada');
                }
              }}
            >
              Abrir la cámara
            </button>
            <button type="button" className="cl-enlace" onClick={() => irA('elegir')}>
              Volver
            </button>
          </div>
        </>
      );
      break;

    case 'negada':
      cuerpo = (
        <div role="alert">
          <span className="cw-fallo__icono">
            <Icono nombre="camara-no" tamano={32} />
          </span>
          {encabezado('Permite el acceso a la cámara en tu navegador.', 'Cuando lo permitas, vuelve a intentarlo. También puedes subir una foto o escribir los datos.')}
          <div className="cw-com__acciones">
            <button type="button" className="cl-btn" onClick={() => irA('camara')}>
              Intentar de nuevo
            </button>
            <button type="button" className="cl-btn cl-btn--secundario" onClick={aSubir}>
              Subir una foto
            </button>
            <button type="button" className="cl-enlace" onClick={aMano}>
              {T.escribir}
            </button>
          </div>
        </div>
      );
      break;

    case 'reverso':
      cuerpo = (
        <>
          {encabezado('Ahora, el respaldo', 'Con el código de barras comprobamos los datos del frente.', PASO_1)}
          <p className="cw-reg-listo">
            <Icono nombre="check-circulo" tamano={20} />
            Frente listo
          </p>
          <div className="cw-com__acciones">
            <button type="button" className="cl-btn" onClick={() => setVisor('respaldo')}>
              Escanear el respaldo
            </button>
            <button type="button" className="cl-enlace" onClick={aMano}>
              {T.escribir}
            </button>
          </div>
        </>
      );
      break;

    case 'subir': {
      const elegir = (lado: Lado, f: File) => {
        if (!/^image\/(jpeg|png)$/.test(f.type) && !/\.(jpe?g|png)$/i.test(f.name)) return setErrorArchivo(T.formato);
        if (f.size > 10 * 1024 * 1024) return setErrorArchivo(T.peso);
        setErrorArchivo(null);
        void revisar(lado, f);
      };
      const { frente, respaldo } = fotos;
      const nota = errorArchivo ? { descrita: id('archivo-nota') } : {};
      cuerpo = (
        <>
          {encabezado('Sube las dos caras', 'Una foto del frente y otra del respaldo.', PASO_1)}
          <div className="cw-reg-modos">
            <CampoFoto titulo="Frente" foto={frente} alElegir={(f) => elegir('frente', f)} {...nota} />
            <CampoFoto titulo="Respaldo" foto={respaldo} alElegir={(f) => elegir('respaldo', f)} {...nota} />
          </div>
          {errorArchivo && (
            <p className="cl-campo__error" id={id('archivo-nota')} role="alert">
              <Icono nombre="alerta" tamano={16} />
              {errorArchivo}
            </p>
          )}
          <div className="cw-com__acciones">
            <button type="button" className="cl-btn" disabled={!frente?.ref || !respaldo?.ref} onClick={() => frente?.ref && respaldo?.ref && void leer(frente.ref, respaldo.ref)}>
              Continuar
            </button>
            <button type="button" className="cl-enlace" onClick={() => irA('elegir')}>
              Volver
            </button>
          </div>
        </>
      );
      break;
    }

    case 'leyendo':
      cuerpo = (
        <>
          {encabezado('Leyendo tus datos', 'Toma unos segundos.', PASO_1)}
          <div className="cw-tarjeta cw-reg-leyendo" role="status">
            <span className="cl-oculto">Leyendo tu cédula…</span>
            {vistaFrente ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={vistaFrente} alt="" />
            ) : (
              <div>
                <Icono nombre="cedula" tamano={32} />
              </div>
            )}
            <span className="cw-reg-leyendo__barra" />
            <span className="cl-esqueleto" />
            <span className="cl-esqueleto" />
          </div>
        </>
      );
      break;

    case 'ilegible':
      cuerpo = (
        <>
          <p className="cw-reg-sobre">{PASO_1}</p>
          <div role="alert">
            <span className="cw-fallo__icono">
              <Icono nombre="alerta" tamano={32} />
            </span>
            {fallo?.motivo === 'conexion'
              ? encabezado('No pudimos leer tu documento', 'Revisa tu conexión e inténtalo de nuevo.')
              : fallo && fallo.motivo !== 'otro'
                ? encabezado(fallo.titulo, fallo.texto)
                : encabezado('No se alcanza a leer', 'Puede ser la luz, un reflejo o que la foto quedó movida.')}
          </div>
          <div className="cw-com__acciones">
            <button
              type="button"
              className="cl-btn"
              onClick={() => {
                // Si lo que falló fue la conexión, las fotos siguen sirviendo.
                const { frente, respaldo } = fotos;
                if (fallo?.motivo === 'conexion' && frente?.ref && respaldo?.ref) void leer(frente.ref, respaldo.ref);
                else irA('elegir');
              }}
            >
              Intentar otra vez
            </button>
            <button type="button" className="cl-btn cl-btn--secundario" onClick={aSubir}>
              Subir una foto
            </button>
            <button type="button" className="cl-enlace" onClick={aMano}>
              Escribir los datos
            </button>
          </div>
        </>
      );
      break;

    case 'confirmacion': {
      const n = porRevisar.size;
      if (miniatura) lado = miniatura;
      cuerpo = (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          {encabezado(
            'Revisa y confirma',
            n > 0 ? T.porRevisar(n) : leido ? 'Los leímos de tu documento. Corrige lo que no esté bien.' : LINEA_NORMA,
            leido ? 'Paso 2 de 2' : undefined,
          )}
          {contexto === 'compra' && miniatura}
          <fieldset className="cw-reg-grupo">
            <legend>Documento</legend>
            {camposDocumento}
            {camposExpedicion}
            {camposNacimiento}
            {camposNombre}
          </fieldset>
          <fieldset className="cw-reg-grupo">
            <legend>Dónde vives y contacto</legend>
            {camposContacto}
          </fieldset>
          {avisoGuardar}
          {botonFinal(
            'Confirmar',
            faltan.length > 0,
            leido && (
              <button type="button" className="cl-btn cl-btn--secundario" onClick={() => irA('elegir')}>
                Escanear de nuevo
              </button>
            ),
          )}
        </form>
      );
      break;
    }

    case 'manual': {
      const delPaso = CAMPOS_PASO[paso - 1] ?? [];
      const bloquear = faltan.some((c) => c !== 'terminos' && delPaso.includes(c)) || (paso === 4 && faltan.includes('terminos'));
      const [, pregunta, apoyo] = PASOS_MANUAL[paso - 1] ?? PASOS_MANUAL[0];
      cuerpo = (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            continuarManual();
          }}
        >
          <BarraPasos paso={paso} />
          {encabezado(pregunta, apoyo)}
          <div className="cw-reg-campos">
            {paso === 1 && (
              <>
                {camposDocumento}
                {camposExpedicion}
              </>
            )}
            {paso === 2 && camposNombre}
            {paso === 3 && camposNacimiento}
            {paso === 4 && camposContacto}
          </div>
          {avisoGuardar}
          {botonFinal(
            paso === 4 ? 'Terminar' : 'Continuar',
            bloquear,
            <>
              {paso > 1 && (
                <button
                  type="button"
                  className="cl-btn cl-btn--secundario"
                  onClick={() => {
                    setErrores({});
                    setPaso(paso - 1);
                  }}
                >
                  Atrás
                </button>
              )}
              <button type="button" className="cl-enlace" onClick={() => irA('elegir')}>
                Prefiero escanear
              </button>
            </>,
          )}
        </form>
      );
      break;
    }

    case 'en-uso':
      return <DocumentoEnUso cedula={datos.tipoIdentificacion === 'CC'} alSoltar={alMenor} />;

    case 'menor':
      return (
        <div role="alert">
          <EstadoCentrado
            tono="vacio"
            nivel={1}
            icono="info"
            titulo="Aún no puedes comprar"
            texto="Para comprar en Clover debes ser mayor de edad. Cuando cumplas 18, aquí te esperamos."
            acciones={
              <Link className="cl-btn" href="/descubrir">
                Ir a Descubrir
              </Link>
            }
          />
        </div>
      );

    case 'recordatorio':
      cuerpo = (
        <>
          {encabezado('¿Tus datos siguen igual?', textoRecordatorio(parametros))}
          {guardados && (
            <div className="cw-tarjeta cw-reg-iguales">
              <Filas
                filas={[
                  ['Nombre', nombreCompleto(guardados)],
                  [TIPOS_IDENTIFICACION[guardados.tipoIdentificacion], guardados.numeroIdentificacion],
                  ['Vives en', `${guardados.municipio.nombre}, ${guardados.municipio.departamento}`],
                  ['Dirección', guardados.direccion ?? ''],
                  ['Correo', guardados.correo],
                  ['Celular', formatoCelular(guardados.celular)],
                ]}
              />
            </div>
          )}
          {avisoGuardar}
          <div className="cw-com__acciones">
            <button className="cl-btn" type="button" disabled={guardando} onClick={() => void confirmarVigentes()}>
              {guardando ? T.guardando : 'Sí, siguen igual'}
            </button>
            <button className="cl-btn cl-btn--secundario" type="button" disabled={guardando} onClick={actualizar}>
              Actualizar
            </button>
          </div>
        </>
      );
      break;

    case 'resumen':
      cuerpo = (
        <>
          {encabezado(
            'Tus datos de registro',
            estado?.confirmadoEn && estado.vence ? T.confirmados(fechaCorta(estado.confirmadoEn.slice(0, 10)), fechaCorta(estado.vence.slice(0, 10))) : LINEA_NORMA,
          )}
          {guardados && <ResumenRegistro datos={guardados} />}
          <div className="cw-com__acciones">
            <button className="cl-btn" type="button" onClick={actualizar}>
              Actualizar mis datos
            </button>
          </div>
        </>
      );
      break;
  }

  const formulario = (
    <div className="cw-reg">
      {cuerpo}
      <VisorCamara
        abierto={visor !== null}
        modo={visor ?? 'frente'}
        para="registro"
        alCerrar={() => setVisor(null)}
        alCapturar={(url, ref) => {
          setVisor(null);
          if (visor === 'frente') {
            setFotos({ frente: { url, ref } });
            irA('reverso');
          } else {
            setFotos((f) => ({ ...f, respaldo: { url, ref } }));
            if (fotos.frente?.ref) void leer(fotos.frente.ref, ref);
          }
        }}
        textoSalida="Subir una foto"
        alSalida={() => {
          setVisor(null);
          aSubir();
        }}
      />
    </div>
  );
  // En la compra, al lado va el resumen de la compra (lo pone la página).
  if (contexto === 'compra') return formulario;
  return (
    <div className="cw-com">
      {formulario}
      <aside className="cw-com__lado" aria-label="Sobre tus datos">
        {lado}
      </aside>
    </div>
  );
}

const nombreCompleto = (d: DatosJugador) => [d.primerNombre, d.segundoNombre, d.primerApellido, d.segundoApellido].filter(Boolean).join(' ');
