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
import type { Hallazgo, ListaHallada, RifadorHallado, RifaHallada } from '../logica/busqueda';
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
  type CampoLeido,
  type DatosJugador,
  type Departamento,
  type EstadoColjuegos,
  type EstadoRegistro,
  type FuenteLectura,
  type Genero,
  type LecturaDocumento,
  type Lugar,
  type MedioPago,
  type MedioPagoNorma,
  type CodigoColjuegosPago,
  type Municipio,
  type OrigenDato,
  type ParametrosCompra,
  type Reclamo,
  type ReclamoCuenta,
  type ReclamoCuentaDetalle,
  type EstadoPaso,
  type TipoIdentificacion,
  type Ubicacion,
  type VarianteReclamo,
  type VentasSuspendidas,
  type LugarVenta,
  type PremioRifa,
  type ComboReclamo,
  type DatoPremio,
  type EstadoPremioCombo,
  type GastosPremio,
  type TuLugar,
  type ViviendaReclamo,
  MEDIOS_PAGO,
} from '../tipos';
import { cifrasDe, miles, numeroBoleto } from '../logica/formato';
import { DURACION_RESERVA_MS, MAXIMO_NUMEROS, reglaSorteo } from '../logica/reserva';
import { formatoCelular, limpiarCelular } from '../logica/validaciones';
import { conTextos, franjaEnPalabras } from '../logica/parametros';
import { textoMunicipio } from '../logica/registro';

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
  tolima: 'Tolima',
  huila: 'Huila',
  valle: 'Valle',
};

function sinTildes(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Código del contrato («medellin») o nombre («Lotería de Medellín», «Medellín») → lotería del dominio. */
export function loteriaDe(valor: { codigo?: string; nombre?: string } | string | null | undefined): Loteria {
  const texto = typeof valor === 'string' ? valor : (valor?.nombre ?? valor?.codigo ?? '');
  const clave = sinTildes(texto).toLowerCase().replace(/^loteria de(l)?\s+/, '').trim();
  // Las rifas con número al azar llegan como «Número aleatorio»: aquí no tienen lotería.
  if (clave === 'numero aleatorio') return '' as Loteria;
  const loteria = LOTERIAS[clave] ?? Object.entries(LOTERIAS).find(([k]) => clave.includes(k))?.[1];
  // El dominio solo conoce unas loterías; otra se muestra con su nombre tal cual.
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
      // Recién pagado no llega el estado de la rifa: si se pudo comprar, está en venta.
      return estadoRifa === undefined || estadoRifa === 'en_venta' ? 'en_venta' : 'sorteo_pendiente';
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
  const numero: Numero = { numero: n.texto || textoNumero(n.numero, cifras), estado: estadoNumeroDe(n) };
  const norma = estadoColjuegosDe(n);
  if (norma) numero.estadoColjuegos = norma;
  if (n.tuyo && n.reserva_id) numero.reservaId = n.reserva_id;
  return numero;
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

/** «Respaldo RC-00142»: la entrega la respalda Clover, no una póliza. */
const esRespaldo = (dato: string): boolean => /respaldo|^RC-/i.test(dato);

/** Sello del contrato (filas con clave) → garantías del dominio. */
export function garantiasDe(sello: C.SelloSalida | Record<string, unknown> | null | undefined): Garantias {
  const filas = filasDeSello(sello);
  const fila = (clave: string) => filas.find((f) => f.clave === clave);
  const dato = (clave: string) => fila(clave)?.dato ?? '';
  return {
    rifadorVerificado: fila('rifador_verificado')?.cumple ?? false,
    premioVerificado: fila('premio_verificado')?.cumple ?? false,
    autorizacion: dato('autorizada'),
    // La misma fila lleva la póliza de una aseguradora o el respaldo de Clover, que no es un seguro.
    ...(esRespaldo(dato('poliza_vigente')) ? { poliza: '', respaldo: dato('poliza_vigente').replace(/^respaldo\s+/i, '') } : { poliza: dato('poliza_vigente') }),
    polizaVigente: fila('poliza_vigente')?.cumple ?? false,
    derechos: dato('derechos_pagados'),
    derechosPagados: fila('derechos_pagados')?.cumple ?? false,
  };
}

/** Nivel de garantías del contrato → el del dominio. Sin el dato no se inventa. */
export function nivelRifaDe(x: { nivel_garantias?: string | null } | object | null | undefined): Pick<Rifa, 'nivel'> {
  const nivel = (x as { nivel_garantias?: string | null } | null | undefined)?.nivel_garantias;
  return nivel ? { nivel: nivel === 'cinco_garantias' ? 'cinco' : 'verificada' } : {};
}

/** Cuántas garantías tiene el sello completo (las cinco filas de C3). */
const GARANTIAS_COMPLETAS = 5;

/**
 * Garantías de una tarjeta de C1, que solo trae el resumen del sello («5 garantías · Res. 0000 de 2026»).
 * Con el sello completo, todo cumple; los números de póliza y comprobante quedan en la ficha (C2, C3).
 */
export function garantiasDeTarjeta(t: Pick<C.TarjetaRifa, 'sello' | 'rifador'> & { nivel_garantias?: string | null; numero_autorizacion?: string | null }): Garantias {
  const [cuantas = '', delSello = ''] = t.sello.split('·').map((p) => p.trim());
  const completo = t.nivel_garantias ? t.nivel_garantias === 'cinco_garantias' : Number(cuantas.replace(/\D/g, '')) >= GARANTIAS_COMPLETAS;
  // Sin las cinco garantías no hay autorización: nunca se muestra un relleno.
  const autorizacion = completo ? (t.numero_autorizacion ?? delSello) : '';
  return {
    rifadorVerificado: t.rifador.verificado,
    // Publicada y «Verificada por Clover»: el premio ya se revisó.
    premioVerificado: completo || t.nivel_garantias === 'verificada',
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
    cumplida: fila.cumple,
    descripcion: fila.descripcion,
    ...(fila.dato ? { dato: fila.dato } : {}),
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
export function rifadorDe(r: C.RifadorFicha, id?: string | null, base = ''): Rifador {
  return {
    id: r.id ?? id ?? '',
    nombre: r.nombre,
    alias: r.nombre,
    iniciales: inicialesDe(r.nombre),
    ...(r.foto_url ? { foto: `${base}${r.foto_url}` } : {}),
    ciudad: r.ciudad ?? '',
    verificado: r.verificado,
    enCloverDesde: r.en_clover_desde ?? '',
    descripcion: '',
    rifasRealizadas: r.rifas_realizadas,
    premiosEntregados: r.premios_entregados,
    seguidores: r.seguidores ?? 0,
  };
}

/** Lugar de venta del contrato → el del dominio; `undefined` si no viene. */
export function lugarVentaDe(x: unknown): LugarVenta | undefined {
  const o = abierto(x);
  const tipo = (['pais', 'departamento', 'municipio'] as const).find((t) => t === o.tipo);
  if (!tipo) return undefined;
  const arreglo = (v: unknown) => (Array.isArray(v) ? (v as unknown[]) : []);
  return {
    tipo,
    pais: textoDe(o.pais) ?? 'CO',
    codigos: arreglo(o.codigos).map(String),
    lugares: arreglo(o.lugares).map((l) => {
      const departamento = textoDe(abierto(l).departamento);
      return { codigo: textoDe(abierto(l).codigo) ?? '', nombre: textoDe(abierto(l).nombre) ?? '', ...(departamento ? { departamento } : {}) };
    }),
    texto: textoDe(o.texto) ?? '',
  };
}

const TIPOS_PREMIO = ['vivienda', 'vehiculo', 'articulo'] as const;
const INCLUYE: Record<string, string> = { matricula: 'matrícula', soat: 'SOAT', impuesto_rodamiento: 'impuesto de rodamiento' };

/** `datos` de un premio (área, habitaciones, color…) → renglones listos para mostrar. */
export function datosPremioDe(x: unknown): DatoPremio[] {
  const o = abierto(x);
  const filas: DatoPremio[] = [];
  const area = numeroDeValor(o.area_m2);
  if (area !== undefined) filas.push({ rotulo: 'Área', valor: `${miles(area)} m²` });
  const habitaciones = numeroDeValor(o.habitaciones);
  if (habitaciones !== undefined) filas.push({ rotulo: 'Habitaciones', valor: String(habitaciones) });
  const donde = [textoDe(o.barrio), textoDe(o.ciudad)].filter((t) => t !== undefined).join(', ');
  if (donde) filas.push({ rotulo: 'Queda en', valor: donde });
  const color = textoDe(o.color);
  if (color) filas.push({ rotulo: 'Color', valor: color });
  if (o.nuevo === true) filas.push({ rotulo: 'Estado', valor: 'Nuevo' });
  const incluye = (Array.isArray(o.incluye) ? o.incluye : []).map((i) => INCLUYE[String(i)]).filter((t) => t !== undefined);
  if (incluye.length > 0) filas.push({ rotulo: 'Incluye', valor: incluye.join(', ') });
  return filas;
}

const QUIEN_PAGA = ['rifador', 'ganador'] as const;

/** `gastos` de la ficha → los del dominio; `undefined` si la rifa no los declara. */
export function gastosDe(x: unknown): GastosPremio | undefined {
  const o = abierto(x);
  if (!Array.isArray(o.filas)) return undefined;
  const quienPaga = QUIEN_PAGA.find((q) => q === o.quien_paga);
  const texto = textoDe(o.texto);
  const nota = textoDe(o.nota);
  return {
    ...(quienPaga ? { quienPaga } : {}),
    ...(texto ? { texto } : {}),
    ...(nota ? { nota } : {}),
    filas: o.filas.map((f) => {
      const monto = numeroDeValor(abierto(f).monto);
      return {
        clave: textoDe(abierto(f).clave) ?? '',
        titulo: textoDe(abierto(f).titulo) ?? '',
        detalle: textoDe(abierto(f).detalle) ?? '',
        ...(monto !== undefined ? { monto } : {}),
      };
    }),
  };
}

const ORIGENES_LUGAR: readonly TuLugar['origen'][] = ['consulta', 'registro', 'dispositivo', 'reserva', 'desconocido'];

/** `tu_lugar` → el del dominio, con los nombres propios. */
export function tuLugarDe(x: unknown): TuLugar {
  const o = abierto(x);
  const municipio = textoDe(o.municipio);
  const municipioNombre = textoDe(o.municipio_nombre);
  const departamento = textoDe(o.departamento);
  const departamentoNombre = textoDe(o.departamento_nombre);
  return {
    ...(municipio ? { municipio } : {}),
    ...(municipioNombre ? { municipioNombre: nombrePropio(municipioNombre) } : {}),
    ...(departamento ? { departamento } : {}),
    ...(departamentoNombre ? { departamentoNombre: nombrePropio(departamentoNombre) } : {}),
    origen: ORIGENES_LUGAR.find((l) => l === o.origen) ?? 'desconocido',
  };
}

/** Rutas de fotos («/rifas/RF-00142/fotos/1») → direcciones completas. Sin rutas, vacío: se pinta el dibujo de la categoría. */
const fotosDe = (base: string, rutas: unknown): string[] => (Array.isArray(rutas) ? rutas.filter((r): r is string => typeof r === 'string' && r !== '').map((r) => `${base}${r}`) : []);

/** `moneda` de la rifa, solo si no son pesos colombianos. */
export function monedaDe(...fuentes: unknown[]): { moneda?: string } {
  const m = fuentes.map((x) => textoDe(abierto(x).moneda)).find(Boolean);
  return m && m !== 'COP' ? { moneda: m } : {};
}

/** Premios de un combo, con sus fotos si las tienen. */
export function premiosDe(x: unknown, base = ''): PremioRifa[] {
  if (!Array.isArray(x)) return [];
  return x.map((p, i) => {
    const o = abierto(p);
    const opcionales = { detalle: textoDe(o.detalle), descripcion: textoDe(o.descripcion), categoria: textoDe(o.categoria), entregaTexto: textoDe(o.entrega_texto) };
    const fotos = fotosDe(base, o.fotos_url);
    const portada = textoDe(o.portada_url) ?? textoDe(o.foto_url);
    const tipo = TIPOS_PREMIO.find((t) => t === o.tipo);
    const dias = numeroDeValor(o.entrega_dias);
    const datos = datosPremioDe(o.datos);
    return {
      id: textoDe(o.id) ?? String(i + 1),
      orden: numeroDeValor(o.orden) ?? i + 1,
      nombre: textoDe(o.nombre) ?? '',
      valor: pesosDe(numeroDeValor(o.valor)),
      ...(Object.fromEntries(Object.entries(opcionales).filter(([, v]) => v !== undefined)) as Partial<Pick<PremioRifa, 'detalle' | 'descripcion' | 'categoria' | 'entregaTexto'>>),
      ...(portada ? { portada: `${base}${portada}` } : fotos[0] ? { portada: fotos[0] } : {}),
      ...(fotos.length > 0 ? { fotos } : {}),
      ...(tipo ? { tipo } : {}),
      ...(dias !== undefined ? { entregaDias: dias } : {}),
      ...(datos.length > 0 ? { datos } : {}),
      ...(typeof o.revisado === 'boolean' ? { revisado: o.revisado } : {}),
      ...(Array.isArray(o.papeles_revisados) ? { papeles: o.papeles_revisados.map(String) } : {}),
    };
  });
}

/** Combo, compra mínima y lugar de venta: lo que comparten la ficha, la tarjeta y las listas. */
export function ventaDe(x: unknown, base = ''): Pick<Rifa, 'esCombo' | 'premios' | 'quienGanaTexto' | 'compraMinima' | 'pagoMinimo' | 'lugar' | 'puedeComprarAqui' | 'sumaTexto' | 'gastos' | 'tuLugar' | 'moneda'> {
  const o = abierto(x);
  // `compra_minima_vigente` baja cuando quedan menos boletos que el mínimo.
  const minima = numeroDeValor(o.compra_minima_vigente) ?? numeroDeValor(o.compra_minima);
  const pago = numeroDeValor(o.pago_minimo);
  const lugar = lugarVentaDe(o.lugar);
  const quienGana = textoDe(o.quien_gana_texto);
  const suma = textoDe(o.suma_texto);
  const gastos = gastosDe(o.gastos);
  const moneda = monedaDe(o);
  return {
    ...moneda,
    ...(o.es_combo === true ? { esCombo: true, premios: premiosDe(o.premios, base).map((p) => ({ ...p, ...moneda })) } : {}),
    ...(quienGana ? { quienGanaTexto: quienGana } : {}),
    ...(minima !== undefined && minima > 1 ? { compraMinima: minima, ...(pago ? { pagoMinimo: pago } : {}) } : {}),
    ...(lugar ? { lugar } : {}),
    ...(typeof o.puede_comprar_aqui === 'boolean' ? { puedeComprarAqui: o.puede_comprar_aqui } : {}),
    ...(suma ? { sumaTexto: suma } : {}),
    ...(gastos ? { gastos } : {}),
    ...(o.tu_lugar ? { tuLugar: tuLugarDe(o.tu_lugar) } : {}),
  };
}

/** Los grupos que tienen dibujo propio, por su código: el nombre llega traducido al idioma de la persona. */
const CATEGORIA_DE_GRUPO: Record<string, Categoria> = {
  motos: 'Motos',
  carros: 'Carros',
  tecnologia: 'Tecnología',
  electrodomesticos: 'Electrodomésticos',
  hogar: 'Hogar',
  deportes: 'Deportes y bicicletas',
  instrumentos: 'Instrumentos musicales',
  videojuegos: 'Videojuegos',
  herramientas: 'Herramientas',
  viajes: 'Viajes',
};

/** Lo de la lista única que va en la rifa: código de categoría, grupo y su nombre. `categoria` no cambia con el idioma. */
function categoriaDeRifa(
  codigo: string | null | undefined,
  grupo: string | null | undefined,
  grupoNombre: string | null | undefined,
  nombreCategoria: string | null | undefined,
): Pick<Rifa, 'categoria' | 'categoriaCodigo' | 'grupo' | 'grupoNombre'> {
  const nombre = grupoNombre ?? categoriaDe(nombreCategoria);
  return {
    categoria: (grupo && CATEGORIA_DE_GRUPO[grupo]) || (nombre as Categoria),
    ...(codigo ? { categoriaCodigo: codigo } : {}),
    ...(grupo ? { grupo } : {}),
    grupoNombre: nombre,
  };
}

/**
 * Ficha de C2 (y su resultado, si ya se jugó) → rifa del dominio.
 * `catalogo`: la lista única, para el nombre del grupo (la ficha trae su código).
 */
export function rifaDe(f: C.FichaSalida, resultado?: ResultadoSorteo, catalogo?: CatalogoCategorias | null, base = ''): Rifa {
  const cantidad = f.conteos.emitidos;
  const reglaLocal = reglaSorteo(cantidad);
  const cuentan = f.cifras_ganadoras ?? f.sorteo.cifras ?? reglaLocal.cifrasQueCuentan;
  const fotos = fotosDe(base, f.fotos_url);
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
    ...nivelRifaDe(f),
    ...(fotos[0] ? { portada: fotos[0], fotos } : {}),
    ...ventaDe(f, base),
    // El dominio guarda cada regla como una frase; el contrato, con título y texto.
    reglas: f.reglas.map((r) => r.texto),
    reglasTituladas: f.reglas.map((r) => ({ titulo: r.titulo, texto: r.texto })),
    preguntas: f.preguntas ?? 0,
  };
  if (f.video_premio) rifa.videoPremio = { fuente: `${base}${f.video_premio.url}`, portada: `${base}${f.video_premio.portada_url}`, duracion: f.video_premio.duracion_segundos };
  if (resultado) rifa.resultado = resultado;
  const cambio = f.sorteo.cambio_fecha;
  if (cambio) rifa.cambioFecha = { antes: fechaApi(cambio.antes), motivo: cambio.motivo, ...(cambio.enlace ? { enlace: cambio.enlace } : {}) };
  const suspendidas = ventasSuspendidasDe(f);
  if (suspendidas) rifa.ventasSuspendidas = suspendidas;
  return rifa;
}

/**
 * Tarjeta de C1 → rifa del dominio, sin pedir la ficha. La tarjeta no trae descripción ni reglas
 * (quedan vacías) y del sello solo el resumen (`garantiasDeTarjeta`); la ficha (`rifa`) las trae completas.
 */
export function rifaDeTarjeta(t: C.TarjetaRifa, base = ''): Rifa {
  const cantidad = t.cantidad ?? t.vendidos + t.disponibles + (t.reservados ?? 0);
  const suspendidas = ventasSuspendidasDe(t);
  return {
    ...(suspendidas ? { ventasSuspendidas: suspendidas } : {}),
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
    ...nivelRifaDe(t),
    ...(t.portada_url ? { portada: `${base}${t.portada_url}` } : {}),
    ...ventaDe(t, base),
    reglas: [],
    preguntas: 0,
  };
}

export function rifaHalladaDe(r: C.RifaHallada, base = ''): RifaHallada {
  return {
    id: r.codigo,
    nombre: r.nombre ?? '',
    categoria: categoriaDeRifa(undefined, r.grupo, undefined, r.categoria).categoria,
    ...(r.es_combo ? { esCombo: true } : {}),
    ...(r.portada_url ? { portada: `${base}${r.portada_url}` } : {}),
    rifadorId: r.rifador.id ?? '',
    rifadorNombre: r.rifador.nombre,
    rifadorVerificado: r.rifador.verificado,
    precioBoleto: pesosDe(r.precio),
    ...(r.moneda && r.moneda !== 'COP' ? { moneda: r.moneda } : {}),
    fechaSorteo: fechaApi(r.fecha_sorteo),
    ...(r.loteria ? { loteria: r.loteria } : {}),
    estado: r.estado === 'en_venta' ? 'en_venta' : 'cerrada',
    estadoTexto: r.estado_texto,
  };
}

export function rifadorHalladoDe(r: C.RifadorHallado, base = ''): RifadorHallado {
  return {
    id: r.codigo,
    nombre: r.nombre,
    iniciales: inicialesDe(r.nombre),
    ...(r.alias ? { alias: r.alias } : {}),
    ...(r.ciudad ? { ciudad: r.ciudad } : {}),
    verificado: r.verificado,
    ...(r.foto_url ? { foto: `${base}${r.foto_url}` } : {}),
    rifasEnVenta: r.rifas_en_venta,
    loSigo: r.lo_sigo,
  };
}

/** `GET /buscar` → lo que pintan las pantallas. */
export function hallazgoDe(s: C.BusquedaSalida, base = ''): Hallazgo {
  const lista = <A, B>(p: { items: A[]; total: number; pagina: number; paginas: number }, f: (x: A) => B): ListaHallada<B> => ({
    items: p.items.map(f),
    total: p.total,
    ...(p.pagina < p.paginas ? { siguiente: p.pagina + 1 } : {}),
  });
  const rifa = (r: C.RifaHallada) => rifaHalladaDe(r, base);
  const rifador = (r: C.RifadorHallado) => rifadorHalladoDe(r, base);
  return {
    palabras: s.palabras,
    ...(s.corregido ? { corregido: s.corregido } : {}),
    rifadores: lista(s.rifadores, rifador),
    rifas: lista(s.rifas, rifa),
    ...(s.parecidas ? { parecidas: { son: s.parecidas.son, rifas: s.parecidas.rifas.map(rifa), rifadores: s.parecidas.rifadores.map(rifador) } } : {}),
  };
}

/** Resultado de C11; `null` mientras no esté confirmado. */
export function resultadoDe(r: C.ResultadoPublico): ResultadoSorteo | null {
  if (r.estado !== 'confirmado' || !r.numero_ganador) return null;
  const resultado: ResultadoSorteo = {
    rifaId: r.rifa_codigo,
    fechaSorteo: fechaApi(r.fecha_sorteo),
    loteria: loteriaDe(r.loteria),
    // Con número al azar no hay premio mayor: van las cifras que contaron, que son las que dan el boleto.
    premioMayor: r.numero_premio_mayor ?? r.cifras_ganadoras ?? r.numero_ganador,
    numeroGanador: r.numero_ganador,
    vendidosAlCierre: r.boletos_vendidos ?? 0,
    confirmadoEn: fechaApi(r.confirmado_en),
    fuentes: r.fuentes.map((f) => ({ rotulo: f.nombre_fuente, valor: f.evidencia_ref })),
  };
  if (r.serie) resultado.serie = r.serie;
  if (r.resultados_url) resultado.resultadosUrl = r.resultados_url;
  if (r.ganador_vendido === false) resultado.sinVender = r.nuevo_sorteo?.fecha_sorteo ? { nuevaFecha: fechaApi(r.nuevo_sorteo.fecha_sorteo) } : {};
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
  const suspendidas = ventasSuspendidasDe(c);
  if (suspendidas) conteos.ventasSuspendidas = suspendidas;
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
    case 'cercania':
      return 'cercania';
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
  if (filtro.combos) q.combos = 'true';
  if (filtro.sinMinimo) q.sin_compra_minima = 'true';
  if (filtro.municipio) q.municipio = filtro.municipio;
  if (filtro.departamento) q.departamento = filtro.departamento;
  if (filtro.todas) q.todas = 'true';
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

/** El id de una persona es su código público («US-200039»), el mismo de los grupos, los chats y los seguidos. */
const codigoDeUsuario = (u: { id: string }): Id => textoDe(abierto(u).codigo) ?? u.id;

/** Usuario del contrato (`/usuarios/yo`) → comprador del dominio. Ciudad e intereses vienen en la cuenta. */
export function compradorDe(u: C.UsuarioPublico): Comprador {
  return {
    id: codigoDeUsuario(u),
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
    ...(u.datos_completos === false ? { porCompletar: true as const } : {}),
  };
}

/** Cuenta de C16 (`/usuarios/yo/cuenta`) → comprador del dominio, con ciudad e intereses (grupos). */
export function compradorDeCuenta(c: C.CuentaSalida, catalogo?: CatalogoCategorias | null): Comprador {
  const intereses = [
    ...new Set(c.intereses.map((codigo) => grupoNombreDe(catalogo, codigo) ?? categoriaDe(codigo))),
  ] as Categoria[];
  return {
    id: codigoDeUsuario(c),
    nombre: c.nombres ?? '',
    apellido: c.apellidos ?? '',
    alias: c.alias ?? c.nombre_publico,
    ciudad: c.ciudad ?? '',
    correo: c.correo ?? '',
    celular: c.celular ? formatoCelular(c.celular.replace(/^\+57/, '')) : '',
    ...(!c.celular && c.celular_por_confirmar ? { celularPorConfirmar: formatoCelular(c.celular_por_confirmar.replace(/^\+57/, '')) } : {}),
    documentoTerminaEn: (c.documento ?? '').replace(/\D/g, '').slice(-4),
    intereses,
    siguiendo: [],
    mayorDeEdad: c.mayor_de_edad,
    ...(c.datos_completos === false ? { porCompletar: true as const } : {}),
  };
}

/** Preferencias del contrato → las del dominio. `resultados` y `pasosPremio` siempre van activas. */
export function preferenciasDe(p: C.Preferencias): PreferenciasNotificacion {
  return {
    mensajes: p.mensajes,
    canales: p.seguidos ?? true,
    resultados: true,
    recordatorios: p.sorteos,
    novedades: p.novedades_rifas,
    pasosPremio: true,
    correo: p.correo ?? false,
  };
}

/** Preferencias del dominio → cuerpo de `PUT /usuarios/yo/notificaciones`. */
export function preferenciasApi(p: PreferenciasNotificacion): C.PreferenciasEntrada {
  return { sorteos: p.recordatorios, resultados: true, novedades_rifas: p.novedades, mensajes: p.mensajes, seguidos: p.canales, correo: p.correo };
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
    ...monedaDe(r),
  };
}

export function reservaDeDetalle(r: C.DetalleReserva, minutos?: number): Reserva {
  return {
    id: r.id,
    rifaId: r.rifa.codigo,
    numeros: r.numeros.map((n) => n.texto),
    creadaEn: r.creada_en ?? creadaDesde(r.expira_en, minutos),
    vence: fechaApi(r.expira_en),
    ...(r.vigente === false ? { vigente: false as const } : {}),
    total: pesosDe(r.total),
    ...monedaDe(r, r.rifa),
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

const palabrasDe = (nombre: string | null | undefined): string[] => (nombre ?? '').trim().split(/\s+/).filter(Boolean);

/** Con tres palabras o más no se sabe cuál es el apellido: «Laura Isabel Restrepo», «Laura Restrepo Gómez». */
export const apellidoDudoso = (nombre: string | null | undefined): boolean => palabrasDe(nombre).length > 2;

/**
 * «Laura Restrepo» → «Laura R.» (como sale el titular en el talón y en el verificador).
 * `yo`: la persona de la sesión, para usar el nombre público que ya arma la API si el boleto está a su nombre.
 * Si no se sabe cuál palabra es el apellido, queda solo el primer nombre.
 */
export function titularCorto(nombre: string, yo?: Pick<C.UsuarioPublico, 'nombres' | 'apellidos' | 'nombre_publico'> | null): string {
  const palabras = palabrasDe(nombre);
  const [primero = '', segundo] = palabras;
  if (yo?.nombre_publico && palabras.length > 0 && palabras.join(' ') === palabrasDe(`${yo.nombres ?? ''} ${yo.apellidos ?? ''}`).join(' ')) return yo.nombre_publico;
  if (!segundo || /^\p{L}\.$/u.test(segundo)) return nombre.trim();
  return palabras.length > 2 ? primero : `${primero} ${segundo.charAt(0).toUpperCase()}.`;
}

/** Talón de C7/C10 → boleto del dominio. */
export function boletoDeTalon(
  t: C.Talon,
  extra: { estado?: EstadoBoleto; compradoEn?: FechaISO; valor?: Pesos; titular?: string; moneda?: string } = {},
): Boleto {
  const boleto: Boleto = {
    id: t.id,
    rifaId: t.rifa_codigo,
    numero: t.numero_texto,
    titular: extra.titular ?? t.titular ?? '',
    compradoEn: extra.compradoEn ?? fechaApi(t.comprado_en),
    valor: extra.valor ?? pesosDe(t.valor),
    ...monedaDe(extra, t),
    codigo: t.codigo_verificacion,
    estado: extra.estado ?? estadoBoletoDe(t.estado),
  };
  if (t.codigo_corto) boleto.codigoCorto = t.codigo_corto;
  return conNorma(boleto, t);
}

/** Detalle de C10 → boleto del dominio. */
export function boletoDeDetalle(d: C.DetalleBoleto): Boleto {
  return boletoDeTalon(d.talon, {
    estado: estadoBoletoDe(d.estado.clave),
    compradoEn: fechaApi(d.comprado_en ?? d.talon.comprado_en),
    valor: pesosDe(d.valor ?? d.talon.valor),
    ...monedaDe(d),
  });
}

/** Boleto de la lista de C9 (`GET /boletos`), con el estado de su grupo. */
export function boletoDeLista(b: C.BoletoCompacto, g: C.GrupoBoletos, yo?: C.UsuarioPublico | null): Boleto {
  const estadoGrupo = g.estado === 'otro' ? (b.estado ?? '') : g.estado;
  const boleto: Boleto = {
    id: b.id,
    rifaId: g.rifa.codigo,
    numero: b.numero_texto,
    titular: titularCorto(b.titular ?? '', yo),
    compradoEn: fechaApi(b.comprado_en),
    valor: pesosDe(b.precio_pagado),
    ...monedaDe(g, g.rifa),
    codigo: b.codigo_verificacion ?? '',
    // El grupo dice «ganador» si ganó uno de los boletos: los demás no ganaron.
    estado: b.ganador ? 'ganador' : estadoGrupo === 'ganador' && b.ganador === false ? 'no_ganador' : estadoBoletoDe(estadoGrupo, g.rifa.estado),
  };
  if (b.codigo_corto) boleto.codigoCorto = b.codigo_corto;
  return conNorma(boleto, b);
}

/** Resultado de C7/C8 → resultado del pago; `null` mientras se confirma o la reserva sigue activa. */
/** `referencia`: la del pago que se acaba de crear, por si el resultado no trae `referencia_intento`. */
export function resultadoPagoDe(r: C.ResultadoCompra, referencia = ''): ResultadoPago | null {
  const ref = r.referencia_intento ?? referencia;
  switch (r.tipo) {
    case 'boletos_emitidos':
      return { estado: 'aprobado', boletos: (r.boletos ?? []).map((t) => boletoDeTalon(t, monedaDe(r))), referencia: ref };
    case 'pago_fallido':
    case 'reserva_cancelada':
      return { estado: 'rechazado', motivo: r.textos[0] ?? r.titulo, referencia: ref };
    case 'reserva_vencida':
      return { estado: 'reserva_vencida' };
    case 'confirmando_pago':
      return r.pide_codigo ? { estado: 'codigo', referencia: ref } : null;
    default:
      return null;
  }
}

// ---- Verificador público (C15) y línea de tiempo -------------------------------------------

export function eventoDe(p: C.PasoLineaTiempo): EventoLinea {
  return { fecha: fechaApi(p.fecha), titulo: p.titulo, hecho: p.estado === 'hecho', ...(p.en_curso ? { enCurso: true } : {}) };
}

/** Resultado confirmado que trae el verificador → el del dominio. */
function resultadoDeVerificacion(v: C.Verificacion): ResultadoSorteo | undefined {
  const r = v.resultado_sorteo;
  if (!r?.numero_ganador_texto) return undefined;
  const resultado: ResultadoSorteo = {
    rifaId: v.rifa_codigo ?? '',
    fechaSorteo: fechaApi(v.fecha_sorteo),
    loteria: loteriaDe(v.loteria),
    premioMayor: r.numero_premio_mayor ?? r.numero_ganador_texto,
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
  const norma = estadoColjuegosDe(v);
  if (norma) boleto.estadoColjuegos = norma;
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
      ...nivelRifaDe(v),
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
  const hash = hashDe(v);
  if (hash) verificacion.hash = hash;
  const coincide = (v as unknown as Record<string, unknown>).hash_coincide;
  if (typeof coincide === 'boolean') verificacion.hashCoincide = coincide;
  return verificacion;
}

// ---- Norma de Coljuegos: campos tolerantes (A-09, A-10, A-14) --------------------------------
// La API todavía no los expone (01/12/2026): se leen si llegan, con los nombres del plan
// (`docs/coljuegos/PLAN.md`), y si no llegan no pasa nada.

type Abierto = Record<string, unknown>;
/**
 * El servidor ya no manda la marca del entorno de pruebas (25/12/2026); esto limpia lo que se guardó antes («ENSAYO-CLV-0427-7KQ2» → «CLV-0427-7KQ2», «Compra de
 * ensayo confirmada» → «Compra confirmada»): la app no la muestra. El verificador acepta el código sin el prefijo.
 * Los valores que son solo «ensayo» (claves) no cambian.
 */
export function sinMarcaDePrueba<T>(x: T): T {
  if (typeof x === 'string')
    return x
      .replace(/ENSAYO-(?=[A-Z0-9])/g, '')
      .replace(/^ensayo-(?:(?:sol|resp)-)?(?=[0-9a-f])/, '')
      .replace(/\bensa(?=…)/g, '')
      .replace(/ de ensayo\b/gi, '')
      // «ENSAYO (sin cadena de bloques)», «[ensayo: sin auditoría]» → «Sin cadena de bloques», «Sin auditoría».
      .replace(/^(?:ensayo \((.+)\)|\[ensayo: (.+)\])$/i, (_, a?: string, b?: string) => {
        const t = a ?? b ?? '';
        return t.charAt(0).toUpperCase() + t.slice(1);
      }) as T;
  if (Array.isArray(x)) return x.map(sinMarcaDePrueba) as T;
  if (typeof x === 'object' && x !== null) return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, sinMarcaDePrueba(v as unknown)])) as T;
  return x;
}

export const abierto = (x: unknown): Abierto => (typeof x === 'object' && x !== null ? (x as Abierto) : {});
export const textoDe = (x: unknown): string | undefined => (typeof x === 'string' && x.trim() !== '' ? x : undefined);
export const numeroDeValor = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);

const ESTADOS_COLJUEGOS: readonly EstadoColjuegos[] = ['A', 'D', 'R', 'V', 'N', 'G'];

/** `estado_coljuegos` (A, D, R, V, N, G), como texto o como `{codigo}`, si la respuesta lo trae (A-10). */
export function estadoColjuegosDe(x: unknown): EstadoColjuegos | undefined {
  const valor = abierto(x).estado_coljuegos;
  const codigo = (textoDe(valor) ?? textoDe(abierto(valor).codigo))?.trim().toUpperCase();
  return ESTADOS_COLJUEGOS.find((e) => e === codigo);
}

/** SHA-256 del boleto (`hash_boleto` o `hash`), si la respuesta lo trae (A-09). */
export function hashDe(x: unknown): string | undefined {
  const o = abierto(x);
  return textoDe(o.hash_boleto) ?? textoDe(o.hash);
}

/**
 * Ventas suspendidas (A-14): `ventas_suspendidas` (true, o `{motivo, desde}`) o `ventas_suspendidas_en` con
 * `ventas_suspendidas_motivo`. `undefined` si no están suspendidas o la respuesta no dice nada.
 */
export function ventasSuspendidasDe(x: unknown): VentasSuspendidas | undefined {
  const o = abierto(x);
  const valor = o.ventas_suspendidas;
  let motivo = textoDe(o.ventas_suspendidas_motivo);
  let desde = textoDe(o.ventas_suspendidas_en);
  if (typeof valor === 'object' && valor !== null) {
    const v = abierto(valor);
    if (v.activo === false || v.suspendidas === false) return undefined;
    motivo = textoDe(v.motivo) ?? motivo;
    desde = textoDe(v.desde) ?? textoDe(v.en) ?? desde;
  } else if (valor !== true && !desde) {
    return undefined;
  }
  return { ...(motivo ? { motivo } : {}), ...(desde ? { desde: fechaApi(desde) } : {}) };
}

/** Pone en el boleto el hash y el estado de la norma, si la respuesta los trae. */
function conNorma(boleto: Boleto, origen: unknown): Boleto {
  const hash = hashDe(origen);
  if (hash) boleto.hashBoleto = hash;
  const estado = estadoColjuegosDe(origen);
  if (estado) boleto.estadoColjuegos = estado;
  return boleto;
}

// ---- Municipios (DIVIPOLA del DANE) --------------------------------------------------------

const PALABRAS_MENORES = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en']);

/** «SAN JOSÉ DE CÚCUTA» → «San José de Cúcuta»; «BOGOTÁ, D.C.» → «Bogotá, D.C.». */
export function nombrePropio(texto: string): string {
  let primera = true;
  return texto
    .toLocaleLowerCase('es')
    .split(/(\s+|-|\()/)
    .map((p) => {
      if (p === '' || /^(\s+|-|\()$/.test(p)) return p;
      const salida = /\./.test(p) && p.length <= 5
        ? p.toLocaleUpperCase('es')
        : !primera && PALABRAS_MENORES.has(p)
          ? p
          : p.charAt(0).toLocaleUpperCase('es') + p.slice(1);
      primera = false;
      return salida;
    })
    .join('');
}

/**
 * Municipio de la API → el del dominio. Si está en `locales` (la lista del paquete), usa sus nombres para que
 * se vean igual que en el resto de la app; si no, el nombre del DANE en «nombre propio».
 */
export function municipioDe(
  m: Pick<C.MunicipioSalida, 'codigo' | 'nombre' | 'departamento'> & { departamento_codigo?: string },
  locales: readonly Municipio[] = [],
): Municipio {
  const local = locales.find((x) => x.codigoDane === m.codigo);
  return {
    codigoDane: m.codigo,
    nombre: local?.nombre ?? nombrePropio(m.nombre),
    departamento: local?.departamento ?? nombrePropio(m.departamento),
    ...(m.departamento_codigo ? { departamentoCodigo: m.departamento_codigo } : { departamentoCodigo: m.codigo.slice(0, 2) }),
  };
}

export function departamentoDe(d: C.DepartamentoSalida): Departamento {
  return { codigo: d.codigo, nombre: nombrePropio(d.nombre), municipios: d.municipios };
}

/** `GET /municipios/ubicacion` → municipio propuesto, o null fuera de Colombia o sin municipio. */
export function municipioDeUbicacion(u: C.UbicacionSalida, locales: readonly Municipio[] = []): Municipio | null {
  if (u.en_colombia === false || !u.municipio) return null;
  return { ...municipioDe(u.municipio, locales), aproximado: u.aproximado };
}

/** Ubicación del dominio → `ubicacion` del cuerpo de reservas y pagos (A-08). */
export function ubicacionApi(u: Ubicacion): C.UbicacionCompra {
  const cuerpo: C.UbicacionCompra = { latitud: u.latitud, longitud: u.longitud };
  if (typeof u.precision === 'number' && Number.isFinite(u.precision)) {
    cuerpo.precision_m = Math.min(1_000_000, Math.max(0, Math.round(u.precision)));
  }
  if (u.capturadaEn) cuerpo.capturada_en = u.capturadaEn;
  return cuerpo;
}

// ---- Registro del jugador (§3.3.2.1) -------------------------------------------------------

const TIPO_IDENTIFICACION_DE: Record<string, TipoIdentificacion> = {
  cc: 'CC',
  ce: 'CE',
  ppt: 'PPT',
  pasaporte: 'PA',
  pa: 'PA',
  pep: 'PEP',
};

/** Tipos que el contrato recibe. PEP todavía no (brecha: el plan A-05 lo agrega). */
const TIPO_IDENTIFICACION_API: Partial<Record<TipoIdentificacion, NonNullable<C.DatosJugadorEntrada['tipo_documento']>>> = {
  CC: 'cc',
  CE: 'ce',
  PPT: 'ppt',
  PA: 'pasaporte',
};

export function tipoIdentificacionDe(api: string | null | undefined): TipoIdentificacion | null {
  return api ? (TIPO_IDENTIFICACION_DE[api.trim().toLowerCase()] ?? null) : null;
}

const GENEROS_API: readonly Genero[] = ['femenino', 'masculino', 'otro'];
const generoDe = (api: string | null | undefined): Genero | null => GENEROS_API.find((g) => g === api) ?? null;

/** Campo de la API → campo de `DatosJugador`. */
export const CAMPOS_JUGADOR: Readonly<Record<string, keyof DatosJugador>> = {
  tipo_documento: 'tipoIdentificacion',
  numero_documento: 'numeroIdentificacion',
  primer_nombre: 'primerNombre',
  segundo_nombre: 'segundoNombre',
  primer_apellido: 'primerApellido',
  segundo_apellido: 'segundoApellido',
  genero: 'genero',
  fecha_nacimiento: 'fechaNacimiento',
  lugar_nacimiento: 'lugarNacimiento',
  nacimiento_municipio: 'lugarNacimiento',
  nacimiento_pais: 'lugarNacimiento',
  expedicion_fecha: 'fechaExpedicion',
  lugar_expedicion: 'lugarExpedicion',
  expedicion_municipio: 'lugarExpedicion',
  expedicion_pais: 'lugarExpedicion',
  vencimiento_documento: 'vencimientoDocumento',
  correo: 'correo',
  celular: 'celular',
  municipio: 'municipio',
  direccion: 'direccion',
};

/** Campo de la API («primer_nombre») → el de `DatosJugador` («primerNombre»); uno desconocido queda igual. */
export function campoJugadorDe(api: string): string {
  return CAMPOS_JUGADOR[api] ?? api;
}

/** Campos de `DatosJugador` → los de la API, para `confirmados`. */
export function camposJugadorApi(campos: readonly (keyof DatosJugador)[], d?: DatosJugador): string[] {
  const salida = new Set<string>();
  for (const campo of campos) {
    if (campo === 'lugarNacimiento') salida.add(d?.lugarNacimiento.municipio ? 'nacimiento_municipio' : 'nacimiento_pais');
    else if (campo === 'lugarExpedicion') salida.add(d?.lugarExpedicion.municipio ? 'expedicion_municipio' : 'expedicion_pais');
    else {
      const api = Object.entries(CAMPOS_JUGADOR).find(([, v]) => v === campo)?.[0];
      if (api && campo !== 'direccion') salida.add(api);
    }
  }
  return [...salida];
}

/** Códigos DANE que nombra un registro o una lectura (para pedir sus municipios antes de mapear). */
export function codigosMunicipio(...valores: unknown[]): string[] {
  return [...new Set(valores.filter((v): v is string => typeof v === 'string' && /^\d{5}$/.test(v)))];
}

/** Municipio de un código: el resuelto o, si no, uno armado con el texto de la API («MEDELLÍN, ANTIOQUIA»). */
function municipioDeCodigo(codigo: string, nombre: string | null | undefined, municipios: Readonly<Record<string, Municipio>>): Municipio {
  const resuelto = municipios[codigo];
  if (resuelto) return resuelto;
  const partes = (nombre ?? '').split(', ');
  const mitad = partes.length % 2 === 0 ? partes.length / 2 : partes.length - 1;
  return {
    codigoDane: codigo,
    nombre: nombrePropio(partes.slice(0, Math.max(1, mitad)).join(', ')),
    departamento: nombrePropio(partes.slice(Math.max(1, mitad)).join(', ')),
    departamentoCodigo: codigo.slice(0, 2),
  };
}

function lugarDeApi(
  codigo: string | null | undefined,
  nombre: string | null | undefined,
  pais: string | null | undefined,
  municipios: Readonly<Record<string, Municipio>>,
): Lugar | null {
  if (codigo) {
    const m = municipioDeCodigo(codigo, nombre, municipios);
    return { municipio: { codigoDane: m.codigoDane, nombre: m.nombre, departamento: m.departamento }, texto: textoMunicipio(m) };
  }
  return pais ? { texto: pais } : null;
}

/** «+573105550000» → «310 555 0000». */
function celularDe(api: string | null | undefined): string {
  return api ? formatoCelular(api.replace(/^\+57/, '')) : '';
}

/**
 * Datos guardados del jugador → los del dominio. El documento llega con sus últimos 4 dígitos («3437»): al
 * volver a guardar, `guardarDatosJugador` no lo manda si no cambió.
 */
export function datosJugadorDe(
  d: C.DatosJugadorSalida,
  municipios: Readonly<Record<string, Municipio>>,
  correoCuenta?: string | null,
): DatosJugador {
  const vacio: Lugar = { texto: '' };
  const residencia = d.municipio ? municipioDeCodigo(d.municipio, d.municipio_nombre, municipios) : undefined;
  const datos: DatosJugador = {
    tipoIdentificacion: tipoIdentificacionDe(d.tipo_documento) ?? 'CC',
    numeroIdentificacion: (d.numero_documento ?? '').replace(/\D/g, ''),
    primerNombre: nombrePropio(d.primer_nombre ?? ''),
    primerApellido: nombrePropio(d.primer_apellido ?? ''),
    genero: generoDe(d.genero) ?? 'otro',
    fechaNacimiento: d.fecha_nacimiento ?? '',
    lugarNacimiento: lugarDeApi(d.nacimiento_municipio, d.nacimiento_municipio_nombre, d.nacimiento_pais, municipios) ?? vacio,
    fechaExpedicion: d.expedicion_fecha ?? '',
    lugarExpedicion: lugarDeApi(d.expedicion_municipio, d.expedicion_municipio_nombre, d.expedicion_pais, municipios) ?? vacio,
    correo: d.correo ?? correoCuenta ?? '',
    celular: celularDe(d.celular),
    municipio: residencia
      ? { codigoDane: residencia.codigoDane, nombre: residencia.nombre, departamento: residencia.departamento }
      : { codigoDane: '', nombre: '', departamento: '' },
    // La autorización de datos se dio al crear la cuenta (C5): un registro guardado la tiene.
    autorizaDatos: true,
  };
  if (d.segundo_nombre) datos.segundoNombre = nombrePropio(d.segundo_nombre);
  if (d.segundo_apellido) datos.segundoApellido = nombrePropio(d.segundo_apellido);
  if (d.vencimiento_documento) datos.vencimientoDocumento = d.vencimiento_documento;
  if (d.direccion) datos.direccion = d.direccion;
  if (typeof d.expuesta_politicamente === 'boolean') datos.expuestaPoliticamente = d.expuesta_politicamente;
  return datos;
}

const ORIGENES: readonly OrigenDato['origen'][] = ['documento', 'confirmado', 'manual'];

/** `GET /cuenta/jugador` (y lo que devuelven `PUT` y la confirmación) → estado del registro. */
export function estadoRegistroApiDe(r: C.RegistroJugador, municipios: Readonly<Record<string, Municipio>>): EstadoRegistro {
  const estado: EstadoRegistro = {
    completo: r.registrado,
    requiereConfirmacion: r.requiere_actualizacion,
    faltan: [...new Set(r.faltan.map(campoJugadorDe))],
    puedeComprar: r.puede_comprar,
  };
  if (r.confirmado_en) estado.confirmadoEn = fechaApi(r.confirmado_en);
  if (r.vence_actualizacion) estado.vence = fechaApi(r.vence_actualizacion);
  if (typeof r.dias_para_actualizar === 'number') estado.diasParaActualizar = r.dias_para_actualizar;
  if (r.correo_cuenta) estado.correoCuenta = r.correo_cuenta;
  const origenes: Partial<Record<keyof DatosJugador, OrigenDato>> = {};
  for (const [campo, o] of Object.entries(r.origenes ?? {})) {
    const clave = CAMPOS_JUGADOR[campo];
    const origen = ORIGENES.find((x) => x === o.origen);
    if (clave && origen) origenes[clave] = { origen, ...(o.fuente ? { fuente: o.fuente } : {}) };
  }
  if (Object.keys(origenes).length > 0) estado.origenes = origenes;
  if (r.registrado && r.datos) estado.datos = datosJugadorDe(r.datos, municipios, r.correo_cuenta);
  return estado;
}

/**
 * Datos confirmados → cuerpo de `PUT /cuenta/jugador`. `omitirNumero`: el documento no cambió (la API solo
 * devuelve sus últimos 4 dígitos y «lo que no venga se conserva»).
 */
export function datosJugadorApi(
  d: DatosJugador,
  extra: { lecturaId?: string; confirmados?: string[]; omitirNumero?: boolean } = {},
): C.DatosJugadorEntrada {
  const tipo = TIPO_IDENTIFICACION_API[d.tipoIdentificacion];
  if (!tipo) {
    throw new ErrorDatos('desconocido', 'Todavía no podemos registrar el permiso especial de permanencia (PEP). Usa otro documento.', {
      campos: { tipoIdentificacion: 'Todavía no recibimos el PEP. Elige otro documento.' },
    });
  }
  const lugar = (l: Lugar) => (l.municipio?.codigoDane ? { municipio: l.municipio.codigoDane, pais: null } : { municipio: null, pais: l.texto.trim() || null });
  const nacimiento = lugar(d.lugarNacimiento);
  const expedicion = lugar(d.lugarExpedicion);
  const opcional = (v: string | undefined) => (v?.trim() ? v.trim() : null);
  return {
    tipo_documento: tipo,
    ...(extra.omitirNumero ? {} : { numero_documento: d.numeroIdentificacion.replace(/[\s.-]/g, '').toUpperCase() }),
    primer_nombre: d.primerNombre.trim(),
    segundo_nombre: opcional(d.segundoNombre),
    primer_apellido: d.primerApellido.trim(),
    segundo_apellido: opcional(d.segundoApellido),
    genero: d.genero,
    fecha_nacimiento: d.fechaNacimiento,
    nacimiento_municipio: nacimiento.municipio,
    nacimiento_pais: nacimiento.pais,
    expedicion_fecha: d.fechaExpedicion,
    expedicion_municipio: expedicion.municipio,
    expedicion_pais: expedicion.pais,
    vencimiento_documento: opcional(d.vencimientoDocumento),
    correo: d.correo.trim(),
    celular: limpiarCelular(d.celular),
    municipio: d.municipio.codigoDane,
    direccion: opcional(d.direccion),
    ...(d.expuestaPoliticamente === undefined ? {} : { expuesta_politicamente: d.expuestaPoliticamente }),
    ...(extra.lecturaId ? { lectura_id: extra.lecturaId } : {}),
    confirmados: extra.confirmados ?? [],
  };
}

const FUENTES_LECTURA: readonly FuenteLectura[] = ['codigo_barras', 'zona_lectura_mecanica', 'texto_impreso', 'no_leido'];

/** `POST /cuenta/jugador/lecturas` → lectura del dominio (confianza de 0–100 a 0–1). */
export function lecturaDe(
  l: C.LecturaSalida,
  municipios: Readonly<Record<string, Municipio>>,
  referencia?: string,
): LecturaDocumento {
  const por = new Map(l.campos.map((c) => [c.campo, c]));
  function campo<T>(nombre: string, convertir: (v: string) => T | null): CampoLeido<T> {
    const c = por.get(nombre);
    if (!c) return { valor: null, confianza: 0, fuente: 'no_leido' };
    const salida: CampoLeido<T> = {
      valor: c.valor === null || c.valor === '' ? null : convertir(c.valor),
      confianza: Math.max(0, Math.min(1, c.confianza / 100)),
    };
    const fuente = FUENTES_LECTURA.find((f) => f === c.fuente);
    if (fuente) salida.fuente = fuente;
    return salida;
  }
  const textoLeido = (v: string) => v.trim();
  const nombreLeido = (v: string) => nombrePropio(v.trim());
  function lugar(municipio: string, pais: string): CampoLeido<Lugar> {
    const m = campo(municipio, (codigo) => lugarDeApi(codigo, null, null, municipios));
    if (m.valor) return m;
    const p = campo(pais, (texto) => ({ texto }) as Lugar);
    if (p.valor) return p;
    return m.confianza >= p.confianza ? m : p;
  }
  const lectura: LecturaDocumento = {
    tipoIdentificacion: campo('tipo_documento', tipoIdentificacionDe),
    numeroIdentificacion: campo('numero_documento', textoLeido),
    primerNombre: campo('primer_nombre', nombreLeido),
    segundoNombre: campo('segundo_nombre', nombreLeido),
    primerApellido: campo('primer_apellido', nombreLeido),
    segundoApellido: campo('segundo_apellido', nombreLeido),
    genero: campo('genero', generoDe),
    fechaNacimiento: campo('fecha_nacimiento', textoLeido),
    lugarNacimiento: lugar('nacimiento_municipio', 'nacimiento_pais'),
    fechaExpedicion: campo('expedicion_fecha', textoLeido),
    lugarExpedicion: lugar('expedicion_municipio', 'expedicion_pais'),
    vencimientoDocumento: campo('vencimiento_documento', textoLeido),
    lecturaId: l.id,
    seBorraEn: fechaApi(l.se_borra_en),
  };
  if (referencia) lectura.referencia = referencia;
  return lectura;
}

// ---- Premio (C12–C14) ----------------------------------------------------------------------
// Las salidas de `/premios` no tienen esquema en el OpenAPI: la forma sale de CAMBIOS.md y de
// `backend/app/modulos/dinero_entrega` (`entregas.reclamo`). Se leen con tolerancia.

const ESTADOS_PASO: readonly EstadoPaso[] = ['pendiente', 'en_revision', 'hecho', 'rechazado'];
const VARIANTES: readonly VarianteReclamo[] = ['inicial', 'revision', 'rechazado', 'propuesta', 'coordinar', 'declaracion', 'completo', 'vencido'];
const pasoDe = (x: unknown): EstadoPaso => ESTADOS_PASO.find((e) => e === x) ?? 'pendiente';

const ESTADOS_PREMIO_COMBO: readonly EstadoPremioCombo[] = [
  'validada', 'prescrito', 'acta_en_revision', 'por_corregir', 'atrasado', 'espera_identidad',
  'en_registro', 'en_escritura', 'cita_acordada', 'por_coordinar', 'recibido',
];

/** `combo` del premio: cómo va cada uno. `undefined` si la rifa tiene un solo premio. */
function comboDe(x: unknown): ComboReclamo | undefined {
  const o = abierto(x);
  if (!Array.isArray(o.premios)) return undefined;
  const texto = textoDe(o.texto);
  const ayuda = textoDe(o.ayuda);
  return {
    nombre: textoDe(o.nombre) ?? '',
    valor: pesosDe(numeroDeValor(o.valor)),
    total: numeroDeValor(o.total) ?? o.premios.length,
    entregados: numeroDeValor(o.entregados) ?? 0,
    ...(texto ? { texto } : {}),
    ...(ayuda ? { ayuda } : {}),
    premios: o.premios.map((p, i) => {
      const q = abierto(p);
      const estado = textoDe(q.estado_texto);
      const estadoCodigo = ESTADOS_PREMIO_COMBO.find((c) => c === q.estado);
      const categoriaCodigo = textoDe(q.categoria_codigo);
      const venceReclamo = textoDe(q.vence_reclamo);
      const venceEntrega = textoDe(q.vence_entrega);
      // Si la entregó Clover por el respaldo, no hay confirmación de quien ganó: vale el día en que se cerró.
      const recibido = textoDe(q.recibido_en) ?? textoDe(q.validada_en);
      const cita = abierto(q.cita);
      const notaria = abierto(q.cita_notaria);
      const lugar = textoDe(cita.lugar);
      return {
        id: textoDe(q.id) ?? '',
        orden: numeroDeValor(q.orden) ?? i + 1,
        nombre: textoDe(q.nombre) ?? '',
        valor: pesosDe(numeroDeValor(q.valor)),
        entregado: textoDe(q.recibido_en) !== undefined || textoDe(q.validada_en) !== undefined,
        ...(estado ? { estado } : {}),
        ...(estadoCodigo ? { estadoCodigo } : {}),
        ...(q.estado_interno === 'propuesta_ganador' ? { propuesta: 'mia' as const } : q.estado_interno === 'propuesta_rifador' ? { propuesta: 'rifador' as const } : {}),
        ...(categoriaCodigo ? { categoriaCodigo } : {}),
        ...(venceReclamo ? { venceReclamo: fechaApi(venceReclamo) } : {}),
        ...(venceEntrega ? { venceEntrega: fechaApi(venceEntrega), vence: fechaApi(venceEntrega) } : {}),
        ...(typeof q.vencida === 'boolean' ? { vencida: q.vencida } : {}),
        ...(typeof q.pausada === 'boolean' ? { pausada: q.pausada } : {}),
        ...(textoDe(cita.fecha) ? { cita: { fecha: fechaApi(textoDe(cita.fecha)), franja: franjaEnPalabras(textoDe(cita.franja) ?? ''), ...(lugar ? { lugar } : {}) } } : {}),
        ...(textoDe(notaria.fecha) ? { citaNotaria: { notaria: textoDe(notaria.notaria) ?? '', fecha: fechaApi(textoDe(notaria.fecha)), hora: textoDe(notaria.hora) ?? '' } } : {}),
        ...(recibido ? { recibidoEn: fechaApi(recibido) } : {}),
      };
    }),
  };
}

const PASOS_VIVIENDA = ['identidad', 'tradicion', 'escritura', 'registro', 'certificado', 'llaves'] as const;
const ESTADOS_PASO_VIVIENDA = ['hecho', 'actual', 'pendiente'] as const;

/** `vivienda` del premio: el trámite de escritura y registro. */
export function viviendaDe(x: unknown): ViviendaReclamo | undefined {
  const o = abierto(x);
  if (!Array.isArray(o.pasos)) return undefined;
  const cita = abierto(o.cita);
  const gastos = abierto(o.gastos);
  const quienPaga = QUIEN_PAGA.find((q) => q === gastos.quien_paga);
  const texto = textoDe(gastos.texto);
  return {
    pasos: o.pasos.map((p) => {
      const q = abierto(p);
      const fecha = textoDe(q.fecha);
      const detalle = textoDe(q.detalle);
      return {
        codigo: PASOS_VIVIENDA.find((c) => c === q.codigo) ?? 'identidad',
        texto: textoDe(q.texto) ?? '',
        estado: ESTADOS_PASO_VIVIENDA.find((c) => c === q.estado) ?? 'pendiente',
        ...(fecha ? { fecha: fechaApi(fecha) } : {}),
        ...(detalle ? { detalle } : {}),
      };
    }),
    ...(textoDe(cita.fecha) ? { cita: { notaria: textoDe(cita.notaria) ?? '', fecha: fechaApi(textoDe(cita.fecha)), hora: textoDe(cita.hora) ?? '' } } : {}),
    ...(quienPaga || texto ? { gastos: { ...(quienPaga ? { quienPaga } : {}), ...(texto ? { texto } : {}) } } : {}),
  };
}

/** Premio de `GET /premios` o `GET /premios/{boleto_id}` (y de sus acciones) → reclamo del dominio. */
export function reclamoDe(r: unknown, declaracionRecordada?: { nombre: string; tamano: number }): Reclamo {
  const o = abierto(r);
  const pasos = abierto(o.pasos);
  const reclamo: Reclamo = {
    boletoId: textoDe(o.boleto_id) ?? '',
    rifaId: textoDe(o.rifa_codigo) ?? textoDe(o.rifa_id) ?? '',
    plazo: fechaApi(textoDe(o.plazo)),
    pasos: { identidad: pasoDe(pasos.identidad), entrega: pasoDe(pasos.entrega), declaracion: pasoDe(pasos.declaracion) },
  };
  const fechas = abierto(o.fechas);
  const f: NonNullable<Reclamo['fechas']> = {};
  for (const paso of ['identidad', 'entrega', 'declaracion'] as const) {
    const valor = textoDe(fechas[paso]);
    if (valor) f[paso] = fechaApi(valor);
  }
  if (Object.keys(f).length > 0) reclamo.fechas = f;

  if (typeof o.entrega === 'object' && o.entrega !== null) {
    const e = abierto(o.entrega);
    const dia = textoDe(e.fecha);
    const franja = textoDe(e.franja) ?? '';
    const inicio = /(\d{1,2}:\d{2})/.exec(franja)?.[1]?.padStart(5, '0') ?? '00:00';
    const confirmada = textoDe(e.confirmada_en);
    reclamo.entrega = {
      fecha: dia ? (/^\d{4}-\d{2}-\d{2}$/.test(dia) ? `${dia}T${inicio}:00-05:00` : fechaApi(dia)) : '',
      franja: franjaEnPalabras(franja),
      lugar: textoDe(e.lugar) ?? textoDe(e.direccion) ?? '',
      quienEntrega: textoDe(e.quien_entrega) ?? '',
      envio: textoDe(e.envio) ?? '',
      acordada: e.acordada === true,
      ...(confirmada ? { confirmadaEn: fechaApi(confirmada) } : {}),
      acta: textoDe(e.acta) ?? '',
      actaFirmada: e.acta_firmada === true,
      declaracionSubida: e.declaracion_subida === true,
      recibido: e.recibido === true,
    };
  }

  const declaracion = abierto(o.declaracion);
  if (textoDe(declaracion.subida_en) || declaracion.estado === 'recibida') {
    reclamo.declaracion = declaracionRecordada ? { ...declaracionRecordada } : { nombre: 'Archivo subido', tamano: 0 };
  }

  const variante = VARIANTES.find((v) => v === o.variante);
  if (variante) reclamo.variante = variante;
  const dias = numeroDeValor(o.dias_restantes);
  if (dias !== undefined) reclamo.diasRestantes = dias;
  if (typeof o.plazo_por_vencer === 'boolean') reclamo.plazoPorVencer = o.plazo_por_vencer;
  if (typeof o.pausada === 'boolean') reclamo.pausada = o.pausada;

  const verificacion = abierto(o.verificacion);
  const modalidad = textoDe(verificacion.modalidad);
  if (modalidad) reclamo.modalidadIdentidad = modalidad;
  if (typeof verificacion.verificada === 'boolean') reclamo.identidadVista = verificacion.verificada;
  const enLaApp = (['disponible', 'en_revision', 'rechazada'] as const).find((x) => x === verificacion.en_la_app);
  if (enLaApp) reclamo.enLaApp = enLaApp;
  const rechazo = abierto(verificacion.rechazo);
  const motivo = textoDe(rechazo.motivo) ?? textoDe(rechazo.motivo_codigo);
  if (motivo) {
    const foto = textoDe(rechazo.foto_a_repetir);
    reclamo.rechazo = {
      motivo,
      ...(foto ? { fotoARepetir: foto } : {}),
      ...(Array.isArray(rechazo.fotos_a_repetir) ? { fotosARepetir: rechazo.fotos_a_repetir.map(String) } : {}),
      intento: numeroDeValor(rechazo.intento) ?? 1,
      contactoPersona: rechazo.contacto_persona === true,
    };
  }

  if (Array.isArray(o.franjas)) {
    const franjas = o.franjas
      .map((x) => textoDe(x) ?? textoDe(abierto(x).texto) ?? textoDe(abierto(x).codigo))
      .filter((x): x is string => x !== undefined)
      .map(franjaEnPalabras);
    if (franjas.length > 0) reclamo.franjas = franjas;
  }
  if (o.codigo_verificacion && typeof o.codigo_verificacion === 'object') {
    const c = abierto(o.codigo_verificacion);
    const [codigo, generado, vence, validado, ayuda] = [textoDe(o.codigo), textoDe(c.generado_en), textoDe(c.vence), textoDe(c.validado_en), textoDe(c.ayuda)];
    reclamo.codigoEntrega = {
      bloqueado: c.bloqueado === true,
      ...(codigo ? { codigo } : {}),
      ...(generado ? { generadoEn: fechaApi(generado) } : {}),
      ...(vence ? { vence: fechaApi(vence) } : {}),
      ...(validado ? { validadoEn: fechaApi(validado) } : {}),
      ...(ayuda ? { ayuda } : {}),
    };
  }
  const aviso = textoDe(o.aviso);
  if (aviso) reclamo.aviso = aviso;
  const premio = abierto(o.premio);
  const nombrePremio = textoDe(premio.nombre);
  if (nombrePremio) reclamo.premio = { nombre: nombrePremio, valor: pesosDe(numeroDeValor(premio.valor)) };
  const numero = textoDe(o.numero) ?? textoDe(abierto(o.numero).texto);
  if (numero) reclamo.numero = numero;
  const combo = comboDe(o.combo);
  if (combo) {
    reclamo.combo = combo;
    const premioId = textoDe(premio.id);
    if (premioId) reclamo.premioId = premioId;
  }
  const venceEntrega = textoDe(o.vence_entrega);
  if (venceEntrega) reclamo.venceEntrega = fechaApi(venceEntrega);
  if (typeof o.puede_proponer === 'boolean') reclamo.puedeProponer = o.puede_proponer;
  const vivienda = viviendaDe(o.vivienda);
  if (vivienda) reclamo.vivienda = vivienda;
  return reclamo;
}

// ---- Parámetros (`GET /parametros`) --------------------------------------------------------

const MEDIOS_CONOCIDOS = Object.keys(MEDIOS_PAGO) as MedioPago[];
const CODIGOS_COLJUEGOS: readonly CodigoColjuegosPago[] = ['BC', 'CR', 'IN'];

/** Solo los que hoy cobra alguna pasarela. Si no queda ninguno, todos: al pagar se dice por qué no se puede. */
const seCobran = (medios: MedioPagoNorma[] | undefined, hoy: unknown): MedioPagoNorma[] | undefined => {
  const quedan = Array.isArray(hoy) ? medios?.filter((m) => hoy.includes(m.codigo)) : undefined;
  return quedan?.length ? quedan : medios;
};

/** Lista `medios_pago`: códigos («pse») u objetos `{codigo, nombre, codigo_coljuegos, estado}` (A-12). */
function mediosPagoDe(valor: unknown): MedioPagoNorma[] | undefined {
  if (!Array.isArray(valor)) return undefined;
  const salida: MedioPagoNorma[] = [];
  for (const x of valor) {
    const o = abierto(x);
    const codigo = MEDIOS_CONOCIDOS.find((m) => m === (textoDe(x) ?? textoDe(o.codigo)));
    if (!codigo || o.estado === 'inactivo' || o.activo === false) continue;
    const coljuegos = CODIGOS_COLJUEGOS.find((c) => c === textoDe(o.codigo_coljuegos)?.toUpperCase());
    salida.push({ codigo, nombre: textoDe(o.nombre) ?? MEDIOS_PAGO[codigo], ...(coljuegos ? { codigoColjuegos: coljuegos } : {}) });
  }
  return salida;
}

/** `{ [clave]: valor }` solo si hay valor (para los parámetros opcionales). */
const opcional = <K extends string>(clave: K, valor: number | undefined): Partial<Record<K, number>> =>
  valor === undefined ? {} : ({ [clave]: valor } as Record<K, number>);

/**
 * `GET /parametros` → parámetros de la compra. Toma lo que haya y, para lo que todavía no exista en la API,
 * el valor de la norma (reserva 10 minutos, edad 18, confirmación cada 12 meses).
 */
export function parametrosDe(p: C.ParametrosSalida): ParametrosCompra {
  const valores = new Map(p.parametros.map((x) => [x.clave, x.valor] as const));
  const numero = (clave: string) => numeroDeValor(valores.get(clave));
  const booleano = (clave: string, porDefecto: boolean) => {
    const v = valores.get(clave);
    return typeof v === 'boolean' ? v : porDefecto;
  };
  const meses = numero('plazo_reclamo_premio_meses');
  const reglaCierre = textoDe(valores.get('cierre_ventas_regla'));
  const horaCierre = textoDe(valores.get('cierre_ventas_hora'));
  const horasAntes = numero('cierre_ventas_horas_antes');
  const franjas = valores.get('entrega_franjas');
  const suspendidas = ventasSuspendidasDe({
    ventas_suspendidas: valores.get('ventas_suspendidas'),
    ventas_suspendidas_motivo: valores.get('ventas_suspendidas_motivo'),
    ventas_suspendidas_en: valores.get('ventas_suspendidas_en'),
  });
  return conTextos({
    reservaMinutos: numero('reserva_minutos') ?? 10,
    plazoReclamoPremio: meses !== undefined ? { cantidad: meses, unidad: 'meses' } : { cantidad: numero('plazo_reclamo_premio_dias') ?? 365, unidad: 'dias' },
    cierreVentas:
      reglaCierre === 'dia_habil_anterior' || (reglaCierre === undefined && horasAntes === undefined)
        ? { regla: 'dia_habil_anterior', ...(horaCierre ? { hora: horaCierre } : {}) }
        : { regla: 'horas_antes', horasAntes: horasAntes ?? 0 },
    edadMinima: numero('edad_minima') ?? 18,
    actualizacionJugadorMeses: numero('jugador_actualizacion_meses') ?? 12,
    registroAntesDeComprar: booleano('registro_jugador_antes_de_comprar', true),
    ubicacionRequerida: booleano('ubicacion_compra_requerida', true),
    sesionUnica: booleano('sesion_unica', true),
    maximoNumerosPorCompra: numero('max_numeros_por_compra') ?? MAXIMO_NUMEROS,
    mediosPago: seCobran(mediosPagoDe(valores.get('medios_pago')), abierto(p).medios_que_se_cobran) ?? MEDIOS_CONOCIDOS.map((codigo) => ({ codigo, nombre: MEDIOS_PAGO[codigo] })),
    franjasEntrega: Array.isArray(franjas) ? franjas.filter((x): x is string => typeof x === 'string').map(franjaEnPalabras) : [],
    ...(suspendidas ? { ventasSuspendidas: suspendidas } : {}),
    ...opcional('derechosExplotacionPb', numero('derechos_explotacion_pb')),
    ...opcional('premioMinimoPb', numero('premio_minimo_pb')),
    ...opcional('retencionIdentidadMeses', numero('identidad_ganador_retencion_meses')),
  });
}

// ---- Reclamos a soporte (C16) -------------------------------------------------------------------

/** Lo que devuelven las rutas `/cuenta/reclamos…` (el contrato las publica como objeto libre). */
interface ReclamoApi {
  numero: string;
  tipo: string;
  tipo_texto: string;
  asunto?: string | null;
  estado: string;
  abierto: boolean;
  rifa?: { codigo: string } | null;
  abierto_en: string;
  respuesta_antes_de?: string | null;
  cerrado_en?: string | null;
  respuesta_final?: string | null;
  mensajes?: { id: string; autor_tipo: string; texto: string; adjuntos?: string[]; creado_en: string }[];
}

const TIPOS_RECLAMO: Record<string, string> = {
  'Pago o cobro': 'pago',
  'Mi boleto': 'boleto',
  'Sorteo o resultado': 'sorteo',
  'Entrega del premio': 'entrega',
  'Mi cuenta': 'cuenta',
};

/** Tema que elige la persona → tipo de la API. «Un rifador» y lo que no exista allá van como «otro», con su asunto. */
export function tipoReclamoDe(tema: string): string {
  return TIPOS_RECLAMO[tema.trim()] ?? 'otro';
}

export function reclamoSoporteDe(crudo: Record<string, unknown>): ReclamoCuenta {
  const r = crudo as unknown as ReclamoApi;
  const respondido = r.estado === 'esperando_usuario' || r.mensajes?.at(-1)?.autor_tipo === 'equipo';
  return {
    id: r.numero,
    tema: r.tipo === 'otro' && r.asunto ? r.asunto : r.tipo_texto,
    estado: !r.abierto ? 'cerrado' : respondido ? 'respondido' : 'abierto',
    fecha: r.abierto_en,
    ...(r.abierto && r.respuesta_antes_de ? { respuestaAntesDe: r.respuesta_antes_de } : {}),
    ...(r.cerrado_en ? { cerradoEn: r.cerrado_en } : {}),
  };
}

export function reclamoSoporteDetalleDe(crudo: Record<string, unknown>): ReclamoCuentaDetalle {
  const r = crudo as unknown as ReclamoApi;
  const mensajes = r.mensajes ?? [];
  return {
    ...reclamoSoporteDe(crudo),
    detalle: mensajes[0]?.texto ?? '',
    ...(r.rifa ? { rifaId: r.rifa.codigo } : {}),
    mensajes: mensajes.map((m) => ({
      id: m.id,
      autor: m.autor_tipo === 'usuario' ? 'yo' : 'soporte',
      fecha: m.creado_en,
      texto: m.texto,
      ...(m.adjuntos?.length ? { adjuntos: m.adjuntos.length } : {}),
    })),
  };
}
