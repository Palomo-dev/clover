/**
 * Repositorio de ejemplo: todo en memoria, con la historia de Laura (ver `diseno/comp/CONTEXTO.md`).
 * Cada instancia clona los datos y es independiente. No escribe en ningún servicio.
 */
import {
  ErrorDatos,
  MAXIMO_NUMEROS_POR_CONSULTA,
  type BloqueNumeros,
  type BoletoConRifa,
  type DatosRegistro,
  type ElementoDescubrir,
  type FiltroPreguntas,
  type FiltroRifas,
  type OpcionesPago,
  type RangoNumeros,
  type TamanoRifa,
  type RepositorioCompradores,
} from '../repositorio';
import type {
  Boleto,
  Categoria,
  Comprador,
  ConteosRifa,
  Conversacion,
  DatosCuenta,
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
  VerificacionBoleto,
} from '../tipos';
import { cantidad, fecha, miles, numeroBoleto, partesColombia } from '../logica/formato';
import { AVISO_TARJETA, filtrarMensaje, pareceEnlace, pareceTarjeta, pareceTelefono } from '../logica/chat';
import { MAXIMO_NUMEROS, venceReserva, ventasAbiertas } from '../logica/reserva';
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
  reclamos as reclamosEjemplo,
  rifadores as rifadoresEjemplo,
  rifas as rifasEjemplo,
  rifasPasadas as rifasPasadasEjemplo,
  videos as videosEjemplo,
} from './catalogo';
import {
  ENLACE_GRUPO_NUEVO,
  conversaciones as conversacionesEjemplo,
  grupos as gruposEjemplo,
  guionAsistente,
  mensajes as mensajesEjemplo,
  perfiles as perfilesEjemplo,
  preferencias as preferenciasEjemplo,
  preguntas as preguntasEjemplo,
  privacidad as privacidadEjemplo,
  detallesReclamosCuenta,
  reclamosCuenta as reclamosCuentaEjemplo,
  respuestaPorDefecto,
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
}

/** Código que acepta la verificación simulada (C5). */
export const CODIGO_EJEMPLO = '123456';

const MOTIVO_RECHAZO = 'La pasarela de pagos rechazó el pago. No se hizo ningún cobro.';

type EstadoReserva = 'activa' | 'pagada' | 'liberada' | 'vencida';
interface ReservaInterna extends Reserva {
  estado: EstadoReserva;
  /** Si ya es de la cuenta. Una reserva hecha sin sesión queda sin dueño hasta `asociarReserva`. */
  conDueno: boolean;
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

export function crearRepositorioEjemplo(opciones: OpcionesEjemplo = {}): RepositorioCompradores {
  const latencia = opciones.latenciaMs ?? 0;
  const ahora = opciones.ahora ?? (() => new Date());
  const pagoRechazado = opciones.pagoRechazado ?? false;

  // Estado en memoria, clonado para que cada instancia sea independiente.
  const e = {
    sesion: opciones.sesionIniciada ?? true,
    comprador: clonar(compradorEjemplo) as Comprador,
    rifas: clonar(rifasEjemplo),
    rifadores: clonar(rifadoresEjemplo),
    rifasPasadas: clonar(rifasPasadasEjemplo),
    videos: clonar(videosEjemplo),
    boletos: clonar(boletosEjemplo),
    reclamos: clonar(reclamosEjemplo),
    preguntas: clonar(preguntasEjemplo),
    perfiles: clonar(perfilesEjemplo),
    privacidad: clonar(privacidadEjemplo),
    conversaciones: clonar(conversacionesEjemplo),
    mensajes: clonar(mensajesEjemplo),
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
  };

  /** Versión de la disponibilidad de cada rifa: cambia con cada reserva, pago o liberación. */
  const versiones = new Map<Id, number>();
  /** Quienes escuchan la disponibilidad de cada rifa (`suscribirConteos`). */
  const oyentes = new Map<Id, Set<(c: ConteosRifa) => void>>();

  /** Estado de los números de otros compradores, por rifa: se genera solo cuando se pide la rifa. */
  const mapas = new Map<Id, Uint8Array>();

  const pausa = (): Promise<void> =>
    latencia > 0 ? new Promise((resolver) => setTimeout(resolver, latencia)) : Promise.resolve();

  const siguienteId = (prefijo: string) => `${prefijo}-${++e.contador}`;

  function exigirSesion(): void {
    if (!e.sesion) throw new ErrorDatos('sin_sesion', 'Inicia sesión para continuar.');
  }

  function buscarRifa(id: Id): Rifa {
    const rifa = e.rifas.find((r) => r.id === id);
    if (!rifa) throw new ErrorDatos('no_encontrado', 'No encontramos esa rifa.');
    return rifa;
  }

  function buscarRifador(id: Id): Rifador {
    const rifador = e.rifadores.find((r) => r.id === id);
    if (!rifador) throw new ErrorDatos('no_encontrado', 'No encontramos ese rifador.');
    return rifador;
  }

  function buscarBoleto(id: Id): Boleto {
    const boleto = e.boletos.find((b) => b.id === id);
    if (!boleto) throw new ErrorDatos('no_encontrado', 'No encontramos ese boleto.');
    return boleto;
  }

  function buscarConversacion(id: Id): Conversacion {
    const c = e.conversaciones.find((x) => x.id === id);
    if (!c) throw new ErrorDatos('no_encontrado', 'No encontramos esa conversación.');
    return c;
  }

  function buscarReclamo(boletoId: Id): Reclamo {
    const r = e.reclamos.find((x) => x.boletoId === boletoId);
    if (!r) throw new ErrorDatos('no_encontrado', 'Este boleto no tiene un premio por reclamar.');
    return r;
  }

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
      rifaId: rifa.id,
      estado: rifa.estado,
      ventasAbiertas: rifa.estado === 'en_venta' && ventasAbiertas(rifa.cierreVentas, ahora()),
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

    const candidatos = new Int32Array(total);
    let largo = 0;
    for (let i = 0; i < total; i++) {
      if (!propios.comprados.has(i) && !propios.reservados.has(i)) candidatos[largo++] = i;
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
    const { estado: _estado, conDueno: _conDueno, ...reserva } = r;
    return clonar(reserva);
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

  const repo: RepositorioCompradores = {
    modo: 'ejemplo',

    // Sesión y cuenta ---------------------------------------------------------

    async sesion() {
      await pausa();
      return e.sesion ? clonar(e.comprador) : null;
    },

    async enviarCodigo(contacto) {
      await pausa();
      const error = validarContacto(contacto);
      if (error) throw new ErrorDatos('desconocido', error);
      return { enviadoA: tipoContacto(contacto) === 'celular' ? formatoCelular(contacto) : contacto.trim() };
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
      e.sesion = true;
      return clonar(e.comprador);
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

    async abrirReclamo(tema, detalle, rifaId) {
      await pausa();
      exigirSesion();
      if (!tema.trim()) throw new ErrorDatos('desconocido', 'Elige el tipo de reclamo.');
      if (detalle.trim().length < 20) {
        throw new ErrorDatos('desconocido', 'Cuéntanos un poco más: escribe al menos 20 caracteres.');
      }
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
        mensajes: [{ id: `m-${id}-1`, autor: 'yo', fecha: abierto, texto: detalle.trim() }],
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
        const alias = datos.alias.trim();
        if (alias.length < 3) throw new ErrorDatos('desconocido', 'El alias debe tener al menos 3 caracteres.', { campo: 'alias' });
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

    // Descubrir e intereses ---------------------------------------------------

    async descubrir() {
      await pausa();
      const peso = (rifa: Rifa) =>
        (e.comprador.siguiendo.includes(rifa.rifadorId) ? 2 : 0) + (e.comprador.intereses.includes(rifa.categoria) ? 1 : 0);
      const elementos: ElementoDescubrir[] = [];
      for (const video of e.videos) {
        const rifa = e.rifas.find((r) => r.id === video.rifaId);
        if (!rifa || rifa.estado !== 'en_venta') continue;
        elementos.push({
          video,
          rifa,
          rifador: buscarRifador(rifa.rifadorId),
          siguiendo: e.comprador.siguiendo.includes(rifa.rifadorId),
          guardada: e.guardadas.has(rifa.id),
        });
      }
      return clonar(elementos.sort((a, b) => peso(b.rifa) - peso(a.rifa)));
    },

    async guardarIntereses(categorias: Categoria[]) {
      await pausa();
      e.comprador.intereses = [...new Set(categorias)];
    },

    async guardarRifa(rifaId, guardada) {
      await pausa();
      buscarRifa(rifaId);
      if (guardada) e.guardadas.add(rifaId);
      else e.guardadas.delete(rifaId);
    },

    // Catálogo y ficha ------------------------------------------------------------

    async rifas(filtro: FiltroRifas = {}) {
      await pausa();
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
      if (filtro.cantidadMin !== undefined) {
        const minimo = filtro.cantidadMin;
        lista = lista.filter((r) => r.cantidadBoletos >= minimo);
      }
      if (filtro.cantidadMax !== undefined) {
        const maximo = filtro.cantidadMax;
        lista = lista.filter((r) => r.cantidadBoletos <= maximo);
      }
      const busqueda = sinTildes(filtro.busqueda?.trim() ?? '');
      if (busqueda) lista = lista.filter((r) => sinTildes(r.nombre).includes(busqueda));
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
      }
      // Como la tarjeta de la API: el nombre del rifador va en la rifa (C1 no lo pide aparte).
      return clonar(lista).map((r) => {
        const rifador = e.rifadores.find((x) => x.id === r.rifadorId);
        return rifador ? { ...r, rifadorNombre: rifador.nombre, rifadorVerificado: rifador.verificado } : r;
      });
    },

    async catalogoCategorias() {
      await pausa();
      return clonar(catalogoEjemplo);
    },

    async rifa(id) {
      await pausa();
      const rifa = buscarRifa(id);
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
      for (let i = r.desde; i <= r.hasta; i++) celdas.push({ numero: numeroBoleto(i, rifa.cifras), estado: estado(i) });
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
      return { numero: numeroBoleto(indice, rifa.cifras), estado: lectorDe(rifa)(indice) };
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

    async reservar(rifaId, numeros) {
      await pausa();
      const rifa = buscarRifa(rifaId);
      const pedidos = [...new Set(numeros.map((n) => numeroBoleto(n, rifa.cifras)))].sort();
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
      return sinReserva(r);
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

    async pagar(reservaId, _medio: MedioPago, opcionesPago: OpcionesPago = {}): Promise<ResultadoPago> {
      await pausa();
      exigirSesion();
      vencerReservas();
      const r = e.reservas.get(reservaId);
      if (!r) throw new ErrorDatos('no_encontrado', 'No encontramos esa reserva.');
      if (r.estado === 'vencida') return { estado: 'reserva_vencida' };
      if (r.estado !== 'activa') throw new ErrorDatos('no_encontrado', 'Esta reserva ya no está activa.');
      // Como en la API: pagar una reserva hecha sin sesión la deja a nombre de quien paga.
      r.conDueno = true;
      const rifa = buscarRifa(r.rifaId);
      if (pagoRechazado || opcionesPago.simularRechazo) {
        // C8: la pasarela rechazó el pago; no hubo cobro y los números quedan libres.
        r.estado = 'liberada';
        rifa.reservados = Math.max(0, rifa.reservados - r.numeros.length);
        avisar(rifa.id);
        return { estado: 'rechazado', motivo: MOTIVO_RECHAZO, referencia: referenciaPago(reservaId) };
      }

      const compradoEn = isoColombia(ahora());
      const nuevos: Boleto[] = r.numeros.map((numero) => {
        const boleto: Boleto = {
          id: `b-${rifa.id}-${numero}`,
          rifaId: rifa.id,
          numero,
          titular: titular(),
          compradoEn,
          valor: rifa.precioBoleto,
          codigo: codigoBoleto(rifa.id, numero),
          estado: 'en_venta',
        };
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

    async reclamo(boletoId) {
      await pausa();
      exigirSesion();
      return clonar(buscarReclamo(boletoId));
    },

    async enviarVerificacion(boletoId, archivos) {
      await pausa();
      exigirSesion();
      const r = buscarReclamo(boletoId);
      if (archivos.cedula.length < 2 || !archivos.selfie) {
        throw new ErrorDatos('desconocido', 'Faltan fotos: la cédula por ambas caras y la selfie.');
      }
      r.pasos.identidad = 'en_revision';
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

    async proponerEntrega(boletoId, fechaPropuesta, franja, _comentario) {
      await pausa();
      exigirSesion();
      const r = buscarReclamo(boletoId);
      r.entrega = {
        fecha: fechaPropuesta,
        franja,
        lugar: r.entrega?.lugar ?? '',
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
      r.declaracion =
        typeof archivo === 'string' ? { nombre: archivo.split(/[\\/]/).pop() ?? archivo, tamano: 0 } : { ...archivo };
      r.pasos.declaracion = 'en_revision';
      return clonar(r);
    },

    async confirmarRecibido(boletoId) {
      await pausa();
      exigirSesion();
      const r = buscarReclamo(boletoId);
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
          ...(rifa.resultado ? { resultado: rifa.resultado } : {}),
        },
        rifador: { nombre: rifador.nombre, verificado: rifador.verificado },
        historial: lineaDe(rifa),
      };
      if (!boleto && anulado) verificacion.anulacion = { fecha: anulado.anuladoEn, motivo: anulado.motivo };
      return clonar(verificacion);
    },

    // Rifadores y preguntas -----------------------------------------------------

    async rifador(id) {
      await pausa();
      return clonar(buscarRifador(id));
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

    async seguir(rifadorId, seguir) {
      await pausa();
      exigirSesion();
      const rifador = buscarRifador(rifadorId);
      const yaLoSigue = e.comprador.siguiendo.includes(rifadorId);
      if (seguir && !yaLoSigue) {
        e.comprador.siguiendo.push(rifadorId);
        rifador.seguidores += 1;
      } else if (!seguir && yaLoSigue) {
        e.comprador.siguiendo = e.comprador.siguiendo.filter((x) => x !== rifadorId);
        rifador.seguidores = Math.max(0, rifador.seguidores - 1);
      }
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
      const perfil = e.perfiles.find((p) => p.id === id);
      if (!perfil) throw new ErrorDatos('no_encontrado', 'Este perfil ya no está disponible.');
      return clonar(perfil);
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

    async enviarMensaje(conversacionId, texto) {
      await pausa();
      exigirSesion();
      const conversacion = buscarConversacion(conversacionId);
      const limpio = texto.trim();
      if (!limpio) throw new ErrorDatos('desconocido', 'Escribe un mensaje.');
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
        conversacionId,
        autor: 'yo',
        fecha: isoColombia(ahora()),
        tipo: 'texto',
        texto: filtrado.texto,
        ...(filtrado.ocultos.length > 0 ? { ocultos: filtrado.ocultos } : {}),
        estado: 'enviado',
      };
      e.mensajes.push(mensaje);
      conversacion.vistaPrevia = filtrado.texto;
      conversacion.fecha = mensaje.fecha;
      return clonar(mensaje);
    },

    async grupo(id): Promise<Grupo> {
      await pausa();
      exigirSesion();
      const g = e.grupos.find((x) => x.id === id);
      if (!g) throw new ErrorDatos('no_encontrado', 'No encontramos ese grupo.');
      return clonar(g);
    },

    async crearGrupo(nombre, invitados) {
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
        enlaceInvitacion: ENLACE_GRUPO_NUEVO,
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
      const regla = guionAsistente.find((r) => r.claves.some((c) => coincideClave(texto, c)));
      let respuesta = clonar(regla?.respuesta ?? respuestaPorDefecto);
      if (respuesta.confirmacion?.accion === 'reservar') respuesta = resolverReserva(respuesta, texto);
      else if (respuesta.boletos) respuesta = boletosActuales(respuesta);
      return respuesta;
    },
  };

  return repo;
}
