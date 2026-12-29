/**
 * Datos de prueba de la pasarela simulada. Son los mismos que usa Wompi en su ambiente de pruebas:
 * con estos el pago se rechaza; con cualquier otro se aprueba. El formulario los compara y los olvida.
 */
import type { MedioPago } from '../tipos';

export const DATO_QUE_RECHAZA: Record<MedioPago, string> = {
  nequi: '399 222 2222',
  daviplata: '399 222 2222',
  tarjeta: '4111 1111 1111 1111',
  pse: 'Banco que rechaza',
};

const plano = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[^\p{L}\d]/gu, '')
    .toLowerCase();

/** ¿Este dato pide ver un pago rechazado? */
export function rechazaEnPrueba(medio: MedioPago, dato: string): boolean {
  const escrito = plano(dato);
  const esperado = plano(DATO_QUE_RECHAZA[medio]);
  return escrito === esperado || ((medio === 'nequi' || medio === 'daviplata') && escrito === `57${esperado}`);
}
