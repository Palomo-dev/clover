/** Formatos de crear rifa que el paquete no trae (megas, meses), el cierre de ventas y la revisión de archivos. */
import {
  formatearFecha,
  formatearHora,
  nombreMes,
  validarArchivo,
  type InstanteISO,
  type OrigenParametro,
  type PropositoArchivo,
  type ReglasRifa,
} from '@clover/datos-rifadores';

/** Peso de un archivo: 1.258.291 bytes → «1,2 MB». */
export function formatearMB(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  // Un archivo liviano se dice en KB: «0,0 MB» parece un archivo vacío.
  return mb < 0.1 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${mb.toFixed(1).replace('.', ',')} MB`;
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

/** El signo y la cifra no se separan al cortar el renglón («$ 80.000», «40 %»). */
export function sinCortar(texto: string): string {
  return texto.replace(/\$ (?=\d)/g, '$\u00a0').replace(/(\d) %/g, '$1\u00a0%');
}

// ---------------------------------------------------------------- Cierre de ventas (Coljuegos 2025, A-01)

/** «04/02/2027 · 23:00»: el cierre de ventas tal como lo da la rifa o el borrador. La app no lo calcula. */
export function textoCierre(instante: InstanteISO | undefined): string | null {
  return instante ? `${formatearFecha(instante)} · ${formatearHora(instante)}` : null;
}

/**
 * La regla del cierre en palabras, para cuando aún no hay fecha de cierre (sin fecha elegida o sin dato de la API).
 * Sin `cierreVentas` en las reglas (API anterior), vale la regla de las horas.
 */
export function reglaCierre(reglas: ReglasRifa): { texto: string; origen: OrigenParametro } {
  const c = reglas.cierreVentas ?? { regla: 'horas_antes' as const, origen: 'supuesto' as const };
  // `horasCierreAntesDelSorteo` (obsoleto) solo vale con la regla anterior, mientras la API la publique.
  const horas = reglas.horasCierreAntesDelSorteo;
  return {
    texto: c.regla === 'dia_habil_anterior' ? 'Las ventas cierran el día hábil anterior al sorteo.' : `Las ventas cierran ${horas} horas antes del sorteo.`,
    origen: c.origen,
  };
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
