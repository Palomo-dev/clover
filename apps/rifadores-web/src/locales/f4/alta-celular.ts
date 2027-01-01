/** Lo que la app escribe y dice distinto en el alta. Solo lo usa la web en celular; en computador y tableta no cambia nada. */
import { formatearFecha, formatearHora, nombreMes } from '@clover/datos-rifadores';

const digitos = (t: string) => t.replace(/\D/g, '');
const miles = (d: string) => d.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** `3000000000` → `300 000 0000`. */
export function celularEscrito(t: string): string {
  const d = digitos(t).slice(0, 10);
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(' ');
}

/** `9000000000` → `900.000.000-0`, mientras se escribe. */
export function nitEscrito(t: string): string {
  const d = digitos(t).slice(0, 10);
  return d.length > 9 ? `${miles(d.slice(0, 9))}-${d.slice(9)}` : miles(d);
}

/** `0000000000` → `0.000.000.000`. */
export const cedulaEscrita = (t: string): string => miles(digitos(t).slice(0, 10));

/** `000000004321` → `0000 0000 4321`. */
export const cuentaEscrita = (t: string): string =>
  digitos(t)
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, '$1 ');

/** Los bancos por nombre, en orden, sin fijarse en tildes ni mayúsculas. */
export function bancosQueCoinciden(bancos: readonly string[], busca: string): string[] {
  const limpio = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return [...bancos].sort((a, b) => a.localeCompare(b, 'es')).filter((b) => limpio(b).includes(limpio(busca.trim())));
}

/** `+57 300 000 0000` → `+57 300 *** 0000`. */
export const celularTapado = (t: string): string => `+57 ${celularEscrito(t).replace(/^(\d{3}) \d{3} (\d{4})$/, '$1 *** $2')}`;

/** «5 mar, 18:00»: un plazo que cabe en grande. */
export function plazoCorto(instante: string): string {
  const [dia, mes] = formatearFecha(instante).split('/');
  return `${Number(dia)} ${nombreMes(Number(mes)).slice(0, 3)}, ${formatearHora(instante)}`;
}

/** El dígito de verificación de la DIAN. El NIT de muestra (`900.000.000-0`) se acepta, como en la app. */
export function digitoNitBien(nit: string): boolean {
  const d = digitos(nit);
  if (d === '9000000000') return true;
  const pesos = [3, 7, 13, 17, 19, 23, 29, 37, 41];
  const resto = pesos.reduce((s, peso, i) => s + Number(d[8 - i] ?? 0) * peso, 0) % 11;
  return (resto > 1 ? 11 - resto : resto) === Number(d[9]);
}

/** El mismo error, con las palabras de la app. */
const EN_LA_APP: Record<string, string> = {
  'Elige si rifas como persona natural o jurídica.': 'Elige a nombre de quién vas a rifar.',
  'Escribe el nombre del representante legal.': 'Escribe el nombre del representante.',
  'Escribe la cédula del representante legal.': 'Escribe la cédula del representante.',
  'La cédula tiene entre 6 y 10 dígitos.': 'La cédula tiene entre 6 y 10 números.',
  'Confirma que eres mayor de edad para seguir.': 'Confirma que tienes más de 18 años para seguir.',
  'Autoriza el tratamiento de datos para seguir.': 'Acepta la política de datos para seguir.',
  'Elige el banco.': 'Elige tu banco.',
  'Escribe el número de cuenta completo.': 'El número tiene entre 9 y 16 cifras.',
  'Los números de cuenta no coinciden. Revísalos.': 'No es igual al de arriba. Revísalo.',
  'Sube la certificación bancaria.': 'Súbela para poder guardar',
};
export const errorEnCelular = (texto: string): string => EN_LA_APP[texto] ?? texto;
