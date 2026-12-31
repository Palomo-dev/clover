/** Lo que el servidor leyó en la factura del premio, en las filas y las frases que muestran la web y la app. */
import { formatearFecha, formatearPesos } from './formato';
import { ErrorRepositorio } from './repositorio';
import type { FacturaLeida, SerialLeido } from './tipos';

export interface DatoFactura {
  etiqueta: string;
  valor: string;
  /** Sin definir cuando no hay con qué compararlo o no se alcanzó a leer. */
  coincide?: boolean;
  nota?: string;
}

export interface ContextoFactura {
  titular: string;
  premio: string;
  valorPremio: number;
  esMoto: boolean;
  /** Lo que la persona ya escribió. */
  serial: string;
  motor: string;
}

const SIN_LEER = 'No se lee bien';
const solo = (t: string) => t.toUpperCase().replace(/[^0-9A-Z]/g, '');

export function datosDeFactura(f: FacturaLeida, c: ContextoFactura): DatoFactura[] {
  const estado = (clave: FacturaLeida['revisiones'][number]['clave']) => f.revisiones.find((r) => r.clave === clave)?.estado;
  const identificador = (etiqueta: string, leido: string | undefined, escrito: string): DatoFactura[] => {
    if (!leido) return [];
    if (!escrito.trim()) return [{ etiqueta, valor: leido, nota: 'Lo escribimos por ti' }];
    const igual = solo(leido) === solo(escrito);
    return [{ etiqueta, valor: leido, coincide: igual, nota: igual ? 'Coincide' : `Escribiste ${escrito.trim()}` }];
  };
  const comprador = estado('comprador') === 'coincide';
  const producto = estado('producto') === 'coincide';
  const serial = identificador(c.esMoto ? 'Chasis' : 'Serial', f.serial, c.serial);
  // El número no salió claro, pero se buscó en la factura el que ya estaba escrito.
  if (!serial.length && c.serial.trim() && estado('serial') === 'coincide') serial.push({ etiqueta: c.esMoto ? 'Chasis' : 'Serial', valor: c.serial.trim(), coincide: true, nota: 'Coincide' });
  return [
    comprador ? { etiqueta: 'Comprador', valor: c.titular, coincide: true, nota: 'Coincide con tu cuenta' } : { etiqueta: 'Comprador', valor: SIN_LEER, nota: 'Lo revisa el equipo' },
    producto ? { etiqueta: 'Artículo', valor: c.premio, coincide: true, nota: 'Coincide con el premio' } : { etiqueta: 'Artículo', valor: 'No vimos el nombre del premio', nota: 'Revisa que sea el mismo' },
    f.total === undefined
      ? { etiqueta: 'Valor', valor: SIN_LEER, nota: 'Lo revisa el equipo' }
      : {
          etiqueta: 'Valor',
          valor: formatearPesos(f.total),
          coincide: f.total === c.valorPremio,
          nota: f.total === c.valorPremio ? 'Coincide con el premio' : `En el premio escribiste ${formatearPesos(c.valorPremio)}`,
        },
    ...serial,
    ...(c.esMoto ? identificador('Motor', f.motor, c.motor) : []),
    ...(f.fecha ? [{ etiqueta: 'Fecha', valor: formatearFecha(f.fecha) }] : []),
    ...(f.numero ? [{ etiqueta: 'Factura', valor: f.numero }] : []),
    ...(f.vendedor ? [{ etiqueta: 'Vendedor', valor: f.vendedor }] : []),
  ];
}

/** «Coinciden 4 de 4 datos», o el valor cuando la factura dice otro. */
export function resumenDeFactura(datos: DatoFactura[], leido: number, valorPremio: number): { titulo: string; detalle: string } {
  if (leido !== valorPremio) return { titulo: `La factura dice ${formatearPesos(leido)}`, detalle: `En el premio escribiste ${formatearPesos(valorPremio)}` };
  const comparables = datos.filter((d) => d.coincide !== undefined);
  if (!comparables.length) return { titulo: 'No se leen bien los datos', detalle: 'El equipo la revisa igual' };
  return { titulo: `Coinciden ${comparables.filter((d) => d.coincide).length} de ${comparables.length} datos`, detalle: 'Leído en tu factura' };
}

/** Lo leído en la factura sin la comparación del serial: cambió lo escrito y ya no se sabe si coincide. */
export const sinCompararSerial = (f: FacturaLeida): FacturaLeida => ({ ...f, revisiones: f.revisiones.filter((r) => r.clave !== 'serial') });

/** Cómo va la lectura de la foto del serial. `null` o sin definir: nadie la leyó y no se dice nada. */
export type LecturaSerial = SerialLeido | 'leyendo' | null | undefined;

/** Lo que se escribe solo: únicamente los campos que la persona no ha llenado. */
export function serialPorEscribir(l: SerialLeido | null, escrito: { serial: string; motor: string }): { serial?: string; motor?: string } {
  return { ...(l?.serial && !escrito.serial.trim() ? { serial: l.serial } : {}), ...(l?.motor && !escrito.motor.trim() ? { motor: l.motor } : {}) };
}

/** La línea debajo del serial. Es una ayuda, nunca un error: no frena a nadie. */
export function notaDeSerial(l: LecturaSerial, escrito: string): string | undefined {
  if (!l) return undefined;
  if (l === 'leyendo') return 'Leyendo el número de la foto…';
  if (!l.serial) return escrito.trim() ? undefined : 'No alcanzamos a leer el número en la foto. Escríbelo tú.';
  if (!escrito.trim()) return `En la foto leímos ${l.serial}.`;
  if (solo(escrito) !== solo(l.serial)) return `En la foto leímos ${l.serial}. Si el tuyo está bien, sigue.`;
  if (l.enFactura === 'coincide') return 'Lo leímos de la foto. Es el mismo de la factura.';
  if (l.enFactura === 'no_coincide') return 'Lo leímos de la foto. En la factura sale otro: si este está bien, sigue.';
  return 'Lo leímos de la foto. Revisa que esté igual.';
}

/** Los rechazos que son del archivo: con el mismo no se puede insistir (el que no se pudo leer ya ni siquiera está guardado). */
const DEL_ARCHIVO = new Set(['CERTIFICADO_NO_SIRVE', 'FACTURA_A_NOMBRE_DE_OTRO', 'TRADICION_A_NOMBRE_DE_OTRO', 'ARCHIVO_INVALIDO']);
const DEL_NUMERO = new Set(['VIN_INVALIDO', 'IMEI_INVALIDO', 'FALTA_SERIAL']);

/** Por qué no se guardó un papel y qué hay que cambiar: el archivo, el número escrito o nada (se puede reintentar igual). */
export interface FalloPapel {
  texto: string;
  de: 'archivo' | 'numero' | null;
}
export function falloDePapel(e: unknown, texto: string): FalloPapel {
  const codigo = e instanceof ErrorRepositorio ? e.codigoApi : '';
  return { texto, de: DEL_ARCHIVO.has(codigo) ? 'archivo' : DEL_NUMERO.has(codigo) ? 'numero' : null };
}

/** El motivo cuando la factura no sirve o es de otra persona; null si solo falló la lectura y se puede reintentar. */
export function facturaNoSirve(e: unknown): string | null {
  return e instanceof ErrorRepositorio && e.codigo === 'invalido' ? e.message : null;
}
