/**
 * Lo que comparten las tres secciones de Historial (R18): la carga, los textos de cada rifa y lo que la persona
 * hizo en esta visita.
 */
import {
  buscarTamano,
  diasEntre,
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  type CasoSoporte,
  type Documento,
  type PropositoArchivo,
  type RepositorioRifadores,
  type ReglasRifa,
  type Rifa,
  type Rifador,
  type RifaPasada,
} from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';

export interface DatosHistorial {
  historial: RifaPasada[];
  rifador: Rifador;
  documentos: Documento[];
  casos: CasoSoporte[];
  rifas: Rifa[];
  reglas: ReglasRifa;
}

export async function leerHistorial(r: RepositorioRifadores, variante: string): Promise<DatosHistorial> {
  if (variante === 'error') throw new Error('Sin respuesta');
  const [historial, rifador, documentos, todos, rifas, reglas] = await Promise.all([r.listarHistorial(), r.obtenerRifador(), r.listarDocumentos(), r.listarCasosSoporte(), r.listarRifas(), r.obtenerReglas()]);
  // El caso más reciente va primero.
  const casos = [...todos].sort((a, b) => b.fecha.localeCompare(a.fecha));
  const d = { historial, rifador, documentos, casos, rifas, reglas };
  if (variante === 'vacio') return { ...d, historial: [], rifas: [], casos: [], rifador: { ...rifador, rifasRealizadas: 0, premiosEntregados: 0 } };
  if (variante === 'sin-casos') return { ...d, casos: [] };
  if (variante === 'despues') {
    // Después de liquidar la que estaba en venta: pasa a las anteriores y suma a la reputación.
    const viva = rifas.find((x) => x.estado === 'En venta');
    if (!viva) return d;
    const [resultado, entrega] = await Promise.all([r.obtenerResultado(viva.id).catch(() => null), r.obtenerEntrega(viva.id).catch(() => null)]);
    const pasada: RifaPasada = {
      id: viva.id,
      titulo: viva.titulo,
      boletos: viva.boletos,
      precio: viva.precio,
      vendidos: resultado?.vendidosAlCierre ?? viva.vendidos,
      loteria: viva.loteria,
      fechaSorteo: viva.fechaSorteo,
      boletoGanador: resultado?.boletoGanador ?? -1,
      entregado: entrega?.fecha ?? '',
      estado: 'Liquidada',
    };
    return { ...d, rifas: rifas.filter((x) => x !== viva), historial: [pasada, ...historial], rifador: { ...rifador, rifasRealizadas: rifador.rifasRealizadas + 1, premiosEntregados: rifador.premiosEntregados + 1 } };
  }
  return d;
}

// ---------------------------------------------------------------- Direcciones

export type Vista = 'todas' | 'carpeta' | 'visor' | 'subir' | 'revision' | 'escribir' | 'enviado' | 'caso';
export const VISTAS: readonly Vista[] = ['todas', 'carpeta', 'visor', 'subir', 'revision', 'escribir', 'enviado', 'caso'];
export const ES_SOPORTE = new Set<string>(['soporte', 'sin-casos', 'ayuda', 'escribir', 'enviado', 'caso']);

export function rutaVista(vista: Vista | 'soporte', params: Record<string, string> = {}): string {
  return `/historial?${new URLSearchParams({ vista, ...params }).toString()}`;
}

/** El archivo de un documento: el suyo o, en la carpeta «Pólizas», el de la póliza de esa rifa. */
export function archivoDe(d: Pick<DatosHistorial, 'documentos'>, doc: Documento | undefined, nombre: string, rifaId: string | undefined): string | undefined {
  const suyo = doc ?? (nombre.startsWith('Póliza · ') ? d.documentos.find((x) => x.tipo === 'poliza' && x.rifaId === rifaId) : undefined);
  return suyo?.archivo;
}

// ---------------------------------------------------------------- Rifas

export function cifrasDe(r: RifaPasada, reglas: ReglasRifa): number {
  return r.cifras ?? buscarTamano(r.boletos, reglas.tamanos)?.cifras ?? 4;
}

export function porcentajeVendido(vendidos: number, boletos: number): number {
  return boletos > 0 ? Math.round((vendidos * 100) / boletos) : 0;
}

/** «1.000 boletos a $ 80.000»; si el repositorio no da cantidad o precio, el texto de la API. */
export function textoBoletos(r: RifaPasada): string {
  if (r.boletos > 0 && r.precio > 0) return `${formatearCantidad(r.boletos)} boletos a ${formatearPesos(r.precio)}`;
  return r.boletosTexto ?? `${formatearCantidad(r.boletos)} boletos`;
}

/** «N.º 0427» con las cifras de la rifa; sin ganador vendido (−1), el texto de la API. */
export function textoGanador(r: RifaPasada, reglas: ReglasRifa): string {
  if (r.boletoGanador >= 0) return formatearBoleto(r.boletoGanador, cifrasDe(r, reglas));
  return r.ganadorTexto || 'Sin ganador vendido';
}

/** «Sorteo 13/11/2026 · Entregado»: si el premio ya se entregó, eso es lo que importa. */
export function resumenPasada(r: RifaPasada): string {
  const sorteo = r.fechaSorteo ? `Sorteo ${formatearFecha(r.fechaSorteo)}` : (r.sorteoTexto ?? 'Sin fecha');
  return `${sorteo} · ${r.entregado ? 'Entregado' : r.estado}`;
}

export const ventasDe = (r: { vendidos: number; precio: number }) => `${formatearPesos(r.vendidos * r.precio)} vendidos`;

// ---------------------------------------------------------------- Documentos

const NOMBRE_CERTIFICADO = /^certificado de (existencia|c[aá]mara)/i;

export const esCertificado = (d: Documento) => d.tipo === 'certificado_camara' || NOMBRE_CERTIFICADO.test(d.nombre);

/** La API los trae con `grupo`; sin él, los que nombran una rifa, una resolución o un pago van con las rifas. */
export const esDeRifas = (d: Documento) => d.grupo === 'rifas' || (!d.grupo && (Boolean(d.rifaId) || /^(Res\.|Comprobante|P[oó]liza)/.test(d.nombre)));

export function iconoDocumento(d: Documento): NombreIcono {
  if (esCertificado(d)) return 'empresa';
  if (d.tipo === 'verificacion_identidad' || /c[eé]dula/i.test(d.nombre)) return 'cedula';
  if (d.tipo === 'certificacion_bancaria' || /bancaria/i.test(d.nombre)) return 'banco';
  if (d.tipo === 'poliza' || /^P[oó]liza/.test(d.nombre)) return 'poliza';
  if (/^(RUT|Comprobante)/.test(d.nombre)) return 'factura';
  return 'documento';
}

export function fechasDocumento(d: Documento): string {
  return [d.fecha ? `Actualizado ${formatearFecha(d.fecha)}` : '', d.vence ? `Vence ${formatearFecha(d.vence)}` : ''].filter(Boolean).join(' · ');
}

export const PROPOSITO: Record<NonNullable<Documento['tipo']>, PropositoArchivo> = {
  certificado_camara: 'certificado_camara',
  verificacion_identidad: 'identidad',
  certificacion_bancaria: 'certificacion_bancaria',
  poliza: 'poliza',
};

/** Días antes del vencimiento en que se avisa que el certificado está por vencer (supuesto de la app). */
const DIAS_AVISO_VENCE = 30;

/** Hoy en ISO (`AAAA-MM-DD`), con el reloj del navegador. */
export function hoyIso(): string {
  const h = new Date();
  return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
}

export const porVencer = (d: Documento | undefined) => (d?.vence && diasEntre(hoyIso(), d.vence) <= DIAS_AVISO_VENCE ? d.vence : null);

export const MAX_BYTES = 10 * 1024 * 1024;
export const TIPOS_ARCHIVO = ['application/pdf', 'image/jpeg', 'image/png'];

/** Qué tiene de malo el archivo, o `null` si sirve. */
export function problemaArchivo(f: File): string | null {
  if (!TIPOS_ARCHIVO.includes(f.type)) return 'Ese archivo no sirve. Súbelo en PDF, JPG o PNG.';
  if (f.size > MAX_BYTES) return 'Ese archivo pesa más de 10 MB. Prueba con uno más liviano.';
  return null;
}

export function pesoArchivo(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

// ---------------------------------------------------------------- Soporte

export const HORARIO = 'de lunes a sábado, de 08:00 a 18:00';
export const TEMAS = ['Una rifa', 'Mi plata', 'Un comprador', 'Mis documentos', 'Otra cosa'] as const;
export const MAX_MENSAJE = 1000;

/** Documentos enviados a revisión en esta visita. */
export const visita: { enRevision: string[] } = { enRevision: [] };
export const seRevisa = (d: Documento) => d.renovacion?.estado === 'en revisión' || visita.enRevision.includes(d.id);

export interface Respuesta {
  pregunta: string;
  titulo: string;
  texto: string;
  nota: string;
  icono: NombreIcono;
}

export const RESPUESTAS: readonly Respuesta[] = [
  {
    pregunta: 'Cuándo me desembolsan',
    titulo: 'Cuándo te desembolsamos',
    texto: 'Cuando Clover valida el acta de entrega, dos personas revisan la cuenta. La plata llega en 1 día hábil después de aprobarla.',
    nota: 'No desembolsamos antes de que el ganador reciba el premio.',
    icono: 'finanzas',
  },
  {
    pregunta: 'Qué necesita una factura',
    titulo: 'Qué necesita una factura',
    texto: 'Súbela en PDF, completa y legible. Se deben ver quién vende, a nombre de quién está, el premio y su valor.',
    nota: 'Si algo no se lee, te pedimos subirla de nuevo antes de publicar la rifa.',
    icono: 'factura',
  },
  {
    pregunta: 'Cambiar la fecha del sorteo',
    titulo: 'Cambiar la fecha del sorteo',
    texto: 'Con la rifa en venta, la fecha no se cambia desde la app. Si el número cae en un boleto sin vender, se sortea de nuevo entre los vendidos con el siguiente sorteo de la misma lotería. Con número al azar, se propone una nueva fecha y Clover la aprueba.',
    nota: 'Si pasó algo distinto, escríbenos y lo revisamos contigo.',
    icono: 'fecha',
  },
];
