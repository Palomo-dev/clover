/**
 * Datos de ejemplo de la transparencia del sorteo (diseno/sorteo/ENTREGA.md, decisiones 4 a 6).
 * Rifa con número aleatorio: «Yamaha Tracer 9 GT 2027» de Motos del Valle S.A.S., 100.000 boletos a $ 2.000, premio de
 * $ 82.000.000, sorteo el 05/02/2027 a las 20:00. Gana el 31508 (Ana P.); en el intento sin vender sale el 86203.
 * Sello: la Moto MT-03, 640 vendidos. Todo es inventado; huellas y pruebas son marcadores.
 */
import type { Rifa } from '../tipos';
import type { DiaSorteo, SelloBoletos, SorteoAleatorio } from '../transparencia';

/** Sorteo con número aleatorio en la fuente de ejemplo: disponible, sin costo definido (no se muestra). */
export const SORTEO_ALEATORIO_EJEMPLO: SorteoAleatorio = {
  disponible: true,
  horaDesde: '08:00',
  horaHasta: '22:00',
  redes: ['YouTube', 'Facebook'],
};

export const RIFA_TRACER: Rifa = {
  id: 'RF-00231',
  titulo: 'Yamaha Tracer 9 GT 2027',
  estado: 'Ventas cerradas',
  premio: {
    nombre: 'Yamaha Tracer 9 GT 2027',
    categoria: 'Motos',
    descripcion: 'Yamaha Tracer 9 GT modelo 2027, 0 kilómetros. Se entrega con factura, SOAT y matrícula a nombre de quien gane.',
    valor: 82_000_000,
    fotos: 4,
    tieneVideo: false,
  },
  boletos: 100_000,
  precio: 2_000,
  // Con número aleatorio no hay lotería; el campo es obligatorio en `Rifa` y no se usa (`tipoSorteo: 'aleatorio'`).
  loteria: 'medellin',
  tipoSorteo: 'aleatorio',
  fechaSorteo: '2027-02-05',
  horaSorteo: '20:00',
  cierreVentas: '2027-02-04T23:00:00-05:00',
  autorizacion: 'Res. 0000 de 2026',
  poliza: { modo: 'aliada', numero: 'Póliza N.º 000000', valorAsegurado: 82_000_000, costo: 1_640_000, vigente: true },
  comprobanteDerechos: 'Comprobante N.º 000000',
  evidencias: [],
  linea: [
    { estado: 'En revisión', fecha: '2026-11-20', nota: 'Enviada' },
    { estado: 'Autorizada', fecha: '2026-11-26', nota: 'Res. 0000 de 2026' },
    { estado: 'En venta', fecha: '2026-11-27' },
  ],
  creada: '2026-11-20',
  enviada: '2026-11-20',
  vendidos: 71_904,
  reservados: 0,
  enlace: 'goclover.app/sorteos/RF-00231',
};

const PREPARACION_LISTA: DiaSorteo['preparacion'] = [
  { paso: 'ventas_cerradas', titulo: 'Ventas cerradas', estado: 'hecho', fecha: '2027-02-04T23:00:00-05:00', detalle: '71.904 de 100.000' },
  { paso: 'boleteria_reportada', titulo: 'Boletería reportada a la autoridad', estado: 'hecho', fecha: '2027-02-04T23:05:00-05:00' },
  { paso: 'lista_sellada', titulo: 'Lista de vendidos sellada', estado: 'hecho', detalle: 'huella c81d…44f0' },
  { paso: 'prueba_transmision', titulo: 'Prueba de transmisión', estado: 'hecho', fecha: '2027-02-05T14:00:00-05:00', detalle: 'canal alterno · sin fallas' },
  { paso: 'sorteo_en_vivo', titulo: 'Sorteo en vivo', estado: 'actual', detalle: 'Lo conduce el equipo de Clover a las 20:00.' },
];

const BASE: Omit<DiaSorteo, 'estado'> = {
  rifaId: RIFA_TRACER.id,
  titulo: RIFA_TRACER.titulo,
  tipo: 'aleatorio',
  fecha: '2027-02-05',
  hora: '20:00',
  instante: '2027-02-05T20:00:00-05:00',
  preparacion: PREPARACION_LISTA,
  conduce: 'clover',
  enlace: 'goclover.app/sorteos/RF-00231',
  redes: ['YouTube', 'Facebook'],
  avisados: 4_812,
};

/** TR2a · Antes: todo listo, faltan 3 h 12 min (la escena es a las 16:48). */
export const DIA_SORTEO_PREPARACION: DiaSorteo = { ...BASE, estado: 'preparacion' };

/** TR2c · En vivo, esperando el número con su prueba. */
export const DIA_SORTEO_EN_VIVO: DiaSorteo = {
  ...BASE,
  estado: 'en_vivo',
  transmision: {
    audiencia: [
      { canal: 'Clover (app y web)', personas: 3_218 },
      { canal: 'YouTube', personas: 1_040 },
      { canal: 'Facebook', personas: 512 },
    ],
    total: 4_770,
  },
  pasos: [
    { paso: 'numero_pedido', titulo: 'Número pedido', estado: 'hecho', fecha: '2027-02-05T20:03:12-05:00' },
    { paso: 'esperando', titulo: 'Esperando el número con su prueba', estado: 'actual' },
    { paso: 'ganador', titulo: 'Boleto ganador', estado: 'pendiente' },
  ],
};

/** TR2d · Hay ganador: el 31508 se vendió (Ana P., Bucaramanga). */
export const DIA_SORTEO_GANADOR: DiaSorteo = {
  ...BASE,
  estado: 'con_ganador',
  resultado: {
    numero: '31508',
    numeroAlAzar: '…12731508',
    vendido: true,
    ganador: { nombre: 'Ana P.', ciudad: 'Bucaramanga' },
    registrado: '2027-02-05T20:04:41-05:00',
    prueba: '0x7f3c…a9e1',
  },
};

/** TR2e · El número cayó en un boleto sin vender: próximo a reprogramar; Clover propone el 12/02/2027 a las 20:00. */
export const DIA_SORTEO_SIN_VENDER: DiaSorteo = {
  ...BASE,
  estado: 'sin_vender',
  resultado: {
    numero: '86203',
    numeroAlAzar: '…40986203',
    vendido: false,
    registrado: '2027-02-05T20:04:41-05:00',
    prueba: '0x7f3c…a9e1',
  },
  reprogramacion: {
    fechaPropuesta: '2027-02-12',
    horaPropuesta: '20:00',
    motivo: 'Número ganador sin vender',
    soporte: 'Prueba del sorteo y grabación',
    boletosQueSiguen: 71_904,
  },
};

/** TR3a · Moto MT-03: 640 vendidos, 634 sellados, 6 sellando. */
export const SELLO_MOTO: SelloBoletos = {
  rifaId: 'RF-00142',
  titulo: 'Moto Yamaha MT-03 2027',
  vendidos: 640,
  sellados: 634,
  sellando: 6,
  demorados: 0,
  ultimoSello: '2026-11-30T23:58:00-05:00',
  listaDemorados: [],
  horasRevision: 24,
  verificador: 'goclover.app/verificar',
};

/** TR3b · Con dos boletos demorados (el registro público no respondió). */
export const SELLO_MOTO_DEMORADOS: SelloBoletos = {
  ...SELLO_MOTO,
  sellados: 632,
  sellando: 6,
  demorados: 2,
  listaDemorados: [
    { numero: '0611', intento: 3, intentos: 6, proximo: '2026-12-01T02:10:00-05:00' },
    { numero: '0612', intento: 3, intentos: 6, proximo: '2026-12-01T02:10:00-05:00' },
  ],
};
