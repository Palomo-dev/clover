/**
 * Registro del jugador (norma de Coljuegos, requerimientos técnicos §3.3.2.1; RQ-104 a RQ-110).
 * Lógica pura: validar los datos, la edad, buscar municipios, el municipio más cercano a una ubicación,
 * qué campos leídos de la cédula hay que revisar y cuándo toca volver a confirmar los datos (cada 12 meses).
 */
import {
  CONFIANZA_MINIMA,
  type CampoLeido,
  type DatosJugador,
  type EstadoRegistro,
  type FechaISO,
  type Genero,
  type LecturaDocumento,
  type Lugar,
  type Municipio,
  type TipoIdentificacion,
  type Ubicacion,
} from '../tipos';
import { partesColombia } from './formato';
import { validarCelular, validarCorreo, validarDocumento, type Validacion } from './validaciones';

/** Municipio con las coordenadas de su cabecera (para hallar el más cercano a una ubicación). */
export interface MunicipioUbicado extends Municipio {
  latitud: number;
  longitud: number;
}

/** Errores por campo, con el texto para mostrar bajo cada uno. Vacío = todo bien. */
export type ErroresJugador = Partial<Record<keyof DatosJugador, string>>;

export const EDAD_MINIMA = 18;
/** Cada cuánto se confirman los datos (RQ-106). */
export const MESES_CONFIRMACION = 12;
/** Más allá de esta distancia del municipio más cercano, `municipioMasCercano` devuelve null. */
export const DISTANCIA_MAXIMA_KM = 50;

export const TIPOS_IDENTIFICACION: Record<TipoIdentificacion, string> = {
  CC: 'Cédula de ciudadanía',
  CE: 'Cédula de extranjería',
  PPT: 'Permiso por protección temporal',
  PA: 'Pasaporte',
  PEP: 'Permiso especial de permanencia',
};

export const GENEROS: Record<Genero, string> = {
  femenino: 'Femenino',
  masculino: 'Masculino',
  otro: 'Otro',
};

// ---- Fechas -------------------------------------------------------------------------------------

const FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;
const dos = (n: number) => n.toString().padStart(2, '0');

/** Partes de una fecha AAAA-MM-DD, o null si no es una fecha real (p. ej. 2026-02-30). */
function partesFecha(valor: string): { anio: number; mes: number; dia: number } | null {
  const m = FECHA.exec(valor.trim());
  if (!m) return null;
  const anio = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  const d = new Date(Date.UTC(anio, mes - 1, dia));
  if (d.getUTCFullYear() !== anio || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return { anio, mes, dia };
}

/** Día de hoy en Colombia como AAAA-MM-DD. Acepta una fecha AAAA-MM-DD tal cual. */
function diaColombia(hoy: Date | string): string {
  if (typeof hoy === 'string' && FECHA.test(hoy.trim())) return hoy.trim();
  const p = partesColombia(hoy);
  return `${p.anio}-${dos(p.mes)}-${dos(p.dia)}`;
}

/** Edad cumplida en `hoy` (en Colombia) para alguien nacido el `fechaNacimiento` (AAAA-MM-DD). */
export function edadEn(fechaNacimiento: string, hoy: Date | string = new Date()): number {
  const n = partesFecha(fechaNacimiento);
  const h = partesFecha(diaColombia(hoy));
  if (!n || !h) return Number.NaN;
  let e = h.anio - n.anio;
  if (h.mes < n.mes || (h.mes === n.mes && h.dia < n.dia)) e -= 1;
  return e;
}

/** El alias se escribe como un nombre: «Valeria Peñalosa». La misma regla del servidor. */
const LETRA = '0-9A-Za-zÀ-ÖØ-öø-ɏ';
const ALIAS = new RegExp(`^[${LETRA}][${LETRA} ._-]{1,18}[${LETRA}._]$`);
export const AYUDA_ALIAS = 'De 3 a 20: letras, números, espacios, punto o guion.';

/** Sin espacios a los lados ni repetidos. */
export function limpiarAlias(alias: string): string {
  return alias.normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** Texto del error, o `null` si el alias sirve. */
export function validarAlias(alias: string): string | null {
  return ALIAS.test(limpiarAlias(alias)) ? null : 'Usa entre 3 y 20 caracteres: letras, números, espacios, punto o guion.';
}

/** Tiene 18 años cumplidos en `hoy`. Una fecha no válida no es mayor de edad. */
export function esMayorDeEdad(fechaNacimiento: string, hoy: Date | string = new Date()): boolean {
  return edadEn(fechaNacimiento, hoy) >= EDAD_MINIMA;
}

/** La primera vez que la fecha escrita da menos de 18: puede ser un error de dedo, así que se deja corregir. */
export const REVISA_TU_EDAD = 'Con esta fecha aún no cumples 18 años. Si te equivocaste, corrígela. Si está bien, continúa.';

/** Suma meses a una fecha (el 29/02 más 12 meses cae el 28/02). */
function sumarMeses(anio: number, mes: number, dia: number, meses: number) {
  const total = anio * 12 + (mes - 1) + meses;
  const a = Math.floor(total / 12);
  const m = (total % 12) + 1;
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { anio: a, mes: m, dia: Math.min(dia, ultimo) };
}

/**
 * Cuándo vence la confirmación de los datos: 12 meses después de `confirmadoEn`.
 * Con una fecha AAAA-MM-DD devuelve AAAA-MM-DD; con fecha y hora, fecha y hora de Colombia (-05:00).
 */
export function vencimientoConfirmacion(confirmadoEn: FechaISO): FechaISO {
  const soloFecha = partesFecha(confirmadoEn);
  if (soloFecha) {
    const v = sumarMeses(soloFecha.anio, soloFecha.mes, soloFecha.dia, MESES_CONFIRMACION);
    return `${v.anio}-${dos(v.mes)}-${dos(v.dia)}`;
  }
  const p = partesColombia(confirmadoEn);
  const v = sumarMeses(p.anio, p.mes, p.dia, MESES_CONFIRMACION);
  return `${v.anio}-${dos(v.mes)}-${dos(v.dia)}T${dos(p.hora)}:${dos(p.minuto)}:${dos(p.segundo)}-05:00`;
}

/** Instante (ms) de una fecha; AAAA-MM-DD es la medianoche de Colombia. */
function instante(fecha: FechaISO): number {
  return Date.parse(FECHA.test(fecha.trim()) ? `${fecha.trim()}T00:00:00-05:00` : fecha);
}

/** Ya pasaron 12 meses desde la última confirmación. Sin confirmación (registro sin hacer): false. */
export function requiereConfirmacion(confirmadoEn: FechaISO | undefined, hoy: Date = new Date()): boolean {
  if (!confirmadoEn) return false;
  return instante(vencimientoConfirmacion(confirmadoEn)) <= hoy.getTime();
}

/** Estado del registro a partir de los datos guardados y la fecha de la última confirmación. */
export function estadoRegistroDe(
  datos: DatosJugador | undefined,
  confirmadoEn: FechaISO | undefined,
  hoy: Date = new Date(),
): EstadoRegistro {
  if (!datos || !confirmadoEn) return { completo: false, requiereConfirmacion: false };
  return {
    completo: true,
    requiereConfirmacion: requiereConfirmacion(confirmadoEn, hoy),
    confirmadoEn,
    vence: vencimientoConfirmacion(confirmadoEn),
    datos,
  };
}

// ---- Validación ---------------------------------------------------------------------------------

const NOMBRE = /^[\p{L}][\p{L}\s'’.-]*$/u;

function validarParteNombre(valor: string | undefined, que: string, opcional: boolean): Validacion {
  const v = (valor ?? '').trim();
  if (!v) return opcional ? null : `Escribe tu ${que} como aparece en tu documento.`;
  if (v.length < 2 && !opcional) return `Revisa tu ${que}.`;
  if (!NOMBRE.test(v)) return `Revisa tu ${que}: solo letras.`;
  if (v.length > 60) return `Tu ${que} es muy largo. Máximo 60 caracteres.`;
  return null;
}

function validarLugar(lugar: Lugar | undefined, que: string): Validacion {
  if (!lugar?.texto.trim()) return `Escribe el lugar de ${que}.`;
  if (lugar.municipio && !/^\d{5}$/.test(lugar.municipio.codigoDane)) return `Revisa el lugar de ${que}.`;
  return null;
}

/**
 * Valida los datos del registro (§3.3.2.1). Devuelve un error por campo; vacío si todo está bien.
 * Pide 18 años cumplidos, la expedición después del nacimiento (la cédula de ciudadanía, desde los 18) y,
 * con cédula de extranjería, que no esté vencida.
 */
/** Documentos que vencen y piden fecha de vencimiento (plan Coljuegos A-05): CE, PPT y PEP. */
export function documentoQueVence(tipo: TipoIdentificacion): boolean {
  return tipo === 'CE' || tipo === 'PPT' || tipo === 'PEP';
}

export function validarDatosJugador(d: DatosJugador, hoy: Date | string = new Date()): ErroresJugador {
  const errores: ErroresJugador = {};
  const poner = (campo: keyof DatosJugador, error: Validacion) => {
    if (error) errores[campo] = error;
  };
  const dia = diaColombia(hoy);

  if (!(d.tipoIdentificacion in TIPOS_IDENTIFICACION)) poner('tipoIdentificacion', 'Elige el tipo de documento.');
  else poner('numeroIdentificacion', validarDocumento(d.tipoIdentificacion, d.numeroIdentificacion ?? ''));

  poner('primerNombre', validarParteNombre(d.primerNombre, 'primer nombre', false));
  poner('segundoNombre', validarParteNombre(d.segundoNombre, 'segundo nombre', true));
  poner('primerApellido', validarParteNombre(d.primerApellido, 'primer apellido', false));
  poner('segundoApellido', validarParteNombre(d.segundoApellido, 'segundo apellido', true));
  if (!(d.genero in GENEROS)) poner('genero', 'Elige tu género.');

  const nacimiento = partesFecha(d.fechaNacimiento ?? '');
  if (!d.fechaNacimiento?.trim()) poner('fechaNacimiento', 'Escribe tu fecha de nacimiento.');
  else if (!nacimiento) poner('fechaNacimiento', 'Revisa la fecha de nacimiento (día, mes y año).');
  else if (d.fechaNacimiento > dia) poner('fechaNacimiento', 'La fecha de nacimiento no puede ser futura.');
  else if (edadEn(d.fechaNacimiento, dia) > 120) poner('fechaNacimiento', 'Revisa el año de nacimiento.');
  else if (!esMayorDeEdad(d.fechaNacimiento, dia)) poner('fechaNacimiento', 'Para comprar debes tener 18 años cumplidos.');
  poner('lugarNacimiento', validarLugar(d.lugarNacimiento, 'nacimiento'));

  const expedicion = partesFecha(d.fechaExpedicion ?? '');
  if (!d.fechaExpedicion?.trim()) poner('fechaExpedicion', 'Escribe la fecha de expedición del documento.');
  else if (!expedicion) poner('fechaExpedicion', 'Revisa la fecha de expedición (día, mes y año).');
  else if (d.fechaExpedicion > dia) poner('fechaExpedicion', 'La fecha de expedición no puede ser futura.');
  else if (nacimiento && d.fechaExpedicion <= d.fechaNacimiento) {
    poner('fechaExpedicion', 'La fecha de expedición debe ser posterior a la de nacimiento.');
  } else if (nacimiento && d.tipoIdentificacion === 'CC' && edadEn(d.fechaNacimiento, d.fechaExpedicion) < EDAD_MINIMA) {
    poner('fechaExpedicion', 'La cédula de ciudadanía se expide desde los 18 años. Revisa la fecha.');
  }
  poner('lugarExpedicion', validarLugar(d.lugarExpedicion, 'expedición'));

  if (documentoQueVence(d.tipoIdentificacion)) {
    const v = d.vencimientoDocumento?.trim() ?? '';
    if (!v) poner('vencimientoDocumento', 'Escribe la fecha de vencimiento de tu documento.');
    else if (!partesFecha(v)) poner('vencimientoDocumento', 'Revisa la fecha de vencimiento (día, mes y año).');
    else if (v < dia) poner('vencimientoDocumento', 'Tu documento está vencido.');
  }

  poner('correo', validarCorreo(d.correo ?? ''));
  poner('celular', validarCelular(d.celular ?? ''));
  if (!d.municipio || !/^\d{5}$/.test(d.municipio.codigoDane) || !d.municipio.nombre?.trim()) {
    poner('municipio', 'Elige el municipio desde el que compras.');
  }
  if (!d.direccion?.trim()) poner('direccion', 'Escribe tu dirección de residencia.');
  else if (d.direccion.trim().length < 6) poner('direccion', 'Revisa la dirección: incluye calle o carrera y número.');
  if (d.autorizaDatos !== true) poner('autorizaDatos', 'Para registrarte debes autorizar el tratamiento de tus datos.');
  return errores;
}

export function hayErrores(errores: ErroresJugador): boolean {
  return Object.keys(errores).length > 0;
}

// ---- Municipios ---------------------------------------------------------------------------------

/** Quita tildes, mayúsculas, signos y espacios de más: «Bogotá, D.C.» → «bogota d c». */
export function normalizarBusqueda(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim();
}

/** «Medellín, Antioquia»; «Bogotá, D.C.» (sin repetir cuando el departamento se llama igual). */
export function textoMunicipio(m: Municipio): string {
  return m.nombre === m.departamento ? m.nombre : `${m.nombre}, ${m.departamento}`;
}

/** Lugar de Colombia a partir de un municipio. */
export function lugarDe(m: Municipio): Lugar {
  return { municipio: soloMunicipio(m), texto: textoMunicipio(m) };
}

/** Deja solo código, nombre y departamento (sin coordenadas ni nada más). */
export function soloMunicipio(m: Municipio): Municipio {
  return { codigoDane: m.codigoDane, nombre: m.nombre, departamento: m.departamento };
}

/**
 * Busca municipios por nombre o departamento, sin tildes ni mayúsculas. Primero los que empiezan por el
 * texto, luego los que tienen una palabra que empieza por él, luego los que lo contienen; un código
 * DANE de 2 a 5 cifras busca por código. Texto vacío → lista vacía.
 */
export function filtrarMunicipios(lista: readonly Municipio[], texto: string, maximo = 20): Municipio[] {
  const q = normalizarBusqueda(texto);
  if (!q) return [];
  const puntaje = (m: Municipio): number => {
    if (/^\d+$/.test(q)) return m.codigoDane.startsWith(q) ? 1 : 0;
    const nombre = normalizarBusqueda(m.nombre);
    const depto = normalizarBusqueda(m.departamento);
    const palabras = q.split(' ');
    const conDepto = `${nombre} ${depto}`;
    if (nombre === q) return 6;
    if (nombre.startsWith(q)) return 5;
    if (nombre.split(' ').some((p) => p.startsWith(q))) return 4;
    if (nombre.includes(q)) return 3;
    // «medellin antioquia», «cali valle»: cada palabra empieza alguna palabra del nombre o el departamento.
    if (palabras.every((w) => conDepto.split(' ').some((p) => p.startsWith(w)))) return 2;
    if (depto.includes(q)) return 1;
    return 0;
  };
  return lista
    .map((m) => ({ m, p: puntaje(m) }))
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p || a.m.nombre.localeCompare(b.m.nombre, 'es'))
    .slice(0, maximo)
    .map((x) => soloMunicipio(x.m));
}

/** Distancia en kilómetros entre dos puntos (fórmula de haversine). */
export function distanciaKm(a: Ubicacion, b: Ubicacion): number {
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.latitud - a.latitud);
  const dLon = rad(b.longitud - a.longitud);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitud)) * Math.cos(rad(b.latitud)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Caja que contiene a Colombia, con San Andrés y Providencia. Fuera de ella no se busca. */
const CAJA_COLOMBIA = { latMin: -4.3, latMax: 13.6, lonMin: -82, lonMax: -66.8 };

export function dentroDeColombia(u: Ubicacion): boolean {
  return (
    Number.isFinite(u.latitud) &&
    Number.isFinite(u.longitud) &&
    u.latitud >= CAJA_COLOMBIA.latMin &&
    u.latitud <= CAJA_COLOMBIA.latMax &&
    u.longitud >= CAJA_COLOMBIA.lonMin &&
    u.longitud <= CAJA_COLOMBIA.lonMax
  );
}

/**
 * El municipio de la lista cuya cabecera está más cerca de la ubicación, o null si la ubicación está
 * fuera de Colombia o el más cercano queda a más de `maximoKm` (la persona lo elige en el buscador).
 */
export function municipioMasCercano<T extends MunicipioUbicado>(
  lista: readonly T[],
  ubicacion: Ubicacion,
  maximoKm = DISTANCIA_MAXIMA_KM,
): T | null {
  if (!dentroDeColombia(ubicacion)) return null;
  let mejor: T | null = null;
  let menor = Number.POSITIVE_INFINITY;
  for (const m of lista) {
    const d = distanciaKm(ubicacion, m);
    if (d < menor) {
      menor = d;
      mejor = m;
    }
  }
  return menor <= maximoKm ? mejor : null;
}

// ---- Lectura del documento ------------------------------------------------------------------------

/** Campos leídos del documento (sin la referencia del archivo ni los datos de la lectura). */
export type CampoLectura = Exclude<keyof LecturaDocumento, 'referencia' | 'lecturaId' | 'seBorraEn'>;

export const CAMPOS_LECTURA: readonly CampoLectura[] = [
  'tipoIdentificacion',
  'numeroIdentificacion',
  'primerNombre',
  'segundoNombre',
  'primerApellido',
  'segundoApellido',
  'genero',
  'fechaNacimiento',
  'lugarNacimiento',
  'fechaExpedicion',
  'lugarExpedicion',
  'vencimientoDocumento',
];

/** Campos que pueden no existir: un null leído con confianza es «no tiene» (no hay que revisarlo). */
const OPCIONALES: readonly CampoLectura[] = ['segundoNombre', 'segundoApellido', 'vencimientoDocumento'];

/**
 * Campos que la persona debe revisar en la confirmación: los que el lector no pudo leer (null) o leyó
 * con confianza menor que `CONFIANZA_MINIMA`. Un campo opcional (segundo nombre, segundo apellido,
 * vencimiento) que viene null con confianza alta es «no tiene» y no se marca; el vencimiento solo
 * cuenta con documentos que vencen (CE, PPT y PEP).
 */
export function camposPorRevisar(lectura: LecturaDocumento): CampoLectura[] {
  const tipo = lectura.tipoIdentificacion.valor;
  const vence = tipo !== null && documentoQueVence(tipo);
  return CAMPOS_LECTURA.filter((campo) => {
    if (campo === 'vencimientoDocumento' && !vence && tipo !== null) return false;
    const c = lectura[campo] as CampoLeido<unknown>;
    if (c.valor === null) return !(OPCIONALES.includes(campo) && c.confianza >= CONFIANZA_MINIMA);
    return c.confianza < CONFIANZA_MINIMA;
  });
}

/** Borrador del formulario de registro: lo que se tenga, por completar y confirmar. */
export type BorradorJugador = Partial<DatosJugador>;

/**
 * Prellena el formulario con lo leído de la cédula. Lo leído (aunque tenga confianza baja: se marca para
 * revisar con `camposPorRevisar`) gana sobre `base`; lo que el lector no leyó y lo que no está en la
 * cédula (correo, celular, municipio, autorización) sale de `base`.
 */
export function datosDesdeLectura(lectura: LecturaDocumento, base: BorradorJugador = {}): BorradorJugador {
  const salida: BorradorJugador = { ...base };
  const escribir = salida as Record<string, unknown>;
  for (const campo of CAMPOS_LECTURA) {
    const valor = (lectura[campo] as CampoLeido<unknown>).valor;
    if (valor !== null && valor !== '') escribir[campo] = typeof valor === 'object' ? { ...valor } : valor;
  }
  if (salida.tipoIdentificacion && !documentoQueVence(salida.tipoIdentificacion)) delete salida.vencimientoDocumento;
  return salida;
}
