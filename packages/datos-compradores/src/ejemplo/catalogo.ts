/**
 * Datos de ejemplo: una sola historia para las tres apps (ver `diseno/comp/CONTEXTO.md`).
 * Hoy es 30/11/2026. Todo es inventado.
 */
import type {
  Boleto,
  CatalogoCategorias,
  Comprador,
  Comprobante,
  Garantias,
  Reclamo,
  ResultadoSorteo,
  Rifa,
  RifaPasada,
  Rifador,
  Video,
} from '../tipos';
import { cifrasDe } from '../logica/formato';
import { reglaSorteo } from '../logica/reserva';

/** «Hoy» de la historia: 30/11/2026 a las 10:50 en Colombia. */
export const HOY = '2026-11-30T10:50:00-05:00';

/**
 * Lista única de categorías, copiada de `GET /categorias/catalogo` del entorno de ensayo (01/12/2026)
 * para que el ejemplo y la API cuenten lo mismo. Los chips de C1 son los grupos.
 */
export const catalogoCategorias: CatalogoCategorias = {
  categorias: [
    { codigo: 'motos', nombre: 'Motos', grupo: 'motos', grupoNombre: 'Motos', estado: 'habilitada', disponibleParaCrear: true },
    { codigo: 'carros', nombre: 'Carros', grupo: 'carros', grupoNombre: 'Carros', estado: 'habilitada', disponibleParaCrear: true },
    { codigo: 'celulares', nombre: 'Celulares', grupo: 'tecnologia', grupoNombre: 'Tecnología', estado: 'habilitada', disponibleParaCrear: true },
    {
      codigo: 'computadores-y-tecnologia',
      nombre: 'Computadores y tecnología',
      grupo: 'tecnologia',
      grupoNombre: 'Tecnología',
      estado: 'habilitada',
      disponibleParaCrear: true,
    },
    {
      codigo: 'electrodomesticos',
      nombre: 'Electrodomésticos',
      grupo: 'electrodomesticos',
      grupoNombre: 'Electrodomésticos',
      estado: 'habilitada',
      disponibleParaCrear: true,
    },
    { codigo: 'hogar-y-muebles', nombre: 'Hogar y muebles', grupo: 'hogar', grupoNombre: 'Hogar', estado: 'habilitada', disponibleParaCrear: true },
    {
      codigo: 'bicicletas-y-deporte',
      nombre: 'Bicicletas y deporte',
      grupo: 'deportes',
      grupoNombre: 'Deportes y bicicletas',
      estado: 'habilitada',
      disponibleParaCrear: true,
    },
    {
      codigo: 'instrumentos-musicales',
      nombre: 'Instrumentos musicales',
      grupo: 'instrumentos',
      grupoNombre: 'Instrumentos musicales',
      estado: 'habilitada',
      disponibleParaCrear: true,
    },
    { codigo: 'videojuegos', nombre: 'Videojuegos', grupo: 'videojuegos', grupoNombre: 'Videojuegos', estado: 'habilitada', disponibleParaCrear: true },
    { codigo: 'herramientas', nombre: 'Herramientas', grupo: 'herramientas', grupoNombre: 'Herramientas', estado: 'habilitada', disponibleParaCrear: true },
    { codigo: 'viajes', nombre: 'Viajes', grupo: 'viajes', grupoNombre: 'Viajes', estado: 'por_validar', disponibleParaCrear: true },
  ],
  grupos: [
    { codigo: 'motos', nombre: 'Motos', categorias: ['motos'] },
    { codigo: 'carros', nombre: 'Carros', categorias: ['carros'] },
    { codigo: 'tecnologia', nombre: 'Tecnología', categorias: ['celulares', 'computadores-y-tecnologia'] },
    { codigo: 'electrodomesticos', nombre: 'Electrodomésticos', categorias: ['electrodomesticos'] },
    { codigo: 'hogar', nombre: 'Hogar', categorias: ['hogar-y-muebles'] },
    { codigo: 'deportes', nombre: 'Deportes y bicicletas', categorias: ['bicicletas-y-deporte'] },
    { codigo: 'instrumentos', nombre: 'Instrumentos musicales', categorias: ['instrumentos-musicales'] },
    { codigo: 'videojuegos', nombre: 'Videojuegos', categorias: ['videojuegos'] },
    { codigo: 'herramientas', nombre: 'Herramientas', categorias: ['herramientas'] },
    { codigo: 'viajes', nombre: 'Viajes', categorias: ['viajes'] },
  ],
};

/** Categoría de la lista única de cada rifa de ejemplo (su grupo es su `categoria`). */
export function enCategoria(codigo: string): Pick<Rifa, 'categoriaCodigo' | 'grupo' | 'grupoNombre'> {
  const c = catalogoCategorias.categorias.find((x) => x.codigo === codigo);
  if (!c) throw new Error(`Categoría desconocida: ${codigo}`);
  return { categoriaCodigo: c.codigo, grupo: c.grupo, grupoNombre: c.grupoNombre };
}

export const garantias: Garantias = {
  rifadorVerificado: true,
  premioVerificado: true,
  autorizacion: 'Res. 0000 de 2026',
  poliza: 'Póliza N.º 000000',
  polizaVigente: true,
  derechos: 'Comprobante N.º 000000',
  derechosPagados: true,
};

export const rifadores: Rifador[] = [
  {
    id: 'motos-del-valle',
    nombre: 'Motos del Valle S.A.S.',
    alias: 'motosdelvalle',
    iniciales: 'MV',
    ciudad: 'Cali',
    verificado: true,
    enCloverDesde: '03/2025',
    descripcion:
      'Concesionario de motos en Cali. Rifamos motos nuevas, con factura a nombre nuestro, matrícula y SOAT incluidos.',
    rifasRealizadas: 12,
    premiosEntregados: 12,
    entregasATiempo: { cuantos: 12, total: 12 },
    reclamosResueltos: { cuantos: 3, total: 3 },
    seguidores: 3400,
  },
  {
    id: 'celulares-del-eje',
    nombre: 'Celulares del Eje S.A.S.',
    alias: 'celularesdeleje',
    iniciales: 'CE',
    ciudad: 'Pereira',
    verificado: true,
    enCloverDesde: '06/2025',
    descripcion: 'Tienda de tecnología en Pereira. Rifamos equipos nuevos, sellados y con garantía de fábrica.',
    rifasRealizadas: 7,
    premiosEntregados: 6,
    seguidores: 1250,
  },
  {
    id: 'electro-hogar-cali',
    nombre: 'Electro Hogar Cali S.A.S.',
    alias: 'electrohogarcali',
    iniciales: 'EH',
    ciudad: 'Cali',
    verificado: true,
    enCloverDesde: '01/2026',
    descripcion: 'Electrodomésticos nuevos para el hogar, con instalación incluida.',
    rifasRealizadas: 9,
    premiosEntregados: 8,
    seguidores: 2100,
  },
  {
    // Rifador de la rifa de 100.000 boletos (para probar rifas grandes). Descripción supuesta.
    id: 'autos-del-pacifico',
    nombre: 'Autos del Pacífico S.A.S.',
    alias: 'autosdelpacifico',
    iniciales: 'AP',
    ciudad: 'Cali',
    verificado: true,
    enCloverDesde: '08/2025',
    descripcion:
      'Concesionario de carros en Cali. Rifamos carros nuevos, con factura, matrícula y SOAT incluidos.',
    rifasRealizadas: 4,
    premiosEntregados: 4,
    seguidores: 1900,
  },
];

/** Cantidad de boletos con las cifras y la regla del sorteo que le corresponden. */
export const tamano = (cantidadBoletos: number) => ({
  cantidadBoletos,
  cifras: cifrasDe(cantidadBoletos),
  reglaSorteo: reglaSorteo(cantidadBoletos),
});

export const reglasBase = (loteria: string, cantidadBoletos: number) => [
  reglaSorteo(cantidadBoletos).usaSerie
    ? `El ganador sale de la serie y el premio mayor de la Lotería de ${loteria}.`
    : `El ganador sale de las últimas cifras del premio mayor de la Lotería de ${loteria}.`,
  reglaSorteo(cantidadBoletos).descripcion,
  'Cada boleto es nominativo: queda a nombre de quien lo compra.',
  'Si el número ganador no se vendió, se sortea de nuevo entre los vendidos con el siguiente sorteo de la misma lotería.',
  'El premio es nuevo, con factura. Nunca se entrega en dinero.',
];

export const resultados: ResultadoSorteo[] = [
  {
    rifaId: 'nevera-samsung-400',
    fechaSorteo: '2026-11-26T23:00:00-05:00',
    loteria: 'Bogotá',
    premioMayor: '4058',
    serie: '117',
    numeroGanador: '0058',
    vendidosAlCierre: 100,
    confirmadoEn: '2026-11-27T00:15:00-05:00',
    fuentes: [
      { rotulo: 'Fuente 1', valor: 'Publicación oficial de la Lotería de Bogotá · consultada el 26/11/2026 · 23:41' },
      { rotulo: 'Fuente 2', valor: 'Boletín oficial de resultados · consultado el 27/11/2026 · 00:09' },
      { rotulo: 'Confirmado por', valor: 'Equipo de sorteos de Clover · 27/11/2026 · 00:15' },
    ],
    acta: '/ejemplo/acta-sorteo.pdf',
  },
  {
    rifaId: 'televisor-55-4k',
    fechaSorteo: '2026-11-21T23:00:00-05:00',
    loteria: 'Boyacá',
    premioMayor: '9276',
    numeroGanador: '0076',
    vendidosAlCierre: 100,
    confirmadoEn: '2026-11-22T00:12:00-05:00',
    fuentes: [
      { rotulo: 'Fuente 1', valor: 'Publicación oficial de la Lotería de Boyacá · consultada el 21/11/2026 · 23:38' },
      { rotulo: 'Fuente 2', valor: 'Boletín oficial de resultados · consultado el 22/11/2026 · 00:05' },
      { rotulo: 'Confirmado por', valor: 'Equipo de sorteos de Clover · 22/11/2026 · 00:12' },
    ],
    acta: '/ejemplo/acta-sorteo.pdf',
  },
];

export const rifas: Rifa[] = [
  {
    id: 'moto-yamaha-mt03',
    nombre: 'Moto Yamaha MT-03 2027',
    premioCorto: 'la moto',
    categoria: 'Motos',
    ...enCategoria('motos'),
    descripcion:
      'Moto nueva de 321 cc, modelo 2027, color azul. Se entrega con matrícula y SOAT del primer año pagados, a nombre de quien gane.',
    valorPremio: 32000000,
    precioBoleto: 80000,
    ...tamano(1000),
    vendidos: 640,
    reservados: 18,
    loteria: 'Medellín',
    fechaSorteo: '2027-01-15T23:00:00-05:00',
    cierreVentas: '2027-01-14T23:00:00-05:00',
    estado: 'en_venta',
    rifadorId: 'motos-del-valle',
    garantias,
    nivel: 'verificada',
    reglas: reglasBase('Medellín', 1000),
    preguntas: 18,
  },
  {
    id: 'portatil-14',
    nombre: 'Portátil 14 pulgadas',
    premioCorto: 'el portátil',
    categoria: 'Tecnología',
    ...enCategoria('computadores-y-tecnologia'),
    descripcion: 'Portátil nuevo de 14 pulgadas, 16 GB de memoria y 512 GB de almacenamiento, sellado y con garantía.',
    valorPremio: 4200000,
    precioBoleto: 50000,
    ...tamano(100),
    vendidos: 41,
    reservados: 0,
    loteria: 'Manizales',
    fechaSorteo: '2027-01-13T23:00:00-05:00',
    cierreVentas: '2027-01-12T23:00:00-05:00',
    estado: 'en_venta',
    rifadorId: 'celulares-del-eje',
    garantias,
    nivel: 'verificada',
    reglas: reglasBase('Manizales', 100),
    preguntas: 4,
  },
  {
    id: 'lavadora-20kg',
    nombre: 'Lavadora 20 kg',
    premioCorto: 'la lavadora',
    categoria: 'Electrodomésticos',
    ...enCategoria('electrodomesticos'),
    descripcion: 'Lavadora nueva de carga superior, 20 kg, con instalación incluida en el área metropolitana.',
    valorPremio: 2400000,
    precioBoleto: 45000,
    ...tamano(100),
    vendidos: 23,
    reservados: 0,
    loteria: 'Bogotá',
    fechaSorteo: '2027-01-07T23:00:00-05:00',
    cierreVentas: '2027-01-06T23:00:00-05:00',
    estado: 'en_venta',
    rifadorId: 'electro-hogar-cali',
    garantias,
    nivel: 'verificada',
    reglas: reglasBase('Bogotá', 100),
    preguntas: 2,
  },
  {
    // 100.000 boletos (00000 a 99999): cuentan la última cifra de la serie y el premio mayor.
    // Premio de $ 95.000.000: 47,5 % de lo emitido (100.000 × $ 2.000 = $ 200.000.000), sobre el 30 % mínimo.
    id: 'carro-electrico-2027',
    nombre: 'Carro eléctrico compacto 2027',
    premioCorto: 'el carro',
    categoria: 'Carros',
    ...enCategoria('carros'),
    descripcion:
      'Carro eléctrico compacto nuevo, modelo 2027. Se entrega con matrícula y SOAT del primer año pagados, a nombre de quien gane.',
    valorPremio: 95000000,
    precioBoleto: 2000,
    ...tamano(100000),
    vendidos: 38420,
    reservados: 600,
    loteria: 'Boyacá',
    fechaSorteo: '2027-02-27T23:00:00-05:00',
    cierreVentas: '2027-02-26T23:00:00-05:00',
    estado: 'en_venta',
    rifadorId: 'autos-del-pacifico',
    garantias,
    nivel: 'cinco',
    reglas: reglasBase('Boyacá', 100000),
    preguntas: 0,
  },
  {
    id: 'iphone-17-pro',
    nombre: 'iPhone 17 Pro',
    premioCorto: 'el iPhone',
    categoria: 'Tecnología',
    ...enCategoria('celulares'),
    descripcion: 'Celular nuevo, sellado, 256 GB, con garantía de fábrica.',
    valorPremio: 7500000,
    precioBoleto: 150000,
    ...tamano(100),
    vendidos: 100,
    reservados: 0,
    loteria: 'Manizales',
    fechaSorteo: '2026-12-02T23:00:00-05:00',
    cierreVentas: '2026-12-01T23:00:00-05:00',
    estado: 'sorteo_pendiente',
    rifadorId: 'celulares-del-eje',
    garantias,
    nivel: 'verificada',
    reglas: reglasBase('Manizales', 100),
    preguntas: 9,
  },
  {
    id: 'nevera-samsung-400',
    nombre: 'Nevera Samsung 400 L',
    premioCorto: 'la nevera',
    categoria: 'Hogar',
    ...enCategoria('hogar-y-muebles'),
    descripcion: 'Nevera nueva de 400 litros, no frost, con instalación incluida.',
    valorPremio: 3200000,
    precioBoleto: 60000,
    ...tamano(100),
    vendidos: 100,
    reservados: 0,
    loteria: 'Bogotá',
    fechaSorteo: '2026-11-26T23:00:00-05:00',
    cierreVentas: '2026-11-25T23:00:00-05:00',
    estado: 'sorteada',
    rifadorId: 'electro-hogar-cali',
    garantias,
    nivel: 'verificada',
    reglas: reglasBase('Bogotá', 100),
    preguntas: 6,
    resultado: resultados[0],
  },
  {
    id: 'televisor-55-4k',
    nombre: 'Televisor 55 pulgadas 4K',
    premioCorto: 'el televisor',
    categoria: 'Hogar',
    ...enCategoria('hogar-y-muebles'),
    descripcion: 'Televisor nuevo de 55 pulgadas, resolución 4K.',
    valorPremio: 2600000,
    precioBoleto: 40000,
    ...tamano(100),
    vendidos: 100,
    reservados: 0,
    loteria: 'Boyacá',
    fechaSorteo: '2026-11-21T23:00:00-05:00',
    cierreVentas: '2026-11-20T23:00:00-05:00',
    estado: 'sorteada',
    rifadorId: 'electro-hogar-cali',
    garantias,
    nivel: 'verificada',
    reglas: reglasBase('Boyacá', 100),
    preguntas: 3,
    resultado: resultados[1],
  },
];

/** C19 · Entregas: cuándo y en qué ciudad se entregó cada premio. */
export const entregasPasadas: Record<string, { entregadoEn: string; ciudad: string }> = {
  'honda-cb190r': { entregadoEn: '2026-11-12T12:00:00-05:00', ciudad: 'Medellín' },
  'suzuki-gixxer-250': { entregadoEn: '2026-09-09T12:00:00-05:00', ciudad: 'Cali' },
  'bajaj-pulsar-ns200': { entregadoEn: '2026-07-08T12:00:00-05:00', ciudad: 'Palmira' },
};

export const rifasPasadas: Record<string, RifaPasada[]> = {
  'motos-del-valle': [
    { id: 'honda-cb190r', nombre: 'Moto Honda CB 190R 2026', fechaSorteo: '2026-10-30T23:00:00-05:00', loteria: 'Medellín', numeroGanador: '0318', premioEntregado: true },
    { id: 'suzuki-gixxer-250', nombre: 'Moto Suzuki Gixxer 250 2026', fechaSorteo: '2026-08-27T23:00:00-05:00', loteria: 'Bogotá', numeroGanador: '0905', premioEntregado: true },
    { id: 'bajaj-pulsar-ns200', nombre: 'Moto Bajaj Pulsar NS 200 2026', fechaSorteo: '2026-06-27T23:00:00-05:00', loteria: 'Boyacá', numeroGanador: '0612', premioEntregado: true },
  ],
  'celulares-del-eje': [],
  'electro-hogar-cali': [],
  'autos-del-pacifico': [],
};

export const videos: Video[] = [
  { id: 'v-mt03-cerca', rifaId: 'moto-yamaha-mt03', titulo: 'La MT-03 de cerca', vistas: 8214, duracion: 24 },
  { id: 'v-mt03-ficha', rifaId: 'moto-yamaha-mt03', titulo: 'Ficha técnica en 30 segundos', vistas: 5120, duracion: 30 },
  { id: 'v-mt03-ganador', rifaId: 'moto-yamaha-mt03', titulo: 'Cómo se elige al ganador', vistas: 3877, duracion: 41 },
  { id: 'v-mt03-entrega', rifaId: 'moto-yamaha-mt03', titulo: 'Así entregamos el último premio', vistas: 2940, duracion: 37 },
  { id: 'v-portatil', rifaId: 'portatil-14', titulo: 'El portátil, sellado y con garantía', vistas: 1310, duracion: 22 },
  { id: 'v-lavadora', rifaId: 'lavadora-20kg', titulo: 'Lavadora de 20 kg con instalación', vistas: 980, duracion: 19 },
  { id: 'v-carro', rifaId: 'carro-electrico-2027', titulo: 'El carro eléctrico, de cerca', vistas: 1540, duracion: 28 },
];

export const comprador: Comprador = {
  id: 'laura-r',
  nombre: 'Laura',
  apellido: 'Restrepo',
  alias: 'laura.r',
  ciudad: 'Medellín',
  correo: 'laura@ejemplo.com',
  celular: '300 000 0000',
  documentoTerminaEn: '4821',
  intereses: ['Motos', 'Tecnología', 'Hogar'],
  siguiendo: ['motos-del-valle', 'electro-hogar-cali', 'andres-m', 'caro-g'],
  mayorDeEdad: true,
};

export const boletos: Boleto[] = [
  { id: 'b-0427', rifaId: 'moto-yamaha-mt03', numero: '0427', titular: 'Laura R.', compradoEn: '2026-11-30T10:20:00-05:00', valor: 80000, codigo: 'CLV-0427-7KQ2', estado: 'en_venta' },
  { id: 'b-0037', rifaId: 'iphone-17-pro', numero: '0037', titular: 'Laura R.', compradoEn: '2026-11-18T19:05:00-05:00', valor: 150000, codigo: 'CLV-0037-P4D9', estado: 'sorteo_pendiente' },
  { id: 'b-0058', rifaId: 'nevera-samsung-400', numero: '0058', titular: 'Laura R.', compradoEn: '2026-11-08T12:40:00-05:00', valor: 60000, codigo: 'CLV-0058-3MZ8', estado: 'ganador' },
  { id: 'b-0012', rifaId: 'televisor-55-4k', numero: '0012', titular: 'Laura R.', compradoEn: '2026-11-02T09:15:00-05:00', valor: 40000, codigo: 'CLV-0012-H6T1', estado: 'no_ganador' },
];

/** Boletos anulados: solo existen para el verificador público (C15). */
export interface BoletoAnulado extends Omit<Boleto, 'estado'> {
  anuladoEn: string;
  motivo: string;
}

export const boletosAnulados: BoletoAnulado[] = [
  {
    id: 'b-0311-anulado',
    rifaId: 'moto-yamaha-mt03',
    numero: '0311',
    titular: 'Carlos M.',
    compradoEn: '2026-11-24T18:30:00-05:00',
    valor: 80000,
    codigo: 'CLV-0311-9TX4',
    anuladoEn: '2026-11-25T09:15:00-05:00',
    motivo: 'La pasarela de pagos revirtió el pago. El número volvió a quedar disponible.',
  },
];

/** Reclamo del premio de la nevera: identidad verificada, entrega acordada, falta la declaración. */
export const reclamos: Reclamo[] = [
  {
    boletoId: 'b-0058',
    rifaId: 'nevera-samsung-400',
    plazo: '2027-11-26T23:59:00-05:00', // un año desde el sorteo
    pasos: { identidad: 'hecho', entrega: 'hecho', declaracion: 'pendiente' },
    fechas: { identidad: '2026-12-01T10:00:00-05:00', entrega: '2026-12-01T16:00:00-05:00' }, // horas supuestas
    entrega: {
      fecha: '2026-12-05T09:00:00-05:00',
      franja: 'Entre 09:00 y 12:00',
      lugar: 'Tu dirección en Medellín: Calle 00 # 00-00, apto. 000',
      quienEntrega: 'Andrés G., de Electro Hogar Cali S.A.S.',
      envio: 'Por cuenta del rifador, sin costo para ti',
      acordada: true,
      confirmadaEn: '2026-12-01T16:00:00-05:00', // hora supuesta
      acta: 'N.º 000000',
      actaFirmada: false,
      declaracionSubida: false,
      recibido: false,
    },
  },
];

export function comprobantesDe(rifa: Rifa): Comprobante[] {
  const rifador = rifadores.find((r) => r.id === rifa.rifadorId);
  return [
    {
      id: `${rifa.id}-autorizacion`,
      tipo: 'autorizacion',
      titulo: `Autorizada · ${rifa.garantias.autorizacion}`,
      datos: [
        { rotulo: 'Resolución', valor: rifa.garantias.autorizacion },
        { rotulo: 'Expedida por', valor: 'Autoridad de juegos de suerte y azar' },
        { rotulo: 'Rifa', valor: rifa.nombre },
      ],
      documento: '/ejemplo/resolucion.pdf',
    },
    {
      id: `${rifa.id}-poliza`,
      tipo: 'poliza',
      titulo: 'Póliza vigente',
      datos: [
        { rotulo: 'Póliza', valor: rifa.garantias.poliza },
        { rotulo: 'Aseguradora', valor: 'Aseguradora aliada' },
        { rotulo: 'Cubre', valor: 'El valor total del premio' },
      ],
      documento: '/ejemplo/poliza.pdf',
    },
    {
      id: `${rifa.id}-derechos`,
      tipo: 'derechos',
      titulo: 'Derechos pagados',
      datos: [
        { rotulo: 'Comprobante', valor: rifa.garantias.derechos },
        { rotulo: 'Concepto', valor: 'Derechos de explotación (14 % de los boletos emitidos)' },
      ],
      documento: '/ejemplo/derechos.pdf',
    },
    {
      id: `${rifa.id}-premio`,
      tipo: 'premio',
      titulo: 'Premio verificado',
      datos: [
        { rotulo: 'Premio', valor: rifa.nombre },
        { rotulo: 'Factura', valor: `A nombre de ${rifador?.nombre ?? 'el rifador'}` },
        { rotulo: 'Estado', valor: 'Nuevo' },
      ],
      documento: '/ejemplo/factura.pdf',
    },
    {
      id: `${rifa.id}-rifador`,
      tipo: 'rifador',
      titulo: 'Rifador verificado',
      datos: [
        { rotulo: 'Rifador', valor: rifador?.nombre ?? '' },
        { rotulo: 'Revisamos', valor: 'Identidad del representante legal, registro mercantil y cuenta bancaria' },
      ],
    },
  ];
}
