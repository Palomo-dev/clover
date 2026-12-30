/**
 * Transparencia del sorteo en el repositorio de ejemplo (mesas TC1–TC5 de `diseno/sorteo/`).
 *
 * Datos y textos copiados de las mesas:
 * - **Moto Yamaha MT-03 2027** (lotería, boleto 0427 de Laura, «CLV-0427-7KQ2»): sello público en Bitcoin con
 *   OpenTimestamps, bloque 978.416, 30/11/2026 · 23:58, «sellado junto con 1.284 boletos más» (TC1, TC2). Su sorteo es
 *   con la Lotería de Medellín, sin transmisión de Clover (TC4f).
 * - **Yamaha Tracer 9 GT 2027** («RF-00231», de Motos del Valle S.A.S.): 100.000 boletos a $ 2.000, premio
 *   $ 82.000.000, sorteo con número aleatorio el 05/02/2027 a las 20:00 (solicitud a las 20:00:00 en punto, respuesta a
 *   las 20:01:29). Laura tiene el 00427 (no gana); gana el 31508 (Ana P.); en el intento sin vender sale el 86203.
 *   Esta rifa vive solo aquí: no está en el catálogo (`rifas()`) ni en `boletos()`, para no cambiar lo que ya existe.
 *
 * Las huellas completas que la mesa muestra cortas («0x7f3c…a9e1») se completan con un relleno determinista que
 * conserva el inicio y el final. La prueba de Merkle es real: `verificarPruebaMerkle` la acepta.
 */
import { ErrorDatos, type RepositorioCompradores } from '../repositorio';
import type { Boleto, Comprador, FechaISO, Id, Rifa, Rifador } from '../tipos';
import type {
  ArchivoBoleto,
  ComprobacionSello,
  DatosBoletoSellado,
  DetallesTecnicosSorteo,
  DiferenciaSello,
  EscenarioSorteo,
  EstadoSello,
  ListaVendidosSellada,
  NumeroAleatorio,
  OpcionesComprobacion,
  OpcionesSorteo,
  PaginaPublicaSorteo,
  PasoMerkle,
  PasoTransparencia,
  PruebaInclusion,
  RecordatorioSorteo,
  RifaDelSorteo,
  SelloBoleto,
  SorteoRifa,
  TransmisionSorteo,
  VerificacionSello,
} from '../transparencia';
import { fecha, miles, numeroBoleto, partesColombia } from '../logica/formato';
import { sha256Hex } from '../logica/hash';
import {
  AVISO_DEMORA_SELLO,
  DATOS_DE_LA_HUELLA,
  TEXTOS_SELLO,
  etiquetaTalonSello,
  explicacionLoteSello,
  garantiaSello,
  huellaCorta,
  quePruebaSello,
  raizDesdePrueba,
  ultimasCifras,
  verificarPruebaInclusion,
} from '../logica/transparencia';
import { normalizarCodigo, validarCodigoBoleto } from '../logica/validaciones';

// ---------------------------------------------------------------------------------------------
// Opciones (para revisar cada mesa)

/**
 * Estados forzados del ejemplo, para revisar cada mesa sin esperar la hora:
 * - `sello`: el sello de todos los boletos (TC1a `sellado`, TC1b `sellando`, TC1d `demorado`);
 * - `comprobacion`: lo que da el verificador (TC2b/TC2d `coincide`, TC2c `no_coincide`, o `sellando`);
 * - `sorteo`: el escenario del sorteo de la Tracer (TC4a `antes`, TC4b `en_vivo`, TC5a `numero_recibido`, TC4d
 *   `senal_caida`, TC3b/TC4c `resultado`, TC4e `sin_vender`). Sin esta opción, el escenario sale del reloj
 *   (`OpcionesEjemplo.ahora`): antes de las 20:00 del 05/02/2027, `antes`; hasta las 20:01:29, `en_vivo`; 15 s
 *   después, `numero_recibido`; luego, `resultado`.
 * - `guionSorteoMs`: `suscribirSorteo` avanza solo de `antes` a `en_vivo`, `numero_recibido` y `resultado`, un paso
 *   cada tantos milisegundos (para ver el sorteo en vivo).
 * Cada llamada puede forzar el suyo con `opciones.simular`, que gana sobre estas.
 */
export interface OpcionesTransparenciaEjemplo {
  sello?: EstadoSello;
  comprobacion?: NonNullable<OpcionesComprobacion['simular']>;
  sorteo?: EscenarioSorteo;
  guionSorteoMs?: number;
}

/** Lo que el módulo necesita del repositorio de ejemplo. */
export interface DependenciasTransparencia {
  ahora: () => Date;
  pausa: () => Promise<void>;
  haySesion: () => boolean;
  exigirSesion: () => void;
  /** Boletos de Laura (los del catálogo y los que compre). */
  boletos: () => Boleto[];
  rifa: (id: Id) => Rifa | undefined;
  rifador: (id: Id) => Rifador | undefined;
  comprador: () => Comprador;
  opciones: OpcionesTransparenciaEjemplo;
}

// ---------------------------------------------------------------------------------------------
// Ayudas

const dos = (n: number) => n.toString().padStart(2, '0');

function isoColombia(d: Date): FechaISO {
  const p = partesColombia(d);
  return `${p.anio}-${dos(p.mes)}-${dos(p.dia)}T${dos(p.hora)}:${dos(p.minuto)}:${dos(p.segundo)}-05:00`;
}

function clonar<T>(valor: T): T {
  return JSON.parse(JSON.stringify(valor)) as T;
}

/** Hexadecimal de `largo` caracteres que empieza y termina como la mesa («0x7f3c…a9e1»), con relleno determinista. */
export function conExtremos(inicio: string, fin: string, semilla: string, largo = 64): string {
  const prefijo = inicio.startsWith('0x') ? '0x' : '';
  const ini = inicio.replace(/^0x/, '');
  let relleno = '';
  for (let i = 0; relleno.length < largo; i++) relleno += sha256Hex(`${semilla}-${i}`);
  return `${prefijo}${ini}${relleno.slice(0, largo - ini.length - fin.length)}${fin}`;
}

/** Prueba de inclusión determinista: hermanos derivados de la semilla y lados según el índice de la hoja. */
function pruebaDe(huella: string, semilla: string, enLote: number, indice: number): PruebaInclusion {
  const niveles = Math.max(0, Math.ceil(Math.log2(Math.max(1, enLote))));
  const pasos: PasoMerkle[] = [];
  for (let k = 0; k < niveles; k++) {
    pasos.push({ lado: (indice >> k) & 1 ? 'izq' : 'der', hash: sha256Hex(`${semilla}-hermano-${k}`) });
  }
  return { huella, pasos, raiz: raizDesdePrueba(huella, pasos) ?? '' };
}

function numeroSemilla(texto: string): number {
  return parseInt(sha256Hex(texto).slice(0, 8), 16);
}

const minutos = (iso: FechaISO, n: number): FechaISO => isoColombia(new Date(Date.parse(iso) + n * 60_000));

// ---------------------------------------------------------------------------------------------
// Datos de las mesas

/** Rifa con número aleatorio del diseño (TC3–TC5). */
export const RIFA_TRACER_ID = 'yamaha-tracer-9gt';
/** Su código público: va en el enlace de la página pública («goclover.app/sorteos/RF-00231»). */
export const RIFA_TRACER_CODIGO = 'RF-00231';
/** El boleto 00427 de Laura en la Tracer (no gana). */
export const BOLETO_TRACER_LAURA = 'b-00427-tracer';
/** Código de verificación de ese boleto. */
export const CODIGO_TRACER_LAURA = 'CLV-00427-T9G2';

export const rifaTracer: RifaDelSorteo = {
  id: RIFA_TRACER_ID,
  codigo: RIFA_TRACER_CODIGO,
  nombre: 'Yamaha Tracer 9 GT 2027',
  rifador: 'Motos del Valle S.A.S.',
  rifadorVerificado: true,
  ciudad: 'Cali (Valle del Cauca)',
  autorizacion: 'Res. 0000 de 2026',
  cantidadBoletos: 100000,
  vendidos: 71904,
  precioBoleto: 2000,
  valorPremio: 82000000,
  fechaSorteo: '2027-02-05T20:00:00-05:00',
  cierreVentas: '2027-02-04T23:00:00-05:00',
  cifras: 5,
};

/** El boleto 00427 de Laura en la Tracer. */
export const boletoTracerLaura: Boleto = {
  id: BOLETO_TRACER_LAURA,
  rifaId: RIFA_TRACER_ID,
  numero: '00427',
  titular: 'Laura R.',
  compradoEn: '2026-11-28T18:32:00-05:00',
  valor: 2000,
  codigo: CODIGO_TRACER_LAURA,
  estado: 'en_venta',
};

/** Número al azar del sorteo (TC3b): sus últimas 5 cifras dan el 31508. */
export const NUMERO_AZAR_TRACER = '59274018336541902774615093228417659380512946731508' + '7362201844930512731508';
/** Número al azar del intento sin vender (TC4e): termina en 86203. */
export const NUMERO_AZAR_SIN_VENDER = '81730294615528307194628350172946603815529473016' + '6640192837465586203';

const SOLICITADO_EN: FechaISO = '2027-02-05T20:00:00-05:00';
const RECIBIDO_EN: FechaISO = '2027-02-05T20:01:29-05:00';
const FIN_TRANSMISION: FechaISO = '2027-02-05T20:14:00-05:00';

const TX_SOLICITUD = conExtremos('0x19aa', 'c3e5', 'tracer-solicitud');
const TX_RESPUESTA = conExtremos('0x7f3c', 'a9e1', 'tracer-respuesta');
const TX_RESPUESTA_SIN_VENDER = conExtremos('0x2d81', 'f04c', 'tracer-respuesta-sin-vender');
const CONTRATO = conExtremos('0x4b21', '77d0', 'tracer-contrato', 40);
const HUELLA_LISTA = 'c81d0e5a29f7b3c16d48e0a2b75c19f30e2a84d6f1c39b705a6e2d189b0344f0';

/** El sello del boleto 0427 de la MT-03, como en TC1 y TC2. */
const SELLO_0427 = {
  boletoId: 'b-0427',
  huella: 'a3f91c078e2d4b19c05f7a3691e8d2b407c3f5a16b9e2d084f17c6a39d2e5e2b',
  compradoEn: '2026-11-30T21:46:00-05:00',
  enviadoEn: '2026-11-30T21:46:00-05:00',
  selladoEn: '2026-11-30T23:58:00-05:00',
  bloque: 978416,
  transaccion: conExtremos('5c1e', 'b07a', 'sello-0427-transaccion'),
  lote: 'L-0412',
  selladoJuntoCon: 1284,
  indice: 427,
  estimadoHasta: '2026-12-01T00:46:00-05:00',
  proximoIntento: '2026-12-01T02:10:00-05:00',
};

const LISTA_TRACER: ListaVendidosSellada = {
  cerradaEn: rifaTracer.cierreVentas,
  vendidos: 71904,
  emitidos: 100000,
  huella: HUELLA_LISTA,
  enlace: `/ejemplo/lista-vendidos-${RIFA_TRACER_CODIGO}.json`,
};

const MENSAJE_REPORTE = 'Gracias. El reporte va al equipo de Clover y queda en la bitácora que revisa la autoridad.';
const AVISO_LEGAL = '+18 · Juega con responsabilidad';
const NOTA_VIDEO =
  'El resultado no depende de la transmisión: el número quedó en la cadena de bloques y cualquiera puede revisarlo.';

// ---------------------------------------------------------------------------------------------
// Sello (TC1)

interface BaseSello {
  boletoId: Id;
  rifaId: Id;
  numero: string;
  codigo: string;
  huella: string;
  compradoEn: FechaISO;
  enviadoEn: FechaISO;
  selladoEn: FechaISO;
  bloque: number;
  transaccion: string;
  lote: string;
  selladoJuntoCon: number;
  indice: number;
  estimadoHasta: FechaISO;
  proximoIntento: FechaISO;
}

function armarSello(b: BaseSello, estado: EstadoSello): SelloBoleto {
  const textos = TEXTOS_SELLO[estado];
  const sellado = estado === 'sellado';
  const prueba = pruebaDe(b.huella, `lote-${b.lote}`, b.selladoJuntoCon + 1, b.indice);
  const pasos: PasoTransparencia[] = sellado
    ? [
        { titulo: 'Compra', estado: 'hecho', en: b.compradoEn },
        { titulo: 'Huella guardada', estado: 'hecho', en: b.compradoEn },
        { titulo: 'Sello público', estado: 'hecho', en: b.selladoEn, detalle: `bloque ${miles(b.bloque)}` },
      ]
    : [
        { titulo: 'Huella guardada', estado: 'hecho', en: b.compradoEn },
        {
          titulo: 'Enviada al registro público',
          estado: 'en_curso',
          en: b.enviadoEn,
          detalle: estado === 'sellando' ? 'esperando bloque' : 'sin respuesta · lo intentamos de nuevo',
        },
        { titulo: 'Sello confirmado', estado: 'pendiente', detalle: 'Te avisamos cuando esté.' },
      ];
  return {
    boletoId: b.boletoId,
    rifaId: b.rifaId,
    numero: b.numero,
    codigo: b.codigo,
    estado,
    ...textos,
    etiquetaTalon: etiquetaTalonSello(estado, b.bloque),
    huella: b.huella,
    huellaGuardadaEn: b.compradoEn,
    enviadoEn: b.enviadoEn,
    ...(sellado ? { selladoEn: b.selladoEn } : {}),
    lote: b.lote,
    selladoJuntoCon: b.selladoJuntoCon,
    prueba,
    registro: {
      nombre: 'Registro público de Bitcoin',
      detalle: 'Bitcoin, con OpenTimestamps',
      corto: 'Bitcoin · OpenTimestamps',
      confirmado: sellado,
      ...(sellado
        ? {
            bloque: b.bloque,
            fechaBloque: b.selladoEn,
            transaccion: b.transaccion,
            enlaceBloque: `/ejemplo/explorador/bloque/${b.bloque}`,
            enlacePrueba: `/ejemplo/prueba-${b.numero}.ots`,
          }
        : {}),
    },
    ...(estado === 'sellando' ? { estimadoHasta: b.estimadoHasta } : {}),
    ...(estado === 'demorado'
      ? {
          demora: {
            motivo: 'El registro público no respondió a tiempo. Lo estamos intentando de nuevo solos.',
            intentos: 3,
            proximoIntento: b.proximoIntento,
            avisoHoras: 24,
            aviso: AVISO_DEMORA_SELLO,
          },
        }
      : {}),
    pasos,
    quePrueba: quePruebaSello(sellado ? b.selladoEn : b.compradoEn),
    datosDeLaHuella: DATOS_DE_LA_HUELLA,
    explicacionLote: explicacionLoteSello(b.selladoJuntoCon),
    garantia: garantiaSello(b.compradoEn),
    enlaceQr: `https://goclover.app/verificador/${b.codigo}?h=${b.huella}`,
    enlacePdf: `/ejemplo/boleto-${b.numero}.pdf`,
  };
}

/** Sello de cualquier boleto: el 0427 de la MT-03 con los datos de la mesa; los demás, deterministas. */
function baseDe(boleto: Boleto): BaseSello {
  if (boleto.id === SELLO_0427.boletoId) {
    return { ...SELLO_0427, rifaId: boleto.rifaId, numero: boleto.numero, codigo: boleto.codigo };
  }
  const semilla = numeroSemilla(`sello-${boleto.id}`);
  const huella = boleto.hashBoleto && /^[0-9a-f]{64}$/.test(boleto.hashBoleto) ? boleto.hashBoleto : sha256Hex(`huella-${boleto.id}`);
  const selladoEn = minutos(boleto.compradoEn, 95 + (semilla % 90));
  return {
    boletoId: boleto.id,
    rifaId: boleto.rifaId,
    numero: boleto.numero,
    codigo: boleto.codigo,
    huella,
    compradoEn: boleto.compradoEn,
    enviadoEn: minutos(boleto.compradoEn, 5 - (partesColombia(boleto.compradoEn).minuto % 5)),
    selladoEn,
    bloque: 975000 + (semilla % 3400),
    transaccion: sha256Hex(`tx-${boleto.id}`),
    lote: `L-0${300 + (semilla % 99)}`,
    selladoJuntoCon: 400 + (semilla % 1200),
    indice: semilla % 400,
    estimadoHasta: minutos(boleto.compradoEn, 180),
    proximoIntento: minutos(boleto.compradoEn, 240),
  };
}

// ---------------------------------------------------------------------------------------------
// Sorteo con número aleatorio (TC3, TC4, TC5)

const COMO_SE_ELIGE = {
  titulo: 'Un número que nadie puede elegir',
  explicacion:
    'Esta rifa no usa la lotería. El ganador sale de un número al azar que pide Clover, en vivo, a un servicio público e independiente. Nadie lo conoce antes y nadie lo puede cambiar después: ni Clover, ni el rifador.',
  pasos: [
    {
      titulo: 'Se cierra la lista',
      detalle:
        'El 04/02/2027 a las 20:00 cierran las ventas y sellamos la lista de boletos vendidos. Desde ahí nadie puede agregar ni quitar uno.',
    },
    {
      titulo: 'El número sale en vivo',
      detalle:
        'El 05/02/2027 a las 20:00, en la transmisión, el sistema pide el número solo. Llega con una prueba de que nadie lo tocó.',
    },
    {
      titulo: 'Las últimas 5 cifras',
      detalle:
        'Igual que con la lotería: del número al azar cuentan las últimas 5 cifras. Si ese boleto se vendió, gana.',
    },
  ],
  ejemplo: {
    numeroAleatorio: '…6 4673 31508',
    ultimasCifras: '31508',
    boletoGanador: '31508',
    nota: 'Es un ejemplo. El número real se conoce solo en el sorteo.',
  },
  sinVender: {
    titulo: 'Si el número cae en un boleto sin vender',
    texto:
      'No hay ganador en ese intento. El sorteo queda «próximo a reprogramar» y el rifador pide una nueva fecha a la autoridad. Te avisamos la fecha nueva; tu boleto sigue participando.',
  },
  universo: 'emitidos' as const,
  notaUniverso:
    'Sortear entre los 100.000 números emitidos, como dice la norma (p. 36). La otra opción, sortear solo entre los vendidos, evita reprogramar pero hay que preguntarla a Coljuegos.',
  porQueNoLoteria: {
    titulo: 'Por qué esta rifa no usa la lotería',
    texto:
      'El premio mayor de las loterías tiene 4 cifras: alcanza para rifas de hasta 10.000 boletos. Esta tiene 100.000.',
  },
};

function numeroAleatorioDe(sinVender: boolean): NumeroAleatorio {
  const valor = sinVender ? NUMERO_AZAR_SIN_VENDER : NUMERO_AZAR_TRACER;
  return {
    valor,
    ultimasCifras: ultimasCifras(valor, rifaTracer.cifras),
    cifras: rifaTracer.cifras,
    solicitadoEn: SOLICITADO_EN,
    recibidoEn: RECIBIDO_EN,
    fuente: {
      servicio: 'Chainlink VRF',
      red: '[por definir]',
      transaccion: sinVender ? TX_RESPUESTA_SIN_VENDER : TX_RESPUESTA,
      solicitud: TX_SOLICITUD,
      contrato: CONTRATO,
      enlaceExplorador: `/ejemplo/explorador/tx/${sinVender ? TX_RESPUESTA_SIN_VENDER : TX_RESPUESTA}`,
      pruebaVerificada: true,
      ensayo: true,
    },
  };
}

function detallesTecnicos(sinVender: boolean): DetallesTecnicosSorteo {
  const numero = sinVender ? '86203' : '31508';
  return {
    contrato: CONTRATO,
    solicitud: TX_SOLICITUD,
    respuesta: sinVender ? TX_RESPUESTA_SIN_VENDER : TX_RESPUESTA,
    bloque: '[n.º de bloque]',
    confirmacionesPedidas: '[n]',
    huellaLista: HUELLA_LISTA,
    red: '[por definir]',
    servicio: 'Chainlink VRF',
    auditoria: { firma: '[firma auditora]', fecha: '12/2026' },
    pasos: [
      { titulo: 'Abre la respuesta en el explorador', detalle: 'Verás el número al azar y que el contrato aceptó su prueba.' },
      { titulo: 'Toma las últimas 5 cifras', detalle: `En decimal. Deben dar ${numero}.` },
      {
        titulo: `Busca el ${numero} en la lista`,
        detalle: 'Descarga la lista de vendidos y compara su huella con la de arriba.',
      },
    ],
    enlaces: [
      { texto: 'Lista de vendidos (números, sin nombres)', url: LISTA_TRACER.enlace },
      { texto: 'Código del contrato y su auditoría' },
    ],
  };
}

function transmisionDe(escenario: EscenarioSorteo): TransmisionSorteo {
  const base: TransmisionSorteo = {
    transmite: 'clover',
    estado: 'programada',
    senal: 'principal',
    portada: {
      etiqueta: 'Sorteo con número aleatorio',
      titulo: rifaTracer.nombre,
      descripcion: '05/02/2027 · 20:00 · Motos del Valle S.A.S.',
    },
    redes: [
      { red: 'youtube', nombre: 'YouTube', enlace: `/ejemplo/transmision/youtube/${RIFA_TRACER_CODIGO}` },
      { red: 'facebook', nombre: 'Facebook', enlace: `/ejemplo/transmision/facebook/${RIFA_TRACER_CODIGO}` },
    ],
    duracionAproximadaMinutos: 15,
    dondeVerlo: 'Aquí en Clover y al mismo tiempo en estas redes. Es la misma señal.',
    queVasAVer:
      'A las 20:00 en punto el sistema pide el número al azar, frente a la cámara. En la pantalla verás la lista sellada, la solicitud, el número que llega y el boleto que gana. Dura unos 15 minutos.',
  };
  if (escenario === 'antes') return base;
  const enVivo = { ...base, estado: 'en_vivo' as const, inicio: SOLICITADO_EN, conectados: 3218 };
  if (escenario === 'en_vivo' || escenario === 'numero_recibido') return enVivo;
  if (escenario === 'senal_caida') {
    return {
      ...enVivo,
      estado: 'reconectando',
      senal: 'alterna',
      aviso: 'Pasando a la señal alterna',
      corte: {
        titulo: 'La transmisión se cortó un momento',
        texto:
          'El sorteo sigue igual: el número sale de la cadena de bloques, no del video. Si la imagen no vuelve, mira el paso a paso aquí abajo o en las redes.',
      },
    };
  }
  return {
    ...base,
    estado: 'finalizada',
    inicio: SOLICITADO_EN,
    fin: FIN_TRANSMISION,
    grabacion: {
      enlace: `/ejemplo/grabacion-${RIFA_TRACER_CODIGO}.mp4`,
      duracionSegundos: 14 * 60,
      huella: sha256Hex(`grabacion-${RIFA_TRACER_CODIGO}`),
    },
  };
}

/** Pasos del sorteo en vivo (TC4b, TC4d; con `corto`, los de la página pública TC5a). */
function pasosEnVivo(escenario: EscenarioSorteo, corto: boolean): PasoTransparencia[] {
  const lista: PasoTransparencia = corto
    ? { titulo: 'Lista sellada', estado: 'hecho', en: LISTA_TRACER.cerradaEn, detalle: `${miles(LISTA_TRACER.vendidos)} vendidos` }
    : {
        titulo: 'Lista de vendidos sellada',
        estado: 'hecho',
        en: LISTA_TRACER.cerradaEn,
        detalle: `${miles(LISTA_TRACER.vendidos)} boletos · huella ${huellaCorta(HUELLA_LISTA)}`,
      };
  if (escenario === 'antes') {
    return [
      lista,
      { titulo: 'Número pedido', estado: 'pendiente', en: SOLICITADO_EN },
      { titulo: 'Número recibido con su prueba', estado: 'pendiente' },
      { titulo: 'Boleto ganador', estado: 'pendiente', detalle: 'Las últimas 5 cifras del número.' },
    ];
  }
  const pedido: PasoTransparencia = {
    titulo: 'Número pedido',
    estado: 'hecho',
    en: SOLICITADO_EN,
    ...(corto ? {} : { detalle: `transacción ${huellaCorta(TX_SOLICITUD)}` }),
  };
  if (escenario === 'numero_recibido') {
    return [
      lista,
      pedido,
      { titulo: 'Número recibido', estado: 'hecho', en: RECIBIDO_EN },
      { titulo: 'Verificando el boleto 31508', estado: 'en_curso', detalle: '¿Se vendió? Lo comprueba el sistema.' },
    ];
  }
  return [
    lista,
    pedido,
    {
      titulo: 'Esperando el número con su prueba',
      estado: 'en_curso',
      detalle: 'La red confirma la solicitud antes de responder. Suele tardar uno o dos minutos.',
    },
    { titulo: 'Boleto ganador', estado: 'pendiente', detalle: 'Las últimas 5 cifras del número.' },
  ];
}

/** Pasos de la prueba del sorteo (TC3b). */
function pasosPrueba(sinVender: boolean): PasoTransparencia[] {
  return [
    {
      titulo: 'Lista de vendidos sellada',
      estado: 'hecho',
      en: LISTA_TRACER.cerradaEn,
      detalle: `${miles(LISTA_TRACER.vendidos)} boletos`,
    },
    { titulo: 'Número pedido, en vivo', estado: 'hecho', en: SOLICITADO_EN },
    { titulo: 'Número recibido con su prueba', estado: 'hecho', en: RECIBIDO_EN },
    sinVender
      ? { titulo: 'Sin ganador en este intento', estado: 'hecho', detalle: 'El 86203 no se vendió.' }
      : { titulo: 'Ganador: el boleto 31508', estado: 'hecho', detalle: 'Vendido el 12/01/2027' },
  ];
}

const ESTADO_TEXTO: Record<EscenarioSorteo, string> = {
  antes: 'Programado',
  en_vivo: 'Esperando respuesta',
  numero_recibido: 'Número recibido · verificando el boleto',
  senal_caida: 'Esperando respuesta',
  resultado: 'Ganador vendido',
  sin_vender: 'Sin vender · próximo a reprogramar',
};

function sorteoTracer(
  escenario: EscenarioSorteo,
  ctx: { ahora: Date; tusBoletos: string[]; recordatorio?: RecordatorioSorteo; corto?: boolean },
): SorteoRifa {
  const sinVender = escenario === 'sin_vender';
  const conNumero = escenario === 'numero_recibido' || escenario === 'resultado' || sinVender;
  const conResultado = escenario === 'resultado' || sinVender;
  const enVivo = escenario === 'en_vivo' || escenario === 'senal_caida' || escenario === 'numero_recibido';
  const numero = numeroAleatorioDe(sinVender);
  const sorteo: SorteoRifa = {
    rifa: clonar(rifaTracer),
    tipo: 'numero_aleatorio',
    momento: enVivo ? 'en_vivo' : escenario === 'antes' ? 'antes' : sinVender ? 'sin_vender' : 'resultado',
    estado: escenario === 'antes' ? 'armado' : enVivo ? 'solicitado' : sinVender ? 'sin_vender' : 'ganador',
    estadoTexto: ESTADO_TEXTO[escenario],
    intento: 1,
    horaAutorizada: rifaTracer.fechaSorteo,
    comoSeElige: clonar(COMO_SE_ELIGE),
    listaSellada: clonar(LISTA_TRACER),
    pasos: conResultado ? pasosPrueba(sinVender) : pasosEnVivo(escenario, ctx.corto ?? false),
    intentos: conResultado
      ? [{ intento: 1, estado: sinVender ? 'sin_vender' : 'ganador', numero: numero.ultimasCifras, fecha: RECIBIDO_EN }]
      : [],
    transmision: transmisionDe(escenario),
    tusBoletos: [...ctx.tusBoletos],
    notaVideo: NOTA_VIDEO,
    avisoLegal: AVISO_LEGAL,
    ensayo: true,
  };
  if (escenario === 'en_vivo' || escenario === 'senal_caida') sorteo.confirmaciones = { recibidas: 1, pedidas: 3 };
  if (conNumero) {
    sorteo.numeroAleatorio = numero;
    sorteo.detallesTecnicos = detallesTecnicos(sinVender);
  }
  if (escenario === 'resultado') {
    sorteo.resultado = {
      intento: 1,
      numero: '31508',
      vendido: true,
      ganador: { titular: 'Ana P.', compradoEn: '2027-01-12T15:20:00-05:00' },
      numeroAleatorio: numero,
      entregaPremio: 'pendiente',
      explicacion:
        'El ganador es el boleto 31508. Motos del Valle S.A.S. lo contacta para la entrega y Clover publica aquí cuando el premio se entregue.',
    };
  }
  if (sinVender) {
    sorteo.resultado = {
      intento: 1,
      numero: '86203',
      vendido: false,
      numeroAleatorio: numero,
      explicacion:
        'El 86203 no se vendió. Por norma, el sorteo queda «próximo a reprogramar»: Motos del Valle S.A.S. pide a la autoridad una nueva fecha y se sortea otra vez, en vivo.',
    };
    sorteo.reprogramacion = {
      estadoTexto: 'Próximo a reprogramar',
      nuevaFechaTexto: 'La define la autoridad',
      aviso: 'No tienes que hacer nada. Te avisamos la nueva fecha apenas la autoricen.',
    };
  }
  if (ctx.recordatorio) sorteo.recordatorio = { ...ctx.recordatorio };
  return sorteo;
}

/** Escenario de la Tracer según el reloj. */
function escenarioPorReloj(ahora: Date): EscenarioSorteo {
  const t = ahora.getTime();
  if (t < Date.parse(SOLICITADO_EN)) return 'antes';
  if (t < Date.parse(RECIBIDO_EN)) return 'en_vivo';
  if (t < Date.parse(RECIBIDO_EN) + 15_000) return 'numero_recibido';
  return 'resultado';
}

/** Sorteo con lotería (TC4f): la rifa del catálogo, sin transmisión de Clover. */
function sorteoLoteria(
  rifa: Rifa,
  rifador: Rifador | undefined,
  ctx: { ahora: Date; tusBoletos: string[]; recordatorio?: RecordatorioSorteo },
): SorteoRifa {
  const t = ctx.ahora.getTime();
  const cerrada = rifa.estado !== 'en_venta' || t >= Date.parse(rifa.cierreVentas);
  const cifras = rifa.reglaSorteo.cifrasQueCuentan;
  const resultado = rifa.resultado;
  const sorteo: SorteoRifa = {
    rifa: {
      id: rifa.id,
      nombre: rifa.nombre,
      rifador: rifador?.nombre ?? '',
      rifadorVerificado: rifador?.verificado ?? false,
      ...(rifador ? { ciudad: rifador.ciudad } : {}),
      autorizacion: rifa.garantias.autorizacion,
      cantidadBoletos: rifa.cantidadBoletos,
      vendidos: rifa.vendidos,
      precioBoleto: rifa.precioBoleto,
      valorPremio: rifa.valorPremio,
      fechaSorteo: rifa.fechaSorteo,
      cierreVentas: rifa.cierreVentas,
      cifras: rifa.cifras,
      loteria: rifa.loteria,
    },
    tipo: 'loteria',
    momento: resultado ? 'resultado' : 'antes',
    estadoTexto: resultado ? 'Resultado confirmado' : 'Programado',
    intento: 1,
    horaAutorizada: rifa.fechaSorteo,
    conLoteria: {
      loteria: rifa.loteria,
      titulo: `Esta rifa se sortea con la Lotería de ${rifa.loteria}`,
      explicacion: `El sorteo lo hace y lo transmite la lotería, no Clover. Gana el boleto que coincide con las últimas ${cifras} cifras del premio mayor.`,
      cifras,
      enlaceResultados: {
        texto: `Resultados de la Lotería de ${rifa.loteria}`,
        url: `/ejemplo/resultados/loteria-${rifa.loteria.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()}`,
      },
      despues: [
        { dato: 'Número ganador', valor: 'Lo registra el rifador apenas sale' },
        { dato: 'Enlace al resultado', valor: 'La página oficial de la lotería' },
        { dato: 'Confirmación', valor: 'Clover lo compara con dos fuentes' },
      ],
      nota: 'Con lotería la norma no exige transmisión (p. 22: la pide para los sorteos con número aleatorio). Si el rifador quiere, puede transmitir en sus redes cómo mira el resultado; no es obligatorio.',
      ...(resultado ? { numeroGanador: resultado.numeroGanador } : {}),
    },
    pasos: [
      { titulo: 'Cierre de ventas', estado: cerrada ? 'hecho' : 'pendiente', en: rifa.cierreVentas },
      {
        titulo: `Sorteo de la Lotería de ${rifa.loteria}`,
        estado: resultado || t >= Date.parse(rifa.fechaSorteo) ? 'hecho' : 'pendiente',
        en: rifa.fechaSorteo,
      },
      {
        titulo: 'Resultado confirmado con dos fuentes',
        estado: resultado ? 'hecho' : 'pendiente',
        ...(resultado ? { en: resultado.confirmadoEn, detalle: `Número ganador ${resultado.numeroGanador}` } : {}),
      },
    ],
    intentos: [],
    tusBoletos: [...ctx.tusBoletos],
    notaVideo: 'El sorteo lo hace y lo transmite la lotería, no Clover.',
    avisoLegal: AVISO_LEGAL,
    ensayo: true,
  };
  if (cerrada) {
    sorteo.listaSellada = {
      cerradaEn: rifa.cierreVentas,
      vendidos: resultado?.vendidosAlCierre ?? rifa.vendidos,
      emitidos: rifa.cantidadBoletos,
      huella: sha256Hex(`lista-vendidos-${rifa.id}`),
    };
  }
  if (ctx.recordatorio) sorteo.recordatorio = { ...ctx.recordatorio };
  return sorteo;
}

// ---------------------------------------------------------------------------------------------
// Verificador (TC2)

function nombreDelArchivo(archivo: ArchivoBoleto): { nombre: string; tamano?: number; tipo?: string } {
  if (typeof archivo === 'string') return { nombre: archivo.split(/[\\/]/).pop() ?? archivo };
  if (typeof Blob !== 'undefined' && archivo instanceof Blob) {
    const nombre = (archivo as Blob & { name?: string }).name ?? 'boleto.pdf';
    return { nombre, tamano: archivo.size, tipo: archivo.type };
  }
  if ('uri' in archivo) {
    return { nombre: archivo.nombre ?? archivo.uri.split(/[\\/]/).pop() ?? archivo.uri, ...(archivo.tipo ? { tipo: archivo.tipo } : {}) };
  }
  const a = archivo as { nombre: string; tamano?: number };
  return { nombre: a.nombre, ...(a.tamano !== undefined ? { tamano: a.tamano } : {}) };
}

const MAXIMO_PDF = 5 * 1024 * 1024;

// ---------------------------------------------------------------------------------------------
// Implementación

export type MetodosTransparencia = Pick<
  RepositorioCompradores,
  | 'selloBoleto'
  | 'comprobarSello'
  | 'verificarBoletoPdf'
  | 'reportarArchivo'
  | 'sorteo'
  | 'suscribirSorteo'
  | 'paginaPublicaSorteo'
  | 'presenciaSorteo'
  | 'recordarSorteo'
> & {
  /** Comprobación del sello con el código (para `verificarBoleto`): `null` si el código no es de un boleto vendido. */
  comprobacionPorCodigo(codigo: string): ComprobacionSello | null;
};

export function crearTransparenciaEjemplo(d: DependenciasTransparencia): MetodosTransparencia {
  const recordatorios = new Map<Id, boolean>();
  const oyentes = new Map<Id, Set<() => void>>();
  let reportes = 0;

  const esTracer = (id: Id) => id === RIFA_TRACER_ID || id.toUpperCase() === RIFA_TRACER_CODIGO;
  const todosLosBoletos = (): Boleto[] => [...d.boletos(), boletoTracerLaura];

  function estadoSello(simular?: EstadoSello): EstadoSello {
    return simular ?? d.opciones.sello ?? 'sellado';
  }

  function selloDe(boleto: Boleto, simular?: EstadoSello): SelloBoleto {
    return armarSello(baseDe(boleto), estadoSello(simular));
  }

  function datosDe(boleto: Boleto): DatosBoletoSellado {
    const comprador = d.comprador();
    if (boleto.rifaId === RIFA_TRACER_ID) {
      return {
        rifa: rifaTracer.nombre,
        numero: boleto.numero,
        titular: boleto.titular,
        documentoTerminaEn: comprador.documentoTerminaEn,
        tipoDocumento: 'C.C.',
        vendidoEn: boleto.compradoEn,
        canal: 'Clover',
        municipio: 'Medellín (Antioquia)',
        valor: boleto.valor,
        tipoSorteo: 'Número aleatorio',
        fechaSorteo: rifaTracer.fechaSorteo,
        premio: rifaTracer.nombre,
        valorPremio: rifaTracer.valorPremio,
        caducaPremio: 'Un año después del sorteo',
        rifador: rifaTracer.rifador,
        rifadorVerificado: true,
        autorizacion: rifaTracer.autorizacion,
        estado: 'Vendido · participa',
      };
    }
    const rifa = d.rifa(boleto.rifaId);
    const rifador = rifa ? d.rifador(rifa.rifadorId) : undefined;
    const estado =
      boleto.estado === 'ganador' ? 'Vendido · ganador' : boleto.estado === 'no_ganador' ? 'Vendido · no ganó' : 'Vendido · participa';
    return {
      rifa: rifa?.nombre ?? '',
      numero: boleto.numero,
      titular: boleto.titular,
      documentoTerminaEn: comprador.documentoTerminaEn,
      tipoDocumento: 'C.C.',
      vendidoEn: boleto.id === SELLO_0427.boletoId ? SELLO_0427.compradoEn : boleto.compradoEn,
      canal: 'Clover',
      municipio: 'Medellín (Antioquia)',
      valor: boleto.valor,
      tipoSorteo: 'Lotería tradicional',
      fechaSorteo: rifa?.fechaSorteo ?? '',
      ...(rifa ? { loteria: rifa.loteria } : {}),
      premio: rifa?.nombre ?? '',
      valorPremio: rifa?.valorPremio ?? 0,
      caducaPremio: 'Un año después del sorteo',
      rifador: rifador?.nombre ?? '',
      rifadorVerificado: rifador?.verificado ?? false,
      autorizacion: rifa?.garantias.autorizacion ?? '',
      estado,
    };
  }

  function comprobacion(
    boleto: Boleto,
    forma: ComprobacionSello['comprobadoCon'],
    opciones: { simular?: OpcionesComprobacion['simular']; huellaQr?: string; archivo?: { nombre: string; tamano?: number } },
  ): ComprobacionSello {
    const simular = opciones.simular ?? d.opciones.comprobacion;
    const estado: EstadoSello = simular === 'sellando' ? 'sellando' : estadoSello();
    const completo = selloDe(boleto, estado);
    const { boletoId: _sinId, ...sello } = completo;
    void _sinId;
    const datos = datosDe(boleto);
    const diferencias: DiferenciaSello[] = [];
    let calculada = sello.huella;
    if (forma === 'pdf' && simular === 'no_coincide') {
      // TC2c: el archivo «boleto-0472.pdf» dice otro número y otro titular.
      calculada = conExtremos('71be', '0c94', `archivo-alterado-${boleto.id}`);
      diferencias.push(
        { dato: 'Número', clave: 'numero', enArchivo: boleto.numero === '0427' ? '0472' : `${boleto.numero}9`, sellado: boleto.numero },
        { dato: 'Titular', clave: 'titular', enArchivo: 'Carlos M.', sellado: boleto.titular },
        { dato: 'Huella', clave: 'huella', enArchivo: huellaCorta(calculada), sellado: huellaCorta(sello.huella) },
      );
    } else if (simular === 'no_coincide' || (opciones.huellaQr && opciones.huellaQr.toLowerCase() !== sello.huella)) {
      calculada = opciones.huellaQr?.toLowerCase() ?? conExtremos('71be', '0c94', `qr-alterado-${boleto.id}`);
      diferencias.push({ dato: 'Huella del QR', clave: 'huella_qr', enArchivo: huellaCorta(calculada), sellado: huellaCorta(sello.huella) });
    }
    const coinciden = diferencias.length === 0;
    const resultado = !coinciden ? 'no_coincide' : estado === 'sellado' ? 'valido_sellado' : 'valido_sellando';
    const fechaSello = fecha(sello.selladoEn ?? sello.huellaGuardadaEn);
    const salida: ComprobacionSello = {
      resultado,
      titulo:
        resultado === 'no_coincide'
          ? 'Este boleto no coincide'
          : resultado === 'valido_sellado'
            ? 'Boleto válido y sellado'
            : 'Boleto válido · sello en camino',
      comprobadoCon: forma,
      codigo: boleto.codigo,
      comprobadoEn: isoColombia(d.ahora()),
      huellas: {
        calculada,
        sellada: sello.huella,
        coinciden,
        explicacion: coinciden
          ? `Calculamos la huella con los datos de abajo y la comparamos con la que quedó ${estado === 'sellado' ? 'sellada' : 'guardada'} el ${fechaSello}. Son iguales: el boleto no se alteró.`
          : forma === 'pdf'
            ? `El código ${boleto.codigo} existe, pero el archivo tiene datos distintos a los que quedaron sellados. Alguien lo cambió después de emitido.`
            : `El código ${boleto.codigo} existe, pero la huella del QR no es la que quedó sellada. Alguien cambió el QR después de emitido.`,
      },
      diferencias,
      datos,
      sello,
      pruebaValida: sello.prueba ? verificarPruebaInclusion(sello.prueba) : undefined,
      comprobarloSinClover: [
        {
          titulo: 'Descarga los datos y la prueba',
          detalle: 'Dos archivos pequeños: los datos del boleto y su prueba .ots.',
        },
        {
          titulo: 'Ábrela en un verificador independiente',
          detalle: 'Por ejemplo, el de OpenTimestamps. Calcula la huella de los datos y la busca en el bloque.',
        },
        {
          titulo: 'Mira el bloque y la fecha',
          detalle:
            sello.registro.bloque !== undefined && sello.registro.fechaBloque
              ? `Deben decir ${miles(sello.registro.bloque)} y ${fecha(sello.registro.fechaBloque)}.`
              : 'Cuando quede sellado, verás aquí el bloque y la fecha.',
        },
      ],
      privacidad: 'Mostramos el titular con iniciales y los últimos cuatro dígitos del documento.',
    };
    if (opciones.archivo) {
      salida.archivo = {
        nombre: opciones.archivo.nombre,
        ...(opciones.archivo.tamano !== undefined ? { tamanoBytes: opciones.archivo.tamano } : {}),
        hash: sha256Hex(`archivo-${opciones.archivo.nombre}-${calculada}`),
        guardado: false,
      };
    }
    if (!coinciden) {
      salida.boletoReal = { numero: boleto.numero, titular: boleto.titular };
      salida.aviso = {
        titulo: 'No uses este archivo como prueba',
        texto: `Si te lo vendieron o te lo pasaron como boleto ganador, no pagues nada y repórtalo. El boleto real es el ${boleto.numero} a nombre de ${boleto.titular}.`,
      };
    }
    return salida;
  }

  function boletoPorCodigo(codigo: string): Boleto | undefined {
    const normal = normalizarCodigo(codigo);
    return todosLosBoletos().find((b) => b.codigo === normal);
  }

  function escenarioDe(opciones?: OpcionesSorteo): EscenarioSorteo {
    return opciones?.simular ?? d.opciones.sorteo ?? escenarioPorReloj(d.ahora());
  }

  /** Como el servidor: el día antes a las 9:00 o, si esa hora ya pasó, la mañana del sorteo. */
  function recordatorioConEstado(rifaId: Id, activo: boolean): RecordatorioSorteo {
    const sorteo = rifaId === RIFA_TRACER_ID ? undefined : d.rifa(rifaId)?.fechaSorteo;
    if (!activo || !sorteo) return { activo };
    const manana = new Date(`${sorteo.slice(0, 10)}T09:00:00-05:00`);
    const vispera = new Date(manana.getTime() - 86_400_000);
    const cuando = vispera > d.ahora() ? vispera : manana;
    return cuando > d.ahora() ? { activo, avisaEn: cuando.toISOString() } : { activo };
  }

  function recordatorioDe(rifaId: Id): RecordatorioSorteo | undefined {
    return d.haySesion() ? recordatorioConEstado(rifaId, recordatorios.get(rifaId) ?? false) : undefined;
  }

  function sorteoDe(rifaId: Id, opciones?: OpcionesSorteo, corto = false): SorteoRifa {
    if (esTracer(rifaId)) {
      const recordatorio = recordatorioDe(RIFA_TRACER_ID);
      return sorteoTracer(escenarioDe(opciones), {
        ahora: d.ahora(),
        tusBoletos: d.haySesion() ? [boletoTracerLaura.numero] : [],
        ...(recordatorio ? { recordatorio } : {}),
        corto,
      });
    }
    const rifa = d.rifa(rifaId);
    if (!rifa) throw new ErrorDatos('no_encontrado', 'No encontramos esa rifa.');
    const recordatorio = recordatorioDe(rifa.id);
    const tusBoletos = d.haySesion()
      ? d
          .boletos()
          .filter((b) => b.rifaId === rifa.id)
          .map((b) => numeroBoleto(b.numero, rifa.cifras))
          .sort()
      : [];
    return sorteoLoteria(rifa, d.rifador(rifa.rifadorId), { ahora: d.ahora(), tusBoletos, ...(recordatorio ? { recordatorio } : {}) });
  }

  function avisar(rifaId: Id): void {
    for (const oyente of oyentes.get(esTracer(rifaId) ? RIFA_TRACER_ID : rifaId) ?? []) oyente();
  }

  return {
    comprobacionPorCodigo(codigo) {
      const boleto = boletoPorCodigo(codigo);
      return boleto ? comprobacion(boleto, 'codigo', {}) : null;
    },

    async selloBoleto(boletoId, opciones = {}) {
      await d.pausa();
      d.exigirSesion();
      const boleto = todosLosBoletos().find((b) => b.id === boletoId);
      if (!boleto) throw new ErrorDatos('no_encontrado', 'No encontramos ese boleto.');
      return selloDe(boleto, opciones.simular);
    },

    async comprobarSello(codigo, opciones = {}): Promise<VerificacionSello> {
      await d.pausa();
      if (validarCodigoBoleto(codigo) !== null) {
        return { encontrado: false, motivo: 'formato', mensaje: 'Revisa el código. Se ve así: CLV-0427-7KQ2.' };
      }
      const boleto = boletoPorCodigo(codigo);
      if (!boleto) {
        return { encontrado: false, motivo: 'no_existe', mensaje: 'No encontramos un boleto con ese código.' };
      }
      return {
        encontrado: true,
        ...comprobacion(boleto, opciones.huella ? 'qr' : 'codigo', {
          ...(opciones.simular ? { simular: opciones.simular } : {}),
          ...(opciones.huella ? { huellaQr: opciones.huella.replace(/^0x/i, '') } : {}),
        }),
      };
    },

    async verificarBoletoPdf(archivo, opciones = {}): Promise<VerificacionSello> {
      await d.pausa();
      const info = nombreDelArchivo(archivo);
      if (info.tamano !== undefined && info.tamano > MAXIMO_PDF) {
        return { encontrado: false, motivo: 'muy_grande', mensaje: 'El PDF de un boleto pesa menos de 5 MB.' };
      }
      const esPdf = /\.pdf$/i.test(info.nombre) || info.tipo === 'application/pdf';
      if (!esPdf) {
        return {
          encontrado: false,
          motivo: 'no_es_boleto',
          mensaje: 'Este archivo no es un boleto de Clover o le faltan los datos de verificación.',
        };
      }
      // En ejemplo, el número del boleto sale del nombre del archivo («boleto-0427.pdf»). «0472» es el alterado de TC2c.
      const numero = /(\d{4,5})/.exec(info.nombre)?.[1];
      const alterado = numero === '0472';
      const boleto = numero && !alterado ? d.boletos().find((b) => b.numero === numero) ?? (numero === boletoTracerLaura.numero ? boletoTracerLaura : undefined) : todosLosBoletos().find((b) => b.id === SELLO_0427.boletoId);
      if (!boleto) {
        return { encontrado: false, motivo: 'no_existe', mensaje: 'No encontramos un boleto con el código de este archivo.' };
      }
      const simular = opciones.simular ?? (alterado ? 'no_coincide' : undefined);
      return {
        encontrado: true,
        ...comprobacion(boleto, 'pdf', {
          ...(simular ? { simular } : {}),
          archivo: { nombre: info.nombre, tamano: info.tamano ?? (boleto.numero === '0427' ? 212 * 1024 : 180 * 1024) },
        }),
      };
    },

    async reportarArchivo(reporte) {
      await d.pausa();
      if (validarCodigoBoleto(reporte.codigo) !== null) {
        throw new ErrorDatos('codigo_invalido', 'Revisa el código. Se ve así: CLV-0427-7KQ2.');
      }
      reportes += 1;
      return { id: `RPA-${String(reportes).padStart(4, '0')}`, mensaje: MENSAJE_REPORTE };
    },

    async sorteo(rifaId, opciones) {
      await d.pausa();
      return sorteoDe(rifaId, opciones);
    },

    async paginaPublicaSorteo(rifaId, opciones): Promise<PaginaPublicaSorteo> {
      await d.pausa();
      const base = sorteoDe(rifaId, opciones, true);
      const codigo = base.rifa.codigo ?? base.rifa.id;
      return {
        ...base,
        enlace: `https://goclover.app/sorteos/${codigo}`,
        notaDominio:
          'La norma pide que esta página esté «dentro del dominio principal que registre el Operador Tecnológico» (p. 35). Si Clover va en alianza, el enlace es del operador (sorteos.[operador].com.co/…) y Clover lo inserta; si Clover es operador propio, es este.',
        pie: 'Los resultados quedan guardados aquí y en la cadena de bloques.',
      };
    },

    suscribirSorteo(rifaId, alCambiar, alError, opciones) {
      let activa = true;
      const clave = esTracer(rifaId) ? RIFA_TRACER_ID : rifaId;
      let escenario: EscenarioSorteo | undefined = opciones?.simular;
      const emitir = () => {
        if (!activa) return;
        try {
          alCambiar(sorteoDe(rifaId, escenario ? { ...opciones, simular: escenario } : opciones));
        } catch (error) {
          alError?.(error);
        }
      };
      let lista = oyentes.get(clave);
      if (!lista) oyentes.set(clave, (lista = new Set()));
      lista.add(emitir);
      // Emite al suscribirse (después de devolver la función para cancelar), como `suscribirConteos`.
      void Promise.resolve().then(emitir);
      let reloj: ReturnType<typeof setInterval> | undefined;
      const ritmo = d.opciones.guionSorteoMs;
      if (ritmo && ritmo > 0 && esTracer(rifaId)) {
        const guion: EscenarioSorteo[] = ['antes', 'en_vivo', 'numero_recibido', 'resultado'];
        let paso = guion.indexOf(escenarioDe(opciones));
        if (paso >= 0 && paso < guion.length - 1) {
          reloj = setInterval(() => {
            paso += 1;
            escenario = guion[paso];
            emitir();
            if (paso >= guion.length - 1 && reloj) clearInterval(reloj);
          }, ritmo);
        }
      }
      return () => {
        activa = false;
        if (reloj) clearInterval(reloj);
        oyentes.get(clave)?.delete(emitir);
      };
    },

    async presenciaSorteo() {
      /* El ejemplo no cuenta a nadie. */
    },

    async recordarSorteo(rifaId, activar) {
      await d.pausa();
      d.exigirSesion();
      const clave = esTracer(rifaId) ? RIFA_TRACER_ID : rifaId;
      if (clave !== RIFA_TRACER_ID && !d.rifa(clave)) throw new ErrorDatos('no_encontrado', 'No encontramos esa rifa.');
      recordatorios.set(clave, activar);
      avisar(clave);
      return recordatorioConEstado(clave, activar);
    },
  };
}
