/**
 * Datos de ejemplo de los combos, la compra mínima, las rifas por lugar y el respaldo de entrega.
 * Las rifas salen con `crearRepositorioEjemplo({ rifasNuevas: true })`. Los boletos de `boletosOcultos` no están en la
 * lista de Laura: se abren por su id, para ver cada paso de la entrega sin cambiar su historia. Todo es inventado.
 */
import type {
  Boleto,
  CasoRespaldo,
  LugarVenta,
  PremioComboReclamo,
  Reclamo,
  ReglaRifa,
  RespaldoPremio,
  RespaldoPublico,
  ResultadoSorteo,
  Rifa,
  Rifador,
  TuLugar,
  Video,
  ViviendaReclamo,
} from '../tipos';
import { enCategoria, garantias, reglasBase, tamano } from './catalogo';

// ---- Lugares ---------------------------------------------------------------------------------

/** Laura vive en Medellín, según su registro. */
export const lugarLaura: TuLugar = {
  municipio: '05001',
  municipioNombre: 'Medellín',
  departamento: '05',
  departamentoNombre: 'Antioquia',
  origen: 'registro',
};

export const todoElPais: LugarVenta = { tipo: 'pais', pais: 'CO', codigos: [], lugares: [], texto: 'Todo el país' };
const enMunicipio = (codigo: string, nombre: string, departamento: string): LugarVenta => ({
  tipo: 'municipio',
  pais: 'CO',
  codigos: [codigo],
  lugares: [{ codigo, nombre, departamento }],
  texto: `${nombre} (${departamento})`,
});
const enDepartamento = (codigo: string, nombre: string): LugarVenta => ({
  tipo: 'departamento',
  pais: 'CO',
  codigos: [codigo],
  lugares: [{ codigo, nombre }],
  texto: nombre,
});

/** Como en la API: todo el país siempre; un departamento o un municipio, si el lugar cae adentro. */
export function seVendeEn(lugar: LugarVenta | undefined, donde: TuLugar): boolean | undefined {
  if (!lugar || lugar.tipo === 'pais') return true;
  if (!donde.departamento) return undefined;
  if (lugar.tipo === 'departamento') return lugar.codigos.includes(donde.departamento);
  if (donde.municipio) return lugar.codigos.includes(donde.municipio);
  return lugar.codigos.some((c) => c.startsWith(donde.departamento ?? '')) ? undefined : false;
}

// ---- Rifadores -------------------------------------------------------------------------------

export const rifadoresNuevos: Rifador[] = [
  {
    id: 'grupo-vivir',
    nombre: 'Grupo Vivir Medellín S.A.S.',
    alias: 'grupovivir',
    iniciales: 'GV',
    ciudad: 'Medellín',
    verificado: true,
    enCloverDesde: '02/2026',
    descripcion: 'Constructora de vivienda en el valle de Aburrá. Rifamos inmuebles propios, sin hipoteca ni embargos.',
    rifasRealizadas: 3,
    premiosEntregados: 3,
    seguidores: 1480,
  },
  {
    id: 'autos-del-cafe',
    nombre: 'Autos del Café S.A.S.',
    alias: 'autosdelcafe',
    iniciales: 'AC',
    ciudad: 'Armenia',
    verificado: true,
    enCloverDesde: '05/2026',
    descripcion: 'Concesionario de carros en Armenia. Rifamos carros nuevos, con matrícula y SOAT.',
    rifasRealizadas: 2,
    premiosEntregados: 2,
    seguidores: 860,
  },
  {
    id: 'electro-aburra',
    nombre: 'Electro Aburrá S.A.S.',
    alias: 'electroaburra',
    iniciales: 'EA',
    ciudad: 'Medellín',
    verificado: true,
    enCloverDesde: '04/2026',
    descripcion: 'Electrodomésticos nuevos en Medellín, con envío e instalación.',
    rifasRealizadas: 5,
    premiosEntregados: 5,
    seguidores: 640,
  },
  {
    id: 'celulares-pance',
    nombre: 'Celulares Pance S.A.S.',
    alias: 'celularespance',
    iniciales: 'CP',
    ciudad: 'Cali',
    verificado: true,
    enCloverDesde: '07/2026',
    descripcion: 'Tienda de celulares en Cali. Equipos nuevos, sellados y con garantía.',
    rifasRealizadas: 4,
    premiosEntregados: 4,
    seguidores: 520,
  },
];

// ---- Rifas -----------------------------------------------------------------------------------

const reglasCombo = (n: number, entrega: string, gastos: string): ReglaRifa[] => [
  { titulo: 'Quién gana', texto: `Un solo boleto gana los ${n} premios. Si ese número no se vendió, se sortea de nuevo entre los vendidos.` },
  { titulo: 'Cuándo se entrega', texto: entrega },
  { titulo: 'Gastos e impuestos', texto: gastos },
  { titulo: 'Se puede pedir dinero a cambio', texto: 'No. Cada premio se entrega tal como aparece aquí.' },
];

const comboVivir: Rifa = {
  id: 'combo-apartamento',
  nombre: 'Combo: apartamento, carro y moto',
  premioCorto: 'el combo',
  categoria: 'Carros',
  ...enCategoria('carros'),
  descripcion: 'Un apartamento en Bello, un carro y una moto nuevos. Una sola persona se lleva los tres.',
  valorPremio: 220_000_000,
  precioBoleto: 50_000,
  ...tamano(10_000),
  vendidos: 3200,
  reservados: 0,
  loteria: 'Medellín',
  fechaSorteo: '2027-02-26T23:00:00-05:00',
  cierreVentas: '2027-02-25T23:00:00-05:00',
  estado: 'en_venta',
  rifadorId: 'grupo-vivir',
  garantias: { ...garantias, poliza: 'Póliza N.º 000000' },
  nivel: 'cinco',
  reglas: reglasBase('Medellín', 10_000),
  reglasTituladas: reglasCombo(
    3,
    'El carro y la moto, en 30 días. El apartamento, en 90 días: hay que hacer escritura y registro.',
    'Los paga el rifador: escritura, registro, traspasos e impuesto del premio.',
  ),
  preguntas: 0,
  esCombo: true,
  sumaTexto: 'Los 3 premios suman $ 220.000.000',
  quienGanaTexto: 'Una sola persona gana los 3 premios.',
  gastos: {
    quienPaga: 'rifador',
    texto: 'Los paga el rifador: escritura, registro, traspasos e impuesto del premio.',
    filas: [
      { clave: 'impuesto', titulo: 'Impuesto por el premio', detalle: '20 % de $ 220.000.000', monto: 44_000_000 },
      { clave: 'escritura', titulo: 'Escritura y registro', detalle: 'Del premio: apartamento' },
      { clave: 'traspasos', titulo: 'Traspasos y matrículas', detalle: 'Del premio: carro y moto' },
    ],
  },
  premios: [
    {
      id: 'pr-apto',
      orden: 1,
      nombre: 'Apartamento en Bello',
      detalle: '48 m² · 2 habitaciones',
      valor: 148_000_000,
      categoria: 'Apartamentos y casas',
      tipo: 'vivienda',
      descripcion: 'Es nuevo, en un cuarto piso con ascensor. Queda en el barrio Niquía.',
      datos: [
        { rotulo: 'Área', valor: '48 m²' },
        { rotulo: 'Habitaciones', valor: '2 y 1 baño' },
        { rotulo: 'Matrícula', valor: '000-000000' },
      ],
      revisado: true,
      papeles: ['Certificado de tradición y libertad', 'Avalúo comercial', 'Paz y salvo de administración e impuestos'],
      entregaDias: 90,
      entregaTexto: '90 días',
    },
    {
      id: 'pr-carro',
      orden: 2,
      nombre: 'Renault Kwid 2027',
      detalle: 'Nuevo, con matrícula y SOAT',
      valor: 62_000_000,
      categoria: 'Carros',
      tipo: 'vehiculo',
      descripcion: 'Cero kilómetros, con matrícula y SOAT del primer año a nombre de quien gane.',
      datos: [{ rotulo: 'Color', valor: 'Blanco' }, { rotulo: 'Chasis', valor: 'terminado en 0000' }],
      revisado: true,
      papeles: ['Factura a nombre del rifador', 'Número de chasis'],
      entregaDias: 30,
      entregaTexto: '30 días',
    },
    {
      id: 'pr-moto',
      orden: 3,
      nombre: 'Moto Honda CB 125F',
      detalle: 'Nueva, con matrícula y SOAT',
      valor: 10_000_000,
      categoria: 'Motos',
      tipo: 'vehiculo',
      descripcion: 'Modelo 2027, con matrícula y SOAT del primer año a nombre de quien gane.',
      datos: [{ rotulo: 'Color', valor: 'Roja' }],
      revisado: true,
      papeles: ['Factura a nombre del rifador', 'Número de motor'],
      entregaDias: 30,
      entregaTexto: '30 días',
    },
  ],
  lugar: enDepartamento('05', 'Antioquia'),
};

export const rifasNuevas: Rifa[] = [
  comboVivir,
  {
    id: 'combo-hogar',
    nombre: 'Combo: nevera, televisor y celular',
    premioCorto: 'el combo',
    categoria: 'Electrodomésticos',
    ...enCategoria('electrodomesticos'),
    descripcion: 'Una nevera, un televisor y un celular nuevos, con factura. Una sola persona se lleva los tres.',
    valorPremio: 10_200_000,
    precioBoleto: 20_000,
    ...tamano(1000),
    vendidos: 410,
    reservados: 0,
    loteria: 'Boyacá',
    fechaSorteo: '2027-01-22T22:30:00-05:00',
    cierreVentas: '2027-01-21T23:00:00-05:00',
    estado: 'en_venta',
    rifadorId: 'electro-hogar-cali',
    garantias: { ...garantias, poliza: '', respaldo: 'RC-00151' },
    nivel: 'verificada',
    reglas: reglasBase('Boyacá', 1000),
    reglasTituladas: reglasCombo(3, 'Los 3 premios, en máximo 30 días.', 'Los paga el rifador.'),
    preguntas: 0,
    esCombo: true,
    sumaTexto: 'Los 3 premios suman $ 10.200.000',
    quienGanaTexto: 'Una sola persona gana los 3 premios.',
    premios: [
      { id: 'pr-nevera', orden: 1, nombre: 'Nevera Samsung 400 L', detalle: 'Nueva, con factura', valor: 3_200_000, categoria: 'Electrodomésticos', tipo: 'articulo', revisado: true, papeles: ['Factura', 'Serial'], entregaDias: 30, entregaTexto: '30 días' },
      { id: 'pr-tv', orden: 2, nombre: 'Televisor 65 pulgadas 4K', detalle: 'Nuevo, con factura', valor: 2_900_000, categoria: 'Televisores', tipo: 'articulo', revisado: true, papeles: ['Factura', 'Serial'], entregaDias: 30, entregaTexto: '30 días' },
      { id: 'pr-celular', orden: 3, nombre: 'iPhone 17 de 256 GB', detalle: 'Nuevo, con factura', valor: 4_100_000, categoria: 'Celulares', tipo: 'articulo', revisado: true, papeles: ['Factura', 'Serial'], entregaDias: 30, entregaTexto: '30 días' },
    ],
    lugar: todoElPais,
  },
  {
    // 100.000 boletos de $ 2.000: como el pago tiene un costo fijo, el rifador los vende de a 5.
    id: 'carro-minimo-5',
    nombre: 'Carro eléctrico compacto',
    premioCorto: 'el carro',
    categoria: 'Carros',
    ...enCategoria('carros'),
    descripcion: 'Carro eléctrico compacto nuevo. Se entrega con matrícula y SOAT del primer año pagados, a nombre de quien gane.',
    valorPremio: 98_000_000,
    precioBoleto: 2000,
    ...tamano(100_000),
    vendidos: 39_020,
    reservados: 0,
    loteria: 'Boyacá',
    fechaSorteo: '2027-02-27T22:40:00-05:00',
    cierreVentas: '2027-02-26T23:00:00-05:00',
    estado: 'en_venta',
    rifadorId: 'autos-del-cafe',
    garantias,
    nivel: 'cinco',
    reglas: reglasBase('Boyacá', 100_000),
    preguntas: 0,
    compraMinima: 5,
    pagoMinimo: 10_000,
    lugar: todoElPais,
  },
  {
    id: 'nevera-mabe-medellin',
    nombre: 'Nevera Mabe 390 L',
    premioCorto: 'la nevera',
    categoria: 'Electrodomésticos',
    ...enCategoria('electrodomesticos'),
    descripcion: 'Nevera nueva de 390 litros, con factura, envío e instalación en Medellín.',
    valorPremio: 4_200_000,
    precioBoleto: 10_000,
    ...tamano(1000),
    vendidos: 450,
    reservados: 0,
    loteria: 'Medellín',
    fechaSorteo: '2027-01-08T23:00:00-05:00',
    cierreVentas: '2027-01-07T23:00:00-05:00',
    estado: 'en_venta',
    rifadorId: 'electro-aburra',
    garantias: { ...garantias, poliza: '', respaldo: 'RC-00148' },
    nivel: 'verificada',
    reglas: reglasBase('Medellín', 1000),
    preguntas: 0,
    lugar: enMunicipio('05001', 'Medellín', 'Antioquia'),
  },
  {
    id: 'iphone-17-cali',
    nombre: 'iPhone 17 de 256 GB',
    premioCorto: 'el iPhone',
    categoria: 'Tecnología',
    ...enCategoria('celulares'),
    descripcion: 'Celular nuevo y sellado, con factura y garantía de fábrica.',
    valorPremio: 5_900_000,
    precioBoleto: 12_000,
    ...tamano(1000),
    vendidos: 520,
    reservados: 0,
    loteria: 'Valle',
    fechaSorteo: '2027-01-13T22:30:00-05:00',
    cierreVentas: '2027-01-12T23:00:00-05:00',
    estado: 'en_venta',
    rifadorId: 'celulares-pance',
    garantias: { ...garantias, poliza: '', respaldo: 'RC-00149' },
    nivel: 'verificada',
    reglas: reglasBase('Valle', 1000),
    preguntas: 0,
    lugar: enMunicipio('76001', 'Cali', 'Valle del Cauca'),
  },
  {
    id: 'honda-cb125f-valle',
    nombre: 'Moto Honda CB 125F',
    premioCorto: 'la moto',
    categoria: 'Motos',
    ...enCategoria('motos'),
    descripcion: 'Moto nueva, modelo 2027, con matrícula y SOAT del primer año a nombre de quien gane.',
    valorPremio: 10_000_000,
    precioBoleto: 20_000,
    ...tamano(1000),
    vendidos: 310,
    reservados: 0,
    loteria: 'Valle',
    fechaSorteo: '2027-01-20T22:30:00-05:00',
    cierreVentas: '2027-01-19T23:00:00-05:00',
    estado: 'en_venta',
    rifadorId: 'motos-del-valle',
    garantias: { ...garantias, poliza: '', respaldo: 'RC-00150' },
    nivel: 'verificada',
    reglas: reglasBase('Valle', 1000),
    preguntas: 0,
    lugar: enDepartamento('76', 'Valle del Cauca'),
  },
];

export const videosNuevos: Video[] = [
  { id: 'v-combo', rifaId: 'combo-apartamento', titulo: 'Los tres premios, uno por uno', vistas: 2210, duracion: 32 },
  { id: 'v-combo-hogar', rifaId: 'combo-hogar', titulo: 'La nevera, el televisor y el celular', vistas: 940, duracion: 32 },
  { id: 'v-carro-minimo', rifaId: 'carro-minimo-5', titulo: 'El carro eléctrico por dentro', vistas: 1320, duracion: 28 },
];

// ---- Premios ganados que se abren por su id ----------------------------------------------------

const resultadoCombo: ResultadoSorteo = {
  rifaId: 'combo-apartamento-sorteado',
  fechaSorteo: '2027-02-26T23:00:00-05:00',
  loteria: 'Medellín',
  premioMayor: '4427',
  serie: '212',
  numeroGanador: '4427',
  vendidosAlCierre: 10_000,
  confirmadoEn: '2027-02-27T00:14:00-05:00',
  fuentes: [
    { rotulo: 'Fuente 1', valor: 'Publicación oficial de la Lotería de Medellín · consultada el 26/02/2027 · 23:40' },
    { rotulo: 'Confirmado por', valor: 'Equipo de sorteos de Clover · 27/02/2027 · 00:14' },
  ],
  acta: '/ejemplo/acta-sorteo.pdf',
};

/** Se abren por su id y no salen en el catálogo: el combo ya sorteado y la rifa que se acaba. */
export const rifasOcultas: Rifa[] = [
  // La misma rifa con mínimo, cuando quedan menos boletos que el mínimo: se venden sueltos.
  ...rifasNuevas.filter((r) => r.id === 'carro-minimo-5').map((r): Rifa => ({ ...r, id: 'carro-minimo-ultimos', vendidos: r.cantidadBoletos - 3 })),
  { ...comboVivir, id: 'combo-apartamento-sorteado', estado: 'sorteada', vendidos: 10_000, resultado: resultadoCombo },
];

const boletoCombo = (id: string): Boleto => ({
  id,
  rifaId: 'combo-apartamento-sorteado',
  numero: '4427',
  titular: 'Laura R.',
  compradoEn: '2026-12-23T12:46:00-05:00',
  valor: 50_000,
  codigo: 'CLV-4427-9RD4',
  estado: 'ganador',
});
const boletoNevera = (id: string): Boleto => ({
  id,
  rifaId: 'nevera-samsung-400',
  numero: '0058',
  titular: 'Laura R.',
  compradoEn: '2026-11-08T12:46:00-05:00',
  valor: 60_000,
  codigo: 'CLV-0058-3MZ8',
  estado: 'ganador',
});

/** Un boleto por cada momento de la entrega. */
export const boletosOcultos: Boleto[] = [
  boletoCombo('b-4427'),
  boletoCombo('b-4427-nuevo'),
  boletoCombo('b-4427-atrasado'),
  boletoCombo('b-4427-dos'),
  boletoCombo('b-4427-responde'),
  boletoCombo('b-4427-listo'),
  boletoNevera('b-0058-dia30'),
  boletoNevera('b-0058-curso'),
  boletoNevera('b-0058-propuesta'),
  boletoNevera('b-0058-acordado'),
  boletoNevera('b-0058-cumplido'),
  boletoNevera('b-0058-codigo-usado'),
  boletoNevera('b-0058-codigo-bloqueado'),
];

const premiosCombo = (cambios: Partial<Record<'pr-moto' | 'pr-carro' | 'pr-apto', Partial<PremioComboReclamo>>>): PremioComboReclamo[] => {
  const base: PremioComboReclamo[] = [
    { id: 'pr-moto', orden: 3, nombre: 'Moto Honda CB 125F', valor: 10_000_000, categoriaCodigo: 'motos', entregado: true, estado: 'Recibida', estadoCodigo: 'recibido', recibidoEn: '2027-03-09T11:20:00-05:00', vence: '2027-03-28T23:59:00-05:00' },
    {
      id: 'pr-carro',
      orden: 2,
      nombre: 'Renault Kwid 2027',
      valor: 62_000_000,
      categoriaCodigo: 'carros',
      entregado: false,
      estado: 'Cita acordada',
      estadoCodigo: 'cita_acordada',
      cita: { fecha: '2027-03-12T10:00:00-05:00', franja: '10:00', lugar: 'Medellín' },
      venceEntrega: '2027-03-28T23:59:00-05:00',
      vence: '2027-03-28T23:59:00-05:00',
    },
    {
      id: 'pr-apto',
      orden: 1,
      nombre: 'Apartamento en Bello',
      valor: 148_000_000,
      categoriaCodigo: 'apartamentos-y-casas',
      entregado: false,
      estado: 'En escritura',
      estadoCodigo: 'en_escritura',
      citaNotaria: { notaria: 'Notaría 00 de Medellín', fecha: '2027-04-08T09:00:00-05:00', hora: '9:00' },
      venceEntrega: '2027-05-27T23:59:00-05:00',
      vence: '2027-05-27T23:59:00-05:00',
    },
  ];
  return base.map((p) => ({ ...p, ...cambios[p.id as 'pr-moto'] }));
};

export const viviendaCombo: ViviendaReclamo = {
  pasos: [
    { codigo: 'identidad', texto: 'Verificaste tu identidad', estado: 'hecho', fecha: '2027-02-28T10:00:00-05:00' },
    { codigo: 'tradicion', texto: 'Revisamos otra vez los papeles', estado: 'hecho', fecha: '2027-03-03T10:00:00-05:00', detalle: 'sin hipoteca ni embargos' },
    { codigo: 'escritura', texto: 'Firmas en la notaría', estado: 'actual', detalle: '08/04/2027 · 9:00 · Notaría 00 de Medellín' },
    { codigo: 'registro', texto: 'Se registra a tu nombre', estado: 'pendiente', detalle: 'Tarda unos 10 días hábiles' },
    { codigo: 'llaves', texto: 'Te entregan las llaves', estado: 'pendiente', detalle: 'Con acta y fotos, máximo el 27/05/2027' },
  ],
  cita: { notaria: 'Notaría 00 de Medellín', fecha: '2027-04-08T09:00:00-05:00', hora: '9:00' },
  gastos: { quienPaga: 'rifador', texto: 'Los paga el rifador: escritura y registro.' },
};

function reclamoCombo(boletoId: string, premios: PremioComboReclamo[], identidad: Reclamo['pasos']['identidad'] = 'hecho'): Reclamo {
  const entregados = premios.filter((p) => p.entregado).length;
  const total = premios.length;
  return {
    boletoId,
    rifaId: 'combo-apartamento-sorteado',
    plazo: '2028-02-26T23:59:00-05:00',
    pasos: { identidad, entrega: entregados === total ? 'hecho' : 'pendiente', declaracion: entregados === total ? 'hecho' : 'pendiente' },
    ...(identidad === 'hecho' ? { fechas: { identidad: '2027-02-28T10:00:00-05:00' } } : {}),
    premio: { nombre: 'Combo: apartamento, carro y moto', valor: 220_000_000 },
    numero: '4427',
    combo: {
      nombre: 'Combo: apartamento, carro y moto',
      valor: 220_000_000,
      total,
      entregados,
      texto: entregados === total ? `Ya tienes los ${total}` : `Ya vas en ${entregados} de ${total}`,
      ayuda: 'Cada premio tiene su fecha y su acta. Los recibes a medida que están listos.',
      premios,
    },
  };
}

const entregaNevera = (declaracionSubida: boolean): NonNullable<Reclamo['entrega']> => ({
  fecha: '2026-12-05T09:00:00-05:00',
  franja: 'Entre 09:00 y 12:00',
  lugar: 'Tu dirección en Medellín: Calle 00 # 00-00, apto. 000',
  quienEntrega: 'Andrés G., de Electro Hogar Cali S.A.S.',
  envio: 'Por cuenta del rifador, sin costo para ti',
  acordada: true,
  confirmadaEn: '2026-12-01T16:00:00-05:00',
  acta: 'N.º 000000',
  actaFirmada: false,
  declaracionSubida,
  recibido: false,
});

const reclamoNevera = (boletoId: string, extra: Partial<Reclamo> = {}): Reclamo => ({
  boletoId,
  rifaId: 'nevera-samsung-400',
  plazo: '2027-11-26T23:59:00-05:00',
  pasos: { identidad: 'hecho', entrega: 'hecho', declaracion: 'pendiente' },
  fechas: { identidad: '2026-12-01T10:00:00-05:00', entrega: '2026-12-01T16:00:00-05:00' },
  entrega: entregaNevera(false),
  venceEntrega: '2026-12-26T23:59:00-05:00',
  ...extra,
});

export const AYUDA_CODIGO = 'Muéstralo solo cuando tengas el premio en tus manos.';

export const reclamosOcultos: Reclamo[] = [
  reclamoCombo('b-4427', premiosCombo({})),
  reclamoCombo(
    'b-4427-nuevo',
    premiosCombo({
      'pr-moto': { entregado: false, estado: 'Por reclamar', estadoCodigo: 'espera_identidad', recibidoEn: undefined },
      'pr-carro': { estado: 'Por reclamar', estadoCodigo: 'espera_identidad', cita: undefined },
      'pr-apto': { estado: 'Por reclamar', estadoCodigo: 'espera_identidad', citaNotaria: undefined },
    }),
    'pendiente',
  ),
  reclamoCombo('b-4427-atrasado', premiosCombo({ 'pr-carro': { estado: 'No ha llegado', estadoCodigo: 'atrasado', vencida: true, cita: undefined } })),
  reclamoCombo('b-4427-dos', premiosCombo({ 'pr-carro': { entregado: true, estado: 'Recibido', estadoCodigo: 'recibido', recibidoEn: '2027-03-12T10:40:00-05:00', cita: undefined } })),
  reclamoCombo('b-4427-responde', premiosCombo({ 'pr-carro': { estado: 'No ha llegado', estadoCodigo: 'atrasado', vencida: true, cita: undefined } })),
  reclamoCombo(
    'b-4427-listo',
    premiosCombo({
      'pr-carro': { entregado: true, estado: 'Recibido', estadoCodigo: 'recibido', recibidoEn: '2027-03-12T10:40:00-05:00', cita: undefined },
      'pr-apto': { entregado: true, estado: 'Recibido', estadoCodigo: 'recibido', recibidoEn: '2027-05-04T15:00:00-05:00', citaNotaria: undefined },
    }),
  ),
  ...['b-0058-dia30', 'b-0058-curso', 'b-0058-propuesta', 'b-0058-acordado', 'b-0058-cumplido'].map((id) => reclamoNevera(id)),
  reclamoNevera('b-0058-codigo-usado', {
    codigoEntrega: { bloqueado: false, generadoEn: '2026-12-05T09:40:00-05:00', validadoEn: '2026-12-05T10:05:00-05:00', ayuda: AYUDA_CODIGO },
  }),
  reclamoNevera('b-0058-codigo-bloqueado', { codigoEntrega: { bloqueado: true, generadoEn: '2026-12-05T09:40:00-05:00', ayuda: AYUDA_CODIGO } }),
];

// ---- Respaldo de entrega Clover ----------------------------------------------------------------

export const NO_ES_SEGURO = 'No es un seguro ni una póliza. Es un compromiso de Clover S.A.S.';

const respaldoDe = (r: Pick<RespaldoPublico, 'codigo' | 'rifa' | 'rifador' | 'cubreHasta' | 'emitido'> & Partial<RespaldoPublico>): RespaldoPublico => ({
  estado: 'activo',
  estadoTexto: 'Activo',
  responde: 'Clover S.A.S.',
  texto: 'Clover S.A.S. responde ante quien gane si el rifador no entrega el premio en 30 días.',
  diasEntrega: 30,
  usos: 0,
  aviso: `${NO_ES_SEGURO} Esta rifa no tiene todavía autorización de operador.`,
  enlace: `goclover.app/rc/${r.codigo.replace('RC-', '')}`,
  documento: `/respaldos/${r.codigo}/documento.pdf`,
  ...r,
});

export const respaldos: RespaldoPublico[] = [
  respaldoDe({
    codigo: 'RC-00142',
    emitido: '2026-11-20T09:00:00-05:00',
    rifa: { id: 'moto-yamaha-mt03', premio: 'Moto Yamaha MT-03 2027', premios: [] },
    rifador: 'Motos del Valle S.A.S.',
    cubreHasta: 32_000_000,
    fechaSorteo: '2027-01-15T23:00:00-05:00',
  }),
  respaldoDe({
    codigo: 'RC-00143',
    emitido: '2026-11-20T10:00:00-05:00',
    rifa: { id: 'portatil-14', premio: 'Portátil 14 pulgadas', premios: [] },
    rifador: 'Celulares del Eje S.A.S.',
    cubreHasta: 4_200_000,
    fechaSorteo: '2027-01-13T23:00:00-05:00',
  }),
  respaldoDe({
    codigo: 'RC-00144',
    emitido: '2026-11-20T11:00:00-05:00',
    rifa: { id: 'lavadora-20kg', premio: 'Lavadora 20 kg', premios: [] },
    rifador: 'Electro Hogar Cali S.A.S.',
    cubreHasta: 2_400_000,
    fechaSorteo: '2027-01-07T23:00:00-05:00',
  }),
  respaldoDe({
    codigo: 'RC-00145',
    emitido: '2026-11-12T09:00:00-05:00',
    rifa: { id: 'iphone-17-pro', premio: 'iPhone 17 Pro', premios: [] },
    rifador: 'Celulares del Eje S.A.S.',
    cubreHasta: 7_500_000,
    fechaSorteo: '2026-12-02T23:00:00-05:00',
  }),
  respaldoDe({
    codigo: 'RC-00097',
    emitido: '2026-10-05T09:00:00-05:00',
    rifa: { id: 'nevera-samsung-400', premio: 'Nevera Samsung 400 L', premios: [] },
    rifador: 'Electro Hogar Cali S.A.S.',
    cubreHasta: 3_200_000,
    fechaSorteo: '2026-11-26T23:00:00-05:00',
    estado: 'en_uso',
    estadoTexto: 'En uso: Clover está respondiendo',
    enUsoDesde: '2026-12-27T10:20:00-05:00',
  }),
  respaldoDe({
    codigo: 'RC-00081',
    emitido: '2026-09-18T09:00:00-05:00',
    rifa: { id: 'televisor-55-4k', premio: 'Televisor 55 pulgadas 4K', premios: [] },
    rifador: 'Electro Hogar Cali S.A.S.',
    cubreHasta: 2_600_000,
    fechaSorteo: '2026-11-21T23:00:00-05:00',
    estado: 'cerrado',
    estadoTexto: 'Cerrado: premio entregado',
    entregadoEn: '2026-11-28T10:00:00-05:00',
  }),
  respaldoDe({
    codigo: 'RC-00151',
    emitido: '2026-11-25T09:00:00-05:00',
    rifa: { id: 'combo-hogar', premio: 'Combo: nevera, televisor y celular', premios: ['Nevera Samsung 400 L', 'Televisor 65 pulgadas 4K', 'iPhone 17 de 256 GB'] },
    rifador: 'Electro Hogar Cali S.A.S.',
    cubreHasta: 10_200_000,
    fechaSorteo: '2027-01-22T22:30:00-05:00',
  }),
  respaldoDe({
    codigo: 'RC-00148',
    emitido: '2026-11-24T09:00:00-05:00',
    rifa: { id: 'nevera-mabe-medellin', premio: 'Nevera Mabe 390 L', premios: [] },
    rifador: 'Electro Aburrá S.A.S.',
    cubreHasta: 4_200_000,
    fechaSorteo: '2027-01-08T23:00:00-05:00',
  }),
  respaldoDe({
    codigo: 'RC-00149',
    emitido: '2026-11-24T10:00:00-05:00',
    rifa: { id: 'iphone-17-cali', premio: 'iPhone 17 de 256 GB', premios: [] },
    rifador: 'Celulares Pance S.A.S.',
    cubreHasta: 5_900_000,
    fechaSorteo: '2027-01-13T22:30:00-05:00',
  }),
  respaldoDe({
    codigo: 'RC-00150',
    emitido: '2026-11-24T11:00:00-05:00',
    rifa: { id: 'honda-cb125f-valle', premio: 'Moto Honda CB 125F', premios: [] },
    rifador: 'Motos del Valle S.A.S.',
    cubreHasta: 10_000_000,
    fechaSorteo: '2027-01-20T22:30:00-05:00',
  }),
];

export const TEXTOS_PASO_CASO = {
  pediste: 'Pediste el respaldo',
  rifador: 'Hablamos con el rifador',
  premio: 'Conseguimos tu premio',
  entrega: 'Te lo entregamos',
} as const;

const DETALLES_CASO: Record<number, [string, string, string, string]> = {
  1: ['27/12/2026 · 10:20', 'Hasta el 29/12/2026', 'Máximo el 06/01/2027', 'Con acta y fotos'],
  3: ['27/12/2026', '29/12/2026', '30/12/2026', '05/01/2027 · 9:00 a 12:00'],
  4: ['27/12/2026', '29/12/2026', '30/12/2026', '05/01/2027'],
};

function caso(hechos: 1 | 3 | 4, extra: Partial<CasoRespaldo>): CasoRespaldo {
  const detalles = DETALLES_CASO[hechos] ?? [];
  return {
    codigo: 'CR-00031',
    estado: 'por_llamar',
    motivo: 'no_entregado',
    pedidoEn: '2026-12-27T10:20:00-05:00',
    direccion: 'Calle 00 # 00-00, apto. 000, Medellín',
    pasos: (['pediste', 'rifador', 'premio', 'entrega'] as const).map((clave, i) => ({ clave, texto: TEXTOS_PASO_CASO[clave], hecho: i < hechos, ...(detalles[i] ? { detalle: detalles[i] } : {}) })),
    atiende: 'Camila',
    faltaDeclaracion: false,
    ...extra,
  };
}

const respaldoNevera = (extra: Partial<RespaldoPremio>): RespaldoPremio => ({
  rifaId: 'nevera-samsung-400',
  premio: 'Nevera Samsung 400 L',
  valorPremio: 3_200_000,
  respaldo: 'RC-00097',
  enlace: 'goclover.app/rc/00097',
  aviso: NO_ES_SEGURO,
  puedePedir: false,
  venceRifador: '2026-12-26T23:59:00-05:00',
  puedeResponder: false,
  puedeConfirmar: false,
  ...extra,
});

export const casoNuevo = (): CasoRespaldo => caso(1, {});

/** Un premio de un combo con póliza: responde la aseguradora. `comprobado`: Clover ya revisó que no llegó. */
export const casoDeCombo = (pedidoEn: string, comprobado = false): CasoRespaldo => ({
  codigo: 'CR-00032',
  estado: comprobado ? 'por_cotizar' : 'por_llamar',
  motivo: 'no_entregado',
  pedidoEn,
  direccion: 'Calle 00 # 00-00, apto. 000, Medellín',
  pasos: [
    { clave: 'pediste', texto: 'Avisaste que no llegó', hecho: true },
    { clave: 'rifador', texto: 'Clover lo comprobó', hecho: comprobado, ...(comprobado ? { detalle: '30/03/2027' } : {}) },
    { clave: 'premio', texto: 'La aseguradora te entrega uno igual', hecho: false, ...(comprobado ? { detalle: 'Máximo el 28/04/2027' } : {}) },
  ],
  faltaDeclaracion: false,
});

export const propuestaNevera: NonNullable<CasoRespaldo['propuesta']> = {
  descripcion: 'Nevera Mabe 420 L',
  detalle: 'Nueva, con factura y garantía de 1 año',
  valor: 3_350_000,
  porQue: 'La Samsung de 400 L está agotada. Te proponemos esta, del mismo valor o más.',
};

export const casoAcordado = (): CasoRespaldo =>
  caso(3, { estado: 'compra_aprobada', propuesta: propuestaNevera, cita: { fecha: '2027-01-05T09:00:00-05:00', franja: 'Entre 09:00 y 12:00' } });

/** El respaldo de cada boleto ganador; un boleto sin entrada todavía está en el plazo del rifador. */
export const respaldosPremio: Record<string, RespaldoPremio> = {
  'b-0058': respaldoNevera({ porQueNo: { codigo: 'PLAZO_VIGENTE', texto: 'El rifador tiene hasta el 26/12/2026 para entregarte el premio.' } }),
  'b-0058-dia30': respaldoNevera({ puedePedir: true }),
  'b-0058-curso': respaldoNevera({ caso: casoNuevo() }),
  'b-0058-propuesta': respaldoNevera({ caso: caso(1, { estado: 'espera_ganador', propuesta: propuestaNevera, cita: { fecha: '2027-01-05T09:00:00-05:00' } }), puedeResponder: true }),
  'b-0058-acordado': respaldoNevera({ caso: casoAcordado(), puedeConfirmar: true }),
  'b-0058-cumplido': respaldoNevera({
    caso: caso(4, { estado: 'entregado', propuesta: propuestaNevera, recibidoEn: '2027-01-05T10:30:00-05:00', entregadoEn: '2027-01-05T10:30:00-05:00' }),
  }),
  'b-4427-atrasado': {
    rifaId: 'combo-apartamento-sorteado',
    premio: 'Renault Kwid 2027',
    valorPremio: 62_000_000,
    puedePedir: true,
    venceRifador: '2027-03-28T23:59:00-05:00',
    puedeResponder: false,
    puedeConfirmar: false,
  },
  'b-4427-responde': {
    rifaId: 'combo-apartamento-sorteado',
    premio: 'Renault Kwid 2027',
    valorPremio: 62_000_000,
    puedePedir: false,
    venceRifador: '2027-03-28T23:59:00-05:00',
    caso: casoDeCombo('2027-03-29T08:40:00-05:00', true),
    puedeResponder: false,
    puedeConfirmar: false,
  },
};

// ---- Números con nombre propio -----------------------------------------------------------------

/** Números que siempre salen libres, y los primeros que salen al azar: así la compra se ve igual cada vez. */
export const numerosLibres: Record<string, string[]> = {
  'combo-apartamento': ['4427', '0427', '8812', '1904', '7350', '2268', '5091', '6613', '3047', '9120', '3356', '7788', '0194', '5402', '6071', '2915'],
  'carro-minimo-5': ['31508', '72840', '95013', '60277', '18862', '44190', '07351', '83926', '52604', '29147', '66015', '90738', '13489', '75562', '38821', '04976', '57130', '81294', '22658', '69403', '00424', '00427', '00433'],
  'carro-minimo-ultimos': ['08116', '47703', '90251'],
};
