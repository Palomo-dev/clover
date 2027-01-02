/**
 * Pruebas del repositorio de API con un `fetch` falso. Las respuestas respetan el contrato de la segunda
 * ronda (`contrato.ts`, generado de docs/api/openapi.json) y copian datos reales del entorno de ensayo
 * (01/12/2026). Los eventos en vivo se simulan con un `EventSource` falso.
 */
import { describe, expect, it } from 'vitest';
import { catalogoCategorias as catalogoEjemplo } from '../ejemplo/catalogo';
import { videoDeFicha } from '../logica/video-ficha';
import { ErrorDatos } from '../repositorio';
import type { ConteosRifa } from '../tipos';
import type * as C from './contrato';
import { RECLAMO } from './reclamos-api.test-datos';
import { OPERACIONES, RUTAS_PENDIENTES } from './contrato';
import { crearRepositorioApi, errorHttp, type FuenteEventos, type OpcionesApi } from './index';
import { COBRO_VACIO } from '../logica/cobro';
import { avisoCambioFecha } from '../logica/control';
import { catalogoCategoriasDe, consultaCatalogo, loteriaDe, pesosDeTexto, titularCorto } from './mapeo';

// ---- Respuestas del contrato ----------------------------------------------------------------

const MOTO = 'RF-00142';
const IPHONE = 'RF-00151';
const RIFADOR_MOTO = 'US-200005';
const RIFADOR_IPHONE = 'US-200006';
const RESERVA = '5b0f0c55-0000-4000-8000-000000000001';
const BOLETO = '85862fc7-cf43-4466-985b-0e03a8acf0d7';
const BOLETO_IPHONE = '9dbcbf54-8e37-496a-8b5e-8a5c0bbd62be';
const TOKEN = 'token-de-prueba';

const sello: C.SelloSalida = {
  nivel: 'cinco_garantias',
  nivel_nombre: '5 garantías',
  aviso: null,
  completo: true,
  resumen: '5 garantías · Res. 0000 de 2026',
  filas: [
    { clave: 'rifador_verificado', titulo: 'Rifador verificado', cumple: true, dato: 'NIT 900000000-0', estado: 'cumplida', explicacion: '', evidencia: null },
    { clave: 'premio_verificado', titulo: 'Premio verificado', cumple: true, dato: null, estado: 'cumplida', explicacion: '', evidencia: null },
    { clave: 'autorizada', titulo: 'Autorizada · Res. 0000 de 2026', cumple: true, dato: 'Res. 0000 de 2026', estado: 'cumplida', explicacion: '', evidencia: null },
    { clave: 'poliza_vigente', titulo: 'Póliza vigente', cumple: true, dato: 'Póliza N.º 000000', estado: 'cumplida', explicacion: '', evidencia: null },
    { clave: 'derechos_pagados', titulo: 'Derechos pagados', cumple: true, dato: 'Comprobante N.º 000000', estado: 'cumplida', explicacion: '', evidencia: null },
  ],
};

const LUGAR_PAIS: C.LugarSalida = { tipo: 'pais', pais: 'CO', codigos: [], lugares: [], texto: 'Todo el país' };

const SIN_LUGAR: C.LugarPersonaSalida = { municipio: null, municipio_nombre: null, departamento: null, departamento_nombre: null, origen: 'desconocido' };

const loteria = { codigo: 'medellin', nombre: 'Lotería de Medellín', juega: 'Juega los viernes · 23:00' };

/** `GET /categorias/catalogo` real (con `fuente` y `referencia` abreviadas). */
const catalogoApi: C.CatalogoCategorias = {
  categorias: catalogoEjemplo.categorias.map((c, i) => ({
    codigo: c.codigo,
    nombre: c.nombre,
    grupo: c.grupo,
    grupo_nombre: c.grupoNombre,
    orden: i + 1,
    estado: c.estado,
    disponible_para_crear: c.disponibleParaCrear,
    fuente: 'supuesto',
    referencia: 'Unión de R7 (rifadores) y C1 (compradores), 01/12/2026.',
  })),
  grupos: catalogoEjemplo.grupos.map((g) => ({ ...g, categorias: [...g.categorias] })),
};

const ficha: C.FichaSalida = {
  codigo: MOTO,
  estado: 'en_venta',
  estado_visible: 'En venta',
  nombre: 'Moto Yamaha MT-03 2027',
  categoria: 'Motos',
  descripcion: 'Moto Yamaha MT-03 modelo 2027, 0 kilómetros, color azul.',
  valor_premio: 32000000,
  fotos: ['rf-00142-foto-1.jpg'],
  video: 'rf-00142-video.mp4',
  precio: 80000,
  conteos: { emitidos: 1000, vendidos: 645, disponibles: 355, reservados: 0, porcentaje_vendido: 64 },
  vendidos_texto: '645 de 1.000 vendidos · 64 %',
  en_vivo: 'En vivo · 0 en reserva ahora',
  sorteo: {
    fecha_sorteo: '2027-01-15T23:00:00-05:00',
    fecha_texto: '15/01/2027 · 23:00',
    faltan: 'Faltan 45 días',
    loteria,
    cierre_ventas_en: '2027-01-15T20:00:00-05:00',
    cierre_texto: 'Las ventas cierran el 15/01/2027 a las 20:00.',
    cifras: 3,
    como_se_elige: 'El ganador sale de las 3 últimas cifras del número del premio mayor de la Lotería de Medellín.',
    ejemplo: 'Si el premio mayor es 5427, gana el boleto N.º 0427.',
  },
  sello,
  rifador: {
    nombre: 'Motos del Valle S.A.S.',
    verificado: true,
    ciudad: 'Cali',
    en_clover_desde: '03/2025',
    rifas_realizadas: 12,
    premios_entregados: 12,
    seguidores: 318,
    id: RIFADOR_MOTO,
  },
  reglas: [
    { titulo: 'Cómo se elige al ganador', texto: 'El ganador sale de las 3 últimas cifras del premio mayor.' },
    { titulo: 'Si el número ganador no se vendió', texto: 'Si el número ganador no se vendió, se sortea de nuevo.' },
  ],
  juego_responsable: 'Juega con responsabilidad · +18 · Aplican condiciones',
  rifador_id: RIFADOR_MOTO,
  ancho_numero: 4,
  usa_serie: false,
  cifras_ganadoras: 3,
  preguntas: 0,
  categoria_codigo: 'motos',
  grupo: 'motos',
  nivel_garantias: 'cinco_garantias',
  numero_autorizacion: 'Res. 0000 de 2026',
  lugar: LUGAR_PAIS,
  tu_lugar: SIN_LUGAR,
};

const fichaIphone: C.FichaSalida = {
  ...ficha,
  codigo: IPHONE,
  nombre: 'iPhone 17 Pro',
  categoria: 'Celulares',
  valor_premio: 7500000,
  precio: 150000,
  conteos: { emitidos: 100, vendidos: 88, disponibles: 12, reservados: 0, porcentaje_vendido: 88 },
  sorteo: { ...ficha.sorteo, fecha_sorteo: '2026-12-02T23:00:00-05:00', cierre_ventas_en: '2026-12-02T20:00:00-05:00', cifras: 2 },
  rifador: { ...ficha.rifador, nombre: 'Celulares del Eje S.A.S.', ciudad: 'Pereira', id: RIFADOR_IPHONE },
  rifador_id: RIFADOR_IPHONE,
  cifras_ganadoras: 2,
  categoria_codigo: 'celulares',
  grupo: 'tecnologia',
};

/** Tarjetas reales de `GET /rifas` (segunda ronda). */
const tarjetaMoto: C.TarjetaRifa = {
  codigo: MOTO,
  nombre: 'Moto Yamaha MT-03 2027',
  categoria: 'Motos',
  portada: 'rf-00142-foto-1.jpg',
  rifador: { nombre: 'Motos del Valle S.A.S.', verificado: true, id: RIFADOR_MOTO },
  precio: 80000,
  fecha_sorteo: '2027-01-15T23:00:00-05:00',
  cantidad: 1000,
  vendidos: 645,
  disponibles: 355,
  porcentaje_vendido: 64,
  progreso: '64 % vendido · 355 disponibles',
  sello: '5 garantías · Res. 0000 de 2026',
  loteria,
  valor_premio: 32000000,
  cierre_ventas_en: '2027-01-15T20:00:00-05:00',
  reservados: 0,
  estado: 'en_venta',
  rifador_id: RIFADOR_MOTO,
  categoria_codigo: 'motos',
  grupo: 'motos',
  grupo_nombre: 'Motos',
  nivel_garantias: 'cinco_garantias',
  numero_autorizacion: 'Res. 0000 de 2026',
  lugar: LUGAR_PAIS,
};

const tarjetaIphone: C.TarjetaRifa = {
  codigo: IPHONE,
  nombre: 'iPhone 17 Pro',
  categoria: 'Celulares',
  portada: 'rf-00151-foto-1.jpg',
  rifador: { nombre: 'Celulares del Eje S.A.S.', verificado: true, id: RIFADOR_IPHONE },
  precio: 150000,
  fecha_sorteo: '2026-12-02T23:00:00-05:00',
  cantidad: 100,
  vendidos: 88,
  disponibles: 12,
  porcentaje_vendido: 88,
  progreso: '88 % vendido · 12 disponibles',
  sello: '5 garantías · Res. 0000 de 2026',
  loteria: { codigo: 'manizales', nombre: 'Lotería de Manizales', juega: 'Juega los miércoles · 23:00' },
  valor_premio: 7500000,
  cierre_ventas_en: '2026-12-02T20:00:00-05:00',
  reservados: 0,
  estado: 'en_venta',
  rifador_id: RIFADOR_IPHONE,
  categoria_codigo: 'celulares',
  grupo: 'tecnologia',
  grupo_nombre: 'Tecnología',
  nivel_garantias: 'cinco_garantias',
  numero_autorizacion: 'Res. 0000 de 2026',
  lugar: LUGAR_PAIS,
};

const paginaDe = (items: C.TarjetaRifa[]): C.CatalogoSalida => ({
  items,
  total: items.length,
  pagina: 1,
  por_pagina: 100,
  paginas: 1,
  texto: `${items.length} rifas en venta`,
  tu_lugar: SIN_LUGAR,
  fuera_de_tu_lugar: 0,
});

const resumenRifa: C.ResumenRifa = {
  codigo: MOTO,
  nombre: 'Moto Yamaha MT-03 2027',
  rifador: 'Motos del Valle S.A.S.',
  rifador_verificado: true,
  estado: 'en_venta',
  precio_boleto: 80000,
  precio_texto: '$ 80.000',
  cantidad_boletos: 1000,
  valor_premio: 32000000,
  loteria: 'Lotería de Medellín',
  loteria_corta: 'Medellín',
  fecha_sorteo: '2027-01-15T23:00:00-05:00',
  sorteo_texto: '15/01/2027 · 23:00',
  cierre_ventas_en: '2027-01-15T20:00:00-05:00',
  cierre_texto: '15/01/2027 · 20:00',
  numero_autorizacion: 'Res. 0000 de 2026',
  linea: '$ 80.000 · 1.000 boletos · Sorteo 15/01/2027 · Lotería de Medellín',
  rifador_id: RIFADOR_MOTO,
};

/** Estado de cada número de la moto: 0–639 vendidos (el 0427 es de Laura), 640–657 reservados, el resto libre. */
const MIOS = [427];
function estadoDe(n: number): C.NumeroConEstado {
  const estado = n < 640 ? 'vendido' : n < 658 ? 'reservado' : 'disponible';
  const tuyo = MIOS.includes(n);
  return { numero: n, texto: String(n).padStart(4, '0'), estado, estado_texto: tuyo ? 'Tuyo' : estado, tuyo };
}

/** `GET /rifas/{codigo}/numeros` con bloques de cualquier nivel (como el servidor). */
function numerosRifa(desde = 0, hasta = 999, tamano?: number): C.NumerosRifa {
  const largo = hasta - desde + 1;
  const t = tamano ?? Math.max(desde === 0 && hasta === 999 ? 100 : 1, Math.ceil(largo / 100));
  const bloques: C.Bloque[] = [];
  for (let inicio = desde; inicio <= hasta; inicio += t) {
    const fin = Math.min(hasta, inicio + t - 1);
    const celdas = Array.from({ length: fin - inicio + 1 }, (_, i) => estadoDe(inicio + i));
    const cuenta = (e: string) => celdas.filter((x) => x.estado === e).length;
    const disponibles = cuenta('disponible');
    bloques.push({
      desde: inicio,
      hasta: fin,
      rango: `${inicio}–${fin}`,
      disponibles,
      reservados: cuenta('reservado'),
      vendidos: cuenta('vendido'),
      texto: `${disponibles} disponibles`,
    });
  }
  return {
    rifa: resumenRifa,
    ventas_abiertas: true,
    rango: '0000 a 0999',
    conteos: { emitidos: 1000, disponibles: 342, reservados: 18, vendidos: 640, porcentaje_vendido: 64 },
    disponibles_texto: '342 disponibles',
    tamano_bloque: t,
    bloques,
    mios: MIOS,
    max_numeros_por_compra: 10,
    max_rango: 1000,
    reserva_minutos: 10,
    desde,
    hasta,
  };
}

function conteosApi(version: number, reservados = 0): C.ConteosEnVivo {
  return {
    rifa_codigo: MOTO,
    estado: 'en_venta',
    ventas_abiertas: true,
    emitidos: 1000,
    disponibles: 355 - reservados,
    reservados,
    vendidos: 645,
    porcentaje_vendido: 64,
    en_vivo: `En vivo · ${reservados} en reserva ahora`,
    disponibles_texto: `${355 - reservados} disponibles`,
    version,
    actualizado_en: '2026-12-01T12:19:25.860926-05:00',
  };
}

const usuario = {
  id: 'adee44b7-1753-40c7-bcd3-aa6e7534f1fe',
  codigo: 'US-200008',
  correo: 'laura@ejemplo.com',
  celular: '+573001234567',
  alias: 'laura.r',
  nombres: 'Laura',
  apellidos: 'Restrepo',
  nombre_publico: 'Laura R.',
  tipo_documento: 'cc',
  documento: 'terminada en 4821',
  roles: ['comprador'],
  datos_completos: true,
} as C.UsuarioPublico;

/** `GET /usuarios/yo/cuenta` real de Laura (con ciudad e intereses de prueba). */
const cuentaLaura: C.CuentaSalida = {
  id: usuario.id,
  codigo: 'US-200008',
  correo: 'laura@ejemplo.com',
  celular: '+573001234567',
  alias: 'laura.r',
  nombres: 'Laura',
  apellidos: 'Restrepo',
  nombre_publico: 'Laura R.',
  tipo_documento: 'cc',
  documento: 'terminada en 4821',
  roles: ['comprador'],
  datos_completos: true,
  ciudad: 'Medellín',
  intereses: ['motos', 'tecnologia', 'celulares'],
  preferencias: { sorteos: true, resultados: true, novedades_rifas: false, mensajes: true, fijas: ['resultados'] },
  mayor_de_edad_declarado_en: '2026-09-14T10:00:00-05:00',
  mayor_de_edad: true,
  puede_cambiar_nombre: false,
  documento_texto: 'Tu documento no se puede cambiar porque tus boletos están a tu nombre.',
  idioma: 'es',
  pais: 'CO',
  creado_en: '2026-09-14T10:00:00-05:00',
};

const talon: C.Talon = {
  id: BOLETO,
  rifa_codigo: MOTO,
  rifa: 'Moto Yamaha MT-03 2027',
  etiqueta: 'BOLETO DE ENSAYO',
  datos: [
    { rotulo: 'SORTEO', valor: '15/01/2027 · 23:00' },
    { rotulo: 'VALOR', valor: '$ 80.000' },
    { rotulo: 'TITULAR', valor: 'Laura R.' },
  ],
  linea_responsable: 'Juega con responsabilidad · +18 · Aplican condiciones',
  numero: 427,
  numero_texto: '0427',
  codigo_verificacion: 'ENSAYO-CLV-0427-7KQ2',
  qr_contenido: 'https://ensayo.clover.example/verificar/ENSAYO-CLV-0427-7KQ2',
  estado: 'vigente',
  codigo_corto: 'CLV-0427-7KQ2',
  comprado_en: '2026-11-30T09:12:00-05:00',
  valor: 80000,
  titular: 'Laura R.',
};

const detalleBoleto: C.DetalleBoleto = {
  talon,
  estado: {
    clave: 'en_venta',
    texto: 'En venta',
    cuenta_regresiva: 'Faltan 45 días',
    segundos_para_sorteo: 3971419,
    sorteo_texto: 'Sorteo 15/01/2027 · 23:00 · Lotería de Medellín',
    resultado_texto: null,
  },
  tus_numeros: [{ numero: 427, texto: '0427', estado: 'vendido', estado_texto: 'Tuyo', tuyo: true }],
  datos_compra: [{ rotulo: 'Comprado el', valor: '30/11/2026' }],
  titular_texto: 'Laura Restrepo · C.C. terminada en 4821',
  como_se_elige: ['El ganador sale de las últimas cifras del premio mayor de la Lotería de Medellín.'],
  cifras: 3,
  linea_tiempo: [
    {
      clave: 'compra',
      titulo: 'Compra',
      texto: 'Compraste el 0427 el 30/11/2026.',
      estado: 'hecho',
      progreso: null,
      fecha: '2026-11-30T09:12:00-05:00',
    },
  ],
  datos_rifa: [{ rotulo: 'Rifador', valor: 'Motos del Valle S.A.S.' }],
  rifador_verificado: true,
  sello: sello as unknown as Record<string, unknown>,
  acciones: ['Verificar'],
  ayuda_verificar: 'Cualquiera puede comprobar este boleto con el QR o el código, sin cuenta.',
  comprado_en: '2026-11-30T09:12:00-05:00',
  valor: 80000,
  rifador_id: RIFADOR_MOTO,
};

const boletoCompacto = (id: string, numero: number, codigo: string, comprado: string, precio: number): C.BoletoCompacto => ({
  id,
  numero,
  numero_texto: String(numero).padStart(4, '0'),
  ganador: false,
  codigo_verificacion: `ENSAYO-${codigo}`,
  codigo_corto: codigo,
  comprado_en: comprado,
  precio_pagado: precio,
  titular: 'Laura Restrepo',
  estado: 'vigente',
});

/** `GET /boletos` real de Laura: dos rifas, un boleto en cada una. */
const misBoletos: C.MisBoletos = {
  items: [
    {
      seccion: 'proximos',
      rifa: { ...resumenRifa, codigo: IPHONE, nombre: 'iPhone 17 Pro', rifador_id: RIFADOR_IPHONE },
      estado: 'en_venta',
      estado_texto: 'En venta',
      sorteo_texto: 'Sorteo 02/12/2026 · 23:00 · Lotería de Manizales',
      segundos_para_sorteo: 124728,
      cuenta_regresiva: 'Falta 1 día',
      progreso: { vendidos: 88, emitidos: 100, porcentaje: 88, texto: '88 de 100 vendidos' },
      resultado_texto: null,
      boletos: [boletoCompacto(BOLETO_IPHONE, 37, 'CLV-0037-AKSN', '2026-11-18T19:40:00-05:00', 150000)],
      accion: null,
    },
    {
      seccion: 'proximos',
      rifa: resumenRifa,
      estado: 'en_venta',
      estado_texto: 'En venta',
      sorteo_texto: 'Sorteo 15/01/2027 · 23:00 · Lotería de Medellín',
      segundos_para_sorteo: 3971442,
      cuenta_regresiva: 'Faltan 45 días',
      progreso: { vendidos: 645, emitidos: 1000, porcentaje: 64, texto: '645 de 1.000 vendidos' },
      resultado_texto: null,
      boletos: [boletoCompacto(BOLETO, 427, 'CLV-0427-7KQ2', '2026-11-30T09:12:00-05:00', 80000)],
      accion: null,
    },
  ],
  total: 2,
  pagina: 1,
  por_pagina: 100,
  paginas: 1,
  resumen: '2 rifas · 2 boletos',
  filtro: 'todos',
  vacio: false,
  mensaje_filtro: null,
};

function detalleReserva(numeros: number[], estado = 'activa'): C.DetalleReserva {
  const resumen: C.ResumenCompra = {
    rifa: 'Moto Yamaha MT-03 2027',
    rifador: 'Motos del Valle S.A.S.',
    sorteo_texto: '15/01/2027 · 23:00',
    loteria: 'Lotería de Medellín',
    numeros: numeros.map((n) => String(n).padStart(4, '0')),
    precio_unitario: 80000,
    precio_texto: '$ 80.000',
    cantidad: numeros.length,
    total: 80000 * numeros.length,
    total_texto: '$ 80.000',
    titular_texto: null,
    boton: 'Pagar',
  };
  return {
    id: RESERVA,
    estado,
    vigente: estado === 'activa',
    rifa: resumenRifa,
    numeros: numeros.map((n) => ({ numero: n, texto: String(n).padStart(4, '0'), estado: 'reservado', estado_texto: 'Tuyo', tuyo: true })),
    precio_unitario: 80000,
    cantidad: numeros.length,
    total: 80000 * numeros.length,
    total_texto: '$ 80.000',
    expira_en: '2026-12-01T00:10:00-05:00',
    segundos_restantes: 600,
    temporizador_texto: '10:00',
    con_dueno: true,
    compra: resumen,
    medios_pago: [{ clave: 'pse', nombre: 'PSE', descripcion: 'Débito desde tu cuenta bancaria' }],
    pago: null,
    creada_en: '2026-12-01T00:00:00-05:00',
  };
}

const verificacion: C.Verificacion = {
  resultado: 'valido',
  titulo: 'Boleto válido',
  codigo: 'ENSAYO-CLV-0427-7KQ2',
  consultado_en: '2026-12-01T12:19:46-05:00',
  consultado_texto: 'Consultado el 01/12/2026 · 12:19',
  rifa: 'Moto Yamaha MT-03 2027',
  numero: 427,
  numero_texto: '0427',
  titular: 'Laura R.',
  estado_boleto: 'vigente',
  estado_boleto_texto: 'Participa en el sorteo',
  estado_rifa: 'en_venta',
  estado_rifa_texto: 'En venta',
  sorteo_texto: '15/01/2027 · 23:00 · Lotería de Medellín',
  rifador: 'Motos del Valle S.A.S.',
  rifador_verificado: true,
  autorizacion: 'Res. 0000 de 2026',
  sello: sello as unknown as Record<string, unknown>,
  historial: [
    { clave: 'autorizada', titulo: 'Rifa autorizada', texto: '20/11/2026 · Res. 0000 de 2026', estado: 'hecho', progreso: null, fecha: '2026-11-20T10:00:00-05:00' },
    { clave: 'en_venta', titulo: 'En venta', texto: 'Desde el 21/11/2026 · 645 de 1.000 vendidos', estado: 'actual', progreso: null, fecha: '2026-11-21T10:00:00-05:00' },
    { clave: 'cierre_ventas', titulo: 'Cierre de ventas', texto: '15/01/2027 · 20:00', estado: 'pendiente', progreso: null, fecha: '2027-01-15T20:00:00-05:00' },
    { clave: 'resultado', titulo: 'Resultado', texto: 'Se publica aquí después del sorteo', estado: 'pendiente', progreso: null, fecha: null },
  ],
  codigo_corto: 'CLV-0427-7KQ2',
  rifa_codigo: MOTO,
  cantidad_boletos: 1000,
  vendidos: 645,
  cierre_ventas_en: '2027-01-15T20:00:00-05:00',
  fecha_sorteo: '2027-01-15T23:00:00-05:00',
  loteria: 'Lotería de Medellín',
  regla: 'las 3 últimas cifras del número del premio mayor',
  cifras: 3,
  ancho_numero: 4,
  usa_serie: false,
  resultado_sorteo: null,
  comprado_en: '2026-11-30T09:12:00-05:00',
  rifador_id: RIFADOR_MOTO,
};

const error = (codigo: string, mensaje: string, detalles: Record<string, unknown> = {}) => ({
  error: { codigo, mensaje, detalles },
});

// ---- Servidor falso -------------------------------------------------------------------------

interface Llamada {
  metodo: string;
  ruta: string;
  consulta: URLSearchParams;
  encabezados: Record<string, string>;
  cuerpo: unknown;
}

type Respuesta = { estado?: number; cuerpo?: unknown; encabezados?: Record<string, string> };
type Manejador = (l: Llamada) => Respuesta;

/** `fetch` falso: cada clave es «MÉTODO /ruta» (con `*` para un segmento). */
function servidor(rutas: Record<string, Manejador>) {
  const llamadas: Llamada[] = [];
  const falso: typeof fetch = async (entrada, init) => {
    const url = new URL(String(entrada));
    const encabezados = Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>));
    const l: Llamada = {
      metodo: init?.method ?? 'GET',
      ruta: url.pathname,
      consulta: url.searchParams,
      encabezados,
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    llamadas.push(l);
    const entrada_ = Object.entries(rutas).find(([clave]) => {
      const [m, patron = ''] = clave.split(' ');
      const re = new RegExp(`^${patron.replace(/[.]/g, '\\.').replace(/\*/g, '[^/]+')}$`);
      return m === l.metodo && re.test(l.ruta);
    });
    const r = entrada_ ? entrada_[1](l) : { estado: 404, cuerpo: error('NO_ENCONTRADO', 'No encontramos lo que buscas.') };
    const estado = r.estado ?? 200;
    return new Response(r.cuerpo === undefined || estado === 304 ? null : JSON.stringify(r.cuerpo), {
      status: estado,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...r.encabezados },
    });
  };
  return { fetch: falso, llamadas };
}

function repoCon(rutas: Record<string, Manejador>, extra: Partial<OpcionesApi> = {}) {
  const s = servidor(rutas);
  const repo = crearRepositorioApi({ baseUrl: 'http://api.prueba/', fetch: s.fetch, intervaloPagoMs: 0, EventSource: null, ...extra });
  return { repo, llamadas: s.llamadas };
}

const autenticado = (l: Llamada) => l.encabezados.Authorization === `Bearer ${TOKEN}`;
const sinSesion = { estado: 401, cuerpo: error('NO_AUTENTICADO', 'Ingresa de nuevo para seguir.') };
const conSesion =
  (cuerpo: unknown): Manejador =>
  (l) =>
    autenticado(l) ? { cuerpo } : sinSesion;

/** Rutas comunes de una rifa en venta. */
const rutasRifa: Record<string, Manejador> = {
  'GET /categorias/catalogo': () => ({ cuerpo: catalogoApi }),
  [`GET /rifas/${MOTO}`]: () => ({ cuerpo: ficha }),
  [`GET /rifas/${IPHONE}`]: () => ({ cuerpo: fichaIphone }),
  [`GET /rifas/${MOTO}/numeros`]: (l) => {
    const desde = l.consulta.get('desde');
    const hasta = l.consulta.get('hasta');
    const tamano = l.consulta.get('tamano_bloque');
    if ((desde === null) !== (hasta === null)) {
      return { estado: 422, cuerpo: error('RANGO_INCOMPLETO', 'Indica desde y hasta para bajar de nivel.') };
    }
    if (hasta !== null && Number(hasta) > 999) {
      return { estado: 422, cuerpo: error('NUMERO_FUERA_DE_RANGO', 'Esta rifa va de 0000 a 0999.') };
    }
    const n = numerosRifa(
      desde === null ? 0 : Number(desde),
      hasta === null ? 999 : Number(hasta),
      tamano === null ? undefined : Number(tamano),
    );
    if (n.bloques.length > 1000) {
      return { estado: 422, cuerpo: error('BLOQUES_DEMASIADOS', 'Pide como máximo 1.000 bloques.', { maximo: 1000 }) };
    }
    return { cuerpo: n };
  },
  [`GET /rifas/${MOTO}/numeros/rango`]: (l) => {
    const desde = Number(l.consulta.get('desde'));
    const hasta = Number(l.consulta.get('hasta'));
    if (hasta - desde + 1 > 1000 || hasta > 999) {
      return { estado: 422, cuerpo: error('NUMERO_FUERA_DE_RANGO', 'Esta rifa va de 0000 a 0999.') };
    }
    const numeros = Array.from({ length: hasta - desde + 1 }, (_, i) => estadoDe(desde + i));
    return { cuerpo: { desde, hasta, rango: `${desde}–${hasta}`, numeros } satisfies C.NumerosEnRango };
  },
  [`GET /rifas/${MOTO}/numeros/azar`]: (l) => {
    const cantidad = Number(l.consulta.get('cantidad'));
    const fuera = new Set((l.consulta.get('excluir') ?? '').split(',').filter(Boolean).map(Number));
    const numeros: number[] = [];
    for (let n = 658; n < 1000 && numeros.length < cantidad; n++) if (!fuera.has(n)) numeros.push(n);
    return {
      cuerpo: {
        rifa_codigo: MOTO,
        cantidad,
        numeros,
        numeros_texto: numeros.map((n) => String(n).padStart(4, '0')),
        reservados: false,
        mensaje: null,
      } satisfies C.NumerosAlAzar,
    };
  },
  [`GET /rifas/${MOTO}/numeros/*`]: (l) => {
    const n = Number(l.ruta.split('/').at(-1));
    if (n > 999) return { estado: 422, cuerpo: error('NUMERO_FUERA_DE_RANGO', 'Esta rifa va de 0000 a 0999.') };
    return {
      cuerpo: {
        ...estadoDe(n),
        mensaje: '',
        cercanos_disponibles: [658, 659, 660],
        cercanos_texto: ['0658', '0659', '0660'],
        bloque_desde: Math.floor(n / 100) * 100,
      } satisfies C.BusquedaNumero,
    };
  },
  [`GET /rifas/${MOTO}/garantias`]: () => ({
    cuerpo: {
      codigo: MOTO,
      nivel_garantias: 'cinco_garantias',
      nivel_nombre: '5 garantías',
      titulo: 'Garantías de esta rifa',
      subtitulo: 'Moto Yamaha MT-03 2027 · Motos del Valle S.A.S.',
      texto: 'Cada sello tiene su comprobante.',
      filas: [
        {
          clave: 'poliza_vigente',
          titulo: 'Póliza vigente',
          cumple: true,
          estado: 'cumplida',
          descripcion: 'Respalda la entrega del premio por su valor total.',
          dato: 'Póliza N.º 000000 · Aseguradora aliada · $ 32.000.000',
          comprobante: [
            { etiqueta: 'Número', valor: 'Póliza N.º 000000' },
            { etiqueta: 'Vigencia', valor: 'Hasta el 17/05/2027' },
          ],
        },
      ],
    } satisfies C.GarantiasSalida,
  }),
  'GET /entorno': () => ({
    cuerpo: {
      entorno: 'ensayo',
      es_ensayo: true,
      banda: { visible: true, texto: 'Entorno de ensayo · Ninguna compra es real' },
      modo_operador: 'simulado',
      hora_servidor: '2026-12-01T12:17:44-05:00',
      reloj_desplazado: false,
      version: '0.1.0',
      nivel_garantias_defecto: 'cinco_garantias',
      hay_operador: true,
    } satisfies C.InfoEntorno,
  }),
};

const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
async function hasta(condicion: () => boolean, ms = 1000): Promise<void> {
  const limite = Date.now() + ms;
  while (!condicion()) {
    if (Date.now() > limite) throw new Error('No se cumplió a tiempo');
    await esperar(2);
  }
}

// ---- Pruebas --------------------------------------------------------------------------------

describe('contrato generado', () => {
  it('trae todas las rutas en «listo», con las nuevas de la segunda ronda', () => {
    // El contrato sigue creciendo: aquí solo importa que no pierda rutas y que ninguna quede pendiente.
    expect(Object.keys(OPERACIONES).length).toBeGreaterThan(500);
    expect(RUTAS_PENDIENTES).toHaveLength(0);
    for (const ruta of [
      'GET /categorias/catalogo',
      'GET /rifas/{codigo}/conteos',
      'GET /rifas/{codigo}/numeros/eventos',
      'GET /rifas/{codigo}/numeros/azar',
      'GET /usuarios/yo/cuenta',
      'PATCH /usuarios/yo',
      'DELETE /usuarios/yo',
      'POST /usuarios/yo/contacto',
      'PUT /usuarios/yo/notificaciones',
    ] as const) {
      expect(OPERACIONES[ruta].estado).toBe('listo');
    }
  });
});

describe('mapeo', () => {
  it('convierte loterías y el titular corto', () => {
    expect(pesosDeTexto('$ 32.000.000')).toBe(32000000);
    expect(loteriaDe(loteria)).toBe('Medellín');
    expect(loteriaDe('Lotería de Bogotá')).toBe('Bogotá');
    expect(loteriaDe('boyaca')).toBe('Boyacá');
    expect(loteriaDe({ codigo: 'tolima', nombre: 'Lotería del Tolima' })).toBe('Tolima');
    expect(loteriaDe('huila')).toBe('Huila');
    expect(loteriaDe('Número aleatorio')).toBe('');
    expect(titularCorto('Laura Restrepo')).toBe('Laura R.');
    expect(titularCorto('Laura R.')).toBe('Laura R.');
    // Con dos nombres o dos apellidos manda el nombre público de la API; sin él, nunca se adivina el apellido.
    const publica = { nombres: 'Laura Isabel', apellidos: 'Restrepo', nombre_publico: 'Laura R.' };
    expect(titularCorto('Laura Isabel Restrepo', publica)).toBe('Laura R.');
    expect(titularCorto('Laura Isabel Restrepo')).toBe('Laura');
    expect(titularCorto('Laura Restrepo Gómez', { nombres: 'Laura', apellidos: 'Restrepo Gómez', nombre_publico: 'Laura R.' })).toBe('Laura R.');
    expect(titularCorto('Ana Gil', publica)).toBe('Ana G.');
  });

  it('mis boletos con dos nombres salen con la inicial del apellido', async () => {
    const lista = structuredClone(misBoletos);
    for (const g of lista.items) for (const b of g.boletos) b.titular = 'Laura Isabel Restrepo';
    const { repo } = repoCon(
      { ...rutasRifa, 'GET /boletos': conSesion(lista), 'GET /usuarios/yo': conSesion({ ...usuario, nombres: 'Laura Isabel', apellidos: 'Restrepo', nombre_publico: 'Laura R.' }) },
      { token: () => TOKEN },
    );
    expect(new Set((await repo.boletos()).map((b) => b.boleto.titular))).toEqual(new Set(['Laura R.']));
  });

  it('lleva la ficha de C2 a la rifa del dominio, con el rifador US-… y el grupo de la lista única', async () => {
    const { repo } = repoCon(rutasRifa);
    const { rifa, rifador } = await repo.rifa(IPHONE);
    expect(rifa).toMatchObject({
      id: IPHONE,
      nombre: 'iPhone 17 Pro',
      categoria: 'Tecnología',
      categoriaCodigo: 'celulares',
      grupo: 'tecnologia',
      grupoNombre: 'Tecnología',
      valorPremio: 7500000,
      precioBoleto: 150000,
      cantidadBoletos: 100,
      cifras: 4,
      reglaSorteo: { cifrasQueCuentan: 2, usaSerie: false },
      vendidos: 88,
      fechaSorteo: '2026-12-02T23:00:00-05:00',
      cierreVentas: '2026-12-02T20:00:00-05:00',
      estado: 'en_venta',
      rifadorId: RIFADOR_IPHONE,
      garantias: { rifadorVerificado: true, autorizacion: 'Res. 0000 de 2026', poliza: 'Póliza N.º 000000', derechosPagados: true },
    });
    expect(rifa.reglas.find((r) => r.startsWith('Si el número ganador no se vendió'))).toBeDefined();
    expect(rifa.resultado).toBeUndefined();
    expect(rifador).toMatchObject({ id: RIFADOR_IPHONE, nombre: 'Celulares del Eje S.A.S.', iniciales: 'CE', ciudad: 'Pereira' });
  });

  it('si el sorteo pasó a otro día, la rifa trae la fecha de antes y el motivo', async () => {
    const cambio_fecha = { antes: '2027-01-01T23:00:00-05:00', motivo: 'El viernes 1 es festivo y la Lotería de Medellín juega el sábado', enlace: null };
    const sorteo = { ...fichaIphone.sorteo, fecha_sorteo: '2027-01-02T23:00:00-05:00', cambio_fecha };
    const { repo } = repoCon({ ...rutasRifa, [`GET /rifas/${IPHONE}`]: () => ({ cuerpo: { ...fichaIphone, sorteo } }) });
    const { rifa } = await repo.rifa(IPHONE);
    expect(rifa.cambioFecha).toEqual({ antes: cambio_fecha.antes, motivo: cambio_fecha.motivo });
    expect(avisoCambioFecha(rifa, true)).toEqual({ titulo: 'Tu sorteo pasa al sábado 2 de enero', texto: `${cambio_fecha.motivo}. Tu boleto sigue valiendo.` });
    expect(avisoCambioFecha(rifa, false)?.titulo).toBe('El sorteo pasa al sábado 2 de enero');
    const { rifa: igual } = await repoCon(rutasRifa).repo.rifa(IPHONE);
    expect(igual.cambioFecha).toBeUndefined();
    expect(avisoCambioFecha(igual, true)).toBeNull();
  });

  it('el video del premio gana sobre los de Descubrir y solo aparece cuando ya se puede ver', async () => {
    const video_premio = { url: `/rifas/${IPHONE}/video`, portada_url: `/rifas/${IPHONE}/video/portada`, duracion_segundos: 32 };
    const { repo } = repoCon({ ...rutasRifa, [`GET /rifas/${IPHONE}`]: () => ({ cuerpo: { ...fichaIphone, video_premio } }) });
    const { rifa } = await repo.rifa(IPHONE);
    expect(rifa.videoPremio?.fuente).toMatch(new RegExp(`^https?://.+/rifas/${IPHONE}/video$`));
    expect(rifa.videoPremio?.portada).toMatch(/\/video\/portada$/);
    expect(rifa.videoPremio?.duracion).toBe(32);

    const otro = { id: 'VID-1', rifaId: IPHONE, titulo: '', vistas: 0, duracion: 20, fuente: 'https://api.test/v' };
    expect(videoDeFicha(rifa, [otro])).toBe(rifa.videoPremio);
    const { rifa: sinVideo } = await repoCon(rutasRifa).repo.rifa(IPHONE);
    expect(sinVideo.videoPremio).toBeUndefined();
    expect(videoDeFicha(sinVideo, [{ ...otro, rifaId: MOTO }, otro])).toBe(otro);
    expect(videoDeFicha(sinVideo, [])).toBeNull();
  });

  it('lleva C3 a comprobantes', async () => {
    const { repo } = repoCon(rutasRifa);
    expect(await repo.comprobantes(MOTO)).toMatchObject([
      {
        cumplida: true,
        id: 'poliza_vigente',
        tipo: 'poliza',
        titulo: 'Póliza vigente',
        datos: [
          { rotulo: 'Número', valor: 'Póliza N.º 000000' },
          { rotulo: 'Vigencia', valor: 'Hasta el 17/05/2027' },
        ],
      },
    ]);
  });
});

describe('categorías y catálogo (C1)', () => {
  it('trae la lista única, la misma del ejemplo', async () => {
    const { repo, llamadas } = repoCon(rutasRifa);
    const c = await repo.catalogoCategorias();
    expect(c).toEqual(catalogoEjemplo);
    expect(c.grupos.find((g) => g.codigo === 'tecnologia')?.categorias).toEqual(['celulares', 'computadores-y-tecnologia']);
    expect(c.categorias.find((x) => x.codigo === 'viajes')).toMatchObject({ estado: 'por_validar', grupoNombre: 'Viajes' });
    await repo.catalogoCategorias();
    expect(llamadas.filter((l) => l.ruta === '/categorias/catalogo')).toHaveLength(1);
    expect(catalogoCategoriasDe(catalogoApi)).toEqual(catalogoEjemplo);
  });

  it('arma las tarjetas sin pedir la ficha de cada una (sin N+1)', async () => {
    const { repo, llamadas } = repoCon({ ...rutasRifa, 'GET /rifas': () => ({ cuerpo: paginaDe([tarjetaIphone, tarjetaMoto]) }) });
    const rifas = await repo.rifas();
    expect(llamadas.map((l) => l.ruta)).toEqual(['/rifas']);
    expect(rifas.map((r) => r.id)).toEqual([IPHONE, MOTO]);
    expect(rifas[0]).toMatchObject({
      categoria: 'Tecnología',
      categoriaCodigo: 'celulares',
      grupo: 'tecnologia',
      grupoNombre: 'Tecnología',
      valorPremio: 7500000,
      cantidadBoletos: 100,
      vendidos: 88,
      reservados: 0,
      loteria: 'Manizales',
      cierreVentas: '2026-12-02T20:00:00-05:00',
      estado: 'en_venta',
      rifadorId: RIFADOR_IPHONE,
      garantias: { autorizacion: 'Res. 0000 de 2026', polizaVigente: true, rifadorVerificado: true },
    });
    expect(rifas[1]?.reglaSorteo).toMatchObject({ cifrasQueCuentan: 3, usaSerie: false });
  });

  it('manda grupo, categorías, tramo y orden al servidor, sin filtrar ni traducir aquí', async () => {
    const { repo, llamadas } = repoCon({ ...rutasRifa, 'GET /rifas': () => ({ cuerpo: paginaDe([tarjetaIphone]) }) });
    const consulta = () => Object.fromEntries(llamadas.at(-1)?.consulta ?? []);

    // «Tecnología» es un grupo (Celulares + Computadores): lo filtra el servidor.
    expect((await repo.rifas({ categoria: 'Tecnología' })).map((r) => r.id)).toEqual([IPHONE]);
    expect(consulta()).toEqual({ grupo: 'Tecnología', pagina: '1', por_pagina: '100' });

    await repo.rifas({ grupo: 'tecnologia', categoria: 'Motos', orden: 'mas_vendidas' });
    expect(consulta()).toMatchObject({ grupo: 'tecnologia', orden: 'mas_vendidas' });

    await repo.rifas({ categorias: ['celulares', 'carros'], tamano: 'hasta_1000', orden: 'recomendadas' });
    expect(consulta()).toMatchObject({ categorias: 'celulares,carros', cantidad_min: '101', cantidad_max: '1000', orden: 'recomendadas' });

    await repo.rifas({ cantidadMin: 1000, cantidadMax: 100000, tamano: 'hasta_100' });
    expect(consulta()).toMatchObject({ cantidad_min: '1000', cantidad_max: '100000' });

    await repo.rifas({ precioMinimo: 10000, loteria: 'Medellín', orden: 'recientes', sorteoAntesDe: '2027-02-01T03:00:00Z', categoria: 'Todas' });
    expect(consulta()).toEqual({
      precio_min: '10000',
      loteria: 'medellin',
      orden: 'recientes',
      sorteo_hasta: '2027-01-31',
      pagina: '1',
      por_pagina: '100',
    });
    expect(consultaCatalogo({ tamano: 'mas_de_10000' })).toEqual({ cantidad_min: 10001 });
    expect(consultaCatalogo({ tamano: 'hasta_100' })).toEqual({ cantidad_max: 100 });
  });
});

describe('boletos (C9 y C10)', () => {
  it('C9 sale de una sola lista: sin pedir el detalle de cada boleto; la ficha, una vez por rifa', async () => {
    const { repo, llamadas } = repoCon({ ...rutasRifa, 'GET /boletos': conSesion(misBoletos) }, { token: () => TOKEN });
    const boletos = await repo.boletos();
    expect(llamadas.some((l) => l.ruta.startsWith('/boletos/'))).toBe(false);
    expect(llamadas.filter((l) => l.ruta === `/rifas/${MOTO}`)).toHaveLength(1);
    expect(boletos.map((b) => b.boleto.numero)).toEqual(['0037', '0427']);
    expect(boletos[1]?.boleto).toEqual({
      id: BOLETO,
      rifaId: MOTO,
      numero: '0427',
      titular: 'Laura R.',
      compradoEn: '2026-11-30T09:12:00-05:00',
      valor: 80000,
      codigo: 'CLV-0427-7KQ2',
      codigoCorto: 'CLV-0427-7KQ2',
      estado: 'en_venta',
    });
    expect(boletos[1]?.rifa).toMatchObject({ id: MOTO, rifadorId: RIFADOR_MOTO, categoria: 'Motos' });
    expect(boletos[0]?.rifador.id).toBe(RIFADOR_IPHONE);
  });

  it('C10 lee fecha, valor, titular y código corto del detalle, sin textos', async () => {
    const { repo } = repoCon({ ...rutasRifa, [`GET /boletos/${BOLETO}`]: conSesion(detalleBoleto) }, { token: () => TOKEN });
    const { boleto, rifa, rifador } = await repo.boleto(BOLETO);
    expect(boleto).toEqual({
      id: BOLETO,
      rifaId: MOTO,
      numero: '0427',
      titular: 'Laura R.',
      compradoEn: '2026-11-30T09:12:00-05:00',
      valor: 80000,
      codigo: 'CLV-0427-7KQ2',
      codigoCorto: 'CLV-0427-7KQ2',
      estado: 'en_venta',
    });
    expect(rifa.id).toBe(MOTO);
    expect(rifador.id).toBe(RIFADOR_MOTO);
  });
});

describe('cuadrícula de números (C4)', () => {
  it('pide los bloques al servidor en cada nivel, con lo tuyo aparte', async () => {
    const { repo, llamadas } = repoCon(rutasRifa);
    const bloques = await repo.bloques(MOTO);
    expect(bloques).toHaveLength(10);
    expect(bloques[4]).toEqual({ desde: '0400', hasta: '0499', disponibles: 0, reservados: 0, vendidos: 99, tuyos: 1 });
    expect(bloques[6]).toEqual({ desde: '0600', hasta: '0699', disponibles: 42, reservados: 18, vendidos: 40, tuyos: 0 });
    expect(await repo.bloques(MOTO, undefined, 500)).toEqual([
      { desde: '0000', hasta: '0499', disponibles: 0, reservados: 0, vendidos: 499, tuyos: 1 },
      { desde: '0500', hasta: '0999', disponibles: 342, reservados: 18, vendidos: 140, tuyos: 0 },
    ]);
    expect(Object.fromEntries(llamadas.at(-1)?.consulta ?? [])).toEqual({ tamano_bloque: '500' });

    // Bajar de nivel: por defecto, la décima parte del rango; el servidor cuenta.
    const finos = await repo.bloques(MOTO, { desde: 600, hasta: 699 });
    expect(finos).toHaveLength(10);
    expect(finos[4]).toEqual({ desde: '0640', hasta: '0649', disponibles: 0, reservados: 10, vendidos: 0, tuyos: 0 });
    expect(Object.fromEntries(llamadas.at(-1)?.consulta ?? [])).toEqual({ desde: '600', hasta: '699', tamano_bloque: '10' });
    const sueltos = await repo.bloques(MOTO, { desde: 420, hasta: 429 }, 1);
    expect(sueltos[7]).toEqual({ desde: '0427', hasta: '0427', disponibles: 0, reservados: 0, vendidos: 0, tuyos: 1 });
    expect(llamadas.some((l) => l.ruta.endsWith('/numeros/rango'))).toBe(false);

    await expect(repo.bloques(MOTO, { desde: 0, hasta: 5000 })).rejects.toMatchObject({ codigo: 'rango_invalido' });
    await expect(repo.bloques(MOTO, { desde: 0, hasta: 999 }, 0)).rejects.toMatchObject({ codigo: 'rango_invalido' });
  });

  it('da las celdas de un rango y busca un número', async () => {
    const { repo } = repoCon(rutasRifa);
    const celdas = await repo.numeros(MOTO, { desde: 425, hasta: 428 });
    expect(celdas.map((c) => `${c.numero}:${c.estado}`)).toEqual(['0425:vendido', '0426:vendido', '0427:tuyo', '0428:vendido']);
    expect(await repo.buscarNumero(MOTO, '0700')).toEqual({ numero: '0700', estado: 'disponible' });
    expect(await repo.buscarNumero(MOTO, '427')).toEqual({ numero: '0427', estado: 'tuyo' });
    await expect(repo.buscarNumero(MOTO, '5000')).rejects.toMatchObject({ codigo: 'rango_invalido' });
    await expect(repo.numeros(MOTO, { desde: 0, hasta: 1000 })).rejects.toMatchObject({ codigo: 'rango_invalido' });
  });

  it('elige al azar con la ruta del servidor, sin reservar y sin los excluidos', async () => {
    const { repo, llamadas } = repoCon(rutasRifa);
    expect(await repo.alAzar(MOTO, 3)).toEqual(['0658', '0659', '0660']);
    expect(await repo.alAzar(MOTO, 2, ['0658', '659'])).toEqual(['0660', '0661']);
    expect(Object.fromEntries(llamadas.at(-1)?.consulta ?? [])).toEqual({ cantidad: '2', excluir: '658,659' });
    expect(llamadas.some((l) => l.metodo !== 'GET')).toBe(false);
    await expect(repo.alAzar(MOTO, 0)).rejects.toMatchObject({ codigo: 'rango_invalido' });
  });
});

/** `EventSource` falso: guarda las fuentes abiertas para emitir eventos o fallar. */
function fuentesFalsas() {
  const abiertas: FuenteFalsa[] = [];
  class FuenteFalsa implements FuenteEventos {
    oyentes = new Map<string, ((e: { data?: unknown }) => void)[]>();
    onerror: ((e: unknown) => void) | null = null;
    cerrada = false;
    constructor(readonly url: string) {
      abiertas.push(this);
    }
    addEventListener(tipo: string, oyente: (e: { data?: unknown }) => void) {
      this.oyentes.set(tipo, [...(this.oyentes.get(tipo) ?? []), oyente]);
    }
    close() {
      this.cerrada = true;
    }
    emitir(tipo: string, data?: unknown) {
      for (const o of this.oyentes.get(tipo) ?? []) o({ data: data === undefined ? undefined : JSON.stringify(data) });
    }
    fallar() {
      this.onerror?.({ type: 'error' });
    }
  }
  return { FuenteFalsa, abiertas };
}

describe('disponibilidad en vivo (C2, C4)', () => {
  it('conteos usa ETag: la segunda llamada recibe 304 y reutiliza los últimos', async () => {
    let version = 7;
    const { repo, llamadas } = repoCon({
      [`GET /rifas/${MOTO}/conteos`]: (l) => {
        const etag = `"v${version}"`;
        if (l.encabezados['If-None-Match'] === etag) return { estado: 304, encabezados: { ETag: etag } };
        return { cuerpo: conteosApi(version, version - 7), encabezados: { ETag: etag } };
      },
    });
    const primera = await repo.conteos(MOTO);
    expect(primera).toEqual({
      rifaId: MOTO,
      estado: 'en_venta',
      ventasAbiertas: true,
      emitidos: 1000,
      disponibles: 355,
      reservados: 0,
      vendidos: 645,
      porcentajeVendido: 64,
      enVivo: 'En vivo · 0 en reserva ahora',
      disponiblesTexto: '355 disponibles',
      version: 7,
      actualizadoEn: '2026-12-01T12:19:25.860926-05:00',
    } satisfies ConteosRifa);
    expect(llamadas[0]?.encabezados['If-None-Match']).toBeUndefined();
    expect(await repo.conteos(MOTO)).toEqual(primera);
    expect(llamadas[1]?.encabezados['If-None-Match']).toBe('"v7"');
    version = 8;
    expect((await repo.conteos(MOTO)).reservados).toBe(1);
  });

  it('se suscribe por SSE, emite cada cambio, reconecta en «fin» y cancela', () => {
    const { FuenteFalsa, abiertas } = fuentesFalsas();
    const { repo, llamadas } = repoCon({}, { EventSource: FuenteFalsa });
    const vistos: ConteosRifa[] = [];
    const cancelar = repo.suscribirConteos(MOTO, (c) => vistos.push(c));
    expect(abiertas).toHaveLength(1);
    expect(abiertas[0]?.url).toBe(`http://api.prueba/rifas/${MOTO}/numeros/eventos`);
    abiertas[0]?.emitir('conteos', conteosApi(7));
    abiertas[0]?.emitir('conteos', conteosApi(7)); // misma versión: no se repite
    abiertas[0]?.emitir('conteos', conteosApi(8, 2));
    expect(vistos.map((c) => [c.version, c.reservados])).toEqual([
      [7, 0],
      [8, 2],
    ]);
    // A los 5 minutos el servidor manda `event: fin`: se cierra y se abre otra conexión.
    abiertas[0]?.emitir('fin');
    expect(abiertas[0]?.cerrada).toBe(true);
    expect(abiertas).toHaveLength(2);
    abiertas[1]?.emitir('conteos', conteosApi(9, 3));
    expect(vistos.at(-1)?.version).toBe(9);
    cancelar();
    expect(abiertas[1]?.cerrada).toBe(true);
    abiertas[1]?.emitir('conteos', conteosApi(10));
    expect(vistos).toHaveLength(3);
    expect(llamadas).toHaveLength(0);
  });

  it('si la conexión falla, consulta /conteos con ETag y después vuelve a intentar SSE', async () => {
    const { FuenteFalsa, abiertas } = fuentesFalsas();
    let version = 7;
    const { repo, llamadas } = repoCon(
      {
        [`GET /rifas/${MOTO}/conteos`]: (l) => {
          const etag = `"v${version}"`;
          if (l.encabezados['If-None-Match'] === etag) return { estado: 304, encabezados: { ETag: etag } };
          return { cuerpo: conteosApi(version), encabezados: { ETag: etag } };
        },
      },
      { EventSource: FuenteFalsa, intervaloConteosMs: 5, reintentoEventosMs: 60 },
    );
    const vistos: number[] = [];
    const errores: unknown[] = [];
    const cancelar = repo.suscribirConteos(MOTO, (c) => vistos.push(c.version), (e) => errores.push(e));
    abiertas[0]?.fallar();
    expect(abiertas[0]?.cerrada).toBe(true);
    await hasta(() => vistos.length === 1);
    expect(vistos).toEqual([7]);
    await hasta(() => llamadas.length >= 3);
    expect(llamadas.at(-1)?.encabezados['If-None-Match']).toBe('"v7"');
    version = 8;
    await hasta(() => vistos.length === 2);
    expect(vistos).toEqual([7, 8]);
    // Pasado el reintento, abre otra conexión; con el primer evento deja de consultar.
    await hasta(() => abiertas.length === 2);
    abiertas[1]?.emitir('conteos', conteosApi(9));
    await esperar(10);
    const consultas = llamadas.length;
    await esperar(30);
    expect(llamadas.length).toBe(consultas);
    expect(vistos).toEqual([7, 8, 9]);
    expect(errores).toEqual([]);
    cancelar();
  });

  it('sin EventSource consulta cada intervalo, avisa los errores y para al cancelar', async () => {
    let falla = false;
    const { repo, llamadas } = repoCon(
      {
        [`GET /rifas/${MOTO}/conteos`]: () =>
          falla ? { estado: 429, cuerpo: error('DEMASIADAS_CONSULTAS', 'Hiciste muchas consultas seguidas.') } : { cuerpo: conteosApi(7) },
      },
      { EventSource: null, intervaloConteosMs: 5 },
    );
    const vistos: number[] = [];
    const errores: unknown[] = [];
    const cancelar = repo.suscribirConteos(MOTO, (c) => vistos.push(c.version), (e) => errores.push(e));
    await hasta(() => vistos.length === 1 && llamadas.length >= 2);
    expect(vistos).toEqual([7]);
    falla = true;
    await hasta(() => errores.length > 0);
    expect(errores[0]).toMatchObject({ codigo: 'demasiadas_consultas' });
    cancelar();
    await esperar(10);
    const total = llamadas.length;
    await esperar(25);
    expect(llamadas.length).toBe(total);
  });

});

describe('acceso con código', () => {
  it('pide el código, abre la sesión, guarda el token y la cierra', async () => {
    const guardados: (string | null)[] = [];
    const { repo, llamadas } = repoCon(
      {
        ...rutasRifa,
        'POST /acceso/codigos': (l) => ({
          estado: 201,
          cuerpo: {
            canal: (l.cuerpo as C.SolicitudCodigo).canal,
            destino: (l.cuerpo as C.SolicitudCodigo).destino,
            expira_en: '2026-12-01T12:31:02-05:00',
            reenviar_desde: '2026-12-01T12:22:02-05:00',
          } satisfies C.CodigoEnviado,
        }),
        'POST /acceso/sesiones': (l) =>
          (l.cuerpo as C.SolicitudIngreso).codigo === '675252'
            ? { estado: 201, cuerpo: { token: TOKEN, tipo: 'bearer', es_nuevo: false, usuario } satisfies C.SesionAbierta }
            : { estado: 400, cuerpo: error('CODIGO_INCORRECTO', 'El código no es correcto. Te quedan 4 intentos.') },
        'GET /usuarios/yo/cuenta': conSesion(cuentaLaura),
        'DELETE /acceso/sesiones/actual': () => ({ estado: 204 }),
      },
      { guardarToken: (t) => guardados.push(t) },
    );
    expect(await repo.sesion()).toBeNull();
    expect(await repo.enviarCodigo('laura@ejemplo.com')).toEqual({
      enviadoA: 'laura@ejemplo.com',
      expiraEn: '2026-12-01T12:31:02-05:00',
      reenviarDesde: '2026-12-01T12:22:02-05:00',
    });
    await expect(repo.verificarCodigo('laura@ejemplo.com', '111111')).rejects.toMatchObject({ codigo: 'codigo_invalido' });
    expect(await repo.verificarCodigo('laura@ejemplo.com', '675 252')).toEqual({ existe: true });
    expect(guardados).toEqual([TOKEN]);
    expect(llamadas.find((l) => l.ruta === '/acceso/sesiones')?.cuerpo).toMatchObject({ app: 'compradores', canal: 'correo' });
    expect(await repo.sesion()).toMatchObject({
      id: usuario.codigo,
      nombre: 'Laura',
      apellido: 'Restrepo',
      alias: 'laura.r',
      ciudad: 'Medellín',
      intereses: ['Motos', 'Tecnología'],
      documentoTerminaEn: '4821',
      celular: '300 123 4567',
      mayorDeEdad: true,
    });
    await repo.cerrarSesion();
    expect(guardados).toEqual([TOKEN, null]);
    expect(llamadas.some((l) => l.metodo === 'DELETE' && l.ruta === '/acceso/sesiones/actual')).toBe(true);
    expect(await repo.sesion()).toBeNull();
  });

  it('al salir, este teléfono deja de recibir los avisos de la cuenta', async () => {
    const { repo, llamadas } = repoCon(
      {
        'POST /usuarios/yo/dispositivos': conSesion({ token: 'ExponentPushToken[a/b]', plataforma: 'ios' }),
        [`DELETE /usuarios/yo/dispositivos/${encodeURIComponent('ExponentPushToken[a/b]')}`]: conSesion({}),
        'DELETE /acceso/sesiones/actual': conSesion({}),
      },
      { token: () => TOKEN },
    );
    await repo.registrarTelefono('ExponentPushToken[a/b]', 'ios');
    await repo.cerrarSesion();
    const dos = llamadas.filter((l) => l.metodo !== 'GET').map((l) => `${l.metodo} ${l.ruta}`);
    expect(dos).toEqual(['POST /usuarios/yo/dispositivos', `DELETE /usuarios/yo/dispositivos/${encodeURIComponent('ExponentPushToken[a/b]')}`, 'DELETE /acceso/sesiones/actual']);
  });

  it('completa los datos de C5 con el tipo de documento del contrato', async () => {
    const { repo, llamadas } = repoCon({ 'PUT /usuarios/yo/datos': conSesion(usuario) }, { token: () => TOKEN });
    await repo.registrar({
      contacto: 'laura@ejemplo.com',
      nombre: 'Laura ',
      apellido: 'Restrepo',
      tipoDocumento: 'PA',
      documento: 'AB 123.456',
      mayorDeEdad: true,
      aceptaTerminos: true,
    });
    expect(llamadas[0]?.cuerpo).toEqual({
      nombres: 'Laura',
      apellidos: 'Restrepo',
      tipo_documento: 'pasaporte',
      numero_documento: 'AB123456',
      mayor_de_edad: true,
      acepta_terminos: true,
      autoriza_datos: true,
    });
  });

  it('si la API rechaza un dato de C5, dice cuál', async () => {
    const datos = { contacto: 'laura@ejemplo.com', nombre: 'Laura', apellido: 'Restrepo', tipoDocumento: 'CC', documento: '1000004821', mayorDeEdad: true, aceptaTerminos: true };
    const campos = async (estado: number, codigo: string, mensaje: string, detalles = {}) => {
      const { repo } = repoCon({ 'PUT /usuarios/yo/datos': () => ({ estado, cuerpo: { error: { codigo, mensaje, detalles } } }) }, { token: () => TOKEN });
      const e = await repo.registrar(datos).catch((x: unknown) => x as ErrorDatos);
      return ((e as ErrorDatos).detalle as { campos?: unknown }).campos;
    };
    expect(await campos(422, 'DATO_INVALIDO', 'Sin números.', { campo: 'apellidos' })).toEqual({ apellido: 'Sin números.' });
    expect(await campos(409, 'DOCUMENTO_YA_REGISTRADO', 'Este documento ya tiene una cuenta.')).toEqual({ documento: 'Este documento ya tiene una cuenta.' });
    const validacion = { campos: [{ campo: 'nombres', problema: '«nombres»: escribe máximo 80 caracteres.', tipo: 'string_too_long' }] };
    expect(await campos(422, 'DATOS_INVALIDOS', 'Revisa los datos.', validacion)).toEqual({ nombre: 'Escribe máximo 80 caracteres.' });
    expect(await campos(500, 'ERROR_INTERNO', 'Algo salió mal.')).toBeUndefined();
  });
});


describe('cuenta (C16)', () => {
  /** Servidor de la cuenta: con boletos, el nombre no cambia y la cuenta no se elimina. */
  function cuenta(opciones: { boletos?: boolean; rifas?: boolean } = {}) {
    let actual: C.CuentaSalida = structuredClone(cuentaLaura);
    let pendiente: C.SolicitudContacto | null = null;
    let eliminada = false;
    return repoCon(
      {
        ...rutasRifa,
        'GET /usuarios/yo/cuenta': (l) => (autenticado(l) && !eliminada ? { cuerpo: actual } : sinSesion),
        'PATCH /cuenta/perfil-social': (l) => {
          const { alias } = l.cuerpo as { alias?: string };
          if (alias === 'ocupado') return { estado: 409, cuerpo: error('ALIAS_NO_DISPONIBLE', 'Ese alias ya lo tiene otra persona.') };
          return { cuerpo: {} };
        },
        'PATCH /usuarios/yo': (l) => {
          if (!autenticado(l)) return sinSesion;
          const c = l.cuerpo as C.CambiosCuenta;
          if ((c.nombres || c.apellidos) && opciones.boletos) {
            return { estado: 409, cuerpo: error('DATOS_NOMINATIVOS', 'Tu nombre no se puede cambiar porque tus boletos están a tu nombre.') };
          }
          actual = {
            ...actual,
            ...(c.alias ? { alias: c.alias } : {}),
            ...(c.nombres ? { nombres: c.nombres } : {}),
            ...(c.apellidos ? { apellidos: c.apellidos } : {}),
            ...(c.ciudad ? { ciudad: c.ciudad } : {}),
            ...(c.intereses ? { intereses: c.intereses } : {}),
          };
          return { cuerpo: actual };
        },
        'POST /usuarios/yo/contacto': (l) => {
          const p = l.cuerpo as C.SolicitudContacto;
          pendiente = p;
          return {
            estado: 201,
            cuerpo: {
              canal: p.canal,
              destino: p.canal === 'celular' ? `+57${p.destino}` : p.destino,
              expira_en: '2026-12-01T12:40:00-05:00',
              reenviar_desde: '2026-12-01T12:31:00-05:00',
            } satisfies C.CodigoEnviado,
          };
        },
        'POST /usuarios/yo/contacto/confirmacion': (l) => {
          const c = l.cuerpo as C.ConfirmacionContacto;
          if (!pendiente || c.destino !== pendiente.destino) {
            return { estado: 400, cuerpo: error('CODIGO_INEXISTENTE', 'Pide un código nuevo para seguir.') };
          }
          if (c.codigo !== '123456') return { estado: 400, cuerpo: error('CODIGO_INCORRECTO', 'El código no es correcto. Te quedan 4 intentos.') };
          actual = { ...actual, ...(c.canal === 'correo' ? { correo: c.destino } : { celular: `+57${c.destino}` }) };
          return { cuerpo: actual };
        },
        'PUT /usuarios/yo/notificaciones': (l) => {
          const p = l.cuerpo as C.PreferenciasEntrada;
          actual = {
            ...actual,
            preferencias: {
              sorteos: p.sorteos ?? actual.preferencias.sorteos,
              resultados: true,
              novedades_rifas: p.novedades_rifas ?? actual.preferencias.novedades_rifas,
              mensajes: p.mensajes ?? actual.preferencias.mensajes,
              seguidos: p.seguidos ?? true,
              correo: p.correo ?? false,
              fijas: ['resultados'],
            },
          };
          return { cuerpo: actual.preferencias };
        },
        'GET /cuenta/reclamos': () => ({ cuerpo: { items: [RECLAMO], total: 1, pagina: 1, por_pagina: 100, paginas: 1 } }),
        'DELETE /usuarios/yo': (l) => {
          if (!autenticado(l)) return sinSesion;
          if (opciones.boletos) {
            return { estado: 409, cuerpo: error('CUENTA_CON_BOLETOS', 'No puedes eliminar tu cuenta mientras tengas boletos por sortear.') };
          }
          if (opciones.rifas) {
            return { estado: 409, cuerpo: error('CUENTA_CON_RIFAS', 'No puedes eliminar tu cuenta mientras tengas rifas en curso.') };
          }
          eliminada = true;
          return {
            cuerpo: {
              eliminada: true,
              eliminado_en: '2026-12-01T12:40:00-05:00',
              texto: 'Eliminamos tu cuenta.',
              boletos_conservan_titular: true,
            } satisfies C.CuentaEliminada,
          };
        },
      },
      { token: () => (eliminada ? null : TOKEN) },
    );
  }

  it('lee la cuenta, sus preferencias y sus reclamos de la API', async () => {
    const { repo, llamadas } = cuenta();
    const c = await repo.cuenta();
    expect(c.comprador).toMatchObject({ nombre: 'Laura', ciudad: 'Medellín', intereses: ['Motos', 'Tecnología'], correo: 'laura@ejemplo.com' });
    expect(c.notificaciones).toEqual({
      mensajes: true,
      canales: true,
      resultados: true,
      recordatorios: true,
      novedades: false,
      pasosPremio: true,
      correo: false,
    });
    expect(c.reclamos).toEqual([
      { id: 'REC-2026-0101', tema: 'Entrega del premio', estado: 'abierto', fecha: RECLAMO.abierto_en, respuestaAntesDe: RECLAMO.respuesta_antes_de },
    ]);
    expect(llamadas.some((l) => l.ruta === '/usuarios/yo/cuenta')).toBe(true);
    for (const m of ['actualizarCuenta', 'eliminarCuenta', 'guardarNotificaciones', 'guardarIntereses']) {
      expect(repo.faltantes).not.toContain(m);
    }
    for (const m of ['abrirReclamo', 'reclamoCuenta', 'escribirEnReclamo', 'cerrarReclamo']) expect(repo.faltantes).not.toContain(m);
  });

  it('guarda las notificaciones con resultados siempre activa', async () => {
    const { repo, llamadas } = cuenta();
    await repo.guardarNotificaciones({
      mensajes: false,
      canales: false,
      resultados: false,
      recordatorios: false,
      novedades: true,
      pasosPremio: false,
      correo: true,
    });
    expect(llamadas.at(-1)).toMatchObject({
      metodo: 'PUT',
      ruta: '/usuarios/yo/notificaciones',
      cuerpo: { sorteos: false, resultados: true, novedades_rifas: true, mensajes: false, seguidos: false, correo: true },
    });
    expect((await repo.cuenta()).notificaciones).toEqual({
      mensajes: false,
      canales: false,
      resultados: true,
      recordatorios: false,
      novedades: true,
      pasosPremio: true,
      correo: true,
    });
  });

  it('cambia alias y ciudad; el nombre con boletos da datos_nominativos', async () => {
    const { repo, llamadas } = cuenta({ boletos: true });
    expect(await repo.actualizarCuenta({ alias: 'lau.r ', ciudad: 'Envigado' })).toMatchObject({ alias: 'lau.r', ciudad: 'Envigado' });
    expect(llamadas.at(-1)).toMatchObject({ metodo: 'PATCH', ruta: '/usuarios/yo', cuerpo: { alias: 'lau.r', ciudad: 'Envigado' } });
    const antes = llamadas.length;
    await expect(repo.actualizarCuenta({ alias: 'ocupado', ciudad: 'Cali' })).rejects.toMatchObject({ message: 'Ese alias ya lo tiene otra persona.' });
    expect(llamadas.slice(antes).map((l) => l.ruta)).toEqual(['/cuenta/perfil-social']); // no guarda nada a medias
    const e = await repo.actualizarCuenta({ nombre: 'Laura María' }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErrorDatos);
    expect(e).toMatchObject({ codigo: 'datos_nominativos' });
    expect((e as ErrorDatos).detalle).toMatchObject({ estado: 409, codigoApi: 'DATOS_NOMINATIVOS', codigo: 'DATOS_NOMINATIVOS' });
    // El correo no cambia sin código.
    await expect(repo.actualizarCuenta({ correo: 'otra@ejemplo.com' })).rejects.toMatchObject({ codigo: 'desconocido' });
    expect(await repo.actualizarCuenta({ correo: 'laura@ejemplo.com' })).toMatchObject({ correo: 'laura@ejemplo.com' });
  });

  it('cambia el celular con código (dos pasos)', async () => {
    const { repo, llamadas } = cuenta();
    expect(await repo.pedirCambioContacto('310 555 1234')).toEqual({ enviadoA: '310 555 1234' });
    expect(llamadas.at(-1)?.cuerpo).toEqual({ canal: 'celular', destino: '3105551234' });
    await expect(repo.confirmarCambioContacto('310 555 1234', '000000')).rejects.toMatchObject({ codigo: 'codigo_invalido' });
    expect(await repo.confirmarCambioContacto('3105551234', '123 456')).toMatchObject({ celular: '310 555 1234' });
    expect(llamadas.at(-1)?.cuerpo).toEqual({ canal: 'celular', destino: '3105551234', codigo: '123456' });
    await expect(repo.pedirCambioContacto('no es nada')).rejects.toMatchObject({ codigo: 'desconocido' });
  });

  it('elimina la cuenta y cierra la sesión; con boletos o rifas, 409', async () => {
    await expect(cuenta({ boletos: true }).repo.eliminarCuenta()).rejects.toMatchObject({ codigo: 'cuenta_con_boletos' });
    await expect(cuenta({ rifas: true }).repo.eliminarCuenta()).rejects.toMatchObject({ codigo: 'cuenta_con_rifas' });
    const { repo, llamadas } = cuenta();
    await repo.eliminarCuenta();
    expect(llamadas.at(-1)).toMatchObject({ metodo: 'DELETE', ruta: '/usuarios/yo' });
    expect(await repo.sesion()).toBeNull();
  });

  it('guarda los intereses en la cuenta con los códigos de grupo', async () => {
    const { repo, llamadas } = cuenta();
    await repo.guardarIntereses(['Tecnología', 'Deportes y bicicletas']);
    expect(llamadas.at(-1)).toMatchObject({ metodo: 'PATCH', cuerpo: { intereses: ['tecnologia', 'deportes'] } });
  });
});

describe('reserva y pago', () => {
  /** Servidor con reserva sin sesión, asociación y pasarela de ensayo. */
  function compra() {
    let token: string | null = null;
    let decision: 'aprobado' | 'rechazado' | null = null;
    let consultas = 0;
    let estadoReserva = 'activa';
    const creada: C.ReservaCreada = {
      id: RESERVA,
      estado: 'activa',
      rifa_codigo: MOTO,
      numeros: [700],
      numeros_texto: ['0700'],
      cantidad: 1,
      precio_unitario: 80000,
      total: 80000,
      total_texto: '$ 80.000',
      expira_en: '2026-12-01T00:10:00-05:00',
      segundos_restantes: 600,
      token_reserva: 'token-reserva',
      siguiente_paso: 'Ingresa para pagar',
      creada_en: '2026-12-01T00:00:00.512345-05:00',
    };
    const s = repoCon(
      {
        ...rutasRifa,
        [`POST /rifas/${MOTO}/reservas`]: (l) => {
          const pedidos = (l.cuerpo as C.SolicitudReserva).numeros ?? [];
          if (pedidos.some((n) => n < 640)) {
            return {
              estado: 409,
              cuerpo: error('NUMEROS_NO_DISPONIBLES', 'El 0001 ya se vendió.', { no_disponibles: [1], estados: { '0001': 'vendido' } }),
            };
          }
          return { estado: 201, cuerpo: creada };
        },
        [`GET /reservas/${RESERVA}`]: (l) =>
          l.encabezados['X-Token-Reserva'] === 'token-reserva' || autenticado(l)
            ? { cuerpo: detalleReserva([700], estadoReserva) }
            : { estado: 400, cuerpo: error('TOKEN_RESERVA_REQUERIDO', 'Falta el código de la reserva.') },
        [`POST /reservas/${RESERVA}/asociacion`]: (l) =>
          autenticado(l) && l.encabezados['X-Token-Reserva'] === 'token-reserva' ? { cuerpo: detalleReserva([700]) } : sinSesion,
        [`POST /reservas/${RESERVA}/pagos`]: (l) =>
          autenticado(l)
            ? {
                estado: 201,
                cuerpo: {
                  referencia: 'PAG-0001',
                  monto: 80000,
                  estado: 'pendiente',
                  medio: (l.cuerpo as C.SolicitudPago).medio,
                  url_pasarela: '/ensayo/pasarela/PAG-0001',
                  resumen: detalleReserva([700]).compra,
                } satisfies C.PagoIniciado,
              }
            : sinSesion,
        'POST /ensayo/pasarela/PAG-0001/resultado': (l) => {
          decision = (l.cuerpo as C.ResultadoSimulado).resultado;
          return { cuerpo: { evento_id: 'e1', duplicada: false, efecto: 'ok' } };
        },
        [`GET /reservas/${RESERVA}/resultado`]: () => {
          consultas++;
          const base = { reserva_id: RESERVA, rifa_codigo: MOTO };
          if (consultas === 1 || !decision) {
            return { cuerpo: { ...base, tipo: 'confirmando_pago', titulo: 'Estamos confirmando tu pago', textos: ['Puede tardar.'] } };
          }
          if (decision === 'rechazado') {
            return {
              cuerpo: {
                ...base,
                tipo: 'pago_fallido',
                titulo: 'El pago no se completó',
                textos: ['La pasarela de pagos rechazó el pago. No se hizo ningún cobro.', 'Tus números quedaron libres.'],
                referencia_intento: 'PG-83CYU673D4',
                referencia_texto: 'Referencia del intento: PG-83CYU673D4 · 01/12/2026',
              } satisfies C.ResultadoCompra,
            };
          }
          return {
            cuerpo: {
              ...base,
              tipo: 'boletos_emitidos',
              titulo: 'Compra de ensayo confirmada',
              textos: ['Tu boleto 0700 ya está a tu nombre.'],
              boletos: [
                { ...talon, id: 'b-700', numero: 700, numero_texto: '0700', codigo_verificacion: 'ENSAYO-CLV-0700-AB12', codigo_corto: 'CLV-0700-AB12' },
              ],
            } satisfies C.ResultadoCompra,
          };
        },
        [`DELETE /reservas/${RESERVA}`]: () => ({ cuerpo: detalleReserva([700], 'cancelada') }),
      },
      { token: () => token },
    );
    return { ...s, ingresar: () => (token = TOKEN), decision: () => decision, ponerEstado: (e: string) => (estadoReserva = e) };
  }

  it('reserva sin sesión (con creada_en), la lee con su token, la asocia al ingresar y paga (C4 → C7)', async () => {
    const { repo, llamadas, ingresar, decision } = compra();
    const reserva = await repo.reservar(MOTO, ['0700']);
    expect(reserva).toEqual({
      id: RESERVA,
      rifaId: MOTO,
      numeros: ['0700'],
      creadaEn: '2026-12-01T00:00:00.512345-05:00',
      vence: '2026-12-01T00:10:00-05:00',
      total: 80000,
    });
    expect(llamadas.at(-1)?.cuerpo).toEqual({ numeros: [700] });
    expect((await repo.reserva(RESERVA)).creadaEn).toBe('2026-12-01T00:00:00-05:00');
    expect(llamadas.at(-1)?.encabezados['X-Token-Reserva']).toBe('token-reserva');
    await expect(repo.pagar(RESERVA, 'pse')).rejects.toMatchObject({ codigo: 'sin_sesion' });

    ingresar();
    expect((await repo.asociarReserva(RESERVA)).id).toBe(RESERVA);
    const pago = await repo.pagar(RESERVA, 'pse');
    expect(decision()).toBe('aprobado');
    expect(pago.estado).toBe('aprobado');
    if (pago.estado !== 'aprobado') return;
    expect(pago.boletos[0]).toMatchObject({
      numero: '0700',
      codigo: 'CLV-0700-AB12',
      codigoCorto: 'CLV-0700-AB12',
      titular: 'Laura R.',
      valor: 80000,
    });
    // Sin `referencia_intento` en el resultado, queda la del pago que se creó.
    expect(pago.referencia).toBe('PAG-0001');
  });

  it('una reserva hecha con la cuenta no se vuelve a asociar', async () => {
    const { repo, llamadas, ingresar } = compra();
    ingresar();
    // Llega de otra pestaña o de antes de recargar: este equipo no tiene su código.
    expect((await repo.asociarReserva(RESERVA)).id).toBe(RESERVA);
    expect(llamadas.some((l) => l.ruta.endsWith('/asociacion'))).toBe(false);
  });

  it('asocia sola la reserva sin sesión al pagar', async () => {
    const { repo, llamadas, ingresar } = compra();
    await repo.reservar(MOTO, ['0700']);
    ingresar();
    expect((await repo.pagar(RESERVA, 'nequi')).estado).toBe('aprobado');
    expect(llamadas.some((l) => l.ruta.endsWith('/asociacion'))).toBe(true);
  });

  it('si se paga en la página de la pasarela, la abre y espera; un pago que ya empezó la vuelve a abrir', async () => {
    const abiertas: string[] = [];
    let cerradas = 0;
    let empezado = false;
    let consultas = 0;
    const url = 'https://pagos.prueba/p/?reference=PAG-0009';
    const { repo, llamadas } = repoCon(
      {
        ...rutasRifa,
        'GET /entorno': () => ({ cuerpo: { entorno: 'ensayo', es_ensayo: true, pago_externo: true } }),
        [`POST /reservas/${RESERVA}/pagos`]: () => {
          if (empezado) return { estado: 409, cuerpo: error('PAGO_EN_CURSO', 'Ya hay un pago en curso.', { referencia: 'PAG-0009', url_pasarela: url }) };
          empezado = true;
          return { estado: 201, cuerpo: { referencia: 'PAG-0009', estado: 'pendiente', url_pasarela: url } };
        },
        [`GET /reservas/${RESERVA}/resultado`]: () => ({
          cuerpo:
            ++consultas < 3
              ? { reserva_id: RESERVA, rifa_codigo: MOTO, tipo: 'confirmando_pago', titulo: 'Estamos confirmando tu pago', textos: [] }
              : { reserva_id: RESERVA, rifa_codigo: MOTO, tipo: 'pago_fallido', titulo: 'El pago no se completó', textos: ['No pasó.'] },
        }),
      },
      { token: () => TOKEN, abrirPasarela: async (u) => (abiertas.push(u), () => void cerradas++) },
    );
    expect(await repo.pagoExterno()).toBe(true);
    expect((await repo.pagar(RESERVA, 'pse')).estado).toBe('rechazado');
    expect((await repo.pagar(RESERVA, 'pse')).estado).toBe('rechazado');
    expect(abiertas).toEqual([url, url]);
    expect(cerradas).toBe(2);
    expect(await repo.resultadoPago(RESERVA, 'PAG-0009')).toMatchObject({ estado: 'rechazado', referencia: 'PAG-0009' });
    expect(llamadas.some((l) => l.ruta.startsWith('/ensayo/'))).toBe(false);
  });

  it('con el pago aprobado olvida lo que recordaba: la rifa ya no dice lo de antes de comprar', async () => {
    let vendidos = 640;
    let visto: Promise<unknown> | undefined;
    const base = { reserva_id: RESERVA, rifa_codigo: MOTO, textos: [], referencia_intento: 'PAG-0012' };
    const { repo } = repoCon(
      {
        ...rutasRifa,
        [`GET /rifas/${MOTO}`]: () => ({ cuerpo: { ...ficha, conteos: { ...ficha.conteos, vendidos } } }),
        'GET /entorno': () => ({ cuerpo: { entorno: 'ensayo', es_ensayo: true, pago_externo: true } }),
        [`POST /reservas/${RESERVA}/pagos`]: () => ({ estado: 201, cuerpo: { referencia: 'PAG-0012', estado: 'pendiente', url_pasarela: 'https://pagos.prueba/p' } }),
        [`GET /reservas/${RESERVA}/resultado`]: () => {
          if (vendidos === 641) return { cuerpo: { ...base, tipo: 'boletos_emitidos', titulo: 'Compra confirmada', boletos: [{ ...talon, id: 'b-700', numero: 700, numero_texto: '0700', codigo_verificacion: 'CLV-0700-AB12', codigo_corto: 'CLV-0700-AB12' }] } };
          // Mientras el banco confirma, otra pantalla mira la rifa.
          visto = repo.rifa(MOTO).then((r) => {
            vendidos = 641;
            return r.rifa.vendidos;
          });
          return { cuerpo: { ...base, tipo: 'confirmando_pago', titulo: 'Estamos confirmando tu pago' } };
        },
      },
      { token: () => TOKEN, abrirPasarela: async () => undefined, intervaloPagoMs: 30 },
    );
    expect((await repo.pagar(RESERVA, 'tarjeta')).estado).toBe('aprobado');
    expect(await visto).toBe(640);
    expect((await repo.rifa(MOTO)).rifa.vendidos).toBe(641);
  });

  it('paga sin salir de Clover: la tarjeta va solo a la pasarela y la página del banco se abre una vez', async () => {
    const abiertas: string[] = [];
    let consultas = 0;
    const pagos: unknown[] = [];
    const tarjetas = 'https://sandbox.wompi.co/v1/tokens/cards';
    const { repo, llamadas } = repoCon(
      {
        ...rutasRifa,
        'GET /entorno': () => ({ cuerpo: { entorno: 'ensayo', es_ensayo: true, pago_externo: true } }),
        [`GET /reservas/${RESERVA}/pagos/formulario`]: () => ({
          cuerpo: { dentro: true, pasarela: 'wompi', terminos_url: 'https://e.test/t', datos_url: 'https://e.test/d', llave_publica: 'pub_test', tarjetas_url: tarjetas, bancos: [{ codigo: '1', nombre: 'Banco' }] },
        }),
        [`POST /reservas/${RESERVA}/pagos`]: (l) => {
          pagos.push(l.cuerpo);
          return { estado: 201, cuerpo: { referencia: 'PAG-0010', estado: 'pendiente', url_pasarela: '' } };
        },
        [`GET /reservas/${RESERVA}/resultado`]: () => ({
          cuerpo:
            ++consultas % 3
              ? { reserva_id: RESERVA, rifa_codigo: MOTO, tipo: 'confirmando_pago', titulo: 'Estamos confirmando tu pago', textos: [], url_banco: pagos.length === 1 ? 'https://banco.test/aprobar' : null }
              : { reserva_id: RESERVA, rifa_codigo: MOTO, tipo: 'pago_fallido', titulo: 'El pago no se completó', textos: ['No pasó.'] },
        }),
        'POST /v1/tokens/cards': () => ({ estado: 201, cuerpo: { data: { id: 'tok_test_1' } } }),
      },
      { token: () => TOKEN, abrirPasarela: async (u) => void abiertas.push(u) },
    );
    const pse = (await repo.formularioPago(RESERVA, 'pse'))!;
    await repo.pagar(RESERVA, 'pse', { cobro: { formulario: pse, campos: { ...COBRO_VACIO, banco: '1', acepta: true } } });
    expect(abiertas).toEqual(['https://banco.test/aprobar']);
    await repo.pagar(RESERVA, 'tarjeta', { cobro: { formulario: pse, campos: { ...COBRO_VACIO, numero: '4242 4242 4242 4242', vence: '12/39', cvv: '123', nombre: 'Laura Prueba', cuotas: 3, acepta: true } } });
    expect(pagos).toEqual([
      { medio: 'pse', cobro: { pasarela: 'wompi', acepta: true, cuotas: 1, persona: 'natural', banco: '1' } },
      { medio: 'tarjeta', cobro: { pasarela: 'wompi', acepta: true, cuotas: 3, persona: 'natural', token: 'tok_test_1' } },
    ]);
    expect(JSON.stringify(llamadas.filter((l) => !l.ruta.includes('tokens/cards')))).not.toMatch(/4242/);
    expect(abiertas).toHaveLength(1);
  });

  it('con Daviplata pide el código, dice si no es y espera cómo quedó', async () => {
    const entregados: unknown[] = [];
    let otros = 0;
    const base = { reserva_id: RESERVA, rifa_codigo: MOTO, textos: ['No pasó.'], referencia_intento: 'PAG-0011' };
    const esperando = { ...base, tipo: 'confirmando_pago', titulo: 'Estamos confirmando tu pago' };
    const { repo } = repoCon(
      {
        ...rutasRifa,
        'GET /entorno': () => ({ cuerpo: { entorno: 'ensayo', es_ensayo: true, pago_externo: true } }),
        [`GET /reservas/${RESERVA}/pagos/formulario`]: () => ({
          cuerpo: { dentro: true, pasarela: 'wompi', terminos_url: 'https://e.test/t', datos_url: 'https://e.test/d', bancos: [], documento: 'C.C. *4821' },
        }),
        [`POST /reservas/${RESERVA}/pagos`]: () => ({ estado: 201, cuerpo: { referencia: 'PAG-0011', estado: 'pendiente', url_pasarela: '' } }),
        [`GET /reservas/${RESERVA}/resultado`]: () => ({ cuerpo: entregados.length < 2 ? { ...esperando, pide_codigo: true } : { ...base, tipo: 'pago_fallido', titulo: 'El pago no se completó' } }),
        [`POST /reservas/${RESERVA}/pagos/codigo`]: (l) => {
          entregados.push(l.cuerpo);
          return entregados.length === 1 ? { estado: 422, cuerpo: error('CODIGO_DEL_PAGO', 'Ese no es. Te queda 1 intento.', { quedan: 1 }) } : { cuerpo: { ...esperando, pide_codigo: false } };
        },
        [`POST /reservas/${RESERVA}/pagos/codigo/otro`]: () => (otros++, { estado: 204 }),
      },
      { token: () => TOKEN },
    );
    const formulario = (await repo.formularioPago(RESERVA, 'daviplata'))!;
    expect(formulario.documento).toBe('C.C. *4821');
    expect(await repo.pagar(RESERVA, 'daviplata', { cobro: { formulario, campos: { ...COBRO_VACIO, acepta: true } } })).toEqual({ estado: 'codigo', referencia: 'PAG-0011' });
    await expect(repo.entregarCodigoPago(RESERVA, '123456')).rejects.toMatchObject({ codigo: 'codigo_invalido', message: 'Ese no es. Te queda 1 intento.' });
    await repo.pedirOtroCodigoPago(RESERVA);
    expect(otros).toBe(1);
    expect(await repo.entregarCodigoPago(RESERVA, '574829')).toMatchObject({ estado: 'rechazado', referencia: 'PAG-0011' });
    expect(entregados).toEqual([{ codigo: '123456' }, { codigo: '574829' }]);
  });

  it('simula el rechazo con la pasarela de ensayo (C8)', async () => {
    const { repo, ingresar, decision } = compra();
    ingresar();
    await repo.reservar(MOTO, ['0700']);
    expect(await repo.pagar(RESERVA, 'tarjeta', { simularRechazo: true })).toEqual({
      estado: 'rechazado',
      motivo: 'La pasarela de pagos rechazó el pago. No se hizo ningún cobro.',
      referencia: 'PG-83CYU673D4',
    });
    expect(decision()).toBe('rechazado');
  });

  it('cancela la reserva', async () => {
    const { repo, llamadas } = compra();
    await repo.reservar(MOTO, ['0700']);
    await repo.liberarReserva(RESERVA);
    expect(llamadas.at(-1)).toMatchObject({ metodo: 'DELETE', ruta: `/reservas/${RESERVA}` });
  });

  it('no pide DELETE de una reserva que ya no está vigente (pagada, cancelada o vencida)', async () => {
    const { repo, llamadas, ingresar, ponerEstado } = compra();
    ingresar();
    await repo.reservar(MOTO, ['0700']);
    ponerEstado('cancelada');
    await repo.liberarReserva(RESERVA);
    expect(llamadas.at(-1)).toMatchObject({ metodo: 'GET', ruta: `/reservas/${RESERVA}` });
    expect(llamadas.some((l) => l.metodo === 'DELETE')).toBe(false);
  });

  it('un número vendido da no_disponible con los números', async () => {
    const { repo } = compra();
    const e = await repo.reservar(MOTO, ['0001']).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErrorDatos);
    expect(e).toMatchObject({ codigo: 'no_disponible', message: 'El 0001 ya se vendió.' });
    expect((e as ErrorDatos).detalle).toMatchObject({ codigoApi: 'NUMEROS_NO_DISPONIBLES', numeros: ['0001'] });
  });
});

describe('errores', () => {
  it('traduce los códigos estables de ERRORES.md y conserva el original', () => {
    const casos: [number, string, string][] = [
      [404, 'RIFA_NO_ENCONTRADA', 'no_encontrado'],
      [404, 'BOLETO_NO_ENCONTRADO', 'no_encontrado'],
      [401, 'NO_AUTENTICADO', 'sin_sesion'],
      [409, 'RESERVA_VENCIDA', 'reserva_vencida'],
      [409, 'VENTAS_CERRADAS', 'no_disponible'],
      [422, 'LIMITE_NUMEROS', 'no_disponible'],
      [409, 'SORTEO_NO_PROGRAMADO', 'no_encontrado'],
      [422, 'NUMERO_FUERA_DE_RANGO', 'rango_invalido'],
      [422, 'BLOQUES_DEMASIADOS', 'rango_invalido'],
      [422, 'RANGO_INCOMPLETO', 'rango_invalido'],
      [409, 'DATOS_NOMINATIVOS', 'datos_nominativos'],
      [409, 'CUENTA_CON_BOLETOS', 'cuenta_con_boletos'],
      [409, 'CUENTA_CON_RIFAS', 'cuenta_con_rifas'],
      [409, 'DESTINO_EN_USO', 'destino_en_uso'],
      [400, 'CODIGO_INCORRECTO', 'codigo_invalido'],
      [400, 'CODIGO_VENCIDO', 'codigo_invalido'],
      [429, 'DEMASIADAS_CONSULTAS', 'demasiadas_consultas'],
      [429, 'ESPERA_PARA_REENVIAR', 'demasiadas_consultas'],
      [422, 'SMS_RECHAZADO', 'codigo_no_enviado'],
      [503, 'SMS_NO_ENVIADO', 'codigo_no_enviado'],
      [422, 'ALIAS_INVALIDO', 'desconocido'],
    ];
    for (const [estado, codigo, esperado] of casos) {
      const e = errorHttp(estado, error(codigo, 'Mensaje de la API.', { campo: 'x' }));
      expect(e.codigo, codigo).toBe(esperado);
      expect(e.message).toBe('Mensaje de la API.');
      expect(e.detalle).toEqual({ estado, codigoApi: codigo, codigo, detalles: { campo: 'x' } });
    }
    expect(errorHttp(500, 'texto')).toMatchObject({ codigo: 'desconocido' });
    expect(errorHttp(429, null)).toMatchObject({ codigo: 'demasiadas_consultas' });
  });

  it('404, 401, reserva vencida y sin red', async () => {
    let token: string | null = TOKEN;
    const { repo } = repoCon(
      {
        'GET /boletos': () => sinSesion,
        [`GET /reservas/${RESERVA}`]: () => ({ estado: 409, cuerpo: error('RESERVA_VENCIDA', 'Tu reserva venció.') }),
        [`POST /reservas/${RESERVA}/pagos`]: () => ({ estado: 409, cuerpo: error('RESERVA_VENCIDA', 'Tu reserva venció.') }),
        'GET /rifas/RF-99999': () => ({ estado: 404, cuerpo: error('RIFA_NO_ENCONTRADA', 'No encontramos esa rifa.') }),
      },
      { token: () => token, guardarToken: (t) => (token = t) },
    );
    await expect(repo.rifa('RF-99999')).rejects.toMatchObject({ codigo: 'no_encontrado', message: 'No encontramos esa rifa.' });
    await expect(repo.reserva(RESERVA)).rejects.toMatchObject({ codigo: 'reserva_vencida' });
    expect(await repo.pagar(RESERVA, 'pse')).toEqual({ estado: 'reserva_vencida' });
    await expect(repo.boletos()).rejects.toMatchObject({ codigo: 'sin_sesion' });
    expect(token).toBeNull();

    const sinRed = crearRepositorioApi({ baseUrl: 'http://api.prueba', fetch: () => Promise.reject(new TypeError('fetch failed')) });
    await expect(sinRed.rifas()).rejects.toMatchObject({ codigo: 'sin_conexion' });
    await expect(sinRed.conteos(MOTO)).rejects.toMatchObject({ codigo: 'sin_conexion' });
  });
});

describe('sin datos de ejemplo', () => {
  it('no falta nada por conectar', async () => {
    const { repo, llamadas } = repoCon({});
    expect(repo.faltantes).toEqual([]);
    expect(llamadas).toHaveLength(0);
  });

  it('los ids de ejemplo no existen en la API', async () => {
    const { repo } = repoCon({});
    await expect(repo.rifa('moto-yamaha-mt03')).rejects.toMatchObject({ codigo: 'no_encontrado' });
    await expect(repo.rifador('motos-del-valle')).rejects.toMatchObject({ codigo: 'no_encontrado' });
  });

  it('arma la línea de tiempo de la rifa con su ficha', async () => {
    const { repo } = repoCon(rutasRifa);
    const linea = await repo.lineaTiempo(MOTO);
    expect(linea.map((e) => [e.titulo, e.hecho])).toEqual([
      ['Cierre de ventas', false],
      ['Sorteo', false],
      ['Resultado', false],
      ['Entrega del premio', false],
    ]);
    expect(linea[0]?.fecha).toBe('2027-01-15T20:00:00-05:00');
  });
});

describe('verificador público (C15)', () => {
  it('lleva la verificación al dominio con los campos nuevos, sin leer textos', async () => {
    const { repo } = repoCon({ 'GET /verificador/CLV-0427-7KQ2': () => ({ cuerpo: verificacion }) });
    const r = await repo.verificarBoleto('clv-0427-7kq2');
    expect(r.valido).toBe(true);
    if (!r.valido) return;
    expect(r.boleto).toEqual({
      numero: '0427',
      titular: 'Laura R.',
      codigo: 'CLV-0427-7KQ2',
      codigoCorto: 'CLV-0427-7KQ2',
      estado: 'en_venta',
      compradoEn: '2026-11-30T09:12:00-05:00',
    });
    expect(r.rifa).toMatchObject({
      id: MOTO,
      nombre: 'Moto Yamaha MT-03 2027',
      loteria: 'Medellín',
      fechaSorteo: '2027-01-15T23:00:00-05:00',
      cierreVentas: '2027-01-15T20:00:00-05:00',
      cantidadBoletos: 1000,
      vendidos: 645,
      estado: 'en_venta',
      cifras: 4,
      reglaSorteo: { cifrasQueCuentan: 3, usaSerie: false },
      garantias: { autorizacion: 'Res. 0000 de 2026' },
    });
    expect(r.rifa.resultado).toBeUndefined();
    expect(r.historial[0]).toEqual({ fecha: '2026-11-20T10:00:00-05:00', titulo: 'Rifa autorizada', hecho: true });
    expect(r.historial.at(-1)).toEqual({ fecha: '', titulo: 'Resultado', hecho: false });
    expect(r.anulacion).toBeUndefined();
  });

  it('trae el resultado confirmado y el anulado con su fecha', async () => {
    const { repo } = repoCon({
      'GET /verificador/CLV-0058-3MZ8': () => ({
        cuerpo: {
          ...verificacion,
          estado_boleto: 'ganador',
          estado_rifa: 'sorteada',
          resultado_sorteo: {
            numero_premio_mayor: '4058',
            serie: '117',
            numero_ganador: 58,
            numero_ganador_texto: '0058',
            confirmado_en: '2026-11-27T09:00:00-05:00',
          },
        } satisfies C.Verificacion,
      }),
      'GET /verificador/CLV-0311-9TX4': () => ({
        cuerpo: {
          ...verificacion,
          resultado: 'anulado',
          codigo: 'CLV-0311-9TX4',
          anulado_en: '2026-11-25T09:15:00-05:00',
          motivo_anulacion: 'Se revirtió el pago.',
        } satisfies C.Verificacion,
      }),
    });
    const ganador = await repo.verificarBoleto('CLV-0058-3MZ8');
    expect(ganador.valido && ganador.boleto.estado).toBe('ganador');
    expect(ganador.valido && ganador.rifa.resultado).toMatchObject({
      rifaId: MOTO,
      premioMayor: '4058',
      serie: '117',
      numeroGanador: '0058',
      confirmadoEn: '2026-11-27T09:00:00-05:00',
    });
    const r = await repo.verificarBoleto('CLV-0311-9TX4');
    expect(r.valido && r.boleto.estado).toBe('anulado');
    expect(r.valido && r.anulacion).toEqual({ fecha: '2026-11-25T09:15:00-05:00', motivo: 'Se revirtió el pago.' });
  });

  it('distingue formato y código inexistente', async () => {
    const { repo } = repoCon({
      'GET /verificador/XX': () => ({ estado: 422, cuerpo: error('CODIGO_INVALIDO', 'Escribe el código completo.') }),
      'GET /verificador/CLV-0000-ZZZZ': () => ({ estado: 404, cuerpo: error('CODIGO_NO_ENCONTRADO', 'No encontramos ese código.') }),
    });
    expect(await repo.verificarBoleto('xx')).toEqual({ valido: false, motivo: 'formato' });
    expect(await repo.verificarBoleto('CLV-0000-ZZZZ')).toEqual({ valido: false, motivo: 'no_existe' });
  });
});
