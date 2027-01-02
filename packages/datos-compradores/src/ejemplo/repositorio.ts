/**
 * Repositorio de ejemplo: todo en memoria, con la historia de Laura (ver `diseno/comp/CONTEXTO.md`).
 * Cada instancia clona los datos y es independiente. No escribe en ningún servicio.
 */
import { buscarEnEjemplo } from './busqueda';
import { buscarEn, halladaDe, NADA_HALLADO, type RifadorHallado, type RifaHallada } from '../logica/busqueda';
import {
  ErrorDatos,
  MAXIMO_NUMEROS_POR_CONSULTA,
  type BloqueNumeros,
  type BoletoConRifa,
  type DatosRegistro,
  type ElementoDescubrir,
  type FiltroPreguntas,
  type FiltroRifas,
  type OpcionesPremio,
  type OpcionesLectura,
  type OpcionesPago,
  type OpcionesReserva,
  type OpcionesVerificacion,
  type RangoNumeros,
  type TamanoRifa,
  type RepositorioCompradores,
} from '../repositorio';
import type { PasoVida, PruebaVida } from '@clover/tokens/prueba-vida';
import type {
  ArchivoSubido,
  Boleto,
  Departamento,
  FuenteLectura,
  EstadoColjuegos,
  EstadoRegistro,
  ImagenDocumento,
  ParametrosCompra,
  Categoria,
  Comprador,
  ConteosRifa,
  Conversacion,
  DatosCuenta,
  DatosJugador,
  Genero,
  LecturaDocumento,
  Ubicacion,
  EstadoNumero,
  EventoLinea,
  FechaISO,
  Grupo,
  Id,
  MedioPago,
  Mensaje,
  Numero,
  PerfilComprador,
  PreferenciasNotificacion,
  Pregunta,
  Privacidad,
  Reclamo,
  ReclamoCuenta,
  ReclamoCuentaDetalle,
  Reporte,
  Reserva,
  RespuestaAsistente,
  ResultadoPago,
  Rifa,
  Rifador,
  RespaldoPremio,
  TuLugar,
  VerificacionBoleto,
  GrupoResumen,
  Persona,
} from '../tipos';
import { cantidad, fecha, miles, numeroBoleto, partesColombia, pesos } from '../logica/formato';
import { AVISO_TARJETA, filtrarMensaje, pareceEnlace, pareceTarjeta, pareceTelefono } from '../logica/chat';
import { MAXIMO_NUMEROS, venceReserva, ventasAbiertas } from '../logica/reserva';
import { hashBoleto } from '../logica/hash';
import { conTextos, parametrosNorma } from '../logica/parametros';
import { documentoQueVence,
  edadEn,
  estadoRegistroDe,
  filtrarMunicipios,
  hayErrores,
  lugarDe,
  municipioMasCercano,
  soloMunicipio,
  validarDatosJugador,
  limpiarAlias,
  validarAlias,
} from '../logica/registro';
import { municipioPorCodigo, municipios as municipiosEjemplo } from './municipios';
import { crearTransparenciaEjemplo, type OpcionesTransparenciaEjemplo } from './transparencia';
import { crearControlEjemplo, type EscenaControl } from './control';
import { crearCuentaComunidadEjemplo } from './cuenta-comunidad';
import { crearVivoEjemplo, type OpcionesVivoEjemplo } from './vivo';
import {
  formatoCelular,
  limpiarCelular,
  normalizarCodigo,
  tipoContacto,
  validarCodigo,
  validarCodigoBoleto,
  validarContacto,
  validarNombre,
  validarNumeroBuscado,
  validarCelular,
  validarCorreo,
  validarPregunta,
} from '../logica/validaciones';
import {
  boletosAnulados,
  catalogoCategorias as catalogoEjemplo,
  boletos as boletosEjemplo,
  comprador as compradorEjemplo,
  comprobantesDe,
  entregasPasadas,
  reclamos as reclamosEjemplo,
  rifadores as rifadoresEjemplo,
  rifas as rifasEjemplo,
  rifasPasadas as rifasPasadasEjemplo,
  videos as videosEjemplo,
} from './catalogo';
import {
  AYUDA_CODIGO,
  boletosOcultos,
  casoAcordado,
  casoDeCombo,
  casoNuevo,
  numerosLibres,
  reclamosOcultos,
  respaldos as respaldosEjemplo,
  respaldosPremio,
  rifadoresNuevos,
  rifasNuevas as rifasNuevasEjemplo,
  todoElPais,
  rifasOcultas,
  seVendeEn,
  videosNuevos,
  viviendaCombo,
} from './tanda2-compra';
import {
  ENLACE_GRUPO_NUEVO,
  conversaciones as conversacionesEjemplo,
  grupos as gruposEjemplo,
  guionAsistente,
  mensajes as mensajesEjemplo,
  motivosReporte as motivosEjemplo,
  perfiles as perfilesEjemplo,
  preferencias as preferenciasEjemplo,
  preguntas as preguntasEjemplo,
  privacidad as privacidadEjemplo,
  detallesReclamosCuenta,
  reclamosCuenta as reclamosCuentaEjemplo,
  respuestaPorDefecto,
  mensajeSolicitud,
  seguidoresLaura,
  solicitudesGrupos,
  solicitudesRecibidas,
  vanPorLoMismo,
} from './social';

export interface OpcionesEjemplo {
  /** Espera simulada en cada llamada. Por defecto 0; las apps pasan unos 300 ms. */
  latenciaMs?: number;
  /** Reloj. Por defecto, la hora real. */
  ahora?: () => Date;
  /** Si Laura ya inició sesión. Por defecto, sí. */
  sesionIniciada?: boolean;
  /** Para mostrar C8: la pasarela simulada rechaza todos los pagos. */
  pagoRechazado?: boolean;
  /**
   * Registro del jugador (§3.3.2.1). Por defecto Laura ya lo hizo y lo confirmó el 30/11/2026.
   * - `registroPendiente`: Laura todavía no tiene el registro (como una cuenta nueva).
   * - `registroVencido`: lo confirmó el 20/11/2025: `requiereConfirmacion` es true (pantalla corta de confirmación).
   */
  registroPendiente?: boolean;
  registroVencido?: boolean;
  /** Resultado del lector simulado cuando `leerDocumento` no trae `simular`. Por defecto, `completa`. */
  lecturaDocumento?: NonNullable<OpcionesLectura['simular']>;
  /**
   * `pagar` falla con `registro_incompleto` si no hay registro y con `registro_por_actualizar` si la confirmación
   * venció (en la API lo exige el backend).
   */
  exigirRegistro?: boolean;
  /**
   * Sesión única (A-06): la próxima llamada con sesión falla una vez con `sesion_reemplazada` («abriste Clover en
   * otro dispositivo»), la sesión se cierra y se llama `alPerderSesion('reemplazada')`.
   */
  sesionReemplazada?: boolean;
  /** Como en la API: se llama cuando la sesión se pierde (`sesionReemplazada`). */
  alPerderSesion?: (motivo: 'reemplazada' | 'vencida') => void;
  /**
   * Interruptor de ventas (A-14): `true` o `{ motivo }` suspende todas las rifas; con `rifas`, solo esas.
   * Reservar y pagar fallan con `ventas_suspendidas`.
   */
  ventasSuspendidas?: boolean | { motivo?: string; rifas?: Id[] };
  /** Suma rifas con lo nuevo del servidor: un combo, una con compra mínima y una que solo se vende en Cali. */
  rifasNuevas?: boolean;
  /** Cambia parámetros de la norma (`parametros()`), p. ej. `{ reservaMinutos: 15 }`. */
  parametros?: Partial<Omit<ParametrosCompra, 'textos'>>;
  /**
   * Transparencia del sorteo (TC1–TC5): fuerza el estado del sello, el resultado del verificador o el escenario del
   * sorteo con número aleatorio, y el guion del sorteo en vivo. Ver `OpcionesTransparenciaEjemplo`.
   */
  transparencia?: OpcionesTransparenciaEjemplo;
  /** «Tu control» en un estado concreto, para mirar cada pantalla. Sin esto, libre y sin límites. */
  control?: EscenaControl;
  /** El en vivo de cada rifa en un momento concreto. Sin esto, una está al aire y otra sale el sábado. */
  vivo?: OpcionesVivoEjemplo;
}

const MENSAJE_SESION_REEMPLAZADA =
  'Abriste Clover en otro dispositivo y cerramos esta sesión. Ingresa de nuevo para seguir aquí.';
const MENSAJE_VENTAS_SUSPENDIDAS = 'Las ventas están suspendidas por ahora. Tus boletos comprados siguen vigentes.';

/** Datos de la norma de Laura (su cédula termina en 4821, como en `comprador.documentoTerminaEn`). */
function datosLaura(): DatosJugador {
  const medellin = municipioPorCodigo('05001');
  if (!medellin) throw new Error('Falta Medellín en la lista de municipios.');
  return {
    tipoIdentificacion: 'CC',
    numeroIdentificacion: '1036654821',
    primerNombre: 'Laura',
    segundoNombre: 'Marcela',
    primerApellido: 'Restrepo',
    segundoApellido: 'Gómez',
    genero: 'femenino',
    fechaNacimiento: '1994-03-17',
    lugarNacimiento: lugarDe(medellin),
    fechaExpedicion: '2012-03-27',
    lugarExpedicion: lugarDe(medellin),
    correo: 'laura@ejemplo.com',
    celular: '300 000 0000',
    municipio: soloMunicipio(medellin),
    direccion: 'Calle 00 # 00-00, apto. 000',
    autorizaDatos: true,
  };
}

/** Confirmación de los datos de Laura: el 30/11/2026, antes de su primera compra; vencida, el 20/11/2025. */
const CONFIRMADO_LAURA = '2026-11-30T10:05:00-05:00';
const CONFIRMADO_VENCIDO = '2025-11-20T10:05:00-05:00';

const PASOS_VIDA: PasoVida[] = ['frente', 'derecha', 'izquierda', 'cerca'];
const pasoDeEjemplo = (hechos: number): PruebaVida => ({
  id: 'prueba-ejemplo',
  pasos: PASOS_VIDA,
  hechos,
  siguiente: PASOS_VIDA[hechos] ?? null,
  selfie: hechos >= PASOS_VIDA.length ? 'ARC-EJEMPLO-SELFIE' : null,
});

const MENSAJE_ILEGIBLE =
  'No pudimos leer tu cédula. Toma la foto con buena luz, sin reflejos y con la cédula completa dentro del marco.';

/** Campos de `DatosJugador` que pide la norma (los que faltan en un registro sin hacer). */
const CAMPOS_OBLIGATORIOS: readonly (keyof DatosJugador)[] = [
  'tipoIdentificacion',
  'numeroIdentificacion',
  'primerNombre',
  'primerApellido',
  'genero',
  'fechaNacimiento',
  'lugarNacimiento',
  'fechaExpedicion',
  'lugarExpedicion',
  'correo',
  'celular',
  'municipio',
];

/** Nombre y tamaño de lo que la app pase como declaración (referencia, URI, Blob o `{nombre, tamano}`). */
function archivoSubido(archivo: string | ArchivoSubido | ImagenDocumento): ArchivoSubido {
  if (typeof archivo === 'string') return { nombre: archivo.split(/[\\/]/).pop() ?? archivo, tamano: 0 };
  if (typeof Blob !== 'undefined' && archivo instanceof Blob) {
    return { nombre: (archivo as Blob & { name?: string }).name ?? 'declaracion-jurada.pdf', tamano: archivo.size };
  }
  if ('uri' in archivo) return { nombre: archivo.nombre ?? archivo.uri.split(/[\\/]/).pop() ?? archivo.uri, tamano: 0 };
  const a = archivo as ArchivoSubido;
  return { nombre: a.nombre, tamano: a.tamano, ...(a.referencia ? { referencia: a.referencia } : {}) };
}

/** Código que acepta la verificación simulada (C5). */
export const CODIGO_EJEMPLO = '123456';

const MOTIVO_RECHAZO = 'La pasarela de pagos rechazó el pago. No se hizo ningún cobro.';

type EstadoReserva = 'activa' | 'pagada' | 'liberada' | 'vencida';
interface ReservaInterna extends Reserva {
  estado: EstadoReserva;
  /** Si ya es de la cuenta. Una reserva hecha sin sesión queda sin dueño hasta `asociarReserva`. */
  conDueno: boolean;
  /** Ubicación al reservar y al pagar (RQ-109). En ejemplo no se exige. */
  ubicacion?: Ubicacion;
  ubicacionPago?: Ubicacion;
}

/** Tramos de `FiltroRifas.tamano`, por cantidad de boletos (extremos incluidos). */
const TRAMOS_TAMANO: Record<TamanoRifa, [number, number]> = {
  hasta_100: [1, 100],
  hasta_1000: [101, 1000],
  hasta_10000: [1001, 10000],
  mas_de_10000: [10001, Number.POSITIVE_INFINITY],
};

// ---------------------------------------------------------------------------
// Ayudas puras
// ---------------------------------------------------------------------------

function clonar<T>(valor: T): T {
  return JSON.parse(JSON.stringify(valor)) as T;
}

/** Quita tildes y pasa a minúsculas. */
export function sinTildes(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function palabras(texto: string): string[] {
  return sinTildes(texto)
    .replace(/(\d)\.(?=\d)/g, '$1')
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length > 0);
}

/** Una clave coincide si cada una de sus palabras es el comienzo de alguna palabra del texto. */
export function coincideClave(texto: string, clave: string): boolean {
  const delTexto = palabras(texto);
  const deLaClave = palabras(clave);
  return deLaClave.length > 0 && deLaClave.every((c) => delTexto.some((p) => p.startsWith(c)));
}

/** Hash FNV-1a de 32 bits: base de las semillas deterministas. */
function hash(texto: string): number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Generador pseudoaleatorio (mulberry32) con semilla: siempre da la misma secuencia. */
/** Referencia de un intento de pago de ejemplo («PG-…», como la de la pasarela), estable para cada reserva. */
function referenciaPago(reservaId: string): string {
  return `PG-${hash(`pago-${reservaId}`).toString(36).toUpperCase().padStart(10, '0').slice(-10)}`;
}

function azarCon(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dos = (n: number) => n.toString().padStart(2, '0');

/** Fecha ISO con la zona de Colombia: «2026-11-30T10:50:00-05:00». */
function isoColombia(d: Date): FechaISO {
  const p = partesColombia(d);
  return `${p.anio}-${dos(p.mes)}-${dos(p.dia)}T${dos(p.hora)}:${dos(p.minuto)}:${dos(p.segundo)}-05:00`;
}

const DIA_MS = 24 * 60 * 60 * 1000;

// Valores del mapa de números de otros compradores.
const DISPONIBLE = 0;
const RESERVADO = 1;
const VENDIDO = 2;

function sumarDias(fechaIso: FechaISO, dias: number): FechaISO {
  return isoColombia(new Date(Date.parse(fechaIso) + dias * DIA_MS));
}

function listaConY(elementos: string[]): string {
  if (elementos.length <= 1) return elementos.join('');
  return `${elementos.slice(0, -1).join(', ')} y ${elementos[elementos.length - 1] ?? ''}`;
}

/** Fechas de autorización y salida a la venta (C15). Las de la Moto vienen de f2; las demás se suponen. */
const FECHAS_RIFA: Record<Id, { autorizada: FechaISO; enVenta: FechaISO }> = {
  'moto-yamaha-mt03': { autorizada: '2026-11-03T09:00:00-05:00', enVenta: '2026-11-05T09:00:00-05:00' },
};

// ---------------------------------------------------------------------------
// Repositorio
// ---------------------------------------------------------------------------

/** Los códigos de entrega que salen, uno distinto cada vez que se piden. */
const CODIGOS_ENTREGA = ['K7QM-4T9X', 'P3WD-8H2N', 'R6JC-5V7L'];

export function crearRepositorioEjemplo(opciones: OpcionesEjemplo = {}): RepositorioCompradores {
  const latencia = opciones.latenciaMs ?? 0;
  const ahora = opciones.ahora ?? (() => new Date());
  const pagoRechazado = opciones.pagoRechazado ?? false;
  let codigosPedidos = 0;

  // Estado en memoria, clonado para que cada instancia sea independiente.
  const suspension = opciones.ventasSuspendidas;
  const rifasIniciales = clonar(opciones.rifasNuevas ? [...rifasEjemplo, ...rifasNuevasEjemplo] : rifasEjemplo).map((r) => {
    const suspendida =
      suspension === true || (typeof suspension === 'object' && (!suspension.rifas || suspension.rifas.includes(r.id)));
    if (suspendida) {
      const motivo = typeof suspension === 'object' ? suspension.motivo : undefined;
      r.ventasSuspendidas = motivo ? { motivo } : {};
    }
    const respaldo = opciones.rifasNuevas ? respaldosEjemplo.find((x) => x.rifa.id === r.id) : undefined;
    if (respaldo) r.garantias = { ...r.garantias, poliza: '', respaldo: respaldo.codigo };
    if (opciones.rifasNuevas) r.lugar ??= clonar(todoElPais);
    return r;
  });
  /** Hash del boleto (A-09): determinista, con los datos del boleto y del sorteo. */
  const conHash = (b: Boleto): Boleto => {
    const rifa = rifasIniciales.find((r) => r.id === b.rifaId);
    return { ...b, hashBoleto: hashBoleto(b, rifa ? { loteria: rifa.loteria, fechaSorteo: rifa.fechaSorteo, autorizacion: rifa.garantias.autorizacion } : undefined) };
  };
  let reemplazoPendiente = opciones.sesionReemplazada ?? false;

  const e = {
    sesion: opciones.sesionIniciada ?? true,
    comprador: clonar(compradorEjemplo) as Comprador,
    rifas: rifasIniciales,
    rifadores: clonar(opciones.rifasNuevas ? [...rifadoresEjemplo, ...rifadoresNuevos] : rifadoresEjemplo),
    rifasPasadas: clonar(rifasPasadasEjemplo),
    videos: clonar(opciones.rifasNuevas ? [...videosEjemplo, ...videosNuevos] : videosEjemplo),
    /** Solo se abren por su id: no salen en el catálogo ni en la lista de boletos. */
    ocultos: {
      rifas: clonar(opciones.rifasNuevas ? rifasOcultas : []),
      boletos: clonar(opciones.rifasNuevas ? boletosOcultos : []),
      reclamos: clonar(opciones.rifasNuevas ? reclamosOcultos : []),
    },
    respaldosPremio: clonar(respaldosPremio) as Record<Id, RespaldoPremio>,
    boletos: clonar(boletosEjemplo).map(conHash),
    reclamos: clonar(reclamosEjemplo),
    preguntas: clonar(preguntasEjemplo),
    perfiles: clonar(perfilesEjemplo),
    privacidad: clonar(privacidadEjemplo),
    conversaciones: clonar(conversacionesEjemplo),
    mensajes: clonar([...mensajesEjemplo, mensajeSolicitud]),
    solicitudes: clonar(solicitudesRecibidas),
    solicitudesGrupos: clonar(solicitudesGrupos),
    grupos: clonar(gruposEjemplo),
    preferencias: clonar(preferenciasEjemplo),
    permisoNotificaciones: 'concedido' as const,
    reclamosCuenta: clonar(reclamosCuentaEjemplo),
    detallesReclamos: clonar(detallesReclamosCuenta),
    reservas: new Map<Id, ReservaInterna>(),
    guardadas: new Set<Id>(),
    reportes: [] as (Reporte & { id: Id })[],
    contador: 0,
    siguienteReclamo: 47,
    /** Cambio de correo o celular esperando el código (C16). */
    contactoPendiente: null as { canal: 'correo' | 'celular'; destino: string } | null,
    /** Registro del jugador (§3.3.2.1) y su última confirmación. */
    jugador: (opciones.registroPendiente ? undefined : datosLaura()) as DatosJugador | undefined,
    confirmadoEn: (opciones.registroPendiente
      ? undefined
      : opciones.registroVencido
        ? CONFIRMADO_VENCIDO
        : CONFIRMADO_LAURA) as FechaISO | undefined,
    lecturas: 0,
  };

  /** Versión de la disponibilidad de cada rifa: cambia con cada reserva, pago o liberación. */
  const versiones = new Map<Id, number>();
  /** Quienes escuchan la disponibilidad de cada rifa (`suscribirConteos`). */
  const oyentes = new Map<Id, Set<(c: ConteosRifa) => void>>();

  /** Estado de los números de otros compradores, por rifa: se genera solo cuando se pide la rifa. */
  const mapas = new Map<Id, Uint8Array>();

  const visible = (id: Id) => id !== e.comprador.id && !e.privacidad.bloqueados.some((b) => b.id === id);
  const esMiembro = (g: Grupo) => g.miembros.some((m) => m.id === e.comprador.id);

  function buscarGrupo(id: Id): Grupo {
    const g = e.grupos.find((x) => x.id === id);
    if (!g) throw new ErrorDatos('no_encontrado', 'No encontramos ese grupo.');
    return g;
  }

  function personaDe(id: Id): Persona | undefined {
    const loSigo = e.comprador.siguiendo.includes(id);
    const c = e.perfiles.find((p) => p.id === id);
    if (c) {
      const meSigue = seguidoresLaura.includes(id);
      return { id, nombre: c.alias, alias: c.alias, tipo: 'comprador', ...(c.ciudad ? { ciudad: c.ciudad } : {}), loSigo, meSigue, esAmigo: loSigo && meSigue };
    }
    const r = e.rifadores.find((x) => x.id === id);
    return r ? { id, nombre: r.nombre, tipo: 'rifador', ciudad: r.ciudad, verificado: r.verificado, loSigo } : undefined;
  }

  const resumenGrupo = (g: Grupo): GrupoResumen => ({
    id: g.id,
    nombre: g.nombre,
    cantidadMiembros: g.cantidadMiembros ?? g.miembros.length,
    estado: esMiembro(g) ? 'miembro' : (g.estado ?? 'fuera'),
    ...(g.descripcion ? { descripcion: g.descripcion } : {}),
    ...(g.categoria ? { categoria: g.categoria } : {}),
    ...(g.publico !== undefined ? { publico: g.publico } : {}),
  });

  const pausa = (): Promise<void> =>
    latencia > 0 ? new Promise((resolver) => setTimeout(resolver, latencia)) : Promise.resolve();

  const siguienteId = (prefijo: string) => `${prefijo}-${++e.contador}`;

  /** Sesión única simulada: si toca, cierra la sesión y avisa (una sola vez). */
  function reemplazarSiToca(): boolean {
    if (!reemplazoPendiente || !e.sesion) return false;
    reemplazoPendiente = false;
    e.sesion = false;
    try {
      opciones.alPerderSesion?.('reemplazada');
    } catch {
      // El aviso no cambia el error.
    }
    return true;
  }

  function exigirSesion(): void {
    if (reemplazarSiToca()) throw new ErrorDatos('sesion_reemplazada', MENSAJE_SESION_REEMPLAZADA);
    if (!e.sesion) throw new ErrorDatos('sin_sesion', 'Inicia sesión para continuar.');
  }

  /** Un reclamo propio que todavía se puede contestar o cerrar (C16). */
  function reclamoAbierto(id: Id) {
    exigirSesion();
    const reclamo = e.reclamosCuenta.find((r) => r.id === id);
    if (!reclamo) throw new ErrorDatos('no_encontrado', 'No encontramos ese reclamo.');
    if (reclamo.estado === 'cerrado') {
      throw new ErrorDatos('desconocido', 'Este caso ya está cerrado. Si necesitas algo más, abre uno nuevo.', { codigoApi: 'CASO_CERRADO' });
    }
    const extra = (e.detallesReclamos[id] ??= { detalle: '', mensajes: [] });
    return { reclamo, extra };
  }

  function exigirVentasActivas(rifa: Rifa, numeros: string[]): void {
    if (rifa.ventasSuspendidas) {
      throw new ErrorDatos('ventas_suspendidas', MENSAJE_VENTAS_SUSPENDIDAS, {
        numeros,
        ...(rifa.ventasSuspendidas.motivo ? { motivo: rifa.ventasSuspendidas.motivo } : {}),
      });
    }
  }

  /** Estado de la norma de un número (A-10): D, R, V; al cierre, N; el ganador, G. */
  function normaDe(rifa: Rifa, numero: string, estado: EstadoNumero): EstadoColjuegos | undefined {
    if (rifa.resultado?.numeroGanador === numero) return 'G';
    if (estado === 'vendido') return 'V';
    if (estado === 'tuyo') return e.boletos.some((b) => b.rifaId === rifa.id && b.numero === numero) ? 'V' : 'R';
    const cerrada = rifa.estado !== 'en_venta' || !ventasAbiertas(rifa.cierreVentas, ahora());
    if (cerrada) return 'N';
    return estado === 'reservado' ? 'R' : 'D';
  }

  function buscarRifa(id: Id): Rifa {
    const rifa = e.rifas.find((r) => r.id === id) ?? e.ocultos.rifas.find((r) => r.id === id);
    if (!rifa) throw new ErrorDatos('no_encontrado', 'No encontramos esa rifa.');
    return rifa;
  }

  function buscarRifador(id: Id): Rifador {
    const rifador = e.rifadores.find((r) => r.id === id);
    if (!rifador) throw new ErrorDatos('no_encontrado', 'No encontramos ese rifador.');
    return rifador;
  }

  const rifadoresHallados = (): RifadorHallado[] =>
    e.rifadores.map((r) => ({
      id: r.id,
      nombre: r.nombre,
      iniciales: r.iniciales,
      alias: r.alias.replace(/^@/, ''),
      ciudad: r.ciudad,
      verificado: r.verificado,
      rifasEnVenta: e.rifas.filter((x) => x.rifadorId === r.id && x.estado === 'en_venta').length,
      loSigo: Boolean(e.sesion) && e.comprador.siguiendo.includes(r.id),
    }));
  const hallada = (r: Rifa): RifaHallada => ({ ...halladaDe(r), rifadorNombre: buscarRifador(r.rifadorId).nombre, rifadorVerificado: buscarRifador(r.rifadorId).verificado });

  function buscarBoleto(id: Id): Boleto {
    const boleto = e.boletos.find((b) => b.id === id) ?? e.ocultos.boletos.find((b) => b.id === id);
    if (!boleto) throw new ErrorDatos('no_encontrado', 'No encontramos ese boleto.');
    return boleto;
  }

  function buscarConversacion(id: Id): Conversacion {
    const c = e.conversaciones.find((x) => x.id === id) ?? e.solicitudes.find((x) => x.id === id);
    if (!c) throw new ErrorDatos('no_encontrado', 'No encontramos esa conversación.');
    return c;
  }

  function buscarReclamo(boletoId: Id): Reclamo {
    const r = e.reclamos.find((x) => x.boletoId === boletoId) ?? e.ocultos.reclamos.find((x) => x.boletoId === boletoId);
    if (!r) throw new ErrorDatos('no_encontrado', 'Este boleto no tiene un premio por reclamar.');
    return r;
  }

  /** En un combo, el premio pedido o el primero que falte por entregar, con su propia entrega. */
  function conPremio(r: Reclamo, premioId?: Id): Reclamo {
    if (!r.combo) return r;
    const premios = r.combo.premios;
    const p = premioId ? premios.find((x) => x.id === premioId) : (premios.find((x) => !x.entregado) ?? premios[0]);
    if (!p) throw new ErrorDatos('no_encontrado', 'Ese premio no es de este combo.');
    return {
      ...r,
      premioId: p.id,
      premio: { nombre: p.nombre, valor: p.valor },
      pasos: { identidad: r.pasos.identidad, entrega: p.cita || p.entregado ? 'hecho' : 'pendiente', declaracion: p.entregado ? 'hecho' : 'pendiente' },
      ...(p.venceEntrega ? { venceEntrega: p.venceEntrega } : {}),
      ...(p.id === 'pr-apto' && p.estadoCodigo === 'en_escritura' ? { vivienda: viviendaCombo } : {}),
      ...(p.cita
        ? {
            entrega: {
              fecha: p.cita.fecha,
              franja: p.cita.franja,
              lugar: p.cita.lugar ?? '',
              quienEntrega: 'Grupo Vivir Medellín S.A.S.',
              envio: 'Por cuenta del rifador, sin costo para ti',
              acordada: true,
              acta: 'N.º 000000',
              actaFirmada: p.entregado,
              declaracionSubida: true,
              recibido: p.entregado,
            },
          }
        : {}),
    };
  }

  /** Dónde está la persona: la ciudad que eligió para mirar o, si no, la de su registro. */
  function lugarDeLaPersona(filtro: FiltroRifas = {}): TuLugar {
    const codigo = filtro.municipio ?? (filtro.departamento ? undefined : e.sesion ? e.jugador?.municipio.codigoDane : undefined);
    const m = codigo ? municipioPorCodigo(codigo) : undefined;
    const origen = filtro.municipio || filtro.departamento ? 'consulta' : 'registro';
    if (m) return { municipio: m.codigoDane, municipioNombre: m.nombre, departamento: m.codigoDane.slice(0, 2), departamentoNombre: m.departamento, origen };
    if (filtro.departamento) {
      const nombre = municipiosEjemplo.find((x) => x.codigoDane.startsWith(filtro.departamento ?? ''))?.departamento;
      return { departamento: filtro.departamento, ...(nombre ? { departamentoNombre: nombre } : {}), origen };
    }
    return { origen: 'desconocido' };
  }

  /** La rifa vista desde un lugar: si se puede comprar ahí. */
  function desde(rifa: Rifa, lugar: TuLugar): Rifa {
    if (!rifa.lugar) return rifa;
    const puede = seVendeEn(rifa.lugar, lugar);
    const { puedeComprarAqui: _antes, ...resto } = rifa;
    return { ...resto, tuLugar: lugar, ...(puede === undefined ? {} : { puedeComprarAqui: puede }) };
  }

  /** Frena la compra donde la rifa no se vende. Manda el lugar del dispositivo; sin él, el del registro. */
  function exigirLugar(rifa: Rifa, ubicacion?: Ubicacion): void {
    if (!rifa.lugar) return;
    const cerca = ubicacion ? municipioMasCercano(municipiosEjemplo, ubicacion) : undefined;
    if (ubicacion && !cerca) {
      throw new ErrorDatos('fuera_de_lugar', `Esta rifa solo se vende ${rifa.lugar.tipo === 'pais' ? 'en Colombia' : `en ${rifa.lugar.texto}`}. Según tu ubicación, estás fuera de ese lugar. Puedes verla, pero no comprarla.`, {
        lugar: rifa.lugar,
        tuLugar: { origen: 'dispositivo' } satisfies TuLugar,
      });
    }
    if (rifa.lugar.tipo === 'pais') return;
    const lugar: TuLugar = cerca ? { ...lugarDeLaPersona({ municipio: cerca.codigoDane }), origen: 'dispositivo' } : lugarDeLaPersona();
    const puede = seVendeEn(rifa.lugar, lugar);
    if (puede) return;
    const detalles = { lugar: rifa.lugar, tuLugar: lugar };
    if (puede === undefined) {
      throw new ErrorDatos(
        'lugar_desconocido',
        `Esta rifa solo se vende en ${rifa.lugar.texto}. Para comprar, activa tu ubicación o completa el municipio en tu registro.`,
        detalles,
      );
    }
    const estas = `${lugar.municipioNombre} (${lugar.departamentoNombre})`;
    throw new ErrorDatos(
      'fuera_de_lugar',
      `Esta rifa solo se vende en ${rifa.lugar.texto}. ${lugar.origen === 'registro' ? 'Según tu registro, vives' : 'Según tu ubicación, estás'} en ${estas}. Puedes verla, pero no comprarla.`,
      detalles,
    );
  }

  /** El respaldo de un premio ganado; sin caso abierto, el rifador todavía está a tiempo. */
  function respaldoDelPremio(boletoId: Id, opcionesPremio?: OpcionesPremio): RespaldoPremio {
    const r = conPremio(buscarReclamo(boletoId), opcionesPremio?.premioId);
    const hallado = e.respaldosPremio[boletoId];
    if (hallado) return hallado;
    const rifa = buscarRifa(r.rifaId);
    return (e.respaldosPremio[boletoId] = {
      rifaId: rifa.id,
      premio: r.premio?.nombre ?? rifa.nombre,
      valorPremio: r.premio?.valor ?? rifa.valorPremio,
      ...(rifa.garantias.respaldo ? { respaldo: rifa.garantias.respaldo } : {}),
      puedePedir: false,
      ...(r.venceEntrega
        ? { venceRifador: r.venceEntrega, porQueNo: { codigo: 'PLAZO_VIGENTE', texto: `El rifador tiene hasta el ${fecha(r.venceEntrega)} para entregarte el premio.` } }
        : {}),
      puedeResponder: false,
      puedeConfirmar: false,
    });
  }

  const pasoNoDisponible = (mensaje: string, codigoApi: string) => new ErrorDatos('paso_no_disponible', mensaje, { codigoApi });

  function conRifa(boleto: Boleto): BoletoConRifa {
    const rifa = buscarRifa(boleto.rifaId);
    return clonar({ boleto, rifa, rifador: buscarRifador(rifa.rifadorId) });
  }

  const titular = () => `${e.comprador.nombre} ${e.comprador.apellido.charAt(0)}.`;

  /** El correo y el celular no cambian con `actualizarCuenta`: piden código (C16). */
  const contactoConCodigo = (campo: 'correo' | 'celular') =>
    new ErrorDatos('desconocido', `Para cambiar tu ${campo} te enviamos un código al ${campo} nuevo.`, {
      campo,
      usar: 'pedirCambioContacto',
    });

  // --- Reservas y cuadrícula -------------------------------------------------

  /** Vence las reservas cuyo tiempo pasó y devuelve sus números a la rifa. */
  function vencerReservas(): void {
    const t = ahora().getTime();
    for (const r of e.reservas.values()) {
      if (r.estado === 'activa' && Date.parse(r.vence) <= t) {
        r.estado = 'vencida';
        const rifa = e.rifas.find((x) => x.id === r.rifaId);
        if (rifa) rifa.reservados = Math.max(0, rifa.reservados - r.numeros.length);
        avisar(r.rifaId);
      }
    }
  }

  // --- Disponibilidad en vivo ------------------------------------------------

  /** Conteos de una rifa, como los de `GET /rifas/{codigo}/conteos`. */
  function conteosDe(rifa: Rifa): ConteosRifa {
    const disponibles = Math.max(0, rifa.cantidadBoletos - rifa.vendidos - rifa.reservados);
    return {
      ...(rifa.ventasSuspendidas ? { ventasSuspendidas: clonar(rifa.ventasSuspendidas) } : {}),
      rifaId: rifa.id,
      estado: rifa.estado,
      ventasAbiertas: rifa.estado === 'en_venta' && !rifa.ventasSuspendidas && ventasAbiertas(rifa.cierreVentas, ahora()),
      emitidos: rifa.cantidadBoletos,
      disponibles,
      reservados: rifa.reservados,
      vendidos: rifa.vendidos,
      porcentajeVendido: Math.floor((rifa.vendidos * 100) / rifa.cantidadBoletos),
      enVivo: `En vivo · ${miles(rifa.reservados)} en reserva ahora`,
      disponiblesTexto: `${miles(disponibles)} disponibles`,
      version: versiones.get(rifa.id) ?? 1,
      actualizadoEn: isoColombia(ahora()),
    };
  }

  /** La disponibilidad de la rifa cambió: sube su versión y avisa a quienes escuchan. */
  function avisar(rifaId: Id): void {
    versiones.set(rifaId, (versiones.get(rifaId) ?? 1) + 1);
    const lista = oyentes.get(rifaId);
    const rifa = e.rifas.find((x) => x.id === rifaId);
    if (!lista || lista.size === 0 || !rifa) return;
    const conteos = conteosDe(rifa);
    for (const oyente of [...lista]) oyente(clonar(conteos));
  }

  /** Boletos por sortear, un premio por reclamar o una reserva activa: la cuenta no se puede eliminar (C16). */
  function tieneBoletosVivos(): boolean {
    vencerReservas();
    const porSortear = e.boletos.some((b) => b.estado === 'en_venta' || b.estado === 'sorteo_pendiente');
    const premio = e.boletos.some(
      (b) => b.estado === 'ganador' && !(e.reclamos.find((r) => r.boletoId === b.id)?.entrega?.recibido ?? false),
    );
    const reserva = [...e.reservas.values()].some((r) => r.estado === 'activa');
    return porSortear || premio || reserva;
  }

  function reservadosPropios(rifaId: Id): Set<string> {
    const s = new Set<string>();
    for (const r of e.reservas.values()) {
      if (r.rifaId === rifaId && r.estado === 'activa') r.numeros.forEach((n) => s.add(n));
    }
    return s;
  }

  /** La reserva activa de Laura que guarda ese número. */
  function reservaDe(rifaId: Id, numero: string): { reservaId?: Id } {
    if (!e.sesion) return {};
    for (const r of e.reservas.values()) if (r.rifaId === rifaId && r.estado === 'activa' && r.numeros.includes(numero)) return { reservaId: r.id };
    return {};
  }

  /** Números de Laura en una rifa (índices): comprados y en reservas activas. */
  function propiosDe(rifaId: Id): { comprados: Set<number>; reservados: Set<number> } {
    return {
      comprados: new Set(e.boletos.filter((b) => b.rifaId === rifaId).map((b) => Number(b.numero))),
      reservados: new Set([...reservadosPropios(rifaId)].map(Number)),
    };
  }

  /**
   * Mapa de la rifa en un Uint8Array (un byte por número): 0 disponible, 1 reservado, 2 vendido,
   * solo para los números de otros compradores. Se genera de forma determinista (semilla por rifa)
   * y perezosa, con un barajado parcial: 100.000 números se generan en milisegundos.
   * Los números de Laura se dejan en 0 y se superponen después, así que el mapa no cambia cuando compra.
   */
  function mapaDe(rifa: Rifa): Uint8Array {
    const existente = mapas.get(rifa.id);
    if (existente) return existente;
    const total = rifa.cantidadBoletos;
    const mapa = new Uint8Array(total);
    const propios = propiosDe(rifa.id);
    const vendidosOtros = Math.max(0, rifa.vendidos - propios.comprados.size);
    const reservadosOtros = Math.max(0, rifa.reservados - propios.reservados.size);

    const libres = new Set((numerosLibres[rifa.id] ?? []).map(Number));
    const candidatos = new Int32Array(total);
    let largo = 0;
    for (let i = 0; i < total; i++) {
      if (!propios.comprados.has(i) && !propios.reservados.has(i) && !libres.has(i)) candidatos[largo++] = i;
    }
    const marcar = Math.min(largo, vendidosOtros + reservadosOtros);
    const azar = azarCon(hash(rifa.id));
    for (let i = 0; i < marcar; i++) {
      const j = i + Math.floor(azar() * (largo - i));
      const elegido = candidatos[j] ?? 0;
      candidatos[j] = candidatos[i] ?? 0;
      candidatos[i] = elegido;
      mapa[elegido] = i < vendidosOtros ? VENDIDO : RESERVADO;
    }
    mapas.set(rifa.id, mapa);
    return mapa;
  }

  /** Consulta de estados de una rifa con los números de Laura superpuestos («tuyo» si hay sesión). */
  function lectorDe(rifa: Rifa): (i: number) => EstadoNumero {
    vencerReservas();
    const mapa = mapaDe(rifa);
    const propios = propiosDe(rifa.id);
    return (i) => {
      if (propios.comprados.has(i)) return e.sesion ? 'tuyo' : 'vendido';
      if (propios.reservados.has(i)) return e.sesion ? 'tuyo' : 'reservado';
      const v = mapa[i] ?? DISPONIBLE;
      return v === VENDIDO ? 'vendido' : v === RESERVADO ? 'reservado' : 'disponible';
    };
  }

  /** Índice de un número escrito por la persona, o null si no existe en la rifa. */
  function indiceDe(rifa: Rifa, numero: string): number | null {
    const cifras = numero.replace(/\D/g, '');
    if (!cifras) return null;
    const i = Number(cifras);
    return Number.isSafeInteger(i) && i >= 0 && i < rifa.cantidadBoletos ? i : null;
  }

  function validarRango(rifa: Rifa, rango: RangoNumeros): RangoNumeros {
    const { desde, hasta } = rango;
    const valido =
      Number.isInteger(desde) && Number.isInteger(hasta) && desde >= 0 && hasta >= desde && hasta < rifa.cantidadBoletos;
    if (!valido) {
      throw new ErrorDatos(
        'rango_invalido',
        `Esta rifa va del ${numeroBoleto(0, rifa.cifras)} al ${numeroBoleto(rifa.cantidadBoletos - 1, rifa.cifras)}.`,
        { rango },
      );
    }
    return { desde, hasta };
  }

  /** Elige al azar hasta `cantidad` números disponibles (sin los de `fuera`), ordenados. */
  function elegirDisponibles(rifa: Rifa, cantidadPedida: number, fuera: Set<number> = new Set()): string[] {
    const estado = lectorDe(rifa);
    const conocidos = (numerosLibres[rifa.id] ?? []).filter((n) => estado(Number(n)) === 'disponible' && !fuera.has(Number(n)));
    if (cantidadPedida > 0 && conocidos.length >= cantidadPedida) return conocidos.slice(0, cantidadPedida);
    const libres: number[] = [];
    for (let i = 0; i < rifa.cantidadBoletos; i++) if (estado(i) === 'disponible' && !fuera.has(i)) libres.push(i);
    const azar = azarCon(hash(`${rifa.id}:azar:${++e.contador}`));
    const k = Math.min(cantidadPedida, libres.length);
    for (let i = 0; i < k; i++) {
      const j = i + Math.floor(azar() * (libres.length - i));
      const elegido = libres[j] ?? 0;
      libres[j] = libres[i] ?? 0;
      libres[i] = elegido;
    }
    return libres
      .slice(0, k)
      .sort((a, b) => a - b)
      .map((i) => numeroBoleto(i, rifa.cifras));
  }

  /** Los `n` números disponibles más cercanos a `numero`, ordenados. */
  function cercanos(rifa: Rifa, numero: number, n: number): string[] {
    const estado = lectorDe(rifa);
    const hallados: number[] = [];
    for (let d = 1; hallados.length < n && (numero - d >= 0 || numero + d < rifa.cantidadBoletos); d++) {
      for (const i of [numero - d, numero + d]) {
        if (hallados.length < n && i >= 0 && i < rifa.cantidadBoletos && estado(i) === 'disponible') hallados.push(i);
      }
    }
    return hallados.sort((a, b) => a - b).map((i) => numeroBoleto(i, rifa.cifras));
  }

  function codigoBoleto(rifaId: Id, numero: string): string {
    const usados = new Set(e.boletos.map((b) => b.codigo));
    for (let intento = 0; ; intento++) {
      const sufijo = (hash(`${rifaId}:${numero}:${intento}`) % 36 ** 4).toString(36).toUpperCase().padStart(4, '0');
      const codigo = `CLV-${numero}-${sufijo}`;
      if (!usados.has(codigo)) return codigo;
    }
  }

  function unirseAlCanal(rifa: Rifa): void {
    if (e.conversaciones.some((c) => c.tipo === 'canal' && c.rifaId === rifa.id)) return;
    const rifador = buscarRifador(rifa.rifadorId);
    e.conversaciones.push({
      id: `canal-${rifa.id}`,
      tipo: 'canal',
      nombre: rifa.nombre,
      vistaPrevia: `Estás en este canal porque compraste un boleto. Solo ${rifador.nombre} publica aquí.`,
      fecha: isoColombia(ahora()),
      noLeidos: 0,
      rifaId: rifa.id,
      contraparteId: rifador.id,
    });
  }

  function sinReserva(r: ReservaInterna): Reserva {
    const { estado: _estado, conDueno: _conDueno, ubicacion: _u, ubicacionPago: _up, ...reserva } = r;
    return clonar(reserva);
  }

  // --- Registro del jugador ----------------------------------------------------

  /** Estado del registro, con lo mismo que trae la API: qué falta, si puede comprar y cuántos días quedan. */
  const estadoRegistro = (): EstadoRegistro => {
    const base = clonar(estadoRegistroDe(e.jugador, e.confirmadoEn, ahora()));
    const estado: EstadoRegistro = {
      ...base,
      faltan: e.jugador ? [] : [...CAMPOS_OBLIGATORIOS],
      puedeComprar: base.completo && !base.requiereConfirmacion,
      correoCuenta: e.comprador.correo,
    };
    if (base.vence) estado.diasParaActualizar = Math.max(0, Math.floor((Date.parse(base.vence) - ahora().getTime()) / 86_400_000));
    return estado;
  };

  /** Lo que «dice la cédula»: los datos guardados o, si no hay, una persona de ejemplo con el nombre de la cuenta. */
  function personaDeLaCedula(): DatosJugador {
    if (e.jugador) return clonar(e.jugador);
    const [primerNombre = 'Andrea', ...otrosNombres] = e.comprador.nombre.trim().split(/\s+/);
    const [primerApellido = 'Gómez', ...otrosApellidos] = e.comprador.apellido.trim().split(/\s+/);
    const bogota = municipioPorCodigo('11001');
    if (!bogota) throw new Error('Falta Bogotá en la lista de municipios.');
    const terminacion = e.comprador.documentoTerminaEn.replace(/\D/g, '').padStart(4, '0').slice(-4);
    const genero: Genero = /a$/i.test(primerNombre) ? 'femenino' : 'masculino';
    return {
      tipoIdentificacion: 'CC',
      numeroIdentificacion: `101978${terminacion}`,
      primerNombre,
      ...(otrosNombres.length ? { segundoNombre: otrosNombres.join(' ') } : {}),
      primerApellido,
      ...(otrosApellidos.length ? { segundoApellido: otrosApellidos.join(' ') } : {}),
      genero,
      fechaNacimiento: '1990-06-12',
      lugarNacimiento: lugarDe(bogota),
      fechaExpedicion: '2008-06-20',
      lugarExpedicion: lugarDe(bogota),
      correo: e.comprador.correo,
      celular: e.comprador.celular,
      municipio: soloMunicipio(bogota),
      autorizaDatos: false,
    };
  }

  /** Lector simulado: `completa` lee todo con confianza alta; `parcial` deja tres campos por revisar. */
  function lecturaSimulada(p: DatosJugador, modo: 'completa' | 'parcial'): LecturaDocumento {
    const alto = <T>(valor: T | undefined, confianza: number) => ({
      valor: valor ?? null,
      confianza,
      fuente: (valor === undefined ? 'no_leido' : confianza >= 0.97 ? 'codigo_barras' : 'texto_impreso') as FuenteLectura,
    });
    const lectura: LecturaDocumento = {
      tipoIdentificacion: alto(p.tipoIdentificacion, 0.99),
      numeroIdentificacion: alto(p.numeroIdentificacion, 0.98),
      primerNombre: alto(p.primerNombre, 0.97),
      segundoNombre: alto(p.segundoNombre, 0.95),
      primerApellido: alto(p.primerApellido, 0.97),
      segundoApellido: alto(p.segundoApellido, 0.95),
      genero: alto(p.genero, 0.96),
      fechaNacimiento: alto(p.fechaNacimiento, 0.96),
      lugarNacimiento: alto(p.lugarNacimiento, 0.91),
      fechaExpedicion: alto(p.fechaExpedicion, 0.94),
      lugarExpedicion: alto(p.lugarExpedicion, 0.9),
      vencimientoDocumento: alto(documentoQueVence(p.tipoIdentificacion) ? p.vencimientoDocumento : undefined, 0.99),
      referencia: `ARC-${(9000 + ++e.lecturas).toString().padStart(7, '0')}`,
      lecturaId: `lectura-${e.lecturas}`,
      seBorraEn: isoColombia(new Date(ahora().getTime() + 30 * 60_000)),
    };
    if (modo === 'parcial') {
      // Reflejo sobre el reverso: no se lee el lugar de expedición y la fecha queda dudosa.
      lectura.lugarExpedicion = { valor: null, confianza: 0.2, fuente: 'no_leido' };
      lectura.fechaExpedicion = { valor: p.fechaExpedicion, confianza: 0.62, fuente: 'texto_impreso' };
      lectura.segundoApellido = { valor: p.segundoApellido ?? null, confianza: 0.48, fuente: 'texto_impreso' };
    }
    return lectura;
  }

  // --- Línea de tiempo ---------------------------------------------------------

  /** Desde cuándo está en venta (para el orden «recientes»). */
  function enVentaDesde(rifa: Rifa): FechaISO {
    return FECHAS_RIFA[rifa.id]?.enVenta ?? sumarDias(rifa.fechaSorteo, -43);
  }

  function lineaDe(rifa: Rifa): EventoLinea[] {
    const t = ahora().getTime();
    const fechas = FECHAS_RIFA[rifa.id] ?? {
      autorizada: sumarDias(rifa.fechaSorteo, -45),
      enVenta: sumarDias(rifa.fechaSorteo, -43),
    };
    const reclamo = e.reclamos.find((r) => r.rifaId === rifa.id);
    const cerrada = rifa.estado !== 'en_venta' || t >= Date.parse(rifa.cierreVentas);
    return [
      { fecha: fechas.autorizada, titulo: 'Rifa autorizada', hecho: true },
      { fecha: fechas.enVenta, titulo: 'En venta', hecho: t >= Date.parse(fechas.enVenta) || rifa.estado !== 'en_venta' },
      { fecha: rifa.cierreVentas, titulo: 'Cierre de ventas', hecho: cerrada },
      { fecha: rifa.fechaSorteo, titulo: 'Sorteo', hecho: rifa.estado === 'sorteada' },
      { fecha: rifa.resultado?.confirmadoEn ?? rifa.fechaSorteo, titulo: 'Resultado', hecho: rifa.resultado !== undefined },
      {
        fecha: reclamo?.entrega?.fecha ?? sumarDias(rifa.fechaSorteo, 30),
        titulo: 'Entrega del premio',
        hecho: reclamo?.entrega?.recibido ?? false,
      },
    ];
  }

  // --- Asistente ---------------------------------------------------------------

  function resolverReserva(resp: RespuestaAsistente, texto: string): RespuestaAsistente {
    const conf = resp.confirmacion;
    if (!conf) return resp;
    const rifa = buscarRifa(conf.rifaId);
    const estado = lectorDe(rifa);
    // Un número con las cifras de la rifa dentro del texto («¿Está libre el 0427?»).
    const enTexto = (texto.match(new RegExp(`\\b\\d{${rifa.cifras}}\\b`, 'g')) ?? []).find(
      (n) => indiceDe(rifa, n) !== null,
    );
    let numero = enTexto ?? conf.numeros[0];
    let alAzarElegido = false;
    if (numero === undefined) {
      numero = elegirDisponibles(rifa, 1)[0];
      alAzarElegido = true;
    }
    const indice = numero === undefined ? null : indiceDe(rifa, numero);
    if (numero === undefined || indice === null) {
      return { texto: 'Esta rifa ya no tiene números disponibles.' };
    }
    numero = numeroBoleto(indice, rifa.cifras);
    if (estado(indice) === 'disponible') {
      return {
        ...resp,
        texto: alAzarElegido
          ? `Elegí el ${numero} al azar. Este es el resumen:`
          : `Sí, el ${numero} está disponible. Este es el resumen:`,
        confirmacion: { ...conf, numeros: [numero] },
      };
    }
    return {
      texto: `El ${numero} ya no está disponible. Estos están libres: ${cercanos(rifa, indice, 3).join(', ')}.`,
      sugerencias: ['Uno al azar'],
    };
  }

  /** «Quiero 1 boleto del carro eléctrico» cuando son desde 5, y «¿Por qué no puedo comprar el iPhone?» de otra ciudad. */
  function porMinimoOLugar(texto: string): RespuestaAsistente | undefined {
    const de = (id: Id) => e.rifas.find((r) => r.id === id);
    const carro = de('carro-minimo-5');
    const minimo = carro?.compraMinima ?? 1;
    if (carro && minimo > 1 && coincideClave(texto, 'carro electrico') && /\b(quiero|reserv\w*|compr\w*)\b/i.test(texto)) {
      const pedidos = Number(/\b(\d{1,2})\b(?=\s+(?:boletos?|n[uú]meros?))/i.exec(texto)?.[1] ?? 1);
      const cuantos = Math.max(pedidos, Math.min(minimo, carro.cantidadBoletos - carro.vendidos));
      const intro = pedidos < cuantos ? `Esa rifa se compra desde ${minimo} boletos. Son ${pesos(cuantos * carro.precioBoleto, carro.moneda)} en total. ` : '';
      return {
        texto: `${intro}Estos ${cuantos} están libres:`,
        confirmacion: { pregunta: `¿Reservo los ${cuantos}?`, accion: 'reservar', rifaId: carro.id, numeros: elegirDisponibles(carro, cuantos) },
      };
    }
    const iphone = de('iphone-17-cali');
    if (iphone?.lugar && coincideClave(texto, 'por que no puedo comprar') && /iphone/i.test(texto)) {
      const ciudad = lugarDeLaPersona().municipioNombre ?? 'Medellín';
      return {
        texto: `Esa rifa solo se vende en ${iphone.lugar.lugares[0]?.nombre ?? 'otra ciudad'} y tú estás en ${ciudad}. Cuenta dónde estás al pagar.`,
        porLugar: { rifaId: iphone.id, ciudad },
      };
    }
    return undefined;
  }

  function boletosActuales(resp: RespuestaAsistente): RespuestaAsistente {
    const mios = e.boletos;
    if (mios.length === 0) return { texto: 'Todavía no tienes boletos.' };
    const r: RespuestaAsistente = { ...resp, texto: `Tienes ${cantidad(mios.length, 'boleto')}:`, boletos: mios.map((b) => b.id) };
    const pendiente = mios.find(
      (b) => b.estado === 'ganador' && !(e.reclamos.find((x) => x.boletoId === b.id)?.entrega?.recibido ?? false),
    );
    if (!pendiente) {
      delete r.textoFinal;
      r.acciones = (r.acciones ?? []).filter((a) => a.destino !== 'premio');
    } else if (pendiente.id !== 'b-0058') {
      r.textoFinal = `Tu boleto ${pendiente.numero} ganó. Sigue los pasos para reclamar tu premio.`;
      r.acciones = (r.acciones ?? []).map((a) => (a.destino === 'premio' ? { ...a, id: pendiente.id } : a));
    }
    return r;
  }

  // -------------------------------------------------------------------------

  /** Transparencia del sorteo (TC1–TC5): sello, verificador con prueba, sorteo con número aleatorio y en vivo. */
  const { comprobacionPorCodigo, ...transparencia } = crearTransparenciaEjemplo({
    ahora,
    pausa,
    haySesion: () => e.sesion,
    exigirSesion,
    boletos: () => e.boletos,
    rifa: (id) => e.rifas.find((r) => r.id === id),
    rifador: (id) => e.rifadores.find((r) => r.id === id),
    comprador: () => e.comprador,
    opciones: opciones.transparencia ?? {},
  });

  /** Regalos, avisos, gustos, idioma y país. */
  const { seOculta, ...cuentaComunidad } = crearCuentaComunidadEjemplo({
    ahora,
    pausa,
    haySesion: () => e.sesion,
    exigirSesion,
    comprador: () => e.comprador,
    rifa: (id) => e.rifas.find((r) => r.id === id),
    rifador: (id) => e.rifadores.find((r) => r.id === id),
    video: (id) => e.videos.find((v) => v.id === id),
    grupos: () => catalogoEjemplo.grupos.map((g) => ({ codigo: g.codigo, nombre: g.nombre })),
  });

  const vivo = crearVivoEjemplo({
    ahora,
    pausa,
    haySesion: () => e.sesion,
    exigirSesion,
    comprador: () => e.comprador,
    rifa: (id) => e.rifas.find((r) => r.id === id),
    rifador: (id) => e.rifadores.find((r) => r.id === id),
    opciones: opciones.vivo ?? {},
  });

  /** Lo que sale en Descubrir, en orden. */
  function carrete(intereses: Categoria[] = e.comprador.intereses): ElementoDescubrir[] {
    if (bloqueado()) return [];
    const peso = (rifa: Rifa) => (e.comprador.siguiendo.includes(rifa.rifadorId) ? 2 : 0) + (intereses.includes(rifa.categoria) ? 1 : 0);
    const elementos: ElementoDescubrir[] = [];
    for (const video of e.videos) {
      const rifa = e.rifas.find((r) => r.id === video.rifaId);
      if (!rifa || rifa.estado !== 'en_venta' || seOculta(video, rifa)) continue;
      elementos.push({
        video,
        rifa,
        rifador: buscarRifador(rifa.rifadorId),
        siguiendo: e.sesion && e.comprador.siguiendo.includes(rifa.rifadorId),
        guardada: e.sesion && e.guardadas.has(rifa.id),
      });
    }
    return elementos.sort((a, b) => peso(b.rifa) - peso(a.rifa));
  }
  const POR_PAGINA = 6;
  const listasDescubrir = new Map<string, string[]>();

  const soltar = (r: ReservaInterna) => {
    r.estado = 'liberada';
    const rifa = buscarRifa(r.rifaId);
    rifa.reservados = Math.max(0, rifa.reservados - r.numeros.length);
    avisar(rifa.id);
  };
  const misReservas = () => {
    vencerReservas();
    return [...e.reservas.values()].filter((r) => r.estado === 'activa' && r.conDueno);
  };
  /** Límites, pausa y autoexclusión. */
  const { exigirPuedeComprar, exigirLimite, bloqueado, exigirVerRifa, ...control } = crearControlEjemplo({
    ahora,
    pausa,
    exigirSesion,
    haySesion: () => e.sesion,
    boletos: () => e.boletos,
    rifa: (id) => e.rifas.find((r) => r.id === id),
    enReserva: (menos) => misReservas().filter((r) => r.id !== menos).reduce((s, r) => s + r.total, 0),
    soltarReservas: () => misReservas().forEach(soltar),
    correo: () => e.comprador.correo,
    ...(opciones.control ? { escena: opciones.control } : {}),
  });

  /** Chat nuevo: nace con el primer mensaje. A quien no sigue a Laura le llega como solicitud. */
  function abrirChat(id: Id): Conversacion {
    const persona = personaDe(id);
    if (!persona) throw new ErrorDatos('no_encontrado', 'Este perfil ya no está disponible.');
    const previa = e.conversaciones.find((c) => c.contraparteId === id && (c.tipo === 'comprador' || c.tipo === 'rifador'));
    if (previa) return previa;
    const nueva: Conversacion = {
      id: `c-${id}`,
      tipo: persona.tipo === 'rifador' ? 'rifador' : 'comprador',
      nombre: persona.nombre,
      ...(persona.verificado ? { verificado: true } : {}),
      vistaPrevia: '',
      fecha: isoColombia(ahora()),
      noLeidos: 0,
      contraparteId: id,
      ...(persona.tipo === 'comprador' && !persona.meSigue ? { solicitud: 'enviada' as const } : {}),
    };
    e.conversaciones.push(nueva);
    return nueva;
  }

  const repo: RepositorioCompradores = {
    modo: 'ejemplo',
    ...transparencia,
    ...cuentaComunidad,
    ...control,
    ...vivo,

    // Sesión y cuenta ---------------------------------------------------------

    async sesion() {
      await pausa();
      reemplazarSiToca();
      return e.sesion ? clonar(e.comprador) : null;
    },

    async ingresoCelular() {
      return true;
    },

    async enviarCodigo(contacto) {
      await pausa();
      const error = validarContacto(contacto);
      if (error) throw new ErrorDatos('desconocido', error);
      // Como la API de ensayo: el código sirve 10 minutos y se puede pedir otro al minuto.
      const t = ahora().getTime();
      return {
        enviadoA: tipoContacto(contacto) === 'celular' ? formatoCelular(contacto) : contacto.trim(),
        expiraEn: new Date(t + 10 * 60 * 1000).toISOString(),
        reenviarDesde: new Date(t + 60 * 1000).toISOString(),
      };
    },

    async verificarCodigo(contacto, codigo) {
      await pausa();
      const error = validarCodigo(codigo);
      if (error) throw new ErrorDatos('codigo_invalido', error);
      if (codigo.replace(/\D/g, '') !== CODIGO_EJEMPLO) {
        throw new ErrorDatos('codigo_invalido', 'El código no es correcto.');
      }
      const existe =
        tipoContacto(contacto) === 'correo'
          ? contacto.trim().toLowerCase() === e.comprador.correo.toLowerCase()
          : limpiarCelular(contacto) === limpiarCelular(e.comprador.celular);
      if (existe) e.sesion = true;
      return { existe };
    },

    async registrar(datos: DatosRegistro) {
      await pausa();
      const errorNombre = validarNombre(datos.nombre) ?? validarNombre(datos.apellido);
      if (errorNombre) throw new ErrorDatos('desconocido', errorNombre);
      if (!datos.mayorDeEdad) throw new ErrorDatos('desconocido', 'Para comprar debes ser mayor de edad.');
      if (!datos.aceptaTerminos) {
        throw new ErrorDatos('desconocido', 'Acepta los términos y condiciones para continuar.');
      }
      const tipo = tipoContacto(datos.contacto);
      e.comprador = {
        ...e.comprador,
        nombre: datos.nombre.trim(),
        apellido: datos.apellido.trim(),
        documentoTerminaEn: datos.documento.replace(/\D/g, '').slice(-4),
        mayorDeEdad: true,
        ...(tipo === 'correo' ? { correo: datos.contacto.trim() } : {}),
        ...(tipo === 'celular' ? { celular: formatoCelular(datos.contacto) } : {}),
      };
      // Cuenta nueva: todavía no tiene el registro del jugador (§3.3.2.1).
      e.jugador = undefined;
      e.confirmadoEn = undefined;
      e.sesion = true;
      return clonar(e.comprador);
    },

    async registrarTelefono() {
      await pausa();
    },

    async llaveNavegador() {
      return null;
    },

    async cerrarSesion() {
      await pausa();
      e.sesion = false;
    },

    async cuenta() {
      await pausa();
      exigirSesion();
      return clonar({
        comprador: e.comprador,
        notificaciones: e.preferencias,
        permisoNotificaciones: e.permisoNotificaciones,
        reclamos: e.reclamosCuenta,
      });
    },

    async guardarNotificaciones(prefs: PreferenciasNotificacion) {
      await pausa();
      exigirSesion();
      // Resultados y pasos del premio no se pueden apagar (C16).
      e.preferencias = { ...prefs, resultados: true, pasosPremio: true };
    },

    async abrirReclamo(tema, detalle, rifaId, adjuntos = []) {
      await pausa();
      exigirSesion();
      if (!tema.trim()) throw new ErrorDatos('desconocido', 'Elige el tipo de reclamo.');
      if (detalle.trim().length < 20) {
        throw new ErrorDatos('desconocido', 'Cuéntanos un poco más: escribe al menos 20 caracteres.');
      }
      if (adjuntos.length > 3) throw new ErrorDatos('desconocido', 'Son máximo 3 archivos.');
      const id = `REC-2026-${(e.siguienteReclamo++).toString().padStart(4, '0')}`;
      const abierto = isoColombia(ahora());
      const nuevo: ReclamoCuenta = {
        id,
        tema: tema.trim(),
        estado: 'abierto',
        fecha: abierto,
        respuestaAntesDe: sumarDias(abierto, 21),
      };
      e.reclamosCuenta.unshift(nuevo);
      e.detallesReclamos[id] = {
        detalle: detalle.trim(),
        ...(rifaId ? { rifaId } : {}),
        mensajes: [{ id: `m-${id}-1`, autor: 'yo', fecha: abierto, texto: detalle.trim(), ...(adjuntos.length ? { adjuntos: adjuntos.length } : {}) }],
      };
      return { id };
    },

    async actualizarCuenta(datos: DatosCuenta) {
      await pausa();
      exigirSesion();
      const cambios: DatosCuenta = {};
      for (const campo of ['nombre', 'apellido'] as const) {
        const valor = datos[campo];
        if (valor === undefined || valor.trim() === e.comprador[campo]) continue;
        const error = validarNombre(valor);
        if (error) throw new ErrorDatos('desconocido', error, { campo });
        // Como en la API: el boleto es nominativo; con boletos emitidos el nombre ya no cambia.
        if (e.boletos.length > 0) {
          throw new ErrorDatos(
            'datos_nominativos',
            'Tu nombre no se puede cambiar porque tus boletos están a tu nombre. Si hay un error, abre un reclamo.',
            { campo, codigoApi: 'DATOS_NOMINATIVOS' },
          );
        }
        cambios[campo] = valor.trim();
      }
      if (datos.alias !== undefined) {
        const alias = limpiarAlias(datos.alias);
        const error = validarAlias(alias);
        if (error) throw new ErrorDatos('desconocido', error, { campo: 'alias' });
        cambios.alias = alias;
      }
      // Como en la API: el correo y el celular solo cambian con código (`pedirCambioContacto`).
      if (datos.correo !== undefined) {
        const error = validarCorreo(datos.correo);
        if (error) throw new ErrorDatos('desconocido', error, { campo: 'correo' });
        if (datos.correo.trim().toLowerCase() !== e.comprador.correo.toLowerCase()) throw contactoConCodigo('correo');
      }
      if (datos.celular !== undefined) {
        const error = validarCelular(datos.celular);
        if (error) throw new ErrorDatos('desconocido', error, { campo: 'celular' });
        if (limpiarCelular(datos.celular) !== limpiarCelular(e.comprador.celular)) throw contactoConCodigo('celular');
      }
      if (datos.ciudad !== undefined) cambios.ciudad = datos.ciudad.trim();
      e.comprador = { ...e.comprador, ...cambios };
      return clonar(e.comprador);
    },

    async pedirCambioContacto(nuevo) {
      await pausa();
      exigirSesion();
      const error = validarContacto(nuevo);
      const canal = tipoContacto(nuevo);
      if (error || !canal) throw new ErrorDatos('desconocido', error ?? 'Escribe un correo o un celular.');
      const mismo =
        canal === 'correo'
          ? nuevo.trim().toLowerCase() === e.comprador.correo.toLowerCase()
          : limpiarCelular(nuevo) === limpiarCelular(e.comprador.celular);
      if (mismo) {
        throw new ErrorDatos('desconocido', `Ese ya es tu ${canal}. Escribe uno nuevo.`, { codigoApi: 'MISMO_DESTINO' });
      }
      e.contactoPendiente = { canal, destino: canal === 'correo' ? nuevo.trim() : formatoCelular(nuevo) };
      return { enviadoA: e.contactoPendiente.destino };
    },

    async confirmarCambioContacto(nuevo, codigo) {
      await pausa();
      exigirSesion();
      const pendiente = e.contactoPendiente;
      const canal = tipoContacto(nuevo);
      const destino = canal === 'celular' ? formatoCelular(nuevo) : nuevo.trim();
      if (!pendiente || pendiente.canal !== canal || pendiente.destino.toLowerCase() !== destino.toLowerCase()) {
        throw new ErrorDatos('codigo_invalido', 'Pide un código nuevo para seguir.', { codigoApi: 'CODIGO_INEXISTENTE' });
      }
      const error = validarCodigo(codigo);
      if (error) throw new ErrorDatos('codigo_invalido', error, { codigoApi: 'CODIGO_INCORRECTO' });
      if (codigo.replace(/\D/g, '') !== CODIGO_EJEMPLO) {
        throw new ErrorDatos('codigo_invalido', 'El código no es correcto.', { codigoApi: 'CODIGO_INCORRECTO' });
      }
      e.comprador = { ...e.comprador, ...(pendiente.canal === 'correo' ? { correo: destino } : { celular: destino }) };
      e.contactoPendiente = null;
      return clonar(e.comprador);
    },

    async eliminarCuenta() {
      await pausa();
      exigirSesion();
      if (tieneBoletosVivos()) {
        throw new ErrorDatos(
          'cuenta_con_boletos',
          'No puedes eliminar tu cuenta mientras tengas boletos por sortear, un premio por reclamar o una reserva activa.',
          { codigoApi: 'CUENTA_CON_BOLETOS' },
        );
      }
      // Los boletos comprados siguen siendo válidos (son nominativos); la cuenta y la sesión se cierran.
      e.sesion = false;
      e.comprador = { ...e.comprador, alias: '', ciudad: '', intereses: [], siguiendo: [] };
    },

    async reclamoCuenta(id): Promise<ReclamoCuentaDetalle> {
      await pausa();
      exigirSesion();
      const reclamo = e.reclamosCuenta.find((r) => r.id === id);
      if (!reclamo) throw new ErrorDatos('no_encontrado', 'No encontramos ese reclamo.');
      const extra = e.detallesReclamos[id] ?? { detalle: '', mensajes: [] };
      return clonar({ ...reclamo, ...extra });
    },

    async escribirEnReclamo(id, texto): Promise<ReclamoCuentaDetalle> {
      await pausa();
      const { reclamo, extra } = reclamoAbierto(id);
      if (!texto.trim()) throw new ErrorDatos('desconocido', 'Escribe tu mensaje.');
      extra.mensajes.push({ id: `m-${id}-${extra.mensajes.length + 1}`, autor: 'yo', fecha: isoColombia(ahora()), texto: texto.trim() });
      return clonar({ ...reclamo, ...extra });
    },

    async cerrarReclamo(id): Promise<ReclamoCuentaDetalle> {
      await pausa();
      const { reclamo, extra } = reclamoAbierto(id);
      reclamo.estado = 'cerrado';
      reclamo.cerradoEn = isoColombia(ahora());
      delete reclamo.respuestaAntesDe;
      return clonar({ ...reclamo, ...extra });
    },

    // Descubrir e intereses ---------------------------------------------------

    async descubrir() {
      await pausa();
      return clonar(carrete());
    },
    async descubrirPagina({ cursor, intereses, pestana } = {}) {
      await pausa();
      if (pestana === 'siguiendo' && !e.sesion) throw new ErrorDatos('sin_sesion', 'Ingresa para ver a quién sigues.');
      // «lista:desde»: lo que cambie mientras baja no mueve los videos de lugar.
      const [clave = '', desde = '0'] = cursor?.split(':') ?? [];
      let orden = listasDescubrir.get(clave);
      let ident = clave;
      if (!orden) {
        ident = String(listasDescubrir.size + 1);
        orden = carrete(e.sesion ? undefined : intereses).filter((x) => pestana !== 'siguiendo' || x.siguiendo).map((x) => x.video.id);
        listasDescubrir.set(ident, orden);
      }
      const hasta = Number(desde) + POR_PAGINA;
      const ahi = new Map(carrete().map((x) => [x.video.id, x]));
      const items = orden.slice(Number(desde), hasta).flatMap((id) => ahi.get(id) ?? []);
      return { items: clonar(items), ...(hasta < orden.length ? { cursor: `${ident}:${hasta}` } : {}) };
    },
    async videoDescubrir(id) {
      await pausa();
      const x = carrete().find((y) => y.video.id === id);
      if (!x) throw new ErrorDatos('no_encontrado', 'Este video ya no está.');
      return clonar(x);
    },

    async guardarIntereses(categorias: Categoria[]) {
      await pausa();
      exigirSesion();
      e.comprador.intereses = [...new Set(categorias)];
    },

    async guardarRifa(rifaId, guardada) {
      await pausa();
      exigirSesion();
      buscarRifa(rifaId);
      if (guardada) e.guardadas.add(rifaId);
      else e.guardadas.delete(rifaId);
    },

    async rifasGuardadas() {
      await pausa();
      exigirSesion();
      return [...e.guardadas];
    },

    // Catálogo y ficha ------------------------------------------------------------

    async rifas(filtro: FiltroRifas = {}) {
      await pausa();
      if (bloqueado()) return [];
      let lista = e.rifas.filter((r) => r.estado === 'en_venta');
      // Grupo por código o por nombre, como `grupo=` en la API («tecnologia» o «Tecnología»).
      const grupo = filtro.grupo ?? (filtro.categoria && filtro.categoria !== 'Todas' ? filtro.categoria : undefined);
      if (grupo) {
        const clave = sinTildes(grupo);
        lista = lista.filter((r) => clave === sinTildes(r.grupo ?? '') || clave === sinTildes(r.grupoNombre ?? r.categoria));
      }
      if (filtro.categorias && filtro.categorias.length > 0) {
        const claves = new Set(filtro.categorias.map(sinTildes));
        const deLaRifa = (r: Rifa) => catalogoEjemplo.categorias.find((c) => c.codigo === r.categoriaCodigo);
        lista = lista.filter((r) => {
          const c = deLaRifa(r);
          return c !== undefined && (claves.has(sinTildes(c.codigo)) || claves.has(sinTildes(c.nombre)));
        });
      }
      if (filtro.combos) lista = lista.filter((r) => r.esCombo === true);
      const donde = lugarDeLaPersona(filtro);
      lista = lista.map((r) => desde(r, donde));
      if (!filtro.todas) lista = lista.filter((r) => !r.lugar || r.puedeComprarAqui === true);
      if (filtro.sinMinimo) lista = lista.filter((r) => (r.compraMinima ?? 1) <= 1);
      if (filtro.cantidadMin !== undefined) {
        const minimo = filtro.cantidadMin;
        lista = lista.filter((r) => r.cantidadBoletos >= minimo);
      }
      if (filtro.cantidadMax !== undefined) {
        const maximo = filtro.cantidadMax;
        lista = lista.filter((r) => r.cantidadBoletos <= maximo);
      }
      const busqueda = filtro.busqueda?.trim() ?? '';
      if (busqueda) {
        const halladas = new Set(buscarEn(busqueda, lista.map(hallada), rifadoresHallados()).rifas.items.map((r) => r.id));
        lista = lista.filter((r) => halladas.has(r.id));
      }
      if (filtro.precioMinimo !== undefined) {
        const minimo = filtro.precioMinimo;
        lista = lista.filter((r) => r.precioBoleto >= minimo);
      }
      if (filtro.loteria) lista = lista.filter((r) => r.loteria === filtro.loteria);
      if (filtro.tamano && filtro.cantidadMin === undefined && filtro.cantidadMax === undefined) {
        const [desde, hasta] = TRAMOS_TAMANO[filtro.tamano];
        lista = lista.filter((r) => r.cantidadBoletos >= desde && r.cantidadBoletos <= hasta);
      }
      if (filtro.precioMaximo !== undefined) {
        const maximo = filtro.precioMaximo;
        lista = lista.filter((r) => r.precioBoleto <= maximo);
      }
      if (filtro.sorteoAntesDe) {
        const limite = Date.parse(filtro.sorteoAntesDe);
        lista = lista.filter((r) => Date.parse(r.fechaSorteo) <= limite);
      }
      if (filtro.sorteoDespuesDe) {
        const desde = Date.parse(filtro.sorteoDespuesDe);
        lista = lista.filter((r) => Date.parse(r.fechaSorteo) >= desde);
      }
      const interes = (r: Rifa) => (e.comprador.intereses.includes(r.categoria) ? 1 : 0);
      switch (filtro.orden ?? 'recomendadas') {
        case 'recomendadas':
          lista.sort((a, b) => interes(b) - interes(a));
          break;
        case 'sorteo_cercano':
          lista.sort((a, b) => Date.parse(a.fechaSorteo) - Date.parse(b.fechaSorteo));
          break;
        case 'precio_menor':
          lista.sort((a, b) => a.precioBoleto - b.precioBoleto);
          break;
        case 'mas_vendidas':
          lista.sort((a, b) => b.vendidos / b.cantidadBoletos - a.vendidos / a.cantidadBoletos);
          break;
        case 'recientes':
          lista.sort((a, b) => Date.parse(enVentaDesde(b)) - Date.parse(enVentaDesde(a)));
          break;
        case 'cercania': {
          // Dentro de cada grupo, el sorteo más próximo; al final, las que no se venden donde está.
          const lejos = (r: Rifa) => (r.puedeComprarAqui === false ? 3 : ['municipio', 'departamento', 'pais'].indexOf(r.lugar?.tipo ?? 'pais'));
          lista.sort((a, b) => lejos(a) - lejos(b) || Date.parse(a.fechaSorteo) - Date.parse(b.fechaSorteo));
          break;
        }
      }
      // Como la tarjeta de la API: el nombre del rifador va en la rifa (C1 no lo pide aparte).
      return clonar(lista).map((r) => {
        const rifador = e.rifadores.find((x) => x.id === r.rifadorId);
        return rifador ? { ...r, rifadorNombre: rifador.nombre, rifadorVerificado: rifador.verificado } : r;
      });
    },

    async buscar(q, { solo, exacto, pagina = 1, porPagina = 20, municipio } = {}) {
      const rifas = await repo.rifas({ orden: 'sorteo_cercano', ...(municipio ? { municipio } : {}) });
      if (bloqueado()) return NADA_HALLADO;
      return buscarEnEjemplo(q, rifas.map(hallada), rifadoresHallados(), { solo, exacto, pagina, porPagina });
    },

    buscarEnLoCargado: (q) => buscarEn(q, e.rifas.filter((r) => r.estado === 'en_venta').map(hallada), rifadoresHallados()),

    async catalogoCategorias() {
      await pausa();
      return clonar(catalogoEjemplo);
    },

    async lugarCatalogo(filtro: FiltroRifas = {}) {
      const aqui = await repo.rifas({ ...filtro, todas: false });
      const todas = await repo.rifas({ ...filtro, todas: true });
      return { lugar: lugarDeLaPersona(filtro), fuera: todas.length - aqui.length };
    },

    async rifa(id) {
      await pausa();
      exigirVerRifa(id);
      const rifa = desde(buscarRifa(id), lugarDeLaPersona());
      return clonar({ rifa, rifador: buscarRifador(rifa.rifadorId) });
    },

    async comprobantes(rifaId) {
      await pausa();
      return clonar(comprobantesDe(buscarRifa(rifaId)));
    },

    // Compra --------------------------------------------------------------------

    async bloques(rifaId, rango, tamano): Promise<BloqueNumeros[]> {
      await pausa();
      const rifa = buscarRifa(rifaId);
      const r = rango ? validarRango(rifa, rango) : { desde: 0, hasta: rifa.cantidadBoletos - 1 };
      const largo = r.hasta - r.desde + 1;
      const t =
        tamano ??
        (rango
          ? 10 ** Math.max(0, String(largo).length - 2)
          : rifa.cantidadBoletos <= 10000
            ? 100
            : 1000);
      if (!Number.isInteger(t) || t < 1) {
        throw new ErrorDatos('rango_invalido', 'El tamaño del bloque debe ser un entero positivo.', { tamano });
      }
      if (Math.ceil(largo / t) > MAXIMO_NUMEROS_POR_CONSULTA) {
        throw new ErrorDatos('rango_invalido', 'Son demasiados bloques. Usa bloques más grandes.', { tamano });
      }
      const estado = lectorDe(rifa);
      const bloques: BloqueNumeros[] = [];
      for (let inicio = r.desde; inicio <= r.hasta; inicio += t) {
        const fin = Math.min(r.hasta, inicio + t - 1);
        const bloque: BloqueNumeros = {
          desde: numeroBoleto(inicio, rifa.cifras),
          hasta: numeroBoleto(fin, rifa.cifras),
          disponibles: 0,
          reservados: 0,
          vendidos: 0,
          tuyos: 0,
        };
        for (let i = inicio; i <= fin; i++) {
          const v = estado(i);
          if (v === 'disponible') bloque.disponibles++;
          else if (v === 'reservado') bloque.reservados++;
          else if (v === 'vendido') bloque.vendidos++;
          else bloque.tuyos++;
        }
        bloques.push(bloque);
      }
      return bloques;
    },

    async numeros(rifaId, rango): Promise<Numero[]> {
      await pausa();
      const rifa = buscarRifa(rifaId);
      const r = validarRango(rifa, rango);
      if (r.hasta - r.desde + 1 > MAXIMO_NUMEROS_POR_CONSULTA) {
        throw new ErrorDatos(
          'rango_invalido',
          `Puedes pedir hasta ${miles(MAXIMO_NUMEROS_POR_CONSULTA)} números por consulta.`,
          { rango },
        );
      }
      const estado = lectorDe(rifa);
      const celdas: Numero[] = [];
      for (let i = r.desde; i <= r.hasta; i++) {
        const numero = numeroBoleto(i, rifa.cifras);
        const suEstado = estado(i);
        const celda: Numero = { numero, estado: suEstado, ...(suEstado === 'tuyo' ? reservaDe(rifa.id, numero) : {}) };
        const norma = normaDe(rifa, numero, celda.estado);
        if (norma) celda.estadoColjuegos = norma;
        celdas.push(celda);
      }
      return celdas;
    },

    async buscarNumero(rifaId, numero): Promise<Numero> {
      await pausa();
      const rifa = buscarRifa(rifaId);
      const indice = indiceDe(rifa, numero);
      if (indice === null) {
        throw new ErrorDatos(
          'rango_invalido',
          validarNumeroBuscado(numero, rifa.cantidadBoletos, rifa.cifras) ?? 'Escribe un número.',
          { numero },
        );
      }
      const texto = numeroBoleto(indice, rifa.cifras);
      const celda: Numero = { numero: texto, estado: lectorDe(rifa)(indice), ...reservaDe(rifa.id, texto) };
      const norma = normaDe(rifa, celda.numero, celda.estado);
      if (norma) celda.estadoColjuegos = norma;
      return celda;
    },

    async alAzar(rifaId, cantidadPedida, excluir = []) {
      await pausa();
      const rifa = buscarRifa(rifaId);
      if (!Number.isInteger(cantidadPedida) || cantidadPedida < 1 || cantidadPedida > MAXIMO_NUMEROS) {
        throw new ErrorDatos('rango_invalido', `Elige entre 1 y ${MAXIMO_NUMEROS} números.`, { cantidad: cantidadPedida });
      }
      const fuera = new Set(excluir.map((n) => indiceDe(rifa, n)).filter((i): i is number => i !== null));
      return elegirDisponibles(rifa, cantidadPedida, fuera);
    },

    async conteos(rifaId) {
      await pausa();
      vencerReservas();
      return clonar(conteosDe(buscarRifa(rifaId)));
    },

    suscribirConteos(rifaId, alCambiar, alError) {
      let activa = true;
      const oyente = (c: ConteosRifa) => {
        if (activa) alCambiar(c);
      };
      // Emite al suscribirse (después de devolver la función para cancelar) y luego en cada cambio.
      void Promise.resolve().then(() => {
        if (!activa) return;
        try {
          vencerReservas();
          const rifa = buscarRifa(rifaId);
          let lista = oyentes.get(rifaId);
          if (!lista) oyentes.set(rifaId, (lista = new Set()));
          lista.add(oyente);
          alCambiar(clonar(conteosDe(rifa)));
        } catch (error) {
          alError?.(error);
        }
      });
      return () => {
        activa = false;
        oyentes.get(rifaId)?.delete(oyente);
      };
    },

    async reservar(rifaId, numeros, opcionesReserva: OpcionesReserva = {}) {
      await pausa();
      const rifa = buscarRifa(rifaId);
      const pedidos = [...new Set(numeros.map((n) => numeroBoleto(n, rifa.cifras)))].sort();
      exigirPuedeComprar();
      exigirVentasActivas(rifa, pedidos);
      if (rifa.estado !== 'en_venta' || !ventasAbiertas(rifa.cierreVentas, ahora())) {
        throw new ErrorDatos('no_disponible', 'Las ventas de esta rifa están cerradas.', { numeros: pedidos });
      }
      if (pedidos.length === 0) {
        throw new ErrorDatos('no_disponible', 'Elige al menos un número.', { numeros: pedidos });
      }
      if (pedidos.length > MAXIMO_NUMEROS) {
        throw new ErrorDatos('no_disponible', `Puedes reservar hasta ${MAXIMO_NUMEROS} números por compra.`, {
          numeros: pedidos,
          maximo: MAXIMO_NUMEROS,
        });
      }
      exigirLugar(rifa, opcionesReserva.ubicacion);
      // Como en la API: si quedan menos boletos que el mínimo, se venden sueltos.
      const libres = rifa.cantidadBoletos - rifa.vendidos - rifa.reservados;
      const minimo = libres >= (rifa.compraMinima ?? 1) ? (rifa.compraMinima ?? 1) : 1;
      if (pedidos.length < minimo) {
        const faltan = minimo - pedidos.length;
        throw new ErrorDatos('compra_minima', `Esta rifa se compra desde ${minimo} boletos. Te ${faltan === 1 ? 'falta 1' : `faltan ${faltan}`}.`, {
          minimo,
          elegidos: pedidos.length,
        });
      }
      const estado = lectorDe(rifa);
      const ocupados = pedidos.filter((n) => {
        const i = indiceDe(rifa, n);
        return i === null || estado(i) !== 'disponible';
      });
      if (ocupados.length > 0) {
        const mensaje =
          ocupados.length === 1
            ? `El ${ocupados.join('')} ya no está disponible.`
            : `Estos números ya no están disponibles: ${listaConY(ocupados)}.`;
        throw new ErrorDatos('no_disponible', mensaje, { numeros: ocupados });
      }
      exigirLimite(rifa.precioBoleto, pedidos.length, minimo);
      const creada = ahora();
      const reserva: ReservaInterna = {
        id: siguienteId('reserva'),
        rifaId,
        numeros: pedidos,
        creadaEn: isoColombia(creada),
        vence: isoColombia(venceReserva(creada)),
        total: rifa.precioBoleto * pedidos.length,
        estado: 'activa',
        conDueno: e.sesion,
        ...(opcionesReserva.ubicacion ? { ubicacion: clonar(opcionesReserva.ubicacion) } : {}),
      };
      e.reservas.set(reserva.id, reserva);
      rifa.reservados += pedidos.length;
      avisar(rifa.id);
      return sinReserva(reserva);
    },

    async reserva(id) {
      await pausa();
      vencerReservas();
      const r = e.reservas.get(id);
      if (!r) throw new ErrorDatos('no_encontrado', 'No encontramos esa reserva.');
      if (r.estado === 'vencida') throw new ErrorDatos('reserva_vencida', 'Tu reserva venció.');
      return { ...sinReserva(r), ...(r.estado === 'activa' ? {} : { vigente: false as const }) };
    },

    async asociarReserva(id) {
      await pausa();
      exigirSesion();
      vencerReservas();
      const r = e.reservas.get(id);
      if (!r) throw new ErrorDatos('no_encontrado', 'No encontramos esa reserva.');
      if (r.estado === 'vencida') throw new ErrorDatos('reserva_vencida', 'Tu reserva venció. Vuelve a elegir tus números.');
      if (r.estado !== 'activa') throw new ErrorDatos('no_disponible', 'Esta reserva ya no está activa.');
      r.conDueno = true;
      return sinReserva(r);
    },

    async liberarReserva(id) {
      await pausa();
      vencerReservas();
      const r = e.reservas.get(id);
      if (!r) throw new ErrorDatos('no_encontrado', 'No encontramos esa reserva.');
      if (r.estado !== 'activa') return;
      r.estado = 'liberada';
      const rifa = buscarRifa(r.rifaId);
      rifa.reservados = Math.max(0, rifa.reservados - r.numeros.length);
      avisar(rifa.id);
    },

    pagoExterno: () => Promise.resolve(false),
    formularioPago: () => Promise.resolve(null),
    entregarCodigoPago: () => Promise.reject(new ErrorDatos('no_implementado', 'Ese pago no espera un código.')),
    pedirOtroCodigoPago: () => Promise.reject(new ErrorDatos('no_implementado', 'Ese pago no espera un código.')),

    // En el ejemplo se paga aquí mismo: nadie vuelve de ninguna parte.
    resultadoPago: (_reservaId, referencia) => Promise.resolve({ estado: 'rechazado', motivo: 'No pudimos confirmar el pago.', referencia }),

    async pagar(reservaId, _medio: MedioPago, opcionesPago: OpcionesPago = {}): Promise<ResultadoPago> {
      await pausa();
      exigirSesion();
      vencerReservas();
      const r = e.reservas.get(reservaId);
      if (!r) throw new ErrorDatos('no_encontrado', 'No encontramos esa reserva.');
      if (r.estado === 'vencida') return { estado: 'reserva_vencida' };
      if (r.estado !== 'activa') throw new ErrorDatos('no_encontrado', 'Esta reserva ya no está activa.');
      if (opciones.exigirRegistro && !e.jugador) {
        throw new ErrorDatos('registro_incompleto', 'Antes de tu primera compra completa tu registro.', {
          faltan: [...CAMPOS_OBLIGATORIOS],
          pantalla: 'registro_jugador',
        });
      }
      if (opciones.exigirRegistro && estadoRegistro().requiereConfirmacion) {
        throw new ErrorDatos(
          'registro_por_actualizar',
          'Han pasado 12 meses desde que confirmaste tus datos. Revísalos para seguir comprando.',
          { pantalla: 'registro_jugador' },
        );
      }
      exigirPuedeComprar();
      const enVenta = buscarRifa(r.rifaId);
      exigirVentasActivas(enVenta, r.numeros);
      exigirLimite(enVenta.precioBoleto, r.numeros.length, 1, r.id);
      // Como en la API: pagar una reserva hecha sin sesión la deja a nombre de quien paga.
      r.conDueno = true;
      exigirLugar(buscarRifa(r.rifaId), opcionesPago.ubicacion ?? r.ubicacion);
      if (opcionesPago.ubicacion) r.ubicacionPago = clonar(opcionesPago.ubicacion);
      const rifa = buscarRifa(r.rifaId);
      if (pagoRechazado || opcionesPago.simularRechazo) {
        // C8: la pasarela rechazó el pago; no hubo cobro. La reserva sigue hasta que venza, para intentarlo de nuevo.
        return { estado: 'rechazado', motivo: MOTIVO_RECHAZO, referencia: referenciaPago(reservaId) };
      }

      const compradoEn = isoColombia(ahora());
      const nuevos: Boleto[] = r.numeros.map((numero) => {
        const boleto: Boleto = conHash({
          id: `b-${rifa.id}-${numero}`,
          rifaId: rifa.id,
          numero,
          titular: titular(),
          compradoEn,
          valor: rifa.precioBoleto,
          codigo: codigoBoleto(rifa.id, numero),
          estado: 'en_venta',
        });
        e.boletos.unshift(boleto);
        return boleto;
      });
      r.estado = 'pagada';
      rifa.reservados = Math.max(0, rifa.reservados - r.numeros.length);
      rifa.vendidos += r.numeros.length;
      avisar(rifa.id);
      unirseAlCanal(rifa);
      return { estado: 'aprobado', boletos: clonar(nuevos), referencia: referenciaPago(reservaId) };
    },

    // Boletos y premio ----------------------------------------------------------

    async boletos() {
      await pausa();
      exigirSesion();
      return e.boletos.map(conRifa);
    },

    async boleto(id) {
      await pausa();
      exigirSesion();
      return conRifa(buscarBoleto(id));
    },

    async lineaTiempo(rifaId) {
      await pausa();
      return lineaDe(buscarRifa(rifaId));
    },

    async resultado(rifaId) {
      await pausa();
      const rifa = buscarRifa(rifaId);
      if (!rifa.resultado) throw new ErrorDatos('no_encontrado', 'Esta rifa todavía no tiene resultado.');
      return clonar(rifa.resultado);
    },

    async premios() {
      await pausa();
      exigirSesion();
      return clonar(e.reclamos);
    },

    async reclamo(boletoId, opcionesPremio) {
      await pausa();
      exigirSesion();
      return clonar(conPremio(buscarReclamo(boletoId), opcionesPremio?.premioId));
    },

    async enviarVerificacion(boletoId, archivos, opcionesVerificacion: OpcionesVerificacion = {}) {
      await pausa();
      exigirSesion();
      const r = buscarReclamo(boletoId);
      if (opcionesVerificacion.biometriaAutorizada === false) {
        // Sin autorización biométrica: se verifica en persona el día de la entrega.
        r.modalidadIdentidad = 'en_persona';
        r.identidadVista = false;
        r.enLaApp = 'disponible';
        r.pasos.identidad = 'hecho';
        delete r.rechazo;
        return clonar(r);
      }
      if (!r.rechazo && (!archivos.cedula[0] || !archivos.cedula[1] || !archivos.selfie)) {
        throw new ErrorDatos('desconocido', 'Faltan fotos: la cédula por ambas caras y la selfie.');
      }
      const escenario = opcionesVerificacion.simular ?? 'en_revision';
      if (escenario === 'rechazada' || escenario === 'no_coincide') {
        const intento = (r.rechazo?.intento ?? 0) + 1;
        if (r.enLaApp) r.enLaApp = 'rechazada';
        else r.pasos.identidad = 'rechazado';
        r.rechazo = {
          motivo: escenario === 'rechazada' ? 'La foto del respaldo de la cédula salió borrosa.' : 'La cédula no coincide con el titular del boleto.',
          ...(escenario === 'rechazada' ? { fotoARepetir: 'cedula_reverso' } : {}),
          fotosARepetir: escenario === 'rechazada' ? ['cedula_reverso'] : ['cedula_frente', 'cedula_reverso'],
          intento,
          contactoPersona: intento >= 2,
        };
        return clonar(r);
      }
      delete r.rechazo;
      if (r.enLaApp && escenario === 'en_revision') {
        // La entrega sigue su curso mientras miran las fotos.
        r.enLaApp = 'en_revision';
        return clonar(r);
      }
      if (escenario === 'aprobada') {
        delete r.enLaApp;
        delete r.modalidadIdentidad;
        r.identidadVista = true;
      }
      r.pasos.identidad = escenario === 'aprobada' ? 'hecho' : 'en_revision';
      r.fechas = { ...r.fechas, identidad: isoColombia(ahora()) };
      return clonar(r);
    },

    async aceptarEntrega(boletoId, direccion) {
      await pausa();
      exigirSesion();
      const r = buscarReclamo(boletoId);
      if (!r.entrega) throw new ErrorDatos('no_encontrado', 'Todavía no hay una propuesta de entrega.');
      if (direccion.trim()) r.entrega.lugar = `Tu dirección en ${e.comprador.ciudad}: ${direccion.trim()}`;
      r.entrega.acordada = true;
      r.entrega.confirmadaEn = isoColombia(ahora());
      r.pasos.entrega = 'hecho';
      r.fechas = { ...r.fechas, entrega: r.entrega.confirmadaEn };
      return clonar(r);
    },

    async proponerEntrega(boletoId, fechaPropuesta, franja, _comentario, opciones) {
      await pausa();
      exigirSesion();
      const r = buscarReclamo(boletoId);
      r.entrega = {
        fecha: fechaPropuesta,
        franja,
        lugar: opciones?.direccion ? `Tu dirección en ${e.comprador.ciudad}: ${opciones.direccion}` : (r.entrega?.lugar ?? ''),
        quienEntrega: r.entrega?.quienEntrega ?? '',
        envio: r.entrega?.envio ?? '',
        acordada: false,
        acta: r.entrega?.acta ?? '',
        actaFirmada: false,
        declaracionSubida: false,
        recibido: false,
      };
      r.pasos.entrega = 'en_revision';
      return clonar(r);
    },

    async subirDeclaracion(boletoId, archivo) {
      await pausa();
      exigirSesion();
      const r = buscarReclamo(boletoId);
      if (!r.entrega?.acordada) throw new ErrorDatos('no_disponible', 'Disponible cuando acuerden la entrega');
      r.entrega.declaracionSubida = true;
      r.declaracion = archivoSubido(archivo);
      r.pasos.declaracion = 'en_revision';
      return clonar(r);
    },

    async pedirCodigoEntrega(boletoId) {
      await pausa();
      exigirSesion();
      const r = buscarReclamo(boletoId);
      if (r.codigoEntrega?.validadoEn) throw new ErrorDatos('codigo_usado', 'Ya entregaste tu código al recibir el premio.', { codigoApi: 'CODIGO_YA_USADO' });
      if (!r.combo && !r.entrega?.acordada) throw new ErrorDatos('no_disponible', 'Disponible cuando acuerden la entrega');
      if (r.combo ? r.combo.entregados === r.combo.total : r.entrega?.recibido) {
        throw pasoNoDisponible('Este premio ya no necesita código: está entregado o prescrito.', 'CODIGO_NO_DISPONIBLE');
      }
      // Cada vez sale uno nuevo; el código solo va en esta respuesta, como en la API.
      const codigo = CODIGOS_ENTREGA[codigosPedidos++ % CODIGOS_ENTREGA.length] ?? 'K7QM-4T9X';
      r.codigoEntrega = { bloqueado: false, generadoEn: isoColombia(ahora()), ayuda: AYUDA_CODIGO };
      return clonar({ ...conPremio(r), codigoEntrega: { ...r.codigoEntrega, codigo } });
    },

    // Respaldo de entrega -------------------------------------------------------

    async respaldo(codigo) {
      await pausa();
      const cifras = codigo.replace(/\D/g, '');
      const buscado = `RC-${cifras.padStart(5, '0')}`;
      const r = cifras ? respaldosEjemplo.find((x) => x.codigo === buscado) : undefined;
      if (!r) {
        throw new ErrorDatos('no_encontrado', `El código ${cifras ? buscado : codigo.trim()} no es de Clover. No compres un boleto que muestre ese respaldo.`, { codigoApi: 'RESPALDO_NO_EXISTE' });
      }
      return clonar(r);
    },

    async respaldoPremio(boletoId, opcionesPremio) {
      await pausa();
      exigirSesion();
      return clonar(respaldoDelPremio(boletoId, opcionesPremio));
    },

    async pedirRespaldo(boletoId, pedido, opcionesPremio) {
      await pausa();
      exigirSesion();
      const r = respaldoDelPremio(boletoId, opcionesPremio);
      if (r.caso) throw pasoNoDisponible('Ya pediste que Clover responda por este premio.', 'RESPALDO_YA_PEDIDO');
      if (!r.puedePedir) throw new ErrorDatos('plazo_vigente', r.porQueNo?.texto ?? 'El rifador todavía está a tiempo de entregarte el premio.', { codigoApi: 'PLAZO_VIGENTE', detalles: { vence: r.venceRifador } });
      const direccion = pedido.direccion.trim();
      if (direccion.length < 8 || direccion.length > 200) throw new ErrorDatos('desconocido', 'Escribe la dirección completa, con la ciudad.', { campos: { direccion: 'Escribe la dirección completa, con la ciudad.' } });
      r.caso = { ...(r.respaldo ? casoNuevo() : casoDeCombo(isoColombia(ahora()))), motivo: pedido.motivo, direccion, pedidoEn: isoColombia(ahora()) };
      r.puedePedir = false;
      return clonar(r);
    },

    async responderRespaldo(boletoId, acepta, opcionesPremio) {
      await pausa();
      exigirSesion();
      const r = respaldoDelPremio(boletoId, opcionesPremio);
      if (!r.caso || !r.puedeResponder) throw pasoNoDisponible('Este caso ya va en otro paso.', 'CASO_EN_OTRO_PASO');
      const { motivo, direccion, pedidoEn } = r.caso;
      r.caso = { ...(acepta ? casoAcordado() : casoNuevo()), motivo, direccion, pedidoEn };
      r.puedeResponder = false;
      r.puedeConfirmar = acepta;
      return clonar(r);
    },

    async confirmarRespaldo(boletoId, opcionesPremio) {
      await pausa();
      exigirSesion();
      const r = respaldoDelPremio(boletoId, opcionesPremio);
      if (!r.caso || !r.puedeConfirmar) throw pasoNoDisponible('Este caso ya va en otro paso.', 'CASO_EN_OTRO_PASO');
      const hoy = isoColombia(ahora());
      r.caso = { ...r.caso, estado: 'entregado', recibidoEn: hoy, entregadoEn: hoy, pasos: r.caso.pasos.map((p) => ({ ...p, hecho: true })) };
      r.puedeConfirmar = false;
      return clonar(r);
    },

    async confirmarRecibido(boletoId, opcionesPremio) {
      await pausa();
      exigirSesion();
      const r = buscarReclamo(boletoId);
      if (r.combo) {
        const p = r.combo.premios.find((x) => x.id === conPremio(r, opcionesPremio?.premioId).premioId);
        if (!p || p.entregado) throw pasoNoDisponible('Ya confirmaste que recibiste este premio.', 'ENTREGA_CERRADA');
        if (p.estadoCodigo !== 'cita_acordada') throw new ErrorDatos('no_disponible', 'Disponible cuando acuerden la entrega');
        Object.assign(p, { entregado: true, estado: 'Recibido', estadoCodigo: 'recibido', recibidoEn: isoColombia(ahora()) });
        delete p.cita;
        const total = r.combo.total;
        r.combo.entregados = r.combo.premios.filter((x) => x.entregado).length;
        const todos = r.combo.entregados === total;
        r.combo.texto = todos ? `Ya tienes los ${total}` : `Ya vas en ${r.combo.entregados} de ${total}`;
        if (todos) r.pasos = { ...r.pasos, entrega: 'hecho', declaracion: 'hecho' };
        return clonar(conPremio(r, p.id));
      }
      const entrega = r.entrega;
      if (!entrega?.acordada) throw new ErrorDatos('no_disponible', 'Disponible cuando acuerden la entrega');
      const diaEntrega = Date.parse(`${entrega.fecha.slice(0, 10)}T00:00:00-05:00`);
      if (!entrega.declaracionSubida || ahora().getTime() < diaEntrega) {
        throw new ErrorDatos('no_disponible', `Se activa el ${fecha(entrega.fecha)}, cuando subas la declaración jurada.`);
      }
      entrega.recibido = true;
      entrega.actaFirmada = true;
      r.pasos.declaracion = 'hecho';
      r.fechas = { ...r.fechas, declaracion: isoColombia(ahora()) };
      return clonar(r);
    },

    // Descargas: los PDF los arma el servidor; en ejemplo no hay --------------------

    async documentos() {
      await pausa();
      return [];
    },

    async descargar() {
      await pausa();
      throw new ErrorDatos('no_implementado', 'En los datos de ejemplo no hay documentos para descargar.');
    },

    // Verificador público --------------------------------------------------------

    async verificarBoleto(codigo): Promise<VerificacionBoleto> {
      await pausa();
      if (validarCodigoBoleto(codigo) !== null) return { valido: false, motivo: 'formato' };
      const normal = normalizarCodigo(codigo);
      const anulado = boletosAnulados.find((b) => b.codigo === normal);
      const boleto = e.boletos.find((b) => b.codigo === normal);
      const encontrado = boleto ?? anulado;
      if (!encontrado) return { valido: false, motivo: 'no_existe' };
      const rifa = buscarRifa(encontrado.rifaId);
      const rifador = buscarRifador(rifa.rifadorId);
      const verificacion: VerificacionBoleto = {
        valido: true,
        boleto: {
          numero: encontrado.numero,
          titular: encontrado.titular,
          codigo: encontrado.codigo,
          estado: boleto ? boleto.estado : 'anulado',
          compradoEn: encontrado.compradoEn,
          ...(boleto ? { estadoColjuegos: boleto.estado === 'ganador' ? ('G' as const) : ('V' as const) } : {}),
        },
        rifa: {
          id: rifa.id,
          nombre: rifa.nombre,
          loteria: rifa.loteria,
          fechaSorteo: rifa.fechaSorteo,
          cierreVentas: rifa.cierreVentas,
          cantidadBoletos: rifa.cantidadBoletos,
          vendidos: rifa.vendidos,
          estado: rifa.estado,
          cifras: rifa.cifras,
          reglaSorteo: rifa.reglaSorteo,
          garantias: rifa.garantias,
          nivel: rifa.nivel,
          ...(rifa.resultado ? { resultado: rifa.resultado } : {}),
        },
        rifador: { nombre: rifador.nombre, verificado: rifador.verificado },
        historial: lineaDe(rifa),
      };
      if (!boleto && anulado) verificacion.anulacion = { fecha: anulado.anuladoEn, motivo: anulado.motivo };
      if (boleto?.hashBoleto) {
        // Se recalcula con los datos guardados: coincide si nadie tocó el boleto.
        verificacion.hash = boleto.hashBoleto;
        verificacion.hashCoincide = conHash({ ...boleto, hashBoleto: '' }).hashBoleto === boleto.hashBoleto;
      }
      // TC2b: el sello público con su prueba (solo boletos vendidos; un anulado no tiene sello).
      const sello = boleto ? comprobacionPorCodigo(boleto.codigo) : null;
      if (sello) verificacion.sello = sello;
      return clonar(verificacion);
    },

    // Rifadores y preguntas -----------------------------------------------------

    async rifador(id) {
      await pausa();
      const loSigo = e.sesion && e.comprador.siguiendo.includes(id);
      return { ...clonar(buscarRifador(id)), ...(loSigo ? { loSigo } : {}) };
    },

    async rifasDeRifador(id) {
      await pausa();
      buscarRifador(id);
      return clonar({
        activas: e.rifas.filter((r) => r.rifadorId === id && r.estado === 'en_venta'),
        pasadas: e.rifasPasadas[id] ?? [],
      });
    },

    async videosDeRifador(id) {
      await pausa();
      buscarRifador(id);
      const suyas = new Set(e.rifas.filter((r) => r.rifadorId === id).map((r) => r.id));
      return clonar(e.videos.filter((v) => suyas.has(v.rifaId)));
    },

    async entregasDeRifador(id) {
      await pausa();
      buscarRifador(id);
      return (e.rifasPasadas[id] ?? [])
        .filter((r) => r.premioEntregado)
        .map((r) => ({ rifaId: r.id, premio: r.nombre, numeroGanador: r.numeroGanador, fechaSorteo: r.fechaSorteo, ...(entregasPasadas[r.id] ?? { entregadoEn: r.fechaSorteo }) }));
    },

    async seguir(usuarioId, seguir) {
      await pausa();
      exigirSesion();
      const comprador = e.perfiles.find((p) => p.id === usuarioId);
      const rifador = comprador ? undefined : buscarRifador(usuarioId);
      const yaLoSigue = e.comprador.siguiendo.includes(usuarioId);
      if (seguir === yaLoSigue) return;
      e.comprador.siguiendo = seguir ? [...e.comprador.siguiendo, usuarioId] : e.comprador.siguiendo.filter((x) => x !== usuarioId);
      if (rifador) rifador.seguidores = Math.max(0, rifador.seguidores + (seguir ? 1 : -1));
      else if (comprador) comprador.loSigo = seguir;
    },

    async preguntas(rifaId, filtro: FiltroPreguntas = {}) {
      await pausa();
      buscarRifa(rifaId);
      let lista = e.preguntas.filter((p) => p.rifaId === rifaId);
      if (filtro.filtro === 'respondidas') lista = lista.filter((p) => !p.oculta && p.respuesta);
      if (filtro.filtro === 'sin_responder') lista = lista.filter((p) => !p.oculta && !p.respuesta);
      return clonar(lista.sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha)));
    },

    async preguntar(rifaId, texto) {
      await pausa();
      exigirSesion();
      const rifa = buscarRifa(rifaId);
      if (rifa.estado !== 'en_venta') throw new ErrorDatos('no_disponible', 'Las preguntas se cerraron con las ventas.');
      const error = validarPregunta(texto);
      if (error) throw new ErrorDatos('desconocido', error);
      if (pareceTelefono(texto) || pareceEnlace(texto) || /\S+@\S+\.\S+/.test(texto)) {
        throw new ErrorDatos(
          'bloqueado',
          'Quita el teléfono, correo o enlace para publicar. Aquí no se comparten datos de contacto ni de pago.',
        );
      }
      const pregunta: Pregunta = {
        id: siguienteId('pregunta'),
        rifaId,
        alias: e.comprador.alias,
        fecha: isoColombia(ahora()),
        texto: texto.trim(),
      };
      e.preguntas.unshift(pregunta);
      rifa.preguntas += 1;
      return clonar(pregunta);
    },

    // Perfiles y privacidad -----------------------------------------------------

    async perfilComprador(id): Promise<PerfilComprador> {
      await pausa();
      const perfil = e.perfiles.find((p) => p.id === id || p.alias === id);
      if (!perfil) throw new ErrorDatos('no_encontrado', 'Este perfil ya no está disponible.');
      if (perfil.id === e.comprador.id || !e.sesion) return clonar(perfil);
      const persona = personaDe(perfil.id);
      const misRifas = new Set(e.boletos.filter((b) => b.estado === 'en_venta' || b.estado === 'sorteo_pendiente').map((b) => b.rifaId));
      const grupos = perfil.grupos?.map((g) => ({ ...g, ...(e.grupos.some((x) => x.id === g.id && esMiembro(x)) ? { tuTambien: true } : {}) }));
      const rifas = perfil.rifas?.map((r) => ({ ...r, ...(misRifas.has(r.id) ? { tuTambien: true } : {}) }));
      const n = [grupos?.filter((g) => 'tuTambien' in g).length ?? 0, rifas?.filter((r) => 'tuTambien' in r).length ?? 0] as const;
      const comun = [n[0] ? `${n[0]} ${n[0] === 1 ? 'grupo' : 'grupos'}` : '', n[1] ? `${n[1]} ${n[1] === 1 ? 'rifa' : 'rifas'}` : ''].filter(Boolean);
      return clonar({
        ...perfil,
        loSigo: persona?.loSigo ?? false,
        meSigue: persona?.meSigue ?? false,
        esAmigo: persona?.esAmigo ?? false,
        ...(grupos ? { grupos } : {}),
        ...(rifas ? { rifas } : {}),
        ...(comun.length ? { enComun: `Tienen en común ${comun.join(' y ')}` } : {}),
      });
    },

    async privacidad() {
      await pausa();
      exigirSesion();
      return clonar(e.privacidad);
    },

    async guardarPrivacidad(p: Privacidad) {
      await pausa();
      exigirSesion();
      // Los bloqueados se cambian con bloquear y desbloquear, que se aplican al instante (C23).
      e.privacidad = { ...clonar(p), bloqueados: e.privacidad.bloqueados };
    },

    async bloquear(id) {
      await pausa();
      exigirSesion();
      if (e.privacidad.bloqueados.some((b) => b.id === id)) return;
      const alias = e.perfiles.find((p) => p.id === id)?.alias ?? e.rifadores.find((r) => r.id === id)?.nombre;
      if (alias === undefined) throw new ErrorDatos('no_encontrado', 'Este perfil ya no está disponible.');
      e.privacidad.bloqueados.push({ id, alias });
      e.conversaciones.forEach((c) => {
        if (c.contraparteId === id && c.tipo !== 'canal') c.bloqueada = true;
      });
    },

    async desbloquear(id) {
      await pausa();
      exigirSesion();
      e.privacidad.bloqueados = e.privacidad.bloqueados.filter((b) => b.id !== id);
      e.conversaciones.forEach((c) => {
        if (c.contraparteId === id) c.bloqueada = false;
      });
    },

    // Comunidad -----------------------------------------------------------------

    async seguidos(id) {
      await pausa();
      exigirSesion();
      if (id && id !== e.comprador.id) return [];
      return e.comprador.siguiendo.map(personaDe).filter((p): p is Persona => p !== undefined);
    },

    async seguidores(id) {
      await pausa();
      exigirSesion();
      if (id && id !== e.comprador.id) return [];
      return seguidoresLaura.filter(visible).map(personaDe).filter((p): p is Persona => p !== undefined);
    },

    async amigos() {
      await pausa();
      exigirSesion();
      return seguidoresLaura.filter(visible).map(personaDe).filter((p): p is Persona => p?.esAmigo === true);
    },

    async comunidad() {
      await pausa();
      exigirSesion();
      return {
        personas: vanPorLoMismo
          .filter((x) => visible(x.id) && !e.comprador.siguiendo.includes(x.id))
          .map((x): Persona | undefined => {
            const persona = personaDe(x.id);
            const rifa = e.rifas.find((r) => r.id === x.rifaId);
            return persona && rifa ? { ...persona, motivo: rifa.nombre, rifaEnComun: { id: rifa.id, nombre: rifa.nombre } } : persona;
          })
          .filter((p): p is Persona => p !== undefined),
        grupos: e.grupos.filter((g) => g.publico && !esMiembro(g)).map(resumenGrupo),
        nota: 'Solo sale quien elige mostrar sus rifas.',
      };
    },

    async buscarEnComunidad(texto) {
      await pausa();
      exigirSesion();
      const q = sinTildes(texto.trim());
      if (q.length < 3) return { personas: [], grupos: [] };
      return {
        personas: [...e.perfiles, ...e.rifadores]
          .filter((p) => visible(p.id) && sinTildes(p.alias).includes(q))
          .map((p) => personaDe(p.id))
          .filter((p): p is Persona => p !== undefined),
        grupos: e.grupos.filter((g) => g.publico && sinTildes(g.nombre).includes(q)).map(resumenGrupo),
      };
    },

    // Mensajes ------------------------------------------------------------------

    async conversaciones() {
      await pausa();
      exigirSesion();
      const lista = [...e.conversaciones].sort(
        (a, b) => Number(b.fijada ?? false) - Number(a.fijada ?? false) || Date.parse(b.fecha) - Date.parse(a.fecha),
      );
      return clonar(lista);
    },

    async conversacion(id) {
      await pausa();
      exigirSesion();
      return clonar(buscarConversacion(id));
    },

    async mensajes(conversacionId) {
      await pausa();
      exigirSesion();
      const conversacion = buscarConversacion(conversacionId);
      conversacion.noLeidos = 0;
      const lista = e.mensajes
        .filter((m) => m.conversacionId === conversacionId)
        .sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha));
      return clonar(lista);
    },

    async enviarMensaje(conversacionId, texto, opciones = {}) {
      await pausa();
      exigirSesion();
      const conversacion = conversacionId.startsWith('nueva-') ? abrirChat(conversacionId.slice(6)) : buscarConversacion(conversacionId);
      const limpio = texto.trim();
      const rifa = opciones.rifaId ? buscarRifa(opciones.rifaId) : null;
      const conFoto = Boolean(opciones.fotos?.length);
      if (!limpio && !rifa && !conFoto) throw new ErrorDatos('desconocido', 'Escribe un mensaje.');
      if (conversacion.tipo === 'canal') throw new ErrorDatos('bloqueado', 'Canal de solo lectura.');
      const bloqueadoPorMi = e.privacidad.bloqueados.some((b) => b.id === conversacion.contraparteId);
      if (conversacion.bloqueada || bloqueadoPorMi) {
        throw new ErrorDatos('bloqueado', 'No puedes enviar mensajes en esta conversación.');
      }
      if (pareceTarjeta(limpio)) throw new ErrorDatos('bloqueado', AVISO_TARJETA);
      // Eco local: se aplica la regla de ocultar teléfonos y enlaces de pago. No hay respuesta
      // simulada: la especificación no sugiere ninguna.
      const filtrado = filtrarMensaje(limpio);
      const mensaje: Mensaje = {
        id: siguienteId('mensaje'),
        ...(opciones.idCliente ? { idCliente: opciones.idCliente } : {}),
        conversacionId: conversacion.id,
        autor: 'yo',
        fecha: isoColombia(ahora()),
        tipo: rifa ? 'rifa' : 'texto',
        texto: rifa ? rifa.nombre : filtrado.texto,
        ...(rifa ? { rifaId: rifa.id } : {}),
        ...(filtrado.ocultos.length > 0 ? { ocultos: filtrado.ocultos } : {}),
        estado: 'enviado',
      };
      // Las fotos no se guardan en los datos de ejemplo: solo las ve quien las eligió.
      if (conFoto && !limpio) return clonar(mensaje);
      e.mensajes.push(mensaje);
      conversacion.vistaPrevia = mensaje.texto;
      conversacion.fecha = mensaje.fecha;
      if (conversacion.solicitud === 'enviada') conversacion.noPuedeEscribir = `Espera a que ${conversacion.nombre} acepte tu solicitud.`;
      return clonar(mensaje);
    },

    async ajustarConversacion(id, ajustes) {
      await pausa();
      exigirSesion();
      Object.assign(buscarConversacion(id), ajustes);
    },

    async solicitudesMensajes() {
      await pausa();
      exigirSesion();
      return clonar(e.solicitudes);
    },

    async responderSolicitudMensaje(id, aceptar) {
      await pausa();
      exigirSesion();
      const c = buscarConversacion(id);
      e.solicitudes = e.solicitudes.filter((x) => x.id !== id);
      if (!aceptar) return;
      delete c.solicitud;
      if (!e.conversaciones.includes(c)) e.conversaciones.push(c);
    },

    async grupo(id): Promise<Grupo> {
      await pausa();
      exigirSesion();
      return clonar(buscarGrupo(id));
    },

    async grupoPorEnlace(codigo) {
      await pausa();
      const g = e.grupos.find((x) => x.enlaceInvitacion.endsWith(`/${codigo}`));
      if (!g) throw new ErrorDatos('no_encontrado', 'Este enlace ya no sirve.');
      return resumenGrupo(g);
    },

    async unirseAGrupo(id) {
      await pausa();
      exigirSesion();
      const g = buscarGrupo(id);
      // Con o sin enlace, quien administra decide: queda como solicitud.
      if (!esMiembro(g)) g.estado = 'solicitado';
      return clonar(g);
    },

    async retirarseDeGrupo(id) {
      await pausa();
      exigirSesion();
      const g = buscarGrupo(id);
      if (!esMiembro(g)) g.estado = 'fuera';
    },

    async invitacionesGrupos() {
      await pausa();
      exigirSesion();
      return e.grupos.filter((g) => g.estado === 'invitado').map(resumenGrupo);
    },

    async solicitudesGrupo(id) {
      await pausa();
      exigirSesion();
      buscarGrupo(id);
      return (e.solicitudesGrupos[id] ?? []).map(personaDe).filter((p): p is Persona => p !== undefined);
    },

    async responderSolicitudGrupo(id, personaId, aceptar) {
      await pausa();
      exigirSesion();
      const g = buscarGrupo(id);
      const pendientes = e.solicitudesGrupos[id] ?? [];
      const persona = personaDe(personaId);
      if (!pendientes.includes(personaId) || !persona) throw new ErrorDatos('no_encontrado', 'Esta solicitud ya no está.');
      e.solicitudesGrupos[id] = pendientes.filter((x) => x !== personaId);
      g.solicitudesPendientes = e.solicitudesGrupos[id].length;
      if (aceptar) g.miembros.push({ id: personaId, alias: persona.nombre });
    },

    async invitarAGrupo(id) {
      await pausa();
      exigirSesion();
      // Entran cuando acepten: la lista de miembros no cambia.
      buscarGrupo(id);
    },

    async quitarMiembro(id, personaId) {
      await pausa();
      exigirSesion();
      const g = buscarGrupo(id);
      g.miembros = g.miembros.filter((m) => m.id !== personaId);
    },

    async salirDeGrupo(id) {
      await pausa();
      exigirSesion();
      const g = buscarGrupo(id);
      g.miembros = g.miembros.filter((m) => m.id !== e.comprador.id);
      e.conversaciones = e.conversaciones.filter((c) => c.id !== id);
    },

    async compartirRifaEnGrupo(id, rifaId) {
      await pausa();
      exigirSesion();
      const g = buscarGrupo(id);
      const rifa = buscarRifa(rifaId);
      if (!g.rifas.includes(rifaId)) g.rifas.push(rifaId);
      g.compartidasPor = { ...g.compartidasPor, [rifaId]: e.comprador.alias };
      e.mensajes.push({ id: siguienteId('mensaje'), conversacionId: id, autor: 'yo', fecha: isoColombia(ahora()), tipo: 'rifa', texto: rifa.nombre, rifaId, estado: 'enviado' });
    },

    async motivosReporte() {
      await pausa();
      return clonar(motivosEjemplo);
    },

    async crearGrupo(nombre, invitados, opcionesGrupo = {}) {
      await pausa();
      exigirSesion();
      const limpio = nombre.trim();
      if (limpio.length < 3) throw new ErrorDatos('desconocido', 'Escribe un nombre de al menos 3 caracteres.');
      if (limpio.length > 40) throw new ErrorDatos('desconocido', 'El nombre tiene máximo 40 caracteres.');
      if (pareceTelefono(limpio) || pareceEnlace(limpio) || limpio.includes('@')) {
        throw new ErrorDatos('bloqueado', 'El nombre no puede tener teléfonos, correos ni enlaces.');
      }
      // Solo compradores que no estén bloqueados. Entran al grupo cuando acepten la invitación.
      const aliases = invitados
        .filter((id) => !e.privacidad.bloqueados.some((b) => b.id === id))
        .map((id) => e.perfiles.find((p) => p.id === id && p.id !== e.comprador.id)?.alias)
        .filter((a): a is string => a !== undefined);
      const id = siguienteId('grupo');
      const grupo: Grupo = {
        id,
        nombre: limpio,
        miembros: [{ id: e.comprador.id, alias: e.comprador.alias, admin: true }],
        rifas: [],
        enlaceInvitacion: opcionesGrupo.enlace === false ? '' : ENLACE_GRUPO_NUEVO,
        ...(opcionesGrupo.descripcion?.trim() ? { descripcion: opcionesGrupo.descripcion.trim() } : {}),
        ...(opcionesGrupo.publico ? { publico: true } : {}),
        ...(opcionesGrupo.categoria ? { categoria: opcionesGrupo.categoria } : {}),
      };
      const textoSistema =
        aliases.length > 0 ? `Creaste el grupo. Invitaste a ${listaConY(aliases)}.` : 'Creaste el grupo.';
      const cuando = isoColombia(ahora());
      e.grupos.push(grupo);
      e.conversaciones.push({
        id,
        tipo: 'grupo',
        nombre: limpio,
        vistaPrevia: textoSistema,
        fecha: cuando,
        noLeidos: 0,
        miembros: 1,
      });
      e.mensajes.push({ id: siguienteId('mensaje'), conversacionId: id, autor: 'sistema', fecha: cuando, tipo: 'sistema', texto: textoSistema });
      return clonar(grupo);
    },

    async reportar(reporte) {
      await pausa();
      if (!reporte.motivo.trim()) throw new ErrorDatos('desconocido', 'Elige un motivo para continuar.');
      const id = `REP-${(123 + e.reportes.length).toString().padStart(6, '0')}`;
      e.reportes.push({ ...clonar(reporte), id });
      return { id };
    },

    // Asistente -----------------------------------------------------------------

    async preguntarAsistente(texto) {
      await pausa();
      exigirSesion();
      const especial = porMinimoOLugar(texto);
      if (especial) return especial;
      const regla = guionAsistente.find((r) => r.claves.some((c) => coincideClave(texto, c)));
      let respuesta = clonar(regla?.respuesta ?? respuestaPorDefecto);
      if (respuesta.confirmacion?.accion === 'reservar') respuesta = resolverReserva(respuesta, texto);
      else if (respuesta.boletos) respuesta = boletosActuales(respuesta);
      return respuesta;
    },

    // Registro del jugador (§3.3.2.1) -------------------------------------------

    async estadoRegistro() {
      await pausa();
      exigirSesion();
      return estadoRegistro();
    },

    async leerDocumento(imagenes, opcionesLectura = {}) {
      await pausa();
      // Sin `exigirSesion`: leer no guarda nada, y una cuenta nueva de C5 todavía no tiene sesión en el ejemplo
      // (la crea `registrar` con los datos leídos). En la API la sesión ya existe desde el código de C5.
      if (!imagenes?.frente) throw new ErrorDatos('documento_ilegible', 'Falta la foto del frente de tu cédula.');
      const modo = opcionesLectura.simular ?? opciones.lecturaDocumento ?? 'completa';
      if (modo === 'ilegible') throw new ErrorDatos('documento_ilegible', MENSAJE_ILEGIBLE);
      return lecturaSimulada(personaDeLaCedula(), modo);
    },

    async revisarCedula(lado) {
      await pausa();
      if (opciones.lecturaDocumento === 'ilegible') throw new ErrorDatos('documento_ilegible', MENSAJE_ILEGIBLE);
      return `ARC-EJEMPLO-${lado.toUpperCase()}`;
    },

    async empezarPruebaVida() {
      await pausa();
      return pasoDeEjemplo(0);
    },

    async pasoPruebaVida(_id, paso) {
      await pausa();
      return pasoDeEjemplo(PASOS_VIDA.indexOf(paso) + 1);
    },

    async selfieHecha() {
      await pausa();
      return null;
    },

    async departamentos(): Promise<Departamento[]> {
      await pausa();
      const porCodigo = new Map<string, Departamento>();
      for (const m of municipiosEjemplo) {
        const codigo = m.codigoDane.slice(0, 2);
        const d = porCodigo.get(codigo) ?? { codigo, nombre: m.departamento, municipios: 0 };
        d.municipios += 1;
        porCodigo.set(codigo, d);
      }
      return [...porCodigo.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    },

    async parametros() {
      await pausa();
      const { textos: _textos, ...norma } = parametrosNorma();
      const global = suspension === true || (typeof suspension === 'object' && !suspension.rifas);
      const motivo = typeof suspension === 'object' ? suspension.motivo : undefined;
      return conTextos({
        ...norma,
        ...clonar(opciones.parametros ?? {}),
        ...(global ? { ventasSuspendidas: motivo ? { motivo } : {} } : {}),
      });
    },

    async municipioPorUbicacion(ubicacion) {
      await pausa();
      const m = municipioMasCercano(municipiosEjemplo, ubicacion);
      // Como en la API: la cabecera más cercana es una aproximación que la persona confirma.
      return m ? { ...soloMunicipio(m), aproximado: true } : null;
    },

    async municipioCercano() {
      await pausa();
      return null;
    },

    async buscarMunicipios(texto, opcionesMunicipios = {}) {
      await pausa();
      const depto = opcionesMunicipios.departamento;
      const lista = depto ? municipiosEjemplo.filter((m) => m.codigoDane.startsWith(depto)) : municipiosEjemplo;
      if (depto && !texto.trim()) return lista.map(soloMunicipio).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
      return filtrarMunicipios(lista, texto);
    },

    async guardarDatosJugador(datos) {
      await pausa();
      exigirSesion();
      const hoy = ahora();
      const errores = validarDatosJugador(datos, hoy);
      if (edadEn(datos.fechaNacimiento, hoy) < 18) {
        throw new ErrorDatos('menor_de_edad', 'Para comprar en Clover debes tener 18 años cumplidos.', { campos: errores });
      }
      if (hayErrores(errores)) throw new ErrorDatos('desconocido', 'Revisa los datos marcados.', { campos: errores });
      const limpio = clonar(datos);
      limpio.numeroIdentificacion = limpio.numeroIdentificacion.replace(/[\s.]/g, '').toUpperCase();
      limpio.celular = formatoCelular(limpio.celular);
      limpio.correo = limpio.correo.trim();
      if (limpio.tipoIdentificacion !== 'CE') delete limpio.vencimientoDocumento;
      e.jugador = limpio;
      e.confirmadoEn = isoColombia(hoy);
      e.comprador.documentoTerminaEn = limpio.numeroIdentificacion.slice(-4);
      e.comprador.mayorDeEdad = true;
      return estadoRegistro();
    },

    async confirmarDatosVigentes() {
      await pausa();
      exigirSesion();
      if (!e.jugador) throw new ErrorDatos('registro_incompleto', 'Primero completa tu registro.');
      e.confirmadoEn = isoColombia(ahora());
      return estadoRegistro();
    },
  };

  return repo;
}
