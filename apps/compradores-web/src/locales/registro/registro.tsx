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
import Link from 'next/link';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  CAMPOS_LECTURA,
  documentoQueVence,
  ErrorDatos,
  GENEROS,
  TIPOS_IDENTIFICACION,
  camposPorRevisar,
  datosDesdeLectura,
  esMayorDeEdad,
  formatoCelular,
  limpiarCelular,
  validarDatosJugador,
  type BorradorJugador,
  type CampoLectura,
  type Comprador,
  type DatosJugador,
  type ErroresJugador,
  type EstadoRegistro,
  type ParametrosCompra,
  type Genero,
  type LecturaDocumento,
  type TipoIdentificacion,
} from '@clover/datos-compradores';
import { Icono } from '@/locales';
import { useRepositorio } from '@/datos/proveedor';
import { useParametros } from '@/datos/parametros';
import { Aviso, SimboloGirando } from '@/locales/f1/comun';
import { VisorCamara } from '@/locales/f2/camara';
import { ZonaCarga } from '@/locales/f2/carga';
import { CampoFecha, CampoLista, CampoLugar, CampoTexto, fechaCorta } from './campos';
import { SeccionMunicipio } from './municipio';
import { guardarBorrador, leerBorrador } from '@/locales/borrador';

export type Simulacion = 'completa' | 'parcial' | 'ilegible';
/** «Cada 12 meses te pedimos confirmarlos…», con el plazo de los parámetros (`jugador_actualizacion_meses`). */
export function textoRecordatorio(p: ParametrosCompra | null): string {
  return p
    ? `Cada ${p.textos.actualizacionJugador} te pedimos confirmarlos, como pide la norma.`
    : 'Cada cierto tiempo te pedimos confirmarlos, como pide la norma.';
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
  | 'leyendo'
  | 'ilegible'
  | 'confirmacion'
  | 'parcial'
  | 'manual'
  | 'menor'
  | 'recordatorio'
  | 'resumen';

/** Línea honesta del registro (texto del usuario). */
export const LINEA_NORMA = 'Estos datos los exige la norma de rifas de Colombia. Se piden una sola vez.';

// [pendiente de comp/] textos nuevos del registro. Son del usuario: «Completa tu registro», «Escanea tu
// cédula», «Sube una foto», «Prefiero escribirlos», «Leyendo tu cédula…», «Revisa este dato», la línea de
// la norma, el mensaje de menor de edad, «¿Tus datos siguen igual?», «Sí, siguen igual», «Actualizar»,
// «Permite el acceso a la cámara en tu navegador.», «Intentar de nuevo» y «Simular lectura».
const T = {
  escanearAyuda: 'Con la cámara: lees el frente y el reverso.',
  subirAyuda: 'Una foto de cada lado de tu documento.',
  escribirAyuda: 'Llenas los datos a mano en 4 pasos.',
  fotos: 'Usamos las fotos solo para leer tus datos y verificar que eres tú.',
  camaraTitulo: 'Vamos a usar tu cámara',
  camaraTexto: 'Tu navegador te va a pedir permiso. Solo la usamos para tomar la foto de tu cédula, por los dos lados.',
  camaraAbrir: 'Abrir la cámara',
  reversoTitulo: 'Ahora, el reverso',
  reversoTexto: 'Atrás están la fecha y el lugar de nacimiento y de expedición.',
  frenteListo: 'Frente listo',
  reversoEscanear: 'Escanear el reverso',
  reversoSubir: 'Sube el reverso',
  sinReverso: 'Mi documento no tiene reverso',
  subirTitulo: 'Sube una foto del frente',
  subirFormato: 'JPG o PNG, hasta 10 MB.',
  formato: 'Sube una foto en JPG o PNG.',
  ilegibleTitulo: 'No pudimos leer tu documento',
  ilegibleTexto: 'Prueba con más luz, sin reflejos y con el documento completo dentro de la foto.',
  errorLectura: 'No pudimos leer tu documento. Revisa tu conexión e inténtalo de nuevo.',
  confirmarTitulo: 'Revisa tus datos',
  confirmarTexto: 'Los leímos de tu documento. Corrige lo que no esté bien.',
  porRevisar: (n: number) => (n === 1 ? 'Revisa el dato marcado.' : `Revisa los ${n} datos marcados.`),
  escanearOtra: 'Escanear de nuevo',
  confirmar: 'Confirmar mis datos',
  guardando: 'Guardando…',
  faltan: 'Completa los datos marcados para continuar.',
  errorGuardar: 'No pudimos guardar tus datos. Revisa tu conexión e inténtalo de nuevo.',
  continuar: 'Continuar',
  atras: 'Atrás',
  contacto: 'Contacto',
  correoCuenta: 'Es el correo de tu cuenta.',
  celularAyuda: '10 cifras, empieza por 3.',
  direccionAyuda: 'Calle o carrera y número, por ejemplo Calle 10 # 43A-30.',
  autoriza: 'Autorizo el tratamiento de mis datos personales según la',
  politica: 'Política de tratamiento de datos',
  terminos: 'Términos y condiciones',
  menorTexto: 'Cuando cumplas 18, aquí te esperamos.',
  irDescubrir: 'Ir a Descubrir',

  confirmados: (f: string, v: string) => `Los confirmaste el ${f}. Te pediremos revisarlos de nuevo el ${v}.`,
  actualizarMis: 'Actualizar mis datos',
  menorAviso: 'Revisa la fecha de nacimiento.',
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

const PASOS_MANUAL = ['Tu documento', 'Tu nombre', 'Tu nacimiento', 'Dónde vives y contacto'] as const;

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

/** Imagen de la cámara (data URL) como Blob para el lector. */
function blobDe(dataUrl: string): Blob {
  const [cabeza = '', cuerpo = ''] = dataUrl.split(',');
  const tipo = /data:([^;]+)/.exec(cabeza)?.[1] ?? 'image/jpeg';
  const binario = atob(cuerpo);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i += 1) bytes[i] = binario.charCodeAt(i);
  return new Blob([bytes], { type: tipo });
}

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
  const nombre = [datos.primerNombre, datos.segundoNombre, datos.primerApellido, datos.segundoApellido].filter(Boolean).join(' ');
  const grupo = (titulo: string, filas: [string, ReactNode, boolean?][]) => (
    <section className="cw-reg-resumen__grupo" aria-label={titulo}>
      <h3 className="cl-h3">{titulo}</h3>
      <dl className="cl-datos cw-f1-m12">
        {filas.map(([t, v, mono]) => (
          <div key={t}>
            <dt>{t}</dt>
            <dd className={mono ? 'cl-dato' : undefined}>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
  return (
    <div className="cw-reg-resumen">
      {grupo('Documento', [
        ['Tipo', TIPOS_IDENTIFICACION[datos.tipoIdentificacion]],
        ['Número', datos.numeroIdentificacion, true],
        ...(documentoQueVence(datos.tipoIdentificacion) && datos.vencimientoDocumento
          ? ([['Vence', fechaCorta(datos.vencimientoDocumento), true]] as [string, ReactNode, boolean][])
          : []),
      ])}
      {grupo('Nombre', [
        ['Nombre completo', nombre],
        ['Género', GENEROS[datos.genero]],
      ])}
      {grupo('Nacimiento', [
        ['Fecha', fechaCorta(datos.fechaNacimiento), true],
        ['Lugar', datos.lugarNacimiento.texto],
      ])}
      {grupo('Expedición', [
        ['Fecha', fechaCorta(datos.fechaExpedicion), true],
        ['Lugar', datos.lugarExpedicion.texto],
      ])}
      {grupo('Dónde vives', [
        ['Departamento', datos.municipio.departamento],
        [
          'Municipio',
          <>
            {datos.municipio.nombre} <span className="cl-dato cl-texto-2">· {datos.municipio.codigoDane}</span>
          </>,
        ],
        ['Dirección', datos.direccion ?? ''],
      ])}
      {grupo('Contacto', [
        ['Correo', datos.correo, true],
        ['Celular', formatoCelular(datos.celular), true],
      ])}
    </div>
  );
}

/** Barra de avance del camino manual (`cl-pasos-barra`): «Paso 2 de 4» (el título del paso va debajo). */
function BarraPasos({ paso }: { paso: number }) {
  return (
    <div className="cl-pasos-barra cw-f1-m24">
      <div className="cl-pasos-barra__segmentos" aria-hidden="true">
        {PASOS_MANUAL.map((p, i) => (
          <span key={p} className={i + 1 < paso ? 'is-hecho' : i + 1 === paso ? 'is-actual' : undefined} />
        ))}
      </div>
      <p className="cl-pasos-barra__texto">
        Paso {paso} de {PASOS_MANUAL.length}
      </p>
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
  /** Muestra «Simular lectura» (solo con la banda de ensayo). */
  ensayo?: boolean;
  /** Pantalla para revisar el diseño (`?vista=`). */
  vista?: VistaRegistro | null;
  pasoManual?: number;
  /** Antes de guardar (cuenta nueva: crear la cuenta con estos datos). */
  antesDeGuardar?: (d: DatosJugador) => Promise<void>;
  alTerminar: (e: EstadoRegistro) => void;
  /** Al llegar a la pantalla de menor de edad (en compra: liberar la reserva). */
  alMenor?: () => void;
  /** Contenido bajo el título (el temporizador en celular). */
  bajoTitulo?: ReactNode;
}

export function RegistroJugador({
  contexto,
  comprador,
  estado,
  cuentaNueva,
  ensayo,
  vista,
  pasoManual,
  antesDeGuardar,
  alTerminar,
  alMenor,
  bajoTitulo,
}: PropsRegistro) {
  const repo = useRepositorio();
  const parametros = useParametros();
  const uid = useId();
  const base = useMemo(() => baseDesdeCuenta(comprador), [comprador]);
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
  const [origen, setOrigen] = useState<'camara' | 'archivo'>('camara');
  const [frente, setFrente] = useState<Blob | null>(null);
  const [visor, setVisor] = useState<'frente' | 'respaldo' | null>(null);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [errorLectura, setErrorLectura] = useState(false);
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
  const leerRef = useRef<(f: Blob, r?: Blob) => Promise<void>>(async () => undefined);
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

  const leer = async (f: Blob, r?: Blob) => {
    setPantalla('leyendo');
    setErrorLectura(false);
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
      if (!(e instanceof ErrorDatos && e.codigo === 'documento_ilegible')) setErrorLectura(true);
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
    window.setTimeout(() => {
      const el = document.getElementById(`${uid}-${primero}`) ?? document.getElementById(`${uid}-${primero}-titulo`);
      el?.focus();
    }, 0);
  };

  const esMenor = (d: BorradorJugador) => Boolean(d.fechaNacimiento && /^\d{4}-\d{2}-\d{2}$/.test(d.fechaNacimiento) && !esMayorDeEdad(d.fechaNacimiento));

  const guardar = async () => {
    const completo = { ...datos, autorizaDatos: datos.autorizaDatos === true } as DatosJugador;
    if (esMenor(completo)) return irA('menor');
    const e = validarDatosJugador(completo);
    if (Object.keys(e).length) {
      setErrores(e);
      enfocarPrimero(Object.keys(e) as (keyof DatosJugador)[]);
      return;
    }
    setGuardando(true);
    setErrorGuardar(false);
    try {
      const listos: DatosJugador = { ...completo, celular: limpiarCelular(completo.celular), correo: completo.correo.trim() };
      await antesDeGuardar?.(listos);
      const nuevo = await repo.guardarDatosJugador(listos);
      terminar(nuevo);
    } catch (err) {
      if (err instanceof ErrorDatos && err.codigo === 'menor_de_edad') irA('menor');
      else if (err instanceof ErrorDatos && err.codigo === 'documento_vencido') {
        setErrores({ vencimientoDocumento: err.message || 'Tu documento está vencido.' });
        enfocarPrimero(['vencimientoDocumento']);
      } else if (err instanceof ErrorDatos && (err.codigo === 'documento_en_uso' || /documento/i.test(err.message))) {
        // El documento ya tiene otra cuenta (mismo texto que C5).
        setErrores({ numeroIdentificacion: 'Este documento ya tiene una cuenta. Ingresa con el celular o el correo de esa cuenta.' });
        enfocarPrimero(['numeroIdentificacion']);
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
    if (paso === 3 && esMenor(completo)) return irA('menor');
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
      <div className="cw-f1-dos cw-reg-fila">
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
        <div className="cw-f1-dos cw-reg-fila">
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
    <div className="cw-f1-dos cw-reg-fila">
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
      <div className="cw-f1-dos cw-reg-fila">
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
      <div className="cw-f1-dos cw-reg-fila">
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
      <div className="cw-f1-dos cw-reg-fila">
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
    <div className="cw-f1-dos cw-reg-fila">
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
  const correoCuenta = Boolean(comprador?.correo);
  const camposContacto = (
    <>
      <SeccionMunicipio
        id={id('municipio')}
        valor={datos.municipio}
        alCambiar={(m) => cambiar('municipio', m)}
        error={errores.municipio}
        deshabilitado={guardando}
      >
        <div className="cw-reg-fila">
          <CampoTexto
            id={id('direccion')}
            etiqueta="Dirección de residencia"
            valor={datos.direccion ?? ''}
            alCambiar={(v) => cambiar('direccion', v)}
            autocompletar="street-address"
            ayuda={T.direccionAyuda}
            deshabilitado={guardando}
            {...marca('direccion')}
          />
        </div>
      </SeccionMunicipio>
      <section className="cw-reg-grupo" aria-labelledby={id('contacto-titulo')}>
        <h3 className="cl-h3" id={id('contacto-titulo')}>
          {T.contacto}
        </h3>
        <div className="cw-f1-dos cw-reg-fila">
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
            ayuda={T.celularAyuda}
            deshabilitado={guardando}
            {...marca('celular')}
          />
          {correoCuenta ? (
            <div className="cl-campo is-deshabilitado">
              <label className="cl-campo__etiqueta" htmlFor={id('correo')}>
                Correo electrónico
              </label>
              <div className="cl-entrada cl-entrada--mono">
                <input id={id('correo')} type="email" readOnly value={datos.correo ?? ''} aria-describedby={id('correo-nota')} />
              </div>
              <p className="cl-campo__ayuda" id={id('correo-nota')}>
                {T.correoCuenta}
              </p>
            </div>
          ) : (
            <CampoTexto
              id={id('correo')}
              etiqueta="Correo electrónico"
              valor={datos.correo ?? ''}
              alCambiar={(v) => cambiar('correo', v)}
              tipo="email"
              modo="email"
              autocompletar="email"
              deshabilitado={guardando}
              {...marca('correo')}
            />
          )}
        </div>
      </section>
      <div className="cw-f1-col cw-f1-casillas cw-f1-m16">
        {cuentaNueva && (
          <label className="cl-casilla">
            <input id={id('terminos')} type="checkbox" checked={terminos} disabled={guardando} onChange={(e) => setTerminos(e.target.checked)} />
            <span className="cl-casilla__texto">
              Acepto los{' '}
              <a className="cl-enlace" href="/ejemplo/terminos.pdf" target="_blank" rel="noreferrer">
                {T.terminos}
              </a>
              .
            </span>
          </label>
        )}
        <div className="cw-f1-col">
          <label className={`cl-casilla${errores.autorizaDatos ? ' is-error' : ''}`}>
            <input
              id={id('autorizaDatos')}
              type="checkbox"
              checked={datos.autorizaDatos === true}
              disabled={guardando}
              aria-invalid={errores.autorizaDatos ? true : undefined}
              aria-describedby={errores.autorizaDatos ? id('autorizaDatos-nota') : undefined}
              onChange={(e) => cambiar('autorizaDatos', e.target.checked)}
            />
            <span className="cl-casilla__texto">
              {T.autoriza}{' '}
              <a className="cl-enlace" href="/ejemplo/tratamiento-de-datos.pdf" target="_blank" rel="noreferrer">
                {T.politica}
              </a>
              .
            </span>
          </label>
          {errores.autorizaDatos && (
            <p className="cl-campo__error" id={id('autorizaDatos-nota')}>
              <Icono nombre="alerta" tam={16} />
              {errores.autorizaDatos}
            </p>
          )}
        </div>
      </div>
    </>
  );

  const faltan = camposVacios(datos, cuentaNueva ? terminos : undefined);
  const idFaltan = id('faltan');
  const botonFinal = (texto: string, al: () => void, bloquear: boolean) => (
    <div className="cw-f1-final-movil cw-reg-final">
      {bloquear && (
        <p className="cl-pie cl-texto-2" id={idFaltan}>
          {T.faltan}
        </p>
      )}
      <button
        className="cl-btn cw-reg-boton"
        type="submit"
        disabled={bloquear || guardando}
        aria-describedby={bloquear ? idFaltan : undefined}
        onClick={(e) => {
          e.preventDefault();
          al();
        }}
      >
        {guardando ? T.guardando : texto}
      </button>
    </div>
  );
  const avisoGuardar = errorGuardar && (
    <Aviso tipo="error" className="cw-f1-m16">
      {T.errorGuardar}
    </Aviso>
  );

  const h1 = contexto === 'compra' || !estado?.completo ? 'Completa tu registro' : 'Tus datos de registro';
  const encabezado = (sub?: string, texto?: ReactNode) => (
    <>
      <h1 className="cl-h2 cw-reg-h1" ref={sub ? undefined : titulo} tabIndex={-1}>
        {h1}
      </h1>
      {bajoTitulo}
      <p className="cl-cuerpo cl-texto-2 cw-f1-m8">{LINEA_NORMA}</p>
      {sub && (
        <h2 className="cl-h3 cw-f1-m24 cw-reg-h2" ref={titulo} tabIndex={-1}>
          {sub}
        </h2>
      )}
      {texto && <p className="cl-cuerpo cl-texto-2 cw-f1-m8">{texto}</p>}
    </>
  );

  // ---- Pantallas -------------------------------------------------------------------------------
  let cuerpo: ReactNode;
  switch (pantalla) {
    case 'elegir':
      cuerpo = (
        <>
          {encabezado()}
          <div className="cw-f1-medios cw-f1-m24" role="group" aria-label="Cómo quieres llenar tus datos">
            <button type="button" className="cw-f1-medio cw-f1-medio--fila cw-reg-opcion" onClick={() => {
                setOrigen('camara');
                irA('camara');
              }}>
              <span className="cl-icono-caja">
                <Icono nombre="camara" />
              </span>
              <span>
                <b>Escanea tu cédula</b>
                <small>{T.escanearAyuda}</small>
              </span>
              <Icono nombre="adelante" />
            </button>
            <label className="cw-f1-medio cw-reg-opcion">
              <span className="cl-icono-caja">
                <Icono nombre="subir" />
              </span>
              <span>
                <b>Sube una foto</b>
                <small>{T.subirAyuda}</small>
              </span>
              <Icono nombre="adelante" />
              <input
                className="cl-oculto"
                type="file"
                accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                aria-describedby={errorArchivo ? id('archivo-nota') : undefined}
                onChange={(e) => {
                  const f = e.currentTarget.files?.[0];
                  e.currentTarget.value = '';
                  if (!f) return;
                  if (!/^image\/(jpeg|png)$/.test(f.type) && !/\.(jpe?g|png)$/i.test(f.name)) return setErrorArchivo(T.formato);
                  setErrorArchivo(null);
                  setOrigen('archivo');
                  setFrente(f);
                  irA('reverso');
                }}
              />
            </label>
            <button type="button" className="cw-f1-medio cw-f1-medio--fila cw-reg-opcion" onClick={() => {
                setPaso(1);
                irA('manual');
              }}>
              <span className="cl-icono-caja">
                <Icono nombre="editar" />
              </span>
              <span>
                <b>Prefiero escribirlos</b>
                <small>{T.escribirAyuda}</small>
              </span>
              <Icono nombre="adelante" />
            </button>
          </div>
          {errorArchivo && (
            <p className="cl-campo__error cw-f1-m8" id={id('archivo-nota')} role="alert">
              <Icono nombre="alerta" tam={16} />
              {errorArchivo}
            </p>
          )}
          <p className="cw-f1-nota cw-f1-m16">
            <Icono nombre="candado" />
            <span>{T.fotos}</span>
          </p>
          {ensayo && (
            <fieldset className="cw-f1-pasarela__simulada cw-reg-simular cw-f1-m24">
              <legend className="cl-oculto">Simular lectura</legend>
              <span aria-hidden="true">Simular lectura:</span>
              {(['completa', 'parcial', 'ilegible'] as const).map((s, i) => (
                <label key={s} className="cw-reg-simular__opcion">
                  {i > 0 && <span aria-hidden="true">·</span>}
                  <input type="radio" name={id('simular')} checked={simular === s} onChange={() => setSimular(s)} />
                  {s}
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
          {encabezado(T.camaraTitulo, T.camaraTexto)}
          <div className="cw-reg-acciones cw-f1-m24">
            <button
              type="button"
              className="cl-btn"
              onClick={async () => {
                const medios = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
                if (!medios?.getUserMedia) return irA('negada');
                try {
                  const s = await medios.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
                  s.getTracks().forEach((t) => t.stop());
                  setVisor('frente');
                } catch {
                  irA('negada');
                }
              }}
            >
              <Icono nombre="camara" />
              {T.camaraAbrir}
            </button>
            <button type="button" className="cl-btn cl-btn--texto" onClick={() => irA('elegir')}>
              {T.atras}
            </button>
          </div>
        </>
      );
      break;

    case 'negada':
      cuerpo = (
        <>
          {encabezado()}
          <div className="cw-reg-negada cw-f1-m24" role="alert">
            <span className="cl-icono-caja">
              <Icono nombre="camara" />
            </span>
            <h2 className="cl-h3" ref={titulo} tabIndex={-1}>
              Permite el acceso a la cámara en tu navegador.
            </h2>
          </div>
          <div className="cw-reg-acciones cw-f1-m16">
            <button type="button" className="cl-btn cl-btn--secundario" onClick={() => irA('camara')}>
              Intentar de nuevo
            </button>
            <label className="cl-btn cl-btn--secundario cw-reg-subir">
              <Icono nombre="subir" />
              Sube una foto
              <input
                className="cl-oculto"
                type="file"
                accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                onChange={(e) => {
                  const f = e.currentTarget.files?.[0];
                  e.currentTarget.value = '';
                  if (!f) return;
                  setOrigen('archivo');
                  setFrente(f);
                  irA('reverso');
                }}
              />
            </label>
            <button type="button" className="cl-btn cl-btn--texto" onClick={() => {
                setPaso(1);
                irA('manual');
              }}>
              Prefiero escribirlos
            </button>
          </div>
        </>
      );
      break;

    case 'reverso':
      cuerpo = (
        <>
          {encabezado(T.reversoTitulo, T.reversoTexto)}
          <p className="cw-reg-listo cw-f1-m16">
            <Icono nombre="check-circulo" />
            {T.frenteListo}
          </p>
          {origen === 'camara' ? (
            <div className="cw-reg-acciones cw-f1-m24">
              <button type="button" className="cl-btn" onClick={() => setVisor('respaldo')}>
                <Icono nombre="camara" />
                {T.reversoEscanear}
              </button>
            </div>
          ) : (
            <div className="cw-f1-m24">
              <ZonaCarga
                titulo={T.reversoSubir}
                ayuda={T.subirFormato}
                icono="cedula"
                alElegir={([f]) => {
                  if (!f) return;
                  if (!/^image\/(jpeg|png)$/.test(f.type) && !/\.(jpe?g|png)$/i.test(f.name)) return setErrorArchivo(T.formato);
                  setErrorArchivo(null);
                  if (frente) void leer(frente, f);
                }}
                descrita={errorArchivo ? id('archivo-nota') : undefined}
              />
              {errorArchivo && (
                <p className="cl-campo__error cw-f1-m8" id={id('archivo-nota')} role="alert">
                  <Icono nombre="alerta" tam={16} />
                  {errorArchivo}
                </p>
              )}
            </div>
          )}
          <button type="button" className="cl-btn cl-btn--texto cw-f1-m8 cw-reg-alinear" onClick={() => frente && void leer(frente)}>
            {T.sinReverso}
          </button>
        </>
      );
      break;

    case 'leyendo':
      cuerpo = (
        <>
          {encabezado()}
          <div className="cw-reg-leyendo cw-f1-m24" role="status" aria-live="polite">
            <SimboloGirando />
            <p className="cl-h3">Leyendo tu cédula…</p>
          </div>
        </>
      );
      break;

    case 'ilegible':
      cuerpo = (
        <>
          {encabezado(errorLectura ? undefined : T.ilegibleTitulo)}
          <Aviso tipo="error" className="cw-f1-m16">
            {errorLectura ? T.errorLectura : T.ilegibleTexto}
          </Aviso>
          <div className="cw-reg-acciones cw-f1-m24">
            <button type="button" className="cl-btn cl-btn--secundario" onClick={() => irA('elegir')}>
              Intentar de nuevo
            </button>
            <button type="button" className="cl-btn cl-btn--texto" onClick={() => {
                setPaso(1);
                irA('manual');
              }}>
              Prefiero escribirlos
            </button>
          </div>
        </>
      );
      break;

    case 'confirmacion': {
      const n = porRevisar.size;
      cuerpo = (
        <form
          className="cw-f1-col"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          {encabezado(T.confirmarTitulo, leido ? T.confirmarTexto : undefined)}
          {n > 0 && (
            <Aviso className="cw-f1-m16">
              <b>{T.porRevisar(n)}</b>
            </Aviso>
          )}
          <fieldset className="cw-reg-grupo">
            <legend className="cl-h3">Documento</legend>
            {camposDocumento}
          </fieldset>
          <fieldset className="cw-reg-grupo">
            <legend className="cl-h3">Nombre</legend>
            {camposNombre}
          </fieldset>
          <fieldset className="cw-reg-grupo">
            <legend className="cl-h3">Nacimiento</legend>
            {camposNacimiento}
          </fieldset>
          <fieldset className="cw-reg-grupo">
            <legend className="cl-h3">Expedición</legend>
            {camposExpedicion}
          </fieldset>
          {camposContacto}
          {avisoGuardar}
          {botonFinal(T.confirmar, () => void guardar(), faltan.length > 0)}
          {leido && (
            <button type="button" className="cl-btn cl-btn--texto cw-f1-m8 cw-reg-alinear" onClick={() => irA('elegir')}>
              {T.escanearOtra}
            </button>
          )}
        </form>
      );
      break;
    }

    case 'manual': {
      const delPaso = CAMPOS_PASO[paso - 1] ?? [];
      const bloquear = faltan.some((c) => c !== 'terminos' && delPaso.includes(c)) || (paso === 4 && faltan.includes('terminos'));
      cuerpo = (
        <form
          className="cw-f1-col"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            continuarManual();
          }}
        >
          {encabezado()}
          <BarraPasos paso={paso} />
          <h2 className="cl-h3 cw-f1-m24 cw-reg-h2" ref={titulo} tabIndex={-1}>
            {PASOS_MANUAL[paso - 1]}
          </h2>
          {paso === 1 && (
            <>
              {camposDocumento}
              {camposExpedicion}
            </>
          )}
          {paso === 2 && camposNombre}
          {paso === 3 && camposNacimiento}
          {paso === 4 && camposContacto}
          {avisoGuardar}
          {botonFinal(paso === 4 ? T.confirmar : T.continuar, continuarManual, bloquear)}
          <button
            type="button"
            className="cl-btn cl-btn--texto cw-f1-m8 cw-reg-alinear"
            onClick={() => {
              setErrores({});
              if (paso === 1) irA('elegir');
              else setPaso(paso - 1);
            }}
          >
            {T.atras}
          </button>
        </form>
      );
      break;
    }

    case 'menor':
      cuerpo = (
        <div className="cw-f1-estado-zona cw-reg-menor" role="alert">
          <span className="cl-icono-caja">
            <Icono nombre="info" />
          </span>
          <h1 className="cl-h2" ref={titulo} tabIndex={-1}>
            Para comprar en Clover debes ser mayor de edad.
          </h1>
          <p className="cl-cuerpo cl-texto-2">{T.menorTexto}</p>
          <Link className="cl-btn" href="/descubrir">
            {T.irDescubrir}
          </Link>
        </div>
      );
      break;

    case 'recordatorio':
      cuerpo = (
        <>
          <h1 className="cl-h2 cw-reg-h1" ref={titulo} tabIndex={-1}>
            ¿Tus datos siguen igual?
          </h1>
          {bajoTitulo}
          <p className="cl-cuerpo cl-texto-2 cw-f1-m8">{textoRecordatorio(parametros)}</p>
          {guardados && (
            <div className="cw-f1-m24">
              <ResumenRegistro datos={guardados} />
            </div>
          )}
          {avisoGuardar}
          <div className="cw-f1-final-movil cw-reg-final">
            <div className="cw-reg-acciones">
              <button className="cl-btn" type="button" disabled={guardando} onClick={() => void confirmarVigentes()}>
                {guardando ? T.guardando : 'Sí, siguen igual'}
              </button>
              <button
                className="cl-btn cl-btn--secundario"
                type="button"
                disabled={guardando}
                onClick={() => {
                  setDatos({ ...(guardados ?? base) });
                  setPorRevisar(new Set());
                  setLeido(false);
                  irA('confirmacion');
                }}
              >
                Actualizar
              </button>
            </div>
          </div>
        </>
      );
      break;

    case 'resumen':
      cuerpo = (
        <>
          <h1 className="cl-h2 cw-reg-h1" ref={titulo} tabIndex={-1}>
            {h1}
          </h1>
          <p className="cl-cuerpo cl-texto-2 cw-f1-m8">
            {estado?.confirmadoEn && estado.vence ? T.confirmados(fechaCorta(estado.confirmadoEn.slice(0, 10)), fechaCorta(estado.vence.slice(0, 10))) : LINEA_NORMA}
          </p>
          {guardados && (
            <div className="cw-f1-m24">
              <ResumenRegistro datos={guardados} />
            </div>
          )}
          <div className="cw-reg-acciones cw-f1-m32">
            <button
              className="cl-btn cl-btn--secundario"
              type="button"
              onClick={() => {
                setDatos({ ...(guardados ?? base) });
                setPorRevisar(new Set());
                setLeido(false);
                irA('confirmacion');
              }}
            >
              {T.actualizarMis}
            </button>
          </div>
        </>
      );
      break;
  }

  return (
    <div className={`cw-f1-form cw-f1-col cw-reg is-${pantalla}`}>
      {cuerpo}
      <VisorCamara
        abierto={visor !== null}
        modo={visor ?? 'frente'}
        alCerrar={() => setVisor(null)}
        alCapturar={(foto) => {
          const blob = blobDe(foto);
          const lado = visor;
          setVisor(null);
          if (lado === 'frente') {
            setFrente(blob);
            irA('reverso');
          } else if (frente) void leer(frente, blob);
        }}
        textoSalida="Sube una foto"
        alSalida={() => {
          setVisor(null);
          irA('elegir');
        }}
      />
    </div>
  );
}
