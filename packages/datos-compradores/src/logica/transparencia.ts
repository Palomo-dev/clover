/**
 * Lógica pura de la transparencia del sorteo (TC1–TC5): la prueba de Merkle del sello, el número ganador a partir
 * del número al azar y los textos de tiempo para el sello y la cuenta regresiva. Sin `crypto` ni `BigInt`: sirve
 * igual en la web, en la app móvil y en Node.
 *
 * El árbol de Merkle es el mismo del backend (`backend/app/modulos/transparencia/merkle.py`, como RFC 6962):
 * hoja = SHA-256(0x00 ‖ huella), nodo = SHA-256(0x01 ‖ izq ‖ der); si un nivel es impar, el último sube tal cual.
 */
import type { FechaISO } from '../tipos';
import type { EstadoSello, PasoMerkle, PruebaInclusion, SelloBoleto, UniversoSorteo } from '../transparencia';
import { fecha, fechaHora, hora, miles, partesColombia } from './formato';
import { bytesAHex, hexABytes, sha256Bytes } from './hash';
import { CODIGO_BOLETO, normalizarCodigo } from './validaciones';

// ---------------------------------------------------------------------------------------------
// Textos del sello (TC1), en lenguaje simple: los usan el ejemplo y el mapeo de la API

/** Título, párrafo y estado de la tarjeta del sello, por estado (mesas TC1a, TC1b y TC1d). */
export const TEXTOS_SELLO: Record<EstadoSello, { estadoTexto: string; titulo: string; explicacion: string }> = {
  sellado: {
    estadoTexto: 'Sellado',
    titulo: 'Tu boleto tiene sello público',
    explicacion:
      'Guardamos la huella única de tu boleto en un registro público que nadie puede cambiar ni borrar, tampoco Clover. Así cualquiera puede comprobar que tu boleto no se alteró.',
  },
  sellando: {
    estadoTexto: 'Sellando: tu boleto ya es válido',
    titulo: 'Estamos sellando tu boleto',
    explicacion:
      'Tu boleto ya es válido y participa en el sorteo. Su huella ya quedó guardada; falta que el registro público la confirme. Puede tardar unas horas y no tienes que hacer nada.',
  },
  demorado: {
    estadoTexto: 'El sello público se está demorando',
    titulo: 'El sello público se está demorando',
    explicacion: 'El registro público no respondió a tiempo. Lo estamos intentando de nuevo solos.',
  },
};

/** «Qué datos forman la huella» (TC1c). */
export const DATOS_DE_LA_HUELLA =
  'Rifa, número, titular (en clave, no en claro), fecha y hora de venta, valor, tipo de sorteo, lotería, fecha y lugar del sorteo, número de autorización, referencia del pago y municipio de la compra.';

/** Aviso del sello demorado (TC1d). */
export const AVISO_DEMORA_SELLO = 'Si en 24 horas no queda sellado, te escribimos y lo revisa una persona del equipo.';

/** Línea del talón: «Sello público · bloque 978.416» o «Sello público en camino». */
export function etiquetaTalonSello(estado: EstadoSello, bloque?: number): string {
  return estado === 'sellado' && bloque !== undefined ? `Sello público · bloque ${miles(bloque)}` : 'Sello público en camino';
}

/** «Qué prueba el sello» (TC1a). */
export function quePruebaSello(desde: FechaISO): string[] {
  return [
    `Que tu boleto existía con estos datos el ${fecha(desde)}.`,
    'Que nadie le cambió el número, el titular ni la fecha después.',
    'No muestra tus datos: en el registro público solo queda la huella, no tu nombre ni tu cédula.',
  ];
}

/** «Sellado junto con 1.284 boletos más»: por qué se juntan las huellas (TC1c). */
export function explicacionLoteSello(selladoJuntoCon: number): string {
  return `«Sellado junto con ${miles(selladoJuntoCon)} boletos más»: para ahorrar, Clover junta las huellas de varios boletos en una sola y sella esa. La prueba de tu boleto sigue siendo solo tuya.`;
}

/** «Tu boleto es válido y participa» (TC1d). */
export function garantiaSello(huellaGuardadaEn: FechaISO): { titulo: string; texto: string } {
  return {
    titulo: 'Tu boleto es válido y participa',
    texto: `Está registrado en Clover y en el sistema del operador desde el ${fechaHora(huellaGuardadaEn)}. El sello es una prueba extra, no una condición para jugar.`,
  };
}

// ---------------------------------------------------------------------------------------------
// Árbol de Merkle

function bytesDe(hex: string): Uint8Array {
  const bytes = hexABytes(hex);
  if (!bytes) throw new Error(`No es hexadecimal: ${hex}`);
  return bytes;
}

function unir(prefijo: number, ...partes: Uint8Array[]): number[] {
  const salida = [prefijo];
  for (const p of partes) for (const b of p) salida.push(b);
  return salida;
}

/** Hoja del árbol: SHA-256(0x00 ‖ huella). Devuelve hexadecimal. */
export function hojaMerkle(huellaHex: string): string {
  return bytesAHex(sha256Bytes(unir(0, bytesDe(huellaHex))));
}

/** Nodo del árbol: SHA-256(0x01 ‖ izquierda ‖ derecha). Devuelve hexadecimal. */
export function nodoMerkle(izquierdaHex: string, derechaHex: string): string {
  return bytesAHex(sha256Bytes(unir(1, bytesDe(izquierdaHex), bytesDe(derechaHex))));
}

/** Raíz del lote y la prueba de cada huella (en el mismo orden). Para el ejemplo y las pruebas. */
export function construirArbolMerkle(huellas: string[]): { raiz: string; pruebas: PasoMerkle[][] } {
  if (huellas.length === 0) throw new Error('Un lote necesita al menos una huella.');
  let nivel = huellas.map(hojaMerkle);
  const posiciones = huellas.map((_, i) => i);
  const pruebas: PasoMerkle[][] = huellas.map(() => []);
  while (nivel.length > 1) {
    const siguiente: string[] = [];
    for (let i = 0; i < nivel.length; i += 2) {
      const izq = nivel[i] ?? '';
      const der = nivel[i + 1];
      siguiente.push(der === undefined ? izq : nodoMerkle(izq, der));
    }
    posiciones.forEach((pos, k) => {
      const prueba = pruebas[k];
      if (!prueba) return;
      if (pos % 2 === 0) {
        const hermano = nivel[pos + 1];
        if (hermano !== undefined) prueba.push({ lado: 'der', hash: hermano });
      } else {
        prueba.push({ lado: 'izq', hash: nivel[pos - 1] ?? '' });
      }
      posiciones[k] = Math.floor(pos / 2);
    });
    nivel = siguiente;
  }
  return { raiz: nivel[0] ?? '', pruebas };
}

/** Raíz a la que llega una huella con su prueba, o `null` si algún dato no es hexadecimal de 32 bytes. */
export function raizDesdePrueba(huellaHex: string, pasos: readonly PasoMerkle[]): string | null {
  const es32 = (h: string) => hexABytes(h)?.length === 32;
  if (!es32(huellaHex) || !pasos.every((p) => es32(p.hash) && (p.lado === 'izq' || p.lado === 'der'))) return null;
  let actual = hojaMerkle(huellaHex);
  for (const paso of pasos) actual = paso.lado === 'izq' ? nodoMerkle(paso.hash, actual) : nodoMerkle(actual, paso.hash);
  return actual;
}

/**
 * Comprueba que la huella está en el lote: con la prueba se llega a la raíz sellada. Lo puede hacer cualquiera, sin
 * Clover. Nunca lanza: datos mal formados → `false`.
 */
export function verificarPruebaMerkle(huellaHex: string, pasos: readonly PasoMerkle[], raizHex: string): boolean {
  const raiz = raizDesdePrueba(huellaHex, pasos);
  return raiz !== null && raiz === raizHex.trim().toLowerCase().replace(/^0x/, '');
}

/** `verificarPruebaMerkle` con la prueba completa de un sello. */
export function verificarPruebaInclusion(prueba: PruebaInclusion): boolean {
  return verificarPruebaMerkle(prueba.huella, prueba.pasos, prueba.raiz);
}

// ---------------------------------------------------------------------------------------------
// Número al azar → número ganador

const SOLO_CIFRAS = /^\d+$/;

function limpiarNumero(numero: string): string {
  const limpio = numero.replace(/[\s.]/g, '');
  if (!SOLO_CIFRAS.test(limpio)) throw new Error(`El número al azar debe ser decimal: ${numero}`);
  return limpio;
}

/**
 * Las últimas `cifras` del número al azar, con ceros a la izquierda: igual que con la lotería, «del número al azar
 * cuentan las últimas 5 cifras» (TC3a). Es el número módulo 10^cifras.
 * («…7362201844930512731508», 5) → «31508»; («42», 5) → «00042».
 */
export function ultimasCifras(numeroAleatorio: string, cifras: number): string {
  const limpio = limpiarNumero(numeroAleatorio);
  return limpio.slice(-cifras).padStart(cifras, '0');
}

/** Resto de dividir un número decimal (texto, de cualquier largo) por un entero positivo. */
export function restoDecimal(numero: string, divisor: number): number {
  if (!Number.isInteger(divisor) || divisor <= 0) throw new Error('El divisor debe ser un entero positivo.');
  let resto = 0;
  for (const c of limpiarNumero(numero)) resto = (resto * 10 + Number(c)) % divisor;
  return resto;
}

/**
 * Número ganador del sorteo con número aleatorio, con las cifras de la rifa.
 * - `emitidos` (norma p. 36, el que se usa): las últimas cifras, se haya vendido o no ese boleto.
 * - `vendidos` (variante por preguntar a Coljuegos): el vendido en la posición «número mod cantidad de vendidos» de
 *   la lista sellada, ordenada. Sin vendidos: `null`.
 */
export function numeroGanadorAleatorio(
  numeroAleatorio: string,
  opciones: { cifras: number; universo?: UniversoSorteo; vendidos?: readonly string[] },
): string | null {
  const { cifras, universo = 'emitidos', vendidos = [] } = opciones;
  if (universo === 'emitidos') return ultimasCifras(numeroAleatorio, cifras);
  if (vendidos.length === 0) return null;
  const orden = [...vendidos].map((n) => n.padStart(cifras, '0')).sort();
  return orden[restoDecimal(numeroAleatorio, orden.length)] ?? null;
}

/**
 * Para mostrar el número al azar sin todas sus cifras (TC4c: «…127 31508»): unas cifras de antes y las que cuentan.
 */
export function numeroAleatorioCorto(
  numeroAleatorio: string,
  cifras: number,
  antes = 3,
): { inicio: string; ultimas: string } {
  const limpio = limpiarNumero(numeroAleatorio);
  const ultimas = ultimasCifras(limpio, cifras);
  const resto = limpio.length > cifras ? limpio.slice(0, -cifras) : '';
  return { inicio: resto ? `…${resto.slice(-antes)}` : '', ultimas };
}

// ---------------------------------------------------------------------------------------------
// Huellas, QR y horas

/** «a3f9…5e2b» (o «0x7f3c…a9e1» si trae «0x»), como en las mesas. */
export function huellaCorta(huella: string, lado = 4): string {
  const conPrefijo = /^0x/i.test(huella);
  const h = huella.replace(/^0x/i, '');
  if (h.length <= lado * 2 + 2) return huella;
  return `${conPrefijo ? '0x' : ''}${h.slice(0, lado)}…${h.slice(-lado)}`;
}

/** «a3f91c07 8e2d4b19 …», de ocho en ocho (TC1c, TC2b). */
export function huellaEnGrupos(huella: string, tamano = 8): string {
  const h = huella.replace(/^0x/i, '');
  const grupos: string[] = [];
  for (let i = 0; i < h.length; i += tamano) grupos.push(h.slice(i, i + tamano));
  return grupos.join(' ');
}

/**
 * Lee lo que trae el QR del boleto: el enlace del verificador («https://goclover.app/verificador/CLV-0427-7KQ2?h=a3f9…»),
 * su dirección corta («https://goclover.app/v/CLV-0427-7KQ2», la de los documentos) o solo el código. `null` si no es un boleto de Clover.
 */
export function leerQrBoleto(texto: string): { codigo: string; huella?: string } | null {
  const crudo = texto.trim();
  const enEnlace = /\/(?:verificador|v)\/([^/?#\s]+)/i.exec(crudo);
  const codigo = normalizarCodigo(decodeURIComponent(enEnlace?.[1] ?? crudo));
  if (!CODIGO_BOLETO.test(codigo)) return null;
  const huella = /[?&]h(?:uella)?=(?:0x)?([0-9a-f]{64})/i.exec(crudo)?.[1]?.toLowerCase();
  return huella ? { codigo, huella } : { codigo };
}

const dos = (n: number) => n.toString().padStart(2, '0');

/** «20:00:00» (hora de Colombia con segundos): el número se pide en punto. */
export function horaConSegundos(valor: FechaISO | Date): string {
  const p = partesColombia(valor);
  return `${dos(p.hora)}:${dos(p.minuto)}:${dos(p.segundo)}`;
}

const ms = (v: FechaISO | Date) => (typeof v === 'string' ? Date.parse(v) : v.getTime());

/** «hace un momento», «hace 5 minutos», «hace 1 hora», «hace 3 horas», «hace 2 días». */
export function tiempoRelativo(desde: FechaISO | Date, ahora: FechaISO | Date): string {
  const minutos = Math.max(0, Math.floor((ms(ahora) - ms(desde)) / 60000));
  if (minutos < 1) return 'hace un momento';
  if (minutos < 60) return `hace ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'}`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `hace ${horas} ${horas === 1 ? 'hora' : 'horas'}`;
  const dias = Math.floor(horas / 24);
  return `hace ${dias} ${dias === 1 ? 'día' : 'días'}`;
}

/**
 * Texto tranquilo sobre la espera del sello (TC1b, TC1d), sin alarmar: el boleto ya es válido.
 * - `sellando`, menos de una hora: «Suele tardar unas horas y no tienes que hacer nada.»
 * - `sellando`, más: «Enviada al registro público hace 3 horas. Suele tardar unas horas y no tienes que hacer nada.»
 *   Con estimación futura agrega «Debería quedar hacia las 02:30.»
 * - `demorado`: «Lo estamos intentando de nuevo solos. El próximo intento es a las 02:10.» y, pasado el plazo de
 *   aviso (24 h), «Ya lo está revisando una persona del equipo.»
 * - `sellado`: «Sellado el 30/11/2026 · 23:58.»
 */
export function esperaSello(
  sello: Pick<SelloBoleto, 'estado' | 'huellaGuardadaEn' | 'enviadoEn' | 'selladoEn' | 'estimadoHasta' | 'demora'>,
  ahora: FechaISO | Date,
): string {
  if (sello.estado === 'sellado') return sello.selladoEn ? `Sellado el ${fechaHora(sello.selladoEn)}.` : 'Sellado.';
  const desde = sello.enviadoEn ?? sello.huellaGuardadaEn;
  const transcurrido = ms(ahora) - ms(desde);
  if (sello.estado === 'demorado') {
    const partes = ['Lo estamos intentando de nuevo solos.'];
    const proximo = sello.demora?.proximoIntento;
    if (proximo && ms(proximo) > ms(ahora)) partes.push(`El próximo intento es a las ${hora(proximo)}.`);
    const avisoHoras = sello.demora?.avisoHoras ?? 24;
    if (transcurrido >= avisoHoras * 3600_000) partes.push('Ya lo está revisando una persona del equipo.');
    return partes.join(' ');
  }
  const base = 'Suele tardar unas horas y no tienes que hacer nada.';
  const partes =
    transcurrido < 3600_000 ? [base] : [`Enviada al registro público ${tiempoRelativo(desde, ahora)}.`, base];
  if (sello.estimadoHasta && ms(sello.estimadoHasta) > ms(ahora)) {
    partes.push(`Debería quedar hacia las ${hora(sello.estimadoHasta)}.`);
  }
  return partes.join(' ');
}

/**
 * Cuenta regresiva del sorteo (TC4a): días, horas y minutos, y la etiqueta para lectores de pantalla
 * («Faltan 2 días, 4 horas y 31 minutos»). `terminado` cuando ya llegó la hora.
 */
export function relojSorteo(
  ahora: FechaISO | Date,
  horaSorteo: FechaISO | Date,
): { dias: number; horas: number; minutos: number; segundos: number; etiqueta: string; terminado: boolean } {
  const total = Math.max(0, Math.floor((ms(horaSorteo) - ms(ahora)) / 1000));
  const dias = Math.floor(total / 86400);
  const horas = Math.floor((total % 86400) / 3600);
  const minutos = Math.floor((total % 3600) / 60);
  const segundos = total % 60;
  const partes: string[] = [];
  if (dias > 0) partes.push(`${dias} ${dias === 1 ? 'día' : 'días'}`);
  if (horas > 0) partes.push(`${horas} ${horas === 1 ? 'hora' : 'horas'}`);
  if (minutos > 0 || partes.length === 0) partes.push(`${minutos} ${minutos === 1 ? 'minuto' : 'minutos'}`);
  const lista = partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1] ?? ''}` : (partes[0] ?? '');
  const singular = partes.length === 1 && /^1 /.test(lista);
  return {
    dias,
    horas,
    minutos,
    segundos,
    etiqueta: total === 0 ? 'Ya empezó' : `${singular ? 'Falta' : 'Faltan'} ${lista}`,
    terminado: total === 0,
  };
}
