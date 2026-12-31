/**
 * Regalos de los rifadores a quienes ya compraron: tipos, plazos y la lógica que no depende de dónde salen los datos.
 *
 * Un regalo es aparte del premio de la rifa: lo paga y lo entrega el rifador, y Clover elige al azar y vigila que llegue.
 * En dinero lo pasa el rifador, directo a quien gana: Clover no recibe esa plata.
 */
import type { ArchivoDescargado, ArchivoSubido, FechaISO, Id, ImagenDocumento, Pesos } from './tipos';

export type TipoRegalo = 'bono' | 'producto' | 'dinero';
/** `programado` se elige más adelante; `cerrado` y `solicitado` son los segundos en que se está eligiendo. */
export type EstadoRegalo = 'programado' | 'cerrado' | 'solicitado' | 'entregando' | 'cumplido' | 'cancelado';
export type EstadoMiRegalo = 'por_datos' | 'por_entregar' | 'enviado' | 'cumplido' | 'vencido' | 'atrasado' | 'en_revision';

export type MedioRegalo = 'nequi' | 'daviplata' | 'llave' | 'cuenta';

/** Lo que la persona escribe para recibirlo. Solo van los campos que pide el tipo de regalo. */
export interface DatosRegalo {
  correo?: string;
  direccion?: string;
  ciudad?: string;
  talla?: string;
  medio?: MedioRegalo;
  numero?: string;
  llave?: string;
  banco?: string;
  tipoCuenta?: 'ahorros' | 'corriente';
  titular?: string;
  /** Del titular; solo con cuenta de banco: el banco lo pide para la transferencia. */
  documento?: string;
}
export type CampoRegalo = keyof DatosRegalo;

export interface PruebaEnvio {
  subidaEn: FechaISO;
  /** `coincide` y `aceptada`: cuadra con el regalo. `a_persona`: la mira una persona de Clover. */
  estado: 'coincide' | 'a_persona' | 'aceptada';
  /** Si se puede abrir lo que subió el rifador: está en `archivo`. */
  conArchivo: boolean;
  /** `ruta` se baja con `descargar`: pide sesión. Si no es imagen (PDF, video), se abre aparte. */
  archivo?: { ruta: string; tipo: string; esImagen: boolean };
  revisado: { texto: string; cumplido: boolean }[];
}

export type MotivoNoLlego = 'no_veo' | 'llego_menos' | 'datos_mal' | 'otra';

export interface ReclamoRegalo {
  motivo: MotivoNoLlego;
  texto: string;
  detalle?: string;
  cuando: FechaISO;
  respuestaRifador?: string;
  respuestaEn?: FechaISO;
  /** Lo que la persona agregó después. `foto` se baja con `descargar`. */
  informacion?: { id: Id; texto?: string; foto?: string; cuando: FechaISO }[];
}

/** Lo que pasa con el regalo de esta persona, cuando le salió. */
export interface MiRegalo {
  estado: EstadoMiRegalo;
  /** Con el que lo ven los demás: su alias o, si no tiene, «Comprador 0059». Nunca una parte de su nombre. */
  alias?: string;
  /** «1 bono de $ 100.000» */
  que: string;
  elegidoEn: FechaISO;
  /** Hasta cuándo puede dejar sus datos. */
  datosHasta: FechaISO;
  /** Hasta cuándo tiene el rifador para enviarlo. */
  entregarHasta?: FechaISO;
  enviadoEn?: FechaISO;
  cerradoEn?: FechaISO;
  datos?: DatosRegalo;
  pide: CampoRegalo[];
  datosSeBorranEn?: FechaISO;
  prueba?: PruebaEnvio;
  reclamo?: ReclamoRegalo;
  respuestaClover?: string;
  /** Plazos que dice el servidor; mandan sobre los que se calculan aquí. */
  confirmarHasta?: FechaISO;
  arreglarHasta?: FechaISO;
  /** Ya lo tiene una persona de Clover. `null`: todavía no. Sin el campo, no se sabe. */
  loVeClover?: { desde: FechaISO; respondeAntesDe?: FechaISO } | null;
  /** Cuántas veces más puede agregar información a su aviso. */
  informacionQuedan?: number;
  puede: { dejarDatos: boolean; confirmar: boolean; noLlego: boolean; agregarInformacion?: boolean };
}

export interface Regalo {
  /** Código «RG-…». */
  id: Id;
  /** «Regalo del viernes» */
  nombre: string;
  tipo: TipoRegalo;
  /** «2 bonos de $ 100.000» */
  que: string;
  descripcion?: string;
  /** Se baja con `descargar`: pide sesión y un boleto de esa rifa. */
  foto?: string;
  /** Valor de cada uno. */
  valor: Pesos;
  cantidad: number;
  /** Los bonos vencen. */
  bonoVence?: FechaISO;
  estado: EstadoRegalo;
  /** Cuándo se elige. */
  eligeEn: FechaISO;
  listaCerradaEn?: FechaISO;
  elegidoEn?: FechaISO;
  /** Cuántas personas participan. */
  participan: number;
  participas: boolean;
  miPuesto?: number;
  /** Ya hay prueba pública de cómo se eligió. */
  conPrueba: boolean;
  rifa: { id: Id; nombre: string };
  rifador: string;
  /** «Avísame cuando elijan». `disponible`: todavía se puede pedir. */
  avisame?: { pedido: boolean; disponible: boolean };
  mio?: MiRegalo;
}

/** Prueba pública de cómo se eligió («Así se eligió»). */
export interface PruebaRegalo {
  id: Id;
  titulo: string;
  nombre: string;
  rifa: string;
  rifador: string;
  participantes: number;
  pasos: { titulo: string; cuando?: FechaISO; texto?: string; hecho: boolean }[];
  ganadores: { puesto: number; alias: string; suplente: boolean }[];
  /** Cómo repetir la cuenta, en palabras del servidor. */
  comoRepetir?: string;
  numeroAleatorio?: string;
  huellaLista?: string;
  /** null mientras no haya número. */
  daLoMismo: boolean | null;
}

export interface MetodosRegalos {
  /** Regalos de las rifas donde la persona tiene boleto. */
  regalos(): Promise<Regalo[]>;
  /** Regalos de una rifa donde tiene boleto. Vacío si no tiene. */
  regalosDeRifa(rifaId: Id): Promise<Regalo[]>;
  regalo(id: Id): Promise<Regalo>;
  /**
   * Deja (o cambia) los datos para recibirlo; al llamarlo, la persona ya autorizó dárselos al rifador.
   * `datos_invalidos` trae `detalle.campo`.
   */
  dejarDatosRegalo(id: Id, datos: DatosRegalo): Promise<Regalo>;
  /** «Sí, lo recibí completo». Cierra el regalo y no se deshace. `mostrar`: sale en el perfil del rifador, sin el valor. */
  confirmarRegalo(id: Id, opciones?: { mensaje?: string; mostrar?: boolean }): Promise<Regalo>;
  /** «No me ha llegado». `detalle` hasta 200 caracteres; obligatorio con `otra`. */
  avisarRegaloNoLlego(
    id: Id,
    aviso: { motivo: MotivoNoLlego; detalle?: string; archivo?: string | ArchivoSubido | ImagenDocumento },
  ): Promise<Regalo>;
  /** «Avísame cuando elijan»: lo pide (`si`) o lo quita. Se puede repetir. */
  avisarmeRegalo(id: Id, si: boolean): Promise<Regalo>;
  /** Algo más sobre un regalo en revisión: texto (hasta 500), foto o los dos. Hasta 3 veces por aviso. */
  agregarInformacionRegalo(id: Id, info: { texto?: string; archivo?: string | ArchivoSubido | ImagenDocumento }): Promise<Regalo>;
  /** Pública: también sin sesión. `paso_no_disponible` si todavía no se elige. */
  pruebaRegalo(id: Id): Promise<PruebaRegalo>;
  /** La lista sellada (JSON) o la prueba en PDF. */
  descargarPruebaRegalo(id: Id, que: 'lista' | 'documento'): Promise<ArchivoDescargado>;
}

// ---- Lógica --------------------------------------------------------------------------------------

/** Plazos del reglamento de regalos, en días. */
export const PLAZOS_REGALO = { datos: 7, entrega: 3, atrasoAPersona: 3, arreglo: 2, persona: 2, confirmar: 7, borrarDatos: 30 } as const;
export const MAXIMO_DETALLE_REGALO = 200;
export const MAXIMO_INFORMACION_REGALO = 500;
const DIA = 86_400_000;

/** Lo que se le muestra a la persona. Cada una es una pantalla. */
export type EtapaRegalo =
  | 'pronto'
  | 'eligiendo'
  | 'ganaste'
  | 'falta'
  | 'espera'
  | 'tarde'
  | 'llego'
  | 'revision'
  | 'persona'
  | 'recibido'
  | 'vencio'
  | 'cancelado'
  | 'no_saliste'
  | 'sin_participar';

/** `fecha` + `dias`, en ISO con la hora de Colombia. */
export function sumarDias(fecha: FechaISO, dias: number): FechaISO {
  const t = Date.parse(fecha) + dias * DIA - 5 * 3_600_000;
  return `${new Date(t).toISOString().slice(0, 19)}-05:00`;
}

/** Con `loVeClover` (aunque sea `null`) los plazos los dice el servidor: si no manda uno, no se inventa. */
const plazosDelServidor = (m: MiRegalo): boolean => m.loVeClover !== undefined;

/** Desde cuándo lo revisa Clover si el rifador no lo arregla; o hasta cuándo puede arreglarlo. */
export function arreglarHasta(m: MiRegalo): FechaISO | undefined {
  if (plazosDelServidor(m)) return m.arreglarHasta;
  return m.arreglarHasta ?? (m.reclamo ? sumarDias(m.reclamo.cuando, PLAZOS_REGALO.arreglo) : undefined);
}
/** Hasta cuándo se puede responder antes de que el sistema lo cierre solo. */
export function confirmarHasta(m: MiRegalo): FechaISO | undefined {
  if (plazosDelServidor(m)) return m.confirmarHasta;
  return m.confirmarHasta ?? (m.enviadoEn ? sumarDias(m.enviadoEn, PLAZOS_REGALO.confirmar) : undefined);
}
/** Un regalo atrasado: cuándo pasa a una persona de Clover. */
export function pasaAPersonaEn(m: MiRegalo): FechaISO | undefined {
  return m.entregarHasta && !plazosDelServidor(m) ? sumarDias(m.entregarHasta, PLAZOS_REGALO.atrasoAPersona) : undefined;
}
/** Antes de cuándo responde la persona de Clover. */
export function respondeCloverHasta(m: MiRegalo): FechaISO | undefined {
  if (plazosDelServidor(m)) return m.loVeClover?.respondeAntesDe;
  const hasta = arreglarHasta(m);
  return hasta ? sumarDias(hasta, PLAZOS_REGALO.persona) : undefined;
}

export function etapaRegalo(r: Regalo, ahora: Date): EtapaRegalo {
  if (r.estado === 'cancelado') return 'cancelado';
  const m = r.mio;
  if (!m) {
    if (r.estado === 'programado') return r.participas ? 'pronto' : 'sin_participar';
    if (r.estado === 'cerrado' || r.estado === 'solicitado') return r.participas ? 'eligiendo' : 'sin_participar';
    return r.participas ? 'no_saliste' : 'sin_participar';
  }
  switch (m.estado) {
    case 'por_datos':
      // Con dos días o menos ya es el último aviso.
      return Date.parse(m.datosHasta) - ahora.getTime() <= 2 * DIA ? 'falta' : 'ganaste';
    case 'por_entregar':
      return 'espera';
    case 'atrasado':
      return 'tarde';
    case 'enviado':
      return 'llego';
    case 'cumplido':
      return 'recibido';
    case 'vencido':
      return 'vencio';
    case 'en_revision': {
      if (m.loVeClover !== undefined) return m.loVeClover ? 'persona' : 'revision';
      // Si no se dice quién lo tiene: sin aviso de la persona, o pasado el plazo del rifador, lo tiene Clover.
      const hasta = arreglarHasta(m);
      return !hasta || ahora.getTime() > Date.parse(hasta) || m.prueba?.estado === 'a_persona' ? 'persona' : 'revision';
    }
  }
}

/** Grupos de «Tus regalos»: lo que espera una respuesta de la persona, lo que viene y lo que ya pasó. */
export function agruparRegalos(lista: Regalo[], ahora: Date): { pendientes: Regalo[]; pronto: Regalo[]; anteriores: Regalo[] } {
  const pendientes: Regalo[] = [];
  const pronto: Regalo[] = [];
  const anteriores: Regalo[] = [];
  for (const r of lista) {
    const e = etapaRegalo(r, ahora);
    if (e === 'sin_participar') continue;
    if (['ganaste', 'falta', 'espera', 'tarde', 'llego', 'revision', 'persona'].includes(e)) pendientes.push(r);
    else if (e === 'pronto' || e === 'eligiendo') pronto.push(r);
    else anteriores.push(r);
  }
  const urgencia: EtapaRegalo[] = ['falta', 'llego', 'ganaste', 'tarde', 'revision', 'persona', 'espera'];
  pendientes.sort((a, b) => urgencia.indexOf(etapaRegalo(a, ahora)) - urgencia.indexOf(etapaRegalo(b, ahora)));
  pronto.sort((a, b) => Date.parse(a.eligeEn) - Date.parse(b.eligeEn));
  anteriores.sort((a, b) => Date.parse(b.eligeEn) - Date.parse(a.eligeEn));
  return { pendientes, pronto, anteriores };
}

const NOMBRE_MEDIO: Record<MedioRegalo, string> = { nequi: 'Nequi', daviplata: 'Daviplata', llave: 'Llave Bre-B', cuenta: 'Cuenta bancaria' };
export const nombreMedioRegalo = (m: MedioRegalo): string => NOMBRE_MEDIO[m];

/** «3104821190» → «310 482 1190». */
export function celularLegible(numero: string): string {
  const n = numero.replace(/\D/g, '');
  return n.length === 10 ? `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}` : numero;
}

/** Errores de los datos por campo, con las mismas reglas del servidor. Vacío si están bien. */
export function validarDatosRegalo(tipo: TipoRegalo, d: DatosRegalo): Partial<Record<CampoRegalo, string>> {
  const e: Partial<Record<CampoRegalo, string>> = {};
  const largo = (v: string | undefined) => (v ?? '').trim().replace(/\s+/g, ' ').length;
  const cifras = (d.numero ?? '').replace(/\D/g, '');
  if (tipo === 'bono') {
    if (largo(d.correo) < 6) e.correo = 'Escribe tu correo.';
    else if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test((d.correo ?? '').trim())) e.correo = 'Revisa el correo: le falta algo.';
    return e;
  }
  if (tipo === 'producto') {
    if (largo(d.direccion) < 8) e.direccion = 'Escribe la dirección completa.';
    if (largo(d.ciudad) < 3) e.ciudad = 'Escribe la ciudad.';
    return e;
  }
  if (!d.medio) return { medio: 'Elige Nequi, Daviplata, llave o cuenta.' };
  if (d.medio === 'nequi' || d.medio === 'daviplata') {
    if (cifras.length < 10) e.numero = `Son 10 números. Te ${10 - cifras.length === 1 ? 'falta' : 'faltan'} ${10 - cifras.length}.`;
    else if (cifras.length > 10) e.numero = 'Son 10 números. Revisa si sobra alguno.';
    else if (cifras[0] !== '3') e.numero = 'Un celular empieza por 3.';
  } else if (d.medio === 'llave') {
    if (largo(d.llave) < 4) e.llave = 'Escribe tu llave Bre-B.';
  } else {
    if (largo(d.banco) < 3) e.banco = 'Elige el banco.';
    if (!d.tipoCuenta) e.tipoCuenta = 'Elige ahorros o corriente.';
    if (cifras.length < 6 || cifras.length > 20) e.numero = 'Revisa el número de la cuenta.';
  }
  if (d.medio === 'cuenta' && !/^[A-Za-z0-9]{5,15}$/.test((d.documento ?? '').replace(/[\s.-]/g, ''))) e.documento = 'Escribe el número de documento del titular. El banco lo pide.';
  if (largo(d.titular) < 5) e.titular = 'Escribe el nombre de quien es la cuenta.';
  return e;
}

/** Solo los campos que pide el tipo de regalo, limpios. */
export function limpiarDatosRegalo(tipo: TipoRegalo, d: DatosRegalo): DatosRegalo {
  const t = (v: string | undefined) => (v ?? '').trim().replace(/\s+/g, ' ');
  if (tipo === 'bono') return { correo: t(d.correo) };
  if (tipo === 'producto') return { direccion: t(d.direccion), ciudad: t(d.ciudad), ...(t(d.talla) ? { talla: t(d.talla) } : {}) };
  const medio = d.medio ?? 'nequi';
  const numero = (d.numero ?? '').replace(/\D/g, '');
  const base: DatosRegalo = { medio, titular: t(d.titular) };
  if (medio === 'llave') return { ...base, llave: t(d.llave) };
  if (medio === 'cuenta') return { ...base, banco: t(d.banco), numero, documento: (d.documento ?? '').replace(/[\s.-]/g, '').toUpperCase(), ...(d.tipoCuenta ? { tipoCuenta: d.tipoCuenta } : {}) };
  return { ...base, numero };
}

/** Lo que falta para agregar información; `null` si está bien. */
export function validarInformacion(texto: string, conFoto: boolean): string | null {
  const n = texto.trim().length;
  if (n > MAXIMO_INFORMACION_REGALO) return `Escríbelo en máximo ${MAXIMO_INFORMACION_REGALO} caracteres.`;
  return n === 0 && !conFoto ? 'Escribe algo o agrega una foto.' : null;
}

/** Lo que falta para poder avisar que no llegó; `null` si está bien. */
export function validarNoLlego(motivo: MotivoNoLlego | null, detalle: string): string | null {
  if (!motivo) return 'Elige qué pasó.';
  const n = detalle.trim().length;
  if (n > MAXIMO_DETALLE_REGALO) return `Escríbelo en máximo ${MAXIMO_DETALLE_REGALO} caracteres.`;
  if (motivo === 'otra' && n < 10) return 'Cuéntanos qué pasó, con al menos 10 letras.';
  return null;
}
