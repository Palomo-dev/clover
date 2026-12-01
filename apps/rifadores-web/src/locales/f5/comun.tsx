'use client';

/**
 * Piezas pequeñas del flujo 5 (crear rifa): cifras en Geist Mono, chips «Regla legal» y «Supuesto»
 * según el origen del porcentaje, y formatos que el paquete no trae (megas, meses).
 */
import type { ReactNode } from 'react';
import { formatearPorcentaje, nombreMes, validarArchivo, type OrigenPorcentaje, type Porcentaje, type PropositoArchivo } from '@clover/datos-rifadores';

/** Número en Geist Mono dentro de un texto. */
export function M({ children }: { children: ReactNode }) {
  return <span className="w5-mono">{children}</span>;
}

/** Chip de naturaleza del dato: la ley o un supuesto de Clover (sale del origen del porcentaje). */
export function ChipOrigen({ origen }: { origen: OrigenPorcentaje }) {
  return origen === 'ley' ? <span className="w5-chip w5-chip--legal">Regla legal</span> : <span className="w5-chip w5-chip--supuesto">Supuesto</span>;
}

export function ChipSupuesto() {
  return <span className="w5-chip w5-chip--supuesto">Supuesto</span>;
}

/** «14 %» en Mono con el signo fuera: así lo dibujan las mesas. */
export function Pct({ p }: { p: Porcentaje | number }) {
  const valor = typeof p === 'number' ? p : p.valor;
  const texto = formatearPorcentaje(valor).replace(/\s%$/, '');
  return (
    <>
      <M>{texto}</M>&nbsp;%
    </>
  );
}

/** Peso de un archivo: 1.258.291 bytes → «1,2 MB». */
export function formatearMB(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1).replace('.', ',')} MB`;
}

/** Bytes de un peso en megas (para los marcadores de ejemplo). */
export function megas(mb: number): number {
  return Math.round(mb * 1024 * 1024);
}

/** Suma meses a una fecha ISO (mismo día). */
export function sumarMeses(fecha: string, meses: number): string {
  const [a, m, d] = fecha.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(a, m - 1 + meses, d));
  return t.toISOString().slice(0, 10);
}

/** «Diciembre» a partir del número de mes. */
export function mesCapital(mes: number): string {
  const n = nombreMes(mes);
  return n.charAt(0).toUpperCase() + n.slice(1);
}

/** Dígitos de un texto como entero (campos de moneda); vacío → undefined. */
export function leerPesos(texto: string): number | undefined {
  const d = texto.replace(/\D/g, '');
  return d ? Number(d) : undefined;
}

/** Pone en Mono las cifras en pesos y las fechas de un texto del paquete («… al menos $ 36.000.000. …»). */
export function conMono(texto: string): ReactNode {
  const partes = texto.split(/(\$\s?[\d.]+\d|\d{2}\/\d{2}\/\d{4})/g);
  return partes.map((p, i) => (i % 2 === 1 ? <M key={i}>{p.replace(' ', String.fromCharCode(160))}</M> : p));
}

/** Pone en Mono los números sueltos de un texto («El archivo pesa 14,2 MB…»). */
export function monoNumeros(texto: string): ReactNode {
  return texto.split(/(\d+(?:,\d+)?)/g).map((p, i) => (i % 2 === 1 ? <M key={i}>{p}</M> : p));
}

// ---------------------------------------------------------------- Archivos

/**
 * Revisión previa en el navegador, antes de subir, con los mismos mensajes de la API
 * (`validarArchivo` del paquete). Devuelve el mensaje del error o null si se puede subir.
 */
export function revisarArchivo(proposito: PropositoArchivo, archivo: { name: string; type: string; size: number }): string | null {
  return validarArchivo(proposito, { nombre: archivo.name, tipo: archivo.type, tamano: archivo.size })?.mensaje ?? null;
}

/** El mensaje que trae el error de `subirArchivo` (el de la API), listo para mostrar. */
export function mensajeSubida(e: unknown): string {
  return e instanceof Error && e.message ? e.message : 'No pudimos subir el archivo. Inténtalo de nuevo.';
}

/** Aviso de la fuente de ejemplo: la subida es simulada. Solo se muestra si `simulado`. */
export function AvisoSimulado({ simulado }: { simulado: boolean | undefined }) {
  return simulado ? <p className="w5-pie w5-gris">Subida de ejemplo: el archivo no sale de tu equipo.</p> : null;
}
