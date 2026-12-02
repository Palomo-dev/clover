/**
 * Estados de los números con el vocabulario de la norma de Coljuegos (RQ-100, plan A-10), en concordancia con
 * «número»: Disponible, Reservado, Vendido, No vendido (al cierre de ventas) y Ganador. «Tuyo» se conserva: dice
 * de quién es, no en qué estado está. Se toma `estadoColjuegos` cuando la fuente lo trae (N → No vendido,
 * G → Ganador, V → Vendido, R → Reservado, D → Disponible); si no, el estado de siempre.
 *
 * Decisión: el plan (A-10) dejaba las palabras de las pantallas atadas a D-01; el director pidió este vocabulario.
 * «Boleto» no cambia por «boleta».
 */
import type { EstadoColjuegos, Numero } from '@clover/datos-compradores';

export type EstadoVisibleNumero = 'disponible' | 'reservado' | 'vendido' | 'tuyo' | 'no_vendido' | 'ganador';

export const TEXTO_ESTADO_NUMERO: Record<EstadoVisibleNumero, string> = {
  disponible: 'Disponible',
  reservado: 'Reservado',
  vendido: 'Vendido',
  tuyo: 'Tuyo',
  no_vendido: 'No vendido',
  ganador: 'Ganador',
};

/** Estado de la norma en palabras: A (autorizado, antes de la venta) no se muestra al comprador. */
export function estadoDeNorma(codigo: EstadoColjuegos | undefined): EstadoVisibleNumero | null {
  switch (codigo) {
    case 'G':
      return 'ganador';
    case 'N':
      return 'no_vendido';
    case 'V':
      return 'vendido';
    case 'R':
      return 'reservado';
    case 'D':
      return 'disponible';
    default:
      return null;
  }
}

/**
 * Estado que se muestra de un número. Ganador y No vendido mandan; «Tuyo» se conserva sobre Vendido y Reservado
 * (es tu compra o tu reserva). `tuyoComo` cambia «Tuyo» por otro estado donde no aplica (C8: ya lo compraste).
 */
export function estadoVisible(n: Pick<Numero, 'estado' | 'estadoColjuegos'>, opciones: { tuyoComo?: EstadoVisibleNumero } = {}): EstadoVisibleNumero {
  const norma = estadoDeNorma(n.estadoColjuegos);
  if (norma === 'ganador' || norma === 'no_vendido') return norma;
  if (n.estado === 'tuyo') return opciones.tuyoComo ?? 'tuyo';
  return norma ?? n.estado;
}

export function textoEstadoNumero(n: Pick<Numero, 'estado' | 'estadoColjuegos'>, opciones?: { tuyoComo?: EstadoVisibleNumero }): string {
  return TEXTO_ESTADO_NUMERO[estadoVisible(n, opciones)];
}
