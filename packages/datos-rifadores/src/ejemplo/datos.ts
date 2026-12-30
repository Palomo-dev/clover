/**
 * Datos de ejemplo: la historia de `diseno/encargo/LEEME.md` y `diseno/rifa/COMUN.md`.
 * Motos del Valle S.A.S. y la rifa «Moto Yamaha MT-03 2027». Todo es inventado; NIT, cédula,
 * resolución, póliza y comprobante son marcadores.
 */
import type {
  CasoSoporte,
  Categoria,
  ConfiguracionAutomatica,
  Conversacion,
  Documento,
  Entrega,
  EstadoNumero,
  FechaDeLoteria,
  Grupo,
  IdLoteria,
  Liquidacion,
  Mensaje,
  NivelGarantias,
  Pregunta,
  RegistroAutomatico,
  SolicitudGrupo,
  ReglasRifa,
  ResultadoSorteo,
  Rifa,
  RifaPasada,
  Rifador,
  SugerenciaAsistente,
  Venta,
  Video,
} from '../tipos';
import { loteria } from '../sorteo';

/** «Hoy» de las pantallas en vivo. */
export const HOY = '2026-11-30';
/** «Hoy» del flujo de creación (R7 a R12). */
export const HOY_CREACION = '2026-11-10';

/** Porcentajes y reglas. Lo marcado «supuesto» lo fija Clover en el panel. */
export const REGLAS: ReglasRifa = {
  porcentajes: {
    derechos: { valor: 14, origen: 'ley' },
    comision: { valor: 8, origen: 'supuesto' },
    poliza: { valor: 2, origen: 'supuesto' },
    pasarela: { valor: 2.9, origen: 'supuesto' },
    // Uno solo para todas las rifas; se cambia desde el panel.
    premioMinimo: { valor: 30, origen: 'supuesto' },
  },
  tamanos: [
    { boletos: 100, cifras: 4, regla: { tipo: 'ultimas-cifras', cifras: 2 }, estado: 'habilitado' },
    { boletos: 1000, cifras: 4, regla: { tipo: 'ultimas-cifras', cifras: 3 }, estado: 'habilitado' },
    { boletos: 10000, cifras: 4, regla: { tipo: 'ultimas-cifras', cifras: 4 }, estado: 'habilitado' },
    { boletos: 100000, cifras: 5, regla: { tipo: 'numero-y-serie', cifrasNumero: 4, cifrasSerie: 1 }, estado: 'por validar' },
  ],
  diasMinimosSorteo: 30,
  rifasPorMes: 2,
  umbralDobleAprobacion: 20_000_000,
  horasCierreAntesDelSorteo: 3,
  escenarioParcial: 60,
  // Coljuegos 2025, abril (docs/coljuegos/PLAN.md, bloque a). Los gastos de administración y el timbre (A-21) no
  // van aquí hasta que la API los publique, para que el simulador de ejemplo siga igual al de `POST /simulaciones`.
  cierreVentas: { regla: 'dia_habil_anterior', origen: 'ley' },
  diasRevisionEsperados: 0,
  reservaMinutos: 10,
  plazoReclamoPremio: { meses: 12, origen: 'ley' },
  plazoEntregaDias: 30,
  plazoDeclaracionDiasHabiles: 5,
  verificacionDiasHabiles: 2,
  verificacionVideollamadaDiasHabiles: 3,
  verificacionHoraLimite: '18:00',
  edadMinima: 18,
  // TR1: en el ejemplo el sorteo con número aleatorio está disponible (sin costo definido: la fila no se muestra).
  sorteoAleatorio: { disponible: true, horaDesde: '08:00', horaHasta: '22:00', redes: ['YouTube', 'Facebook'] },
};

export const TOPES_COMPRA_MINIMA = { topeBoletos: 100, topePesos: 100_000 };

/** Las reglas que da la API para cada nivel de garantías. */
export function reglasDelNivel(nivel: NivelGarantias): ReglasRifa {
  const { derechos, poliza } = REGLAS.porcentajes;
  return {
    ...REGLAS,
    nivelGarantias: nivel,
    porcentajes: {
      ...REGLAS.porcentajes,
      ...(nivel === 'verificada'
        ? { sinPagoPrevio: true as const, derechos: { ...derechos, valor: 0 }, poliza: { ...poliza, valor: 0 } }
        : {}),
    },
    compraMinima: TOPES_COMPRA_MINIMA,
    combo: { minimo: 2, maximo: 5 },
  };
}

/** `fecha` más `dias`, sin zona horaria. */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/**
 * Festivos de Colombia 2026 y 2027 para la fuente de ejemplo (con la API salen de `GET /calendario/festivos`).
 * Solo los usa el repositorio de ejemplo para simular el cierre «día hábil anterior» de la API.
 */
export const FESTIVOS_EJEMPLO: readonly string[] = [
  '2026-01-01', '2026-01-12', '2026-03-23', '2026-04-02', '2026-04-03', '2026-05-01', '2026-05-18', '2026-06-08', '2026-06-15',
  '2026-06-29', '2026-07-20', '2026-08-07', '2026-08-17', '2026-10-12', '2026-11-02', '2026-11-16', '2026-12-08', '2026-12-25',
  '2027-01-01', '2027-01-11', '2027-03-22', '2027-03-25', '2027-03-26', '2027-05-01', '2027-05-10', '2027-05-31', '2027-06-07',
  '2027-07-05', '2027-07-20', '2027-08-07', '2027-08-16', '2027-10-18', '2027-11-01', '2027-11-15', '2027-12-08', '2027-12-25',
];

/** Lo que haría la API (A-01): el día hábil anterior al del sorteo, a la hora del sorteo. Solo para el ejemplo. */
export function cierreEjemplo(fechaSorteo: string, horaSorteo: string): string {
  const d = new Date(`${fechaSorteo}T12:00:00Z`);
  do d.setUTCDate(d.getUTCDate() - 1);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6 || FESTIVOS_EJEMPLO.includes(d.toISOString().slice(0, 10)));
  return `${d.toISOString().slice(0, 10)}T${horaSorteo}:00-05:00`;
}

/** Lo que haría la API: los días de esa lotería y, si es festivo, el siguiente que no sea domingo ni festivo. */
export function fechasDeLoteriaEjemplo(id: IdLoteria, desde: string, hasta: string): FechaDeLoteria[] {
  const { diaSemana, hora } = loteria(id);
  const semana = (f: string) => new Date(`${f}T12:00:00Z`).getUTCDay();
  const fechas: FechaDeLoteria[] = [];
  for (let dia = sumarDias(desde, ((diaSemana - semana(desde) + 7) % 7) - 7); dia <= hasta; dia = sumarDias(dia, 7)) {
    let fecha = dia;
    if (FESTIVOS_EJEMPLO.includes(dia)) while (FESTIVOS_EJEMPLO.includes(fecha) || semana(fecha) === 0) fecha = sumarDias(fecha, 1);
    if (fecha >= desde && fecha <= hasta) fechas.push({ fecha, cierreVentas: cierreEjemplo(fecha, hora), ...(fecha !== dia ? { enVezDe: dia } : {}) });
  }
  return fechas;
}

export const RIFADOR: Rifador = {
  id: 'RD-00031',
  nombre: 'Motos del Valle S.A.S.',
  tipoPersona: 'juridica',
  nit: '900.000.000-0',
  representante: { nombre: 'Andrés Gómez', cedula: '0.000.000.000' },
  ciudad: 'Cali',
  descripcion: 'Concesionario de motos en Cali desde 2012. Rifamos motos nuevas, con factura y matrícula a nombre del ganador.',
  verificado: true,
  rifasRealizadas: 12,
  premiosEntregados: 12,
  entregasATiempo: { cuantos: 12, total: 12 },
  reclamosResueltos: { cuantos: 3, total: 3 },
  seguidores: 3400,
  enCloverDesde: '2025-03',
  correo: 'rifas@motosdelvalle.ejemplo.co',
  celular: '300 000 0000',
  cuentaBancaria: {
    banco: 'Banco de ejemplo',
    tipo: 'Corriente',
    terminaEn: '4321',
    titular: 'Motos del Valle S.A.S.',
    documentoTitular: '900.000.000-0',
    verificada: true,
  },
  verificacion: { estado: 'Aprobada', enviada: '2025-03-04T10:12:00-05:00', resuelta: '2025-03-04T10:15:00-05:00' },
};

/**
 * Bancos para elegir en R5. Marcadores sin marcas reales, hasta que la API publique su catálogo
 * (ver BRECHAS-api.md de la web). «Banco Ejemplo» es el que usa la semilla del backend.
 */
/**
 * Lista única de categorías, copia de `GET /categorias/catalogo` (01/12/2026) para la fuente de ejemplo.
 * Con la API, la lista sale de la API.
 */
export const CATEGORIAS: Categoria[] = (
  [
    ['motos', 'Motos', 'motos', 'Motos'],
    ['carros', 'Carros', 'carros', 'Carros'],
    ['celulares', 'Celulares', 'tecnologia', 'Tecnología'],
    ['computadores-y-tecnologia', 'Computadores y tecnología', 'tecnologia', 'Tecnología'],
    ['electrodomesticos', 'Electrodomésticos', 'electrodomesticos', 'Electrodomésticos'],
    ['hogar-y-muebles', 'Hogar y muebles', 'hogar', 'Hogar'],
    ['bicicletas-y-deporte', 'Bicicletas y deporte', 'deportes', 'Deportes y bicicletas'],
    ['instrumentos-musicales', 'Instrumentos musicales', 'instrumentos', 'Instrumentos musicales'],
    ['videojuegos', 'Videojuegos', 'videojuegos', 'Videojuegos'],
    ['herramientas', 'Herramientas', 'herramientas', 'Herramientas'],
    ['viajes', 'Viajes', 'viajes', 'Viajes'],
    ['vivienda', 'Vivienda', 'vivienda', 'Vivienda'],
  ] as const
).map(([codigo, nombre, grupo, grupoNombre]) => ({
  codigo,
  nombre,
  grupo,
  grupoNombre,
  estado: codigo === 'viajes' ? 'por validar' : 'habilitada',
  disponibleParaCrear: true,
}));

export const BANCOS: readonly string[] = ['Banco Ejemplo', 'Banco de Ejemplo Dos', 'Cooperativa de Ejemplo'];

export const RIFA_MOTO: Rifa = {
  id: 'RF-00142',
  titulo: 'Moto Yamaha MT-03 2027',
  estado: 'En venta',
  premio: {
    nombre: 'Moto Yamaha MT-03 2027',
    categoria: 'Motos',
    descripcion:
      'Moto Yamaha MT-03 modelo 2027, 321 cc, color azul, cero kilómetros. Se entrega con factura, SOAT y matrícula a nombre del ganador en nuestra sede de Cali.',
    valor: 32_000_000,
    fotos: 6,
    tieneVideo: true,
  },
  boletos: 1000,
  precio: 80_000,
  loteria: 'medellin',
  fechaSorteo: '2027-01-15',
  horaSorteo: '23:00',
  cierreVentas: cierreEjemplo('2027-01-15', '23:00'),
  // El mismo nivel que muestran las apps de compradores para esta moto: sin autorización, póliza ni pago previo.
  nivelGarantias: 'verificada',
  nivelNombre: 'Verificada por Clover',
  evidencias: [
    { id: 'factura', nombre: 'Factura de compra', archivo: 'factura-mt03.pdf', estado: 'Aprobada' },
    { id: 'serial', nombre: 'Serial del motor y del chasis', archivo: 'serial-mt03.jpg', estado: 'Aprobada' },
    { id: 'propiedad', nombre: 'Prueba de propiedad', archivo: 'certificado-propiedad.pdf', estado: 'Aprobada' },
  ],
  linea: [
    { estado: 'En revisión', fecha: '2026-11-10', nota: 'Enviada' },
    { estado: 'Con observaciones', fecha: '2026-11-12', nota: 'Pedimos la factura legible.' },
    { estado: 'En revisión', fecha: '2026-11-12', nota: 'Corregida' },
    { estado: 'Aprobada', fecha: '2026-11-20', nota: 'Aprobada por Clover' },
    { estado: 'En venta', fecha: '2026-11-21' },
  ],
  creada: '2026-11-10',
  enviada: '2026-11-10',
  vendidos: 640,
  reservados: 18,
  enlace: 'goclover.app/r/moto-mt03',
};

/** Lo que cambia en la misma moto si fuera de una empresa autorizada («Cinco garantías»). Para revisar y probar ese camino. */
export const MOTO_CINCO_GARANTIAS = {
  nivelGarantias: 'cinco_garantias',
  nivelNombre: 'Cinco garantías',
  autorizacion: 'Res. 0000 de 2026',
  poliza: { modo: 'aliada', numero: 'Póliza N.º 000000', valorAsegurado: 32_000_000, costo: 640_000, vigente: true },
  comprobanteDerechos: 'Comprobante N.º 000000',
  linea: [
    ...RIFA_MOTO.linea.slice(0, 3),
    { estado: 'Radicada', fecha: '2026-11-14', nota: 'Radicada ante el operador' },
    { estado: 'Autorizada', fecha: '2026-11-20', nota: 'Res. 0000 de 2026' },
    { estado: 'En venta', fecha: '2026-11-21' },
  ],
} satisfies Partial<Rifa>;

/**
 * Rifa de ensayo de 100.000 boletos (tamaño «por validar»): solo aparece en la lista con el
 * entorno de ensayo, pero se abre por su id para revisar el mapa por bloques y el resultado
 * con serie. Inventada como el resto.
 */
export const RIFA_GRANDE: Rifa = {
  id: 'RF-00150',
  titulo: 'Carro Renault Duster 2027',
  estado: 'En venta',
  premio: {
    nombre: 'Carro Renault Duster 2027',
    categoria: 'Carros',
    descripcion: 'Renault Duster 2027, cero kilómetros. Se entrega con factura, SOAT y matrícula a nombre del ganador en nuestra sede de Cali.',
    valor: 90_000_000,
    fotos: 4,
    tieneVideo: false,
  },
  boletos: 100000,
  precio: 2_000,
  loteria: 'medellin',
  fechaSorteo: '2027-01-29',
  horaSorteo: '23:00',
  cierreVentas: cierreEjemplo('2027-01-29', '23:00'),
  autorizacion: 'Res. 0000 de 2026',
  poliza: { modo: 'aliada', numero: 'Póliza N.º 000000', valorAsegurado: 90_000_000, costo: 1_800_000, vigente: true },
  comprobanteDerechos: 'Comprobante N.º 000000',
  evidencias: [],
  linea: [
    { estado: 'En revisión', fecha: '2026-11-24', nota: 'Enviada' },
    { estado: 'Autorizada', fecha: '2026-11-27', nota: 'Res. 0000 de 2026' },
    { estado: 'En venta', fecha: '2026-11-28' },
  ],
  creada: '2026-11-24',
  enviada: '2026-11-24',
  vendidos: 41_250,
  reservados: 120,
  enlace: 'goclover.app/r/duster-2027',
};

/** Resultado de ensayo de la rifa grande: serie 123, número 5427 → boleto N.º 35427. */
export const RESULTADO_GRANDE: ResultadoSorteo = {
  rifaId: 'RF-00150',
  loteria: 'medellin',
  fecha: '2027-01-29',
  numeroPremioMayor: '5427',
  seriePremioMayor: '123',
  cifras: 5,
  boletoGanador: 35427,
  vendido: true,
  ganador: { alias: 'laura.r', nombre: 'Laura Restrepo', ciudad: 'Medellín', verificado: '2027-02-01' },
  cierreVentas: cierreEjemplo('2027-01-29', '23:00'),
  vendidosAlCierre: 72_400,
};

/** Boletos de ejemplo con comprador conocido. */
export const BOLETO_LAURA = 427;
export const BOLETOS_CONOCIDOS: Record<number, string> = { 427: 'laura.r', 313: 'juanca88', 128: 'diana.s', 902: 'pao.v' };

/** Mapa determinista de 1.000 números: 640 vendidos, 18 reservados, 342 disponibles. */
export function mapaMoto(vendidos = 640, reservados = 18, total = 1000): EstadoNumero[] {
  const estados: EstadoNumero[] = Array.from({ length: total }, () => 'Disponible');
  // Permutación determinista (generador lineal congruente con semilla fija).
  const orden = Array.from({ length: total }, (_, i) => i);
  let s = 142;
  for (let i = total - 1; i > 0; i--) {
    s = (s * 1_103_515_245 + 12_345) % 2_147_483_648;
    const j = s % (i + 1);
    [orden[i], orden[j]] = [orden[j] as number, orden[i] as number];
  }
  const fijos = [...Object.keys(BOLETOS_CONOCIDOS).map(Number), 35427].filter((n) => n < total);
  const resto = orden.filter((n) => !fijos.includes(n));
  const vendidosLista = [...fijos, ...resto].slice(0, vendidos);
  for (const n of vendidosLista) estados[n] = 'Vendido';
  for (const n of resto.slice(vendidos - fijos.length, vendidos - fijos.length + reservados)) estados[n] = 'Reservado';
  return estados;
}

export const VENTAS_HOY = { boletos: 38, recaudo: 3_040_000 };

export const ULTIMOS_DIAS = [
  { fecha: '2026-11-24', boletos: 52 },
  { fecha: '2026-11-25', boletos: 47 },
  { fecha: '2026-11-26', boletos: 61 },
  { fecha: '2026-11-27', boletos: 58 },
  { fecha: '2026-11-28', boletos: 71 },
  { fecha: '2026-11-29', boletos: 66 },
  { fecha: '2026-11-30', boletos: 38 },
];

/** La rifa de 100.000, con compra mínima. */
export const VENTAS_GRANDE = { compras: 5_430, dias: [610, 740, 1020, 680, 570, 830, 1320] } as const;

/** Desde dónde compran la moto: boletos, no personas. */
export const VENTAS_POR_DEPARTAMENTO = [
  { nombre: 'Antioquia', boletos: 268 },
  { nombre: 'Valle del Cauca', boletos: 214 },
  { nombre: 'Bogotá', boletos: 71 },
  { nombre: 'Caldas', boletos: 32 },
  { nombre: 'Otros 9 departamentos', boletos: 55 },
];

export const VENTAS_RECIENTES: Venta[] = [
  { id: 'VT-90121', boletos: [427], comprador: { alias: 'laura.r', nombre: 'Laura Restrepo', ciudad: 'Medellín' }, instante: '2026-11-30T09:12:00-05:00', total: 80_000, medio: 'PSE' },
  { id: 'VT-90118', boletos: [313, 314], comprador: { alias: 'juanca88', nombre: 'Juan Carlos Mejía', ciudad: 'Cali' }, instante: '2026-11-30T08:55:00-05:00', total: 160_000, medio: 'Nequi' },
  { id: 'VT-90112', boletos: [128], comprador: { alias: 'diana.s', nombre: 'Diana Salazar', ciudad: 'Palmira' }, instante: '2026-11-30T08:31:00-05:00', total: 80_000, medio: 'Tarjeta débito o crédito' },
  { id: 'VT-90107', boletos: [902, 903, 904], comprador: { alias: 'pao.v', nombre: 'Paola Vélez', ciudad: 'Medellín' }, instante: '2026-11-30T08:02:00-05:00', total: 240_000, medio: 'Daviplata' },
  { id: 'VT-90101', boletos: [56], comprador: { alias: 'andres.m', nombre: 'Andrés Muñoz', ciudad: 'Cali' }, instante: '2026-11-30T07:40:00-05:00', total: 80_000, medio: 'PSE' },
];

export const COMPRADORES_DISTINTOS = 412;

/** Resultado del sorteo (R15) en el cierre real. */
export const RESULTADO_MOTO: ResultadoSorteo = {
  rifaId: 'RF-00142',
  loteria: 'medellin',
  fecha: '2027-01-15',
  numeroPremioMayor: '5427',
  cifras: 3,
  boletoGanador: 427,
  vendido: true,
  ganador: { alias: 'laura.r', nombre: 'Laura Restrepo', ciudad: 'Medellín', verificado: '2027-01-18' },
  cierreVentas: cierreEjemplo('2027-01-15', '23:00'),
  vendidosAlCierre: 900,
};

export const ENTREGA_MOTO: Entrega = {
  rifaId: 'RF-00142',
  estado: 'Validada',
  fecha: '2027-01-22',
  lugar: 'Sede de Motos del Valle, Cali (dirección de ejemplo)',
  acta: 'acta-entrega-mt03.pdf',
  declaracion: 'declaracion-juramentada.pdf',
};

export const LIQUIDACION_MOTO: Liquidacion = {
  rifaId: 'RF-00142',
  ventas: 72_000_000,
  pasarela: 2_088_000,
  derechosAjustados: 0,
  devolucionDerechos: 0,
  comisionAjustada: 5_760_000,
  devolucionComision: 0,
  comisionDescontada: 5_760_000,
  desembolso: 64_152_000,
  adelanto: 0,
  linea: [
    { estado: 'Entrega registrada', fecha: '2027-01-22' },
    { estado: 'En revisión' },
    { estado: 'Aprobado', fecha: '2027-01-26', nota: 'Doble aprobación, por ser más de $ 20.000.000' },
    { estado: 'Transferido', fecha: '2027-01-27' },
  ],
  dobleAprobacion: true,
  cuentaTerminaEn: '4321',
};

/** La misma cuenta si la moto fuera «Cinco garantías»: con derechos y lo pagado por adelantado. */
export const LIQUIDACION_CINCO_GARANTIAS: Liquidacion = {
  rifaId: 'RF-00142',
  ventas: 72_000_000,
  pasarela: 2_088_000,
  derechosAjustados: 10_080_000,
  devolucionDerechos: 1_120_000,
  comisionAjustada: 5_760_000,
  devolucionComision: 640_000,
  desembolso: 71_672_000,
  adelanto: 18_240_000,
  linea: LIQUIDACION_MOTO.linea,
  dobleAprobacion: true,
  cuentaTerminaEn: '4321',
};

export const HISTORIAL: RifaPasada[] = [
  { id: 'RF-00121', titulo: 'Moto Honda CB190R 2026', boletos: 1000, precio: 40_000, vendidos: 1000, loteria: 'medellin', fechaSorteo: '2026-09-18', boletoGanador: 815, entregado: '2026-10-02', estado: 'Liquidada' },
  { id: 'RF-00098', titulo: 'Moto Suzuki Gixxer 150 2026', boletos: 1000, precio: 35_000, vendidos: 940, loteria: 'medellin', fechaSorteo: '2026-07-17', boletoGanador: 233, entregado: '2026-07-30', estado: 'Liquidada' },
  { id: 'RF-00077', titulo: 'Moto Bajaj Pulsar NS 200 2026', boletos: 1000, precio: 30_000, vendidos: 1000, loteria: 'bogota', fechaSorteo: '2026-05-21', boletoGanador: 641, entregado: '2026-06-03', estado: 'Liquidada' },
  { id: 'RF-00054', titulo: 'Moto AKT CR4 125 2026', boletos: 100, precio: 120_000, vendidos: 100, loteria: 'manizales', fechaSorteo: '2026-03-11', boletoGanador: 47, entregado: '2026-03-20', estado: 'Liquidada' },
];

/** La cuenta de una rifa ya pagada del historial: comisión del 8 % y pasarela del 2,9 %. */
export function liquidacionPasada(p: RifaPasada): Liquidacion {
  const ventas = p.vendidos * p.precio;
  const pasarela = Math.round(ventas * 0.029);
  const comision = Math.round(ventas * 0.08);
  const dobleAprobacion = ventas - pasarela - comision > 20_000_000;
  const pagado = new Date(Date.parse(`${p.entregado}T12:00:00Z`) + 5 * 86_400_000).toISOString().slice(0, 10);
  return {
    rifaId: p.id,
    ventas,
    pasarela,
    derechosAjustados: 0,
    devolucionDerechos: 0,
    comisionAjustada: comision,
    devolucionComision: 0,
    comisionDescontada: comision,
    desembolso: ventas - pasarela - comision,
    adelanto: 0,
    linea: [{ estado: 'Entrega registrada', fecha: p.entregado }, { estado: 'En revisión' }, { estado: 'Aprobado', fecha: pagado }, { estado: 'Transferido', fecha: pagado }],
    dobleAprobacion,
    cuentaTerminaEn: '4321',
  };
}

export const CASOS_SOPORTE: CasoSoporte[] = [
  { id: 'SP-2031', asunto: 'Cambio de cuenta para desembolsos', estado: 'Cerrado', fecha: '2026-10-05' },
  { id: 'SP-2207', asunto: 'Factura ilegible en la rifa de la moto', estado: 'Respondido', fecha: '2026-11-12' },
];

export const DOCUMENTOS: Documento[] = [
  { id: 'DC-1', nombre: 'Certificado de existencia y representación legal', fecha: '2025-03-04' },
  { id: 'DC-2', nombre: 'RUT', fecha: '2025-03-04' },
  { id: 'DC-3', nombre: 'Factura de compra · Moto Yamaha MT-03 2027', fecha: '2026-11-12' },
];

export const VIDEOS: Video[] = [
  { id: 'VD-301', titulo: 'Prueba de manejo en Cali', rifaId: 'RF-00142', estado: 'En revisión', enviado: '2026-11-30', duracion: '00:42', vistas: 0, guardados: 0, ventas: 0 },
  { id: 'VD-288', titulo: 'Así llega la MT-03 a la sede', rifaId: 'RF-00142', estado: 'Publicado', enviado: '2026-11-22', duracion: '00:35', vistas: 18_420, guardados: 932, ventas: 74 },
  { id: 'VD-276', titulo: 'Los 5 detalles de la MT-03', rifaId: 'RF-00142', estado: 'Publicado', enviado: '2026-11-21', duracion: '00:58', vistas: 12_310, guardados: 604, ventas: 41 },
  { id: 'VD-270', titulo: 'Gánatela este enero', rifaId: 'RF-00142', estado: 'Rechazado', enviado: '2026-11-21', duracion: '00:20', vistas: 0, guardados: 0, ventas: 0, motivo: 'El texto promete un resultado («gánatela»). Cambia el texto y vuelve a enviarlo.' },
  { id: 'VD-201', titulo: 'Entrega de la CB190R', rifaId: 'RF-00121', estado: 'Retirado', enviado: '2026-10-02', duracion: '00:31', vistas: 9_870, guardados: 311, ventas: 0 },
];

export const CONVERSACIONES: Conversacion[] = [
  { id: 'CV-laura', tipo: 'comprador', titulo: 'laura.r', rifaId: 'RF-00142', ultimo: 'Alguien me mandó este enlace para pagar más barato: Enlace oculto', instante: '2026-11-30T09:34:00-05:00', sinLeer: 2 },
  { id: 'CV-canal', tipo: 'canal', titulo: 'Moto Yamaha MT-03 2027 · Canal', rifaId: 'RF-00142', ultimo: 'Tú: Llegó la moto a nuestra sede en Cali…', instante: '2026-11-28T17:10:00-05:00', sinLeer: 0, miembros: 412 },
  { id: 'CV-diana', tipo: 'comprador', titulo: 'diana.s', rifaId: 'RF-00142', ultimo: 'Respuesta automática: Cada boleto cuesta $ 80.000…', instante: '2026-11-30T08:47:00-05:00', sinLeer: 0 },
  { id: 'CV-moteros', tipo: 'grupo', titulo: 'Moteros del Valle', ultimo: 'andres.m: ¿Para cuándo la próxima rifa?', instante: '2026-11-29T19:02:00-05:00', sinLeer: 5, miembros: 248 },
  { id: 'CV-juanca', tipo: 'comprador', titulo: 'juanca88', rifaId: 'RF-00142', ultimo: 'Gracias, ya compré el 0313.', instante: '2026-11-29T12:20:00-05:00', sinLeer: 0 },
  { id: 'CV-pao', tipo: 'comprador', titulo: 'pao.v', rifaId: 'RF-00142', ultimo: '¿Se puede recoger en Medellín?', instante: '2026-11-28T21:15:00-05:00', sinLeer: 1 },
];

export const MENSAJES: Mensaje[] = [
  { id: 'MS-1', conversacionId: 'CV-laura', autor: 'comprador', texto: 'Hola, ¿la moto se entrega con matrícula?', instante: '2026-11-30T09:20:00-05:00' },
  { id: 'MS-2', conversacionId: 'CV-laura', autor: 'rifador', texto: 'Hola, Laura. Sí: se entrega con factura, SOAT y matrícula a nombre del ganador.', instante: '2026-11-30T09:24:00-05:00' },
  { id: 'MS-3', conversacionId: 'CV-laura', autor: 'comprador', texto: 'Ya compré el 0427 😊', instante: '2026-11-30T09:31:00-05:00' },
  { id: 'MS-4', conversacionId: 'CV-laura', autor: 'comprador', texto: 'Alguien me mandó este enlace para pagar más barato: ••••', instante: '2026-11-30T09:34:00-05:00', avisos: ['enlace-pago'] },
  { id: 'MS-5', conversacionId: 'CV-diana', autor: 'comprador', texto: '¿Cuánto vale cada boleto?', instante: '2026-11-30T08:46:00-05:00' },
  { id: 'MS-6', conversacionId: 'CV-diana', autor: 'automatica', texto: 'Cada boleto cuesta $ 80.000. Hay 1.000 boletos y el sorteo es el 15/01/2027 con la Lotería de Medellín.', instante: '2026-11-30T08:47:00-05:00' },
  { id: 'MS-7', conversacionId: 'CV-canal', autor: 'rifador', texto: 'Llegó la moto a nuestra sede en Cali. Pueden venir a verla de lunes a sábado.', instante: '2026-11-28T17:10:00-05:00' },
  { id: 'MS-8', conversacionId: 'CV-juanca', autor: 'comprador', texto: 'Gracias, ya compré el 0313.', instante: '2026-11-29T12:20:00-05:00' },
  { id: 'MS-9', conversacionId: 'CV-pao', autor: 'comprador', texto: '¿Se puede recoger en Medellín?', instante: '2026-11-28T21:15:00-05:00' },
  { id: 'MS-10', conversacionId: 'CV-moteros', autor: 'comprador', texto: 'andres.m: ¿Para cuándo la próxima rifa?', instante: '2026-11-29T19:02:00-05:00' },
];

export const GRUPOS: Grupo[] = [
  { id: 'GR-1', nombre: 'Moteros del Valle', descripcion: 'Novedades de las rifas de Motos del Valle y rodadas en Cali.', miembros: 248, rol: 'Creador', creado: '2026-05-08T10:00:00-05:00', solicitudesPendientes: 2 },
  { id: 'GR-2', nombre: 'Compradores MT-03', descripcion: 'Para quienes compraron boletos de la MT-03.', miembros: 96, rol: 'Administrador', creado: '2026-08-20T10:00:00-05:00' },
];

/** Quienes pidieron entrar, por grupo. */
export const SOLICITUDES_GRUPO: Record<string, SolicitudGrupo[]> = {
  'GR-1': [
    { persona: 'US-120', nombre: 'camilo.p', instante: '2026-11-30T08:12:00-05:00' },
    { persona: 'US-121', nombre: 'vale.g', instante: '2026-11-29T20:45:00-05:00' },
  ],
};
export const PREGUNTAS: Pregunta[] = [
  { id: 'PR-1', rifaId: 'RF-00142', alias: 'carlos.q', texto: '¿La moto incluye SOAT?', instante: '2026-11-30T08:10:00-05:00' },
  { id: 'PR-2', rifaId: 'RF-00142', alias: 'mafe_23', texto: '¿Si gano y vivo en Bogotá, me la envían?', instante: '2026-11-29T22:41:00-05:00' },
  { id: 'PR-3', rifaId: 'RF-00142', alias: 'jdavid', texto: '¿Qué pasa si el número ganador no se vendió?', instante: '2026-11-29T18:05:00-05:00' },
  { id: 'PR-4', rifaId: 'RF-00142', alias: 'sofi.r', texto: '¿De qué color es la moto?', instante: '2026-11-28T15:30:00-05:00' },
];

/** Para las conversaciones que no hablan de enlaces de pago: todas menos la de laura.r. */
export const SUGERENCIAS_CHAT: SugerenciaAsistente[] = [
  { id: 'SG-9', titulo: 'Responder', texto: 'Cada boleto cuesta $ 80.000. Eliges tu número y pagas en la ficha de la rifa.', aplicable: true },
  { id: 'SG-10', titulo: 'Responder', texto: 'El sorteo es el 15/01/2027 a las 23:00, con la Lotería de Medellín.', aplicable: true },
];

export const SUGERENCIAS: Record<'crear-rifa' | 'video' | 'chat' | 'pregunta', SugerenciaAsistente[]> = {
  'crear-rifa': [
    { id: 'SG-1', titulo: 'Mejorar la descripción', texto: 'Moto Yamaha MT-03 modelo 2027, 321 cc, cero kilómetros. Se entrega con factura, SOAT y matrícula a nombre del ganador en nuestra sede de Cali.', aplicable: true },
    { id: 'SG-2', titulo: 'Leí la factura', texto: 'La factura está a nombre de Motos del Valle S.A.S. y el valor coincide: $ 32.000.000.', aplicable: false },
    { id: 'SG-3', titulo: 'Te falta', texto: 'Sube la prueba de propiedad para poder enviar la rifa a revisión.', aplicable: false },
  ],
  video: [
    { id: 'SG-4', titulo: 'Guion de 30 segundos', texto: '1. La moto en la sede. 2. Detalles: motor, tablero, llantas. 3. Fecha del sorteo y precio del boleto. 4. «Juega con responsabilidad · +18 · Aplican condiciones».', aplicable: true },
    { id: 'SG-5', titulo: 'Revisión previa', texto: 'El texto no promete resultados y muestra el número de autorización. Puedes enviarlo.', aplicable: false },
  ],
  chat: [
    { id: 'SG-6', titulo: 'Responder', texto: 'Ese enlace no es nuestro. Los boletos solo se pagan dentro de Clover. Si te lo mandaron, repórtalo, por favor.', aplicable: true },
    { id: 'SG-7', titulo: 'Responder', texto: 'Gracias por tu compra, Laura. El sorteo es el 15/01/2027 con la Lotería de Medellín.', aplicable: true },
  ],
  pregunta: [
    { id: 'SG-8', titulo: 'Sugerir respuesta', texto: 'Sí. La moto se entrega con SOAT y matrícula a nombre del ganador.', aplicable: true },
  ],
};

export const AUTOMATICAS: ConfiguracionAutomatica = {
  rifaId: 'RF-00142',
  activa: true,
  temas: { fecha: true, precio: true, premio: true, entrega: false, pago: true, autorizacion: true },
};

export const REGISTRO_AUTOMATICO: RegistroAutomatico[] = [
  { id: 'RA-1', rifaId: 'RF-00142', pregunta: '¿Cuánto vale cada boleto?', respuesta: 'Cada boleto cuesta $ 80.000. Hay 1.000 boletos y el sorteo es el 15/01/2027 con la Lotería de Medellín.', instante: '2026-11-30T08:47:00-05:00' },
  { id: 'RA-2', rifaId: 'RF-00142', pregunta: '¿Cuándo es el sorteo?', respuesta: 'El sorteo es el viernes 15/01/2027 a las 23:00 con la Lotería de Medellín.', instante: '2026-11-30T07:58:00-05:00' },
  { id: 'RA-3', rifaId: 'RF-00142', pregunta: '¿La rifa está autorizada?', respuesta: 'No tiene todavía autorización de operador. Clover verificó al rifador, revisó el premio y respalda la entrega.', instante: '2026-11-29T20:14:00-05:00' },
];
