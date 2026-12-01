/**
 * Mapeo entre el contrato de la API (`contrato.ts`, generado) y los tipos del dominio (`../tipos`).
 * Funciones puras: no piden nada a la red.
 *
 * - Dinero: el contrato manda pesos enteros.
 * - Fechas: desde la segunda ronda, toda fecha llega en ISO con la zona de Colombia (`-05:00`): pasan tal cual.
 * - Números de boleto: el contrato los manda como enteros y como texto con las cifras de la rifa.
 * - Ids: las rifas son «RF-…» y los rifadores «US-…» (los códigos públicos de la API).
 *
 * Las ayudas viejas de textos y zonas (`fechaColombia`, `fechaDeTexto`, `pesosDeTexto`, `datoDe`,
 * `categoriaDe`, `idRifador`) siguen exportadas para quien las use, pero el mapeo ya no las necesita.
 */
import type * as C from './contrato';
import { ErrorDatos, type DatosRegistro, type FiltroRifas, type TamanoRifa } from '../repositorio';
import {
  CATEGORIAS,
  type Boleto,
  type CatalogoCategorias,
  type Categoria,
  type Comprador,
  type Comprobante,
  type ConteosRifa,
  type EstadoBoleto,
  type EstadoNumero,
  type EstadoRifa,
  type EventoLinea,
  type FechaISO,
  type Garantias,
  type Id,
  type Loteria,
  type Numero,
  type Pesos,
  type PreferenciasNotificacion,
  type Reserva,
  type ResultadoPago,
  type ResultadoSorteo,
  type Rifa,
  type Rifador,
  type VerificacionBoleto,
} from '../tipos';
import { cifrasDe, numeroBoleto } from '../logica/formato';
import { DURACION_RESERVA_MS, reglaSorteo } from '../logica/reserva';
import { formatoCelular } from '../logica/validaciones';

// ---- Fechas --------------------------------------------------------------------------------

const ZONA_COLOMBIA_MS = -5 * 60 * 60 * 1000;
const dos = (n: number) => String(n).padStart(2, '0');

/**
 * Cualquier ISO con zona («…Z», «…+00:00», «…-05:00») → ISO con la zona de Colombia, sin fracciones.
 * @deprecated La API ya manda `-05:00`; el mapeo no la usa (solo para calcular una fecha que la API no trae).
 */
export function fechaColombia(valor: string): FechaISO {
  const ms = Date.parse(valor);
  if (Number.isNaN(ms)) throw new ErrorDatos('desconocido', `Fecha no válida en la respuesta de la API: ${valor}`);
  const d = new Date(ms + ZONA_COLOMBIA_MS);
  return (
    `${d.getUTCFullYear()}-${dos(d.getUTCMonth() + 1)}-${dos(d.getUTCDate())}` +
    `T${dos(d.getUTCHours())}:${dos(d.getUTCMinutes())}:${dos(d.getUTCSeconds())}-05:00`
  );
}

/** @deprecated Ver `fechaColombia`. */
export function fechaColombiaOpcional(valor: string | null | undefined): FechaISO | undefined {
  return valor ? fechaColombia(valor) : undefined;
}

/** Día de Colombia (AAAA-MM-DD) de un ISO cualquiera, para los filtros de fecha del contrato. */
export function diaColombia(valor: string): string {
  return fechaColombia(valor).slice(0, 10);
}

/** Fecha de la API tal cual (ya viene con `-05:00`); vacía si no llega. */
export function fechaApi(valor: string | null | undefined): FechaISO {
  return valor ?? '';
}

/**
 * Primera fecha «dd/mm/aaaa» (y hora «hh:mm» si la sigue) dentro de un texto.
 * @deprecated La API ya manda las fechas en ISO; el mapeo no lee fechas de los textos.
 */
export function fechaDeTexto(texto: string | null | undefined): FechaISO | undefined {
  const m = texto?.match(/(\d{2})\/(\d{2})\/(\d{4})(?:\D{1,5}(\d{2}):(\d{2}))?/);
  if (!m) return undefined;
  const [, dia, mes, anio, hora = '00', minuto = '00'] = m;
  return `${anio}-${mes}-${dia}T${hora}:${minuto}:00-05:00`;
}

// ---- Dinero y números ----------------------------------------------------------------------

/** Pesos enteros; lo que no sea número cuenta como 0. */
export function pesosDe(valor: number | null | undefined): Pesos {
  return typeof valor === 'number' && Number.isFinite(valor) ? Math.round(valor) : 0;
}

/**
 * «$ 80.000» → 80000.
 * @deprecated La API manda los valores en número; el mapeo no lee dinero de los textos.
 */
export function pesosDeTexto(texto: string | null | undefined): Pesos {
  const cifras = texto?.replace(/\D/g, '') ?? '';
  return cifras ? Number(cifras) : 0;
}

/** Número de boleto en texto («0427») → entero; `rango_invalido` si no son cifras. */
export function enteroDeNumero(numero: string): number {
  const limpio = numero.trim();
  if (!/^\d+$/.test(limpio)) throw new ErrorDatos('rango_invalido', 'Escribe solo cifras.', { numero });
  return Number(limpio);
}

/** Cifras con que se escribe un número en una rifa (nunca menos de cuatro). */
export function cifrasRifa(cantidad: number | null | undefined): number {
  return cifrasDe(cantidad && cantidad > 0 ? cantidad : 10000);
}

export function textoNumero(n: number, cifras: number): string {
  return numeroBoleto(n, cifras);
}

// ---- Lotería, categoría y estados ----------------------------------------------------------

const LOTERIAS: Record<string, Loteria> = {
  medellin: 'Medellín',
  manizales: 'Manizales',
  bogota: 'Bogotá',
  boyaca: 'Boyacá',
};

function sinTildes(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Código del contrato («medellin») o nombre («Lotería de Medellín», «Medellín») → lotería del dominio. */
export function loteriaDe(valor: { codigo?: string; nombre?: string } | string | null | undefined): Loteria {
  const texto = typeof valor === 'string' ? valor : (valor?.codigo ?? valor?.nombre ?? '');
  const clave = sinTildes(texto).toLowerCase().replace(/^loteria de(l)?\s+/, '').trim();
  const loteria = LOTERIAS[clave] ?? Object.entries(LOTERIAS).find(([k]) => clave.includes(k))?.[1];
  // El dominio solo conoce cuatro loterías; otra se muestra con su nombre tal cual.
  return loteria ?? (texto.replace(/^Lotería de(l)?\s+/, '') as Loteria);
}

/** Lotería del dominio → código del contrato («Medellín» → «medellin»). */
export function codigoLoteria(loteria: Loteria): string {
  return sinTildes(loteria).toLowerCase();
}

/**
 * Categorías de la primera ronda → categorías del dominio.
 * @deprecated Desde la segunda ronda la API manda el grupo (`grupo_nombre`); ya no se traduce a mano.
 */
const CATEGORIA_DOMINIO: Record<string, Categoria> = {
  motos: 'Motos',
  carros: 'Carros',
  celulares: 'Tecnología',
  'computadores y tecnologia': 'Tecnología',
  tecnologia: 'Tecnología',
  electrodomesticos: 'Electrodomésticos',
  'hogar y muebles': 'Hogar',
  hogar: 'Hogar',
  'bicicletas y deporte': 'Deportes y bicicletas',
  'deportes y bicicletas': 'Deportes y bicicletas',
  'instrumentos musicales': 'Instrumentos musicales',
  viajes: 'Viajes',
  videojuegos: 'Videojuegos',
  herramientas: 'Herramientas',
};

/** @deprecated Ver `CATEGORIA_DOMINIO`; se usa solo si la API no manda el grupo. */
export function categoriaDe(api: string | null | undefined): Categoria {
  const clave = sinTildes(api ?? '').toLowerCase().trim();
  return CATEGORIA_DOMINIO[clave] ?? (CATEGORIAS.find((c) => sinTildes(c).toLowerCase() === clave) ?? 'Tecnología');
}

/** @deprecated La API filtra por grupo (`grupo=`): ya no hace falta traducir categorías en el cliente. */
export function categoriasApi(categoria: Categoria, disponibles: readonly string[]): string[] {
  return disponibles.filter((c) => categoriaDe(c) === categoria);
}

/** Lista única de categorías del contrato → la del dominio. */
export function catalogoCategoriasDe(c: C.CatalogoCategorias): CatalogoCategorias {
  return {
    categorias: c.categorias.map((x) => ({
      codigo: x.codigo,
      nombre: x.nombre,
      grupo: x.grupo,
      grupoNombre: x.grupo_nombre,
      estado: x.estado,
      disponibleParaCrear: x.disponible_para_crear,
    })),
    grupos: c.grupos.map((g) => ({ codigo: g.codigo, nombre: g.nombre, categorias: [...g.categorias] })),
  };
}

/**
 * Nombre del grupo (la `categoria` del dominio, «Tecnología») a partir de un código de grupo o de
 * categoría («tecnologia», «celulares»), con la lista única. `undefined` si no está en la lista.
 */
export function grupoNombreDe(catalogo: CatalogoCategorias | null | undefined, codigo: string | null | undefined): string | undefined {
  if (!catalogo || !codigo) return undefined;
  return (
    catalogo.grupos.find((g) => g.codigo === codigo)?.nombre ??
    catalogo.categorias.find((c) => c.codigo === codigo)?.grupoNombre
  );
}

/** Estado de la rifa en el contrato → lo que ve el comprador. */
export function estadoRifaDe(api: string): EstadoRifa {
  switch (api) {
    case 'en_venta':
      return 'en_venta';
    case 'sorteada':
    case 'premio_entregado':
    case 'liquidada':
      return 'sorteada';
    case 'cancelada':
    case 'rechazada':
      return 'cancelada';
    default:
      // ventas_cerradas, ganador_no_vendido y cualquier estado nuevo: todavía no hay ganador.
      return 'sorteo_pendiente';
  }
}

/** Estado de un boleto: clave de C9/C10 («en_venta», «ganador»…) o del talón («vigente»). */
export function estadoBoletoDe(clave: string, estadoRifa?: string): EstadoBoleto {
  switch (clave) {
    case 'en_venta':
    case 'sorteo_pendiente':
    case 'ganador':
    case 'no_ganador':
      return clave;
    case 'vigente':
      return estadoRifa === 'en_venta' ? 'en_venta' : 'sorteo_pendiente';
    default:
      return 'sorteo_pendiente';
  }
}

/** Celda del contrato → estado del dominio; lo propio («tuyo») gana sobre reservado o vendido. */
export function estadoNumeroDe(n: { estado: string; tuyo?: boolean }): EstadoNumero {
  if (n.tuyo) return 'tuyo';
  if (n.estado === 'reservado' || n.estado === 'vendido') return n.estado;
  return 'disponible';
}

export function numeroDe(n: C.NumeroConEstado, cifras: number): Numero {
  return { numero: n.texto || textoNumero(n.numero, cifras), estado: estadoNumeroDe(n) };
}

// ---- Garantías y comprobantes --------------------------------------------------------------

interface FilaSello {
  clave: string;
  titulo?: string;
  cumple: boolean;
  dato?: string | null;
}

function filasDeSello(sello: C.SelloSalida | Record<string, unknown> | null | undefined): FilaSello[] {
  const filas = (sello as { filas?: unknown } | null | undefined)?.filas;
  return Array.isArray(filas) ? (filas as FilaSello[]) : [];
}

/** Sello del contrato (filas con clave) → garantías del dominio. */
export function garantiasDe(sello: C.SelloSalida | Record<string, unknown> | null | undefined): Garantias {
  const filas = filasDeSello(sello);
  const fila = (clave: string) => filas.find((f) => f.clave === clave);
  const dato = (clave: string) => fila(clave)?.dato ?? '';
  return {
    rifadorVerificado: fila('rifador_verificado')?.cumple ?? false,
    premioVerificado: fila('premio_verificado')?.cumple ?? false,
    autorizacion: dato('autorizada'),
    poliza: dato('poliza_vigente'),
    polizaVigente: fila('poliza_vigente')?.cumple ?? false,
    derechos: dato('derechos_pagados'),
    derechosPagados: fila('derechos_pagados')?.cumple ?? false,
  };
}

/** Cuántas garantías tiene el sello completo (las cinco filas de C3). */
const GARANTIAS_COMPLETAS = 5;

/**
 * Garantías de una tarjeta de C1, que solo trae el resumen del sello («5 garantías · Res. 0000 de 2026»).
 * Con el sello completo, todo cumple; los números de póliza y comprobante quedan en la ficha (C2, C3).
 */
export function garantiasDeTarjeta(t: Pick<C.TarjetaRifa, 'sello' | 'rifador'>): Garantias {
  const [cuantas = '', autorizacion = ''] = t.sello.split('·').map((p) => p.trim());
  const completo = Number(cuantas.replace(/\D/g, '')) >= GARANTIAS_COMPLETAS;
  return {
    rifadorVerificado: t.rifador.verificado,
    premioVerificado: completo,
    autorizacion,
    poliza: '',
    polizaVigente: completo,
    derechos: '',
    derechosPagados: completo,
  };
}

const TIPO_COMPROBANTE: Record<string, Comprobante['tipo']> = {
  rifador_verificado: 'rifador',
  premio_verificado: 'premio',
  autorizada: 'autorizacion',
  poliza_vigente: 'poliza',
  derechos_pagados: 'derechos',
};

/** Fila de C3 → comprobante del dominio. El contrato no trae documento (PDF) del comprobante. */
export function comprobanteDe(fila: C.GarantiaFila): Comprobante {
  return {
    id: fila.clave,
    tipo: TIPO_COMPROBANTE[fila.clave] ?? 'autorizacion',
    titulo: fila.titulo,
    datos: fila.comprobante.map((d) => ({ rotulo: d.etiqueta, valor: d.valor })),
  };
}

// ---- Rifador y rifa ------------------------------------------------------------------------

/**
 * Id inventado a partir del nombre («motos-del-valle-s-a-s»).
 * @deprecated Desde la segunda ronda el id del rifador es su código público de la API («US-200005»).
 */
export function idRifador(nombre: string): Id {
  return sinTildes(nombre)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function inicialesDe(nombre: string): string {
  const palabras = nombre
    .replace(/\bS\.?\s?A\.?\s?S\.?$/i, '')
    .split(/\s+/)
    .filter((p) => /^[\p{L}\d]/u.test(p) && !/^(de|del|la|las|los|y)$/i.test(p));
  return palabras
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');
}

/** Rifador de la ficha; `id` es su código público («US-200005»), el de la ficha si el bloque no lo trae. */
export function rifadorDe(r: C.RifadorFicha, id?: string | null): Rifador {
  return {
    id: r.id ?? id ?? '',
    nombre: r.nombre,
    alias: r.nombre,
    iniciales: inicialesDe(r.nombre),
    ciudad: r.ciudad ?? '',
    verificado: r.verificado,
    enCloverDesde: r.en_clover_desde ?? '',
    descripcion: '',
    rifasRealizadas: r.rifas_realizadas,
    premiosEntregados: r.premios_entregados,
    seguidores: 0,
  };
}

/** Lo de la lista única que va en la rifa: código de categoría, grupo y su nombre (la `categoria`). */
function categoriaDeRifa(
  codigo: string | null | undefined,
  grupo: string | null | undefined,
  grupoNombre: string | null | undefined,
  nombreCategoria: string | null | undefined,
): Pick<Rifa, 'categoria' | 'categoriaCodigo' | 'grupo' | 'grupoNombre'> {
  const nombre = grupoNombre ?? categoriaDe(nombreCategoria);
  return {
    categoria: nombre as Categoria,
    ...(codigo ? { categoriaCodigo: codigo } : {}),
    ...(grupo ? { grupo } : {}),
    grupoNombre: nombre,
  };
}

/**
 * Ficha de C2 (y su resultado, si ya se jugó) → rifa del dominio.
 * `catalogo`: la lista única, para el nombre del grupo (la ficha trae su código).
 */
export function rifaDe(f: C.FichaSalida, resultado?: ResultadoSorteo, catalogo?: CatalogoCategorias | null): Rifa {
  const cantidad = f.conteos.emitidos;
  const reglaLocal = reglaSorteo(cantidad);
  const cuentan = f.cifras_ganadoras ?? f.sorteo.cifras ?? reglaLocal.cifrasQueCuentan;
  const rifa: Rifa = {
    id: f.codigo,
    nombre: f.nombre ?? '',
    ...categoriaDeRifa(f.categoria_codigo, f.grupo, grupoNombreDe(catalogo, f.grupo ?? f.categoria_codigo), f.categoria),
    descripcion: f.descripcion ?? '',
    valorPremio: pesosDe(f.valor_premio),
    precioBoleto: pesosDe(f.precio),
    cantidadBoletos: cantidad,
    cifras: f.ancho_numero ?? cifrasRifa(cantidad),
    reglaSorteo: {
      cifrasQueCuentan: cuentan,
      usaSerie: f.usa_serie ?? cuentan > 4,
      descripcion: f.sorteo.como_se_elige ?? reglaLocal.descripcion,
    },
    vendidos: f.conteos.vendidos,
    reservados: f.conteos.reservados,
    loteria: loteriaDe(f.sorteo.loteria),
    fechaSorteo: fechaApi(f.sorteo.fecha_sorteo),
    cierreVentas: fechaApi(f.sorteo.cierre_ventas_en),
    estado: estadoRifaDe(f.estado),
    rifadorId: f.rifador_id ?? f.rifador.id ?? '',
    rifadorNombre: f.rifador.nombre,
    rifadorVerificado: f.rifador.verificado,
    garantias: garantiasDe(f.sello),
    // El dominio guarda cada regla como una frase; el contrato, con título y texto.
    reglas: f.reglas.map((r) => r.texto),
    preguntas: f.preguntas ?? 0,
  };
  if (resultado) rifa.resultado = resultado;
  return rifa;
}

/**
 * Tarjeta de C1 → rifa del dominio, sin pedir la ficha. La tarjeta no trae descripción ni reglas
 * (quedan vacías) y del sello solo el resumen (`garantiasDeTarjeta`); la ficha (`rifa`) las trae completas.
 */
export function rifaDeTarjeta(t: C.TarjetaRifa): Rifa {
  const cantidad = t.cantidad ?? t.vendidos + t.disponibles + (t.reservados ?? 0);
  return {
    id: t.codigo,
    nombre: t.nombre ?? '',
    ...categoriaDeRifa(t.categoria_codigo, t.grupo, t.grupo_nombre, t.categoria),
    descripcion: '',
    valorPremio: pesosDe(t.valor_premio),
    precioBoleto: pesosDe(t.precio),
    cantidadBoletos: cantidad,
    cifras: cifrasRifa(cantidad),
    reglaSorteo: reglaSorteo(cantidad),
    vendidos: t.vendidos,
    reservados: t.reservados ?? 0,
    loteria: loteriaDe(t.loteria),
    fechaSorteo: fechaApi(t.fecha_sorteo),
    cierreVentas: fechaApi(t.cierre_ventas_en),
    estado: estadoRifaDe(t.estado ?? 'en_venta'),
    rifadorId: t.rifador_id ?? t.rifador.id ?? '',
    rifadorNombre: t.rifador.nombre,
    rifadorVerificado: t.rifador.verificado,
    garantias: garantiasDeTarjeta(t),
    reglas: [],
    preguntas: 0,
  };
}

/** Resultado de C11; `null` mientras no esté confirmado. */
export function resultadoDe(r: C.ResultadoPublico): ResultadoSorteo | null {
  if (r.estado !== 'confirmado' || !r.numero_ganador) return null;
  const resultado: ResultadoSorteo = {
    rifaId: r.rifa_codigo,
    fechaSorteo: fechaApi(r.fecha_sorteo),
    loteria: loteriaDe(r.loteria),
    premioMayor: r.numero_premio_mayor ?? '',
    numeroGanador: r.numero_ganador,
    vendidosAlCierre: r.boletos_vendidos ?? 0,
    confirmadoEn: fechaApi(r.confirmado_en),
    fuentes: r.fuentes.map((f) => ({ rotulo: f.nombre_fuente, valor: f.evidencia_ref })),
  };
  if (r.serie) resultado.serie = r.serie;
  return resultado;
}

// ---- Disponibilidad en vivo ----------------------------------------------------------------

/** Conteos en vivo del contrato (`/conteos` o el evento `conteos`) → los del dominio. */
export function conteosDe(c: C.ConteosEnVivo): ConteosRifa {
  const conteos: ConteosRifa = {
    rifaId: c.rifa_codigo,
    estado: estadoRifaDe(c.estado),
    ventasAbiertas: c.ventas_abiertas,
    emitidos: c.emitidos,
    disponibles: c.disponibles,
    reservados: c.reservados,
    vendidos: c.vendidos,
    porcentajeVendido: c.porcentaje_vendido,
    disponiblesTexto: c.disponibles_texto,
    version: c.version,
    actualizadoEn: fechaApi(c.actualizado_en),
  };
  if (c.en_vivo) conteos.enVivo = c.en_vivo;
  return conteos;
}

// ---- Filtros del catálogo ------------------------------------------------------------------

const TRAMOS: Record<TamanoRifa, [number, number]> = {
  hasta_100: [1, 100],
  hasta_1000: [101, 1000],
  hasta_10000: [1001, 10000],
  mas_de_10000: [10001, Number.POSITIVE_INFINITY],
};

export function enTramo(cantidad: number, tamano: TamanoRifa): boolean {
  const [desde, hasta] = TRAMOS[tamano];
  return cantidad >= desde && cantidad <= hasta;
}

/** Orden del dominio → orden del contrato. Sin orden, el del servidor. */
export function ordenApi(orden: FiltroRifas['orden']): string | undefined {
  switch (orden) {
    case 'sorteo_cercano':
      return 'sorteo_cercano';
    case 'precio_menor':
      return 'precio';
    case 'recientes':
      return 'recientes';
    case 'mas_vendidas':
      return 'mas_vendidas';
    case 'recomendadas':
      return 'recomendadas';
    default:
      return undefined;
  }
}

/**
 * Parámetros de consulta de `GET /rifas` (sin paginación). El servidor filtra todo: grupo (código o
 * nombre: «Tecnología» = Celulares + Computadores), categorías, tramo de cantidad y orden.
 */
export function consultaCatalogo(filtro: FiltroRifas): Record<string, string | number> {
  const q: Record<string, string | number> = {};
  const busqueda = filtro.busqueda?.trim();
  if (busqueda) q.q = busqueda;
  const grupo = filtro.grupo ?? (filtro.categoria && filtro.categoria !== 'Todas' ? filtro.categoria : undefined);
  if (grupo) q.grupo = grupo;
  if (filtro.categorias && filtro.categorias.length > 0) q.categorias = filtro.categorias.join(',');
  if (filtro.precioMinimo !== undefined) q.precio_min = filtro.precioMinimo;
  if (filtro.precioMaximo !== undefined) q.precio_max = filtro.precioMaximo;
  if (filtro.sorteoAntesDe) q.sorteo_hasta = diaColombia(filtro.sorteoAntesDe);
  if (filtro.sorteoDespuesDe) q.sorteo_desde = diaColombia(filtro.sorteoDespuesDe);
  if (filtro.loteria) q.loteria = codigoLoteria(filtro.loteria);
  const [tramoMin, tramoMax] = filtro.tamano ? TRAMOS[filtro.tamano] : [undefined, undefined];
  const minimo = filtro.cantidadMin ?? (filtro.cantidadMax === undefined ? tramoMin : undefined);
  const maximo = filtro.cantidadMax ?? (filtro.cantidadMin === undefined ? tramoMax : undefined);
  if (minimo !== undefined && minimo > 1) q.cantidad_min = minimo;
  if (maximo !== undefined && Number.isFinite(maximo)) q.cantidad_max = maximo;
  const orden = ordenApi(filtro.orden);
  if (orden) q.orden = orden;
  return q;
}

// ---- Cuenta --------------------------------------------------------------------------------

/** Usuario del contrato (`/usuarios/yo`) → comprador del dominio. Ciudad e intereses vienen en la cuenta. */
export function compradorDe(u: C.UsuarioPublico): Comprador {
  return {
    id: u.id,
    nombre: u.nombres ?? '',
    apellido: u.apellidos ?? '',
    alias: u.alias ?? u.nombre_publico,
    ciudad: '',
    correo: u.correo ?? '',
    celular: u.celular ? formatoCelular(u.celular.replace(/^\+57/, '')) : '',
    // «terminada en 4821» → «4821»
    documentoTerminaEn: (u.documento ?? '').replace(/\D/g, '').slice(-4),
    intereses: [],
    siguiendo: [],
    // El contrato no dice si declaró la mayoría de edad; con los datos completos, sí la declaró.
    mayorDeEdad: u.datos_completos,
  };
}

/** Cuenta de C16 (`/usuarios/yo/cuenta`) → comprador del dominio, con ciudad e intereses (grupos). */
export function compradorDeCuenta(c: C.CuentaSalida, catalogo?: CatalogoCategorias | null): Comprador {
  const intereses = [
    ...new Set(c.intereses.map((codigo) => grupoNombreDe(catalogo, codigo) ?? categoriaDe(codigo))),
  ] as Categoria[];
  return {
    id: c.id,
    nombre: c.nombres ?? '',
    apellido: c.apellidos ?? '',
    alias: c.alias ?? c.nombre_publico,
    ciudad: c.ciudad ?? '',
    correo: c.correo ?? '',
    celular: c.celular ? formatoCelular(c.celular.replace(/^\+57/, '')) : '',
    documentoTerminaEn: (c.documento ?? '').replace(/\D/g, '').slice(-4),
    intereses,
    siguiendo: [],
    mayorDeEdad: c.mayor_de_edad,
  };
}

/** Lo que la API no guarda de las preferencias (C16): se conserva en el dispositivo. */
export type PreferenciasLocales = Pick<PreferenciasNotificacion, 'canales' | 'correo'>;

/** Preferencias del contrato → las del dominio. `resultados` y `pasosPremio` siempre van activas. */
export function preferenciasDe(p: C.Preferencias, locales: PreferenciasLocales): PreferenciasNotificacion {
  return {
    mensajes: p.mensajes,
    canales: locales.canales,
    resultados: true,
    recordatorios: p.sorteos,
    novedades: p.novedades_rifas,
    pasosPremio: true,
    correo: locales.correo,
  };
}

/** Preferencias del dominio → cuerpo de `PUT /usuarios/yo/notificaciones`. */
export function preferenciasApi(p: PreferenciasNotificacion): C.PreferenciasEntrada {
  return { sorteos: p.recordatorios, resultados: true, novedades_rifas: p.novedades, mensajes: p.mensajes };
}

const TIPO_DOCUMENTO: Record<string, C.DatosComprador['tipo_documento']> = {
  cc: 'cc',
  ce: 'ce',
  ppt: 'ppt',
  pa: 'pasaporte',
  pasaporte: 'pasaporte',
};

/** Datos de C5 paso 3 → cuerpo de `PUT /usuarios/yo/datos`. */
export function datosCompradorDe(d: DatosRegistro): C.DatosComprador {
  const tipo = TIPO_DOCUMENTO[d.tipoDocumento.trim().toLowerCase()];
  if (!tipo) throw new ErrorDatos('desconocido', 'Elige el tipo de documento.', { tipoDocumento: d.tipoDocumento });
  return {
    nombres: d.nombre.trim(),
    apellidos: d.apellido.trim(),
    tipo_documento: tipo,
    numero_documento: d.documento.replace(/[\s.]/g, ''),
    mayor_de_edad: d.mayorDeEdad,
    acepta_terminos: d.aceptaTerminos,
    // El dominio no separa la autorización de datos: va con la aceptación de términos.
    autoriza_datos: d.aceptaTerminos,
  };
}

// ---- Reservas y compra ---------------------------------------------------------------------

/** Solo si la API no manda `creada_en`: el vencimiento menos la duración de la reserva. */
function creadaDesde(vence: FechaISO, minutos?: number): FechaISO {
  const duracion = minutos ? minutos * 60 * 1000 : DURACION_RESERVA_MS;
  return fechaColombia(new Date(Date.parse(vence) - duracion).toISOString());
}

export function reservaDeCreada(r: C.ReservaCreada, minutos?: number): Reserva {
  return {
    id: r.id,
    rifaId: r.rifa_codigo,
    numeros: r.numeros_texto,
    creadaEn: r.creada_en ?? creadaDesde(r.expira_en, minutos),
    vence: fechaApi(r.expira_en),
    total: pesosDe(r.total),
  };
}

export function reservaDeDetalle(r: C.DetalleReserva, minutos?: number): Reserva {
  return {
    id: r.id,
    rifaId: r.rifa.codigo,
    numeros: r.numeros.map((n) => n.texto),
    creadaEn: r.creada_en ?? creadaDesde(r.expira_en, minutos),
    vence: fechaApi(r.expira_en),
    total: pesosDe(r.total),
  };
}

/**
 * Valor de un rótulo de una lista rótulo-valor del contrato (sin distinguir mayúsculas).
 * @deprecated El mapeo ya no lee datos de los textos.
 */
export function datoDe(filas: readonly C.FilaDato[], rotulo: string): string | undefined {
  const buscado = sinTildes(rotulo).toLowerCase();
  return filas.find((f) => sinTildes(f.rotulo).toLowerCase() === buscado)?.valor;
}

/** «Laura Restrepo» → «Laura R.» (como sale el titular en el talón y en el verificador). */
export function titularCorto(nombre: string): string {
  const [primero = '', segundo] = nombre.trim().split(/\s+/);
  if (!segundo || /^\p{L}\.$/u.test(segundo)) return nombre.trim();
  return `${primero} ${segundo.charAt(0).toUpperCase()}.`;
}

/** Talón de C7/C10 → boleto del dominio. */
export function boletoDeTalon(
  t: C.Talon,
  extra: { estado?: EstadoBoleto; compradoEn?: FechaISO; valor?: Pesos; titular?: string } = {},
): Boleto {
  const boleto: Boleto = {
    id: t.id,
    rifaId: t.rifa_codigo,
    numero: t.numero_texto,
    titular: extra.titular ?? t.titular ?? '',
    compradoEn: extra.compradoEn ?? fechaApi(t.comprado_en),
    valor: extra.valor ?? pesosDe(t.valor),
    codigo: t.codigo_verificacion,
    estado: extra.estado ?? estadoBoletoDe(t.estado),
  };
  if (t.codigo_corto) boleto.codigoCorto = t.codigo_corto;
  return boleto;
}

/** Detalle de C10 → boleto del dominio. */
export function boletoDeDetalle(d: C.DetalleBoleto): Boleto {
  return boletoDeTalon(d.talon, {
    estado: estadoBoletoDe(d.estado.clave),
    compradoEn: fechaApi(d.comprado_en ?? d.talon.comprado_en),
    valor: pesosDe(d.valor ?? d.talon.valor),
  });
}

/** Boleto de la lista de C9 (`GET /boletos`), con el estado de su grupo. */
export function boletoDeLista(b: C.BoletoCompacto, g: C.GrupoBoletos): Boleto {
  const estadoGrupo = g.estado === 'otro' ? (b.estado ?? '') : g.estado;
  const boleto: Boleto = {
    id: b.id,
    rifaId: g.rifa.codigo,
    numero: b.numero_texto,
    titular: titularCorto(b.titular ?? ''),
    compradoEn: fechaApi(b.comprado_en),
    valor: pesosDe(b.precio_pagado),
    codigo: b.codigo_verificacion ?? '',
    estado: b.ganador ? 'ganador' : estadoBoletoDe(estadoGrupo, g.rifa.estado),
  };
  if (b.codigo_corto) boleto.codigoCorto = b.codigo_corto;
  return boleto;
}

/** Resultado de C7/C8 → resultado del pago; `null` mientras se confirma o la reserva sigue activa. */
/** `referencia`: la del pago que se acaba de crear, por si el resultado no trae `referencia_intento`. */
export function resultadoPagoDe(r: C.ResultadoCompra, referencia = ''): ResultadoPago | null {
  const ref = r.referencia_intento ?? referencia;
  switch (r.tipo) {
    case 'boletos_emitidos':
      return { estado: 'aprobado', boletos: (r.boletos ?? []).map((t) => boletoDeTalon(t)), referencia: ref };
    case 'pago_fallido':
    case 'reserva_cancelada':
      return { estado: 'rechazado', motivo: r.textos[0] ?? r.titulo, referencia: ref };
    case 'reserva_vencida':
      return { estado: 'reserva_vencida' };
    default:
      return null;
  }
}

// ---- Verificador público (C15) y línea de tiempo -------------------------------------------

export function eventoDe(p: C.PasoLineaTiempo): EventoLinea {
  return { fecha: fechaApi(p.fecha), titulo: p.titulo, hecho: p.estado === 'hecho' };
}

/** Resultado confirmado que trae el verificador → el del dominio. */
function resultadoDeVerificacion(v: C.Verificacion): ResultadoSorteo | undefined {
  const r = v.resultado_sorteo;
  if (!r?.numero_ganador_texto) return undefined;
  const resultado: ResultadoSorteo = {
    rifaId: v.rifa_codigo ?? '',
    fechaSorteo: fechaApi(v.fecha_sorteo),
    loteria: loteriaDe(v.loteria),
    premioMayor: r.numero_premio_mayor ?? '',
    numeroGanador: r.numero_ganador_texto,
    vendidosAlCierre: v.vendidos ?? 0,
    confirmadoEn: fechaApi(r.confirmado_en),
    fuentes: [],
  };
  if (r.serie) resultado.serie = r.serie;
  return resultado;
}

/** Verificación del contrato → la del dominio. Un boleto anulado llega como código existente con estado «anulado». */
export function verificacionDe(v: C.Verificacion): VerificacionBoleto {
  const cantidad = v.cantidad_boletos ?? 0;
  const cifras = v.ancho_numero ?? Math.max(4, v.numero_texto.length);
  const reglaLocal = cantidad > 0 ? reglaSorteo(cantidad) : undefined;
  const cuentan = v.cifras ?? reglaLocal?.cifrasQueCuentan ?? cifras;
  const anulado = v.resultado === 'anulado';
  const resultado = resultadoDeVerificacion(v);
  const boleto: Extract<VerificacionBoleto, { valido: true }>['boleto'] = {
    numero: v.numero_texto,
    titular: v.titular ?? '',
    codigo: v.codigo,
    estado: anulado ? 'anulado' : estadoBoletoDe(v.estado_boleto, v.estado_rifa),
    compradoEn: fechaApi(v.comprado_en),
  };
  if (v.codigo_corto) boleto.codigoCorto = v.codigo_corto;
  const verificacion: VerificacionBoleto = {
    valido: true,
    boleto,
    rifa: {
      id: v.rifa_codigo ?? '',
      nombre: v.rifa ?? '',
      loteria: loteriaDe(v.loteria),
      fechaSorteo: fechaApi(v.fecha_sorteo),
      cierreVentas: fechaApi(v.cierre_ventas_en),
      cantidadBoletos: cantidad,
      vendidos: v.vendidos ?? 0,
      estado: estadoRifaDe(v.estado_rifa),
      cifras,
      reglaSorteo: {
        cifrasQueCuentan: cuentan,
        usaSerie: v.usa_serie ?? cuentan > 4,
        descripcion: reglaLocal?.descripcion ?? (v.regla ? `Cuentan ${v.regla}.` : ''),
      },
      garantias: garantiasDe(v.sello),
      ...(resultado ? { resultado } : {}),
    },
    rifador: { nombre: v.rifador ?? '', verificado: v.rifador_verificado },
    historial: v.historial.map(eventoDe),
  };
  if (anulado) {
    verificacion.anulacion = {
      fecha: fechaApi(v.anulado_en),
      motivo: v.motivo_anulacion ?? v.anulado_texto ?? '',
    };
  }
  return verificacion;
}
