/** R19 · reglas del perfil público: qué se puede escribir, los textos de cada error y las ciudades que se ofrecen. */
import { ocultarContactos } from '@clover/datos-rifadores';
import { detectarPromesa, MAX_DESCRIPCION } from './logica';

/** La autorización es de cada rifa y la muestra Clover: no se escribe en el perfil. */
const AUTORIZACION = /(?<!\p{L})(autorizad[oa]s?|coljuegos)(?!\p{L})/iu;

/** El primer problema de la descripción, o `''`. */
export function errorDescripcion(texto: string): string {
  const sobran = texto.length - MAX_DESCRIPCION;
  if (sobran > 0) return `Te pasaste por ${sobran} ${sobran === 1 ? 'letra' : 'letras'}.`;
  const { avisos } = ocultarContactos(texto);
  if (avisos.includes('telefono')) return 'Quita el teléfono. Los compradores te escriben por Clover.';
  if (avisos.includes('enlace-pago')) return 'Quita el enlace. Tu perfil no puede llevar a otra página.';
  const promesa = detectarPromesa(texto);
  if (promesa) return `«${promesa.charAt(0).toUpperCase()}${promesa.slice(1)}» es una promesa. Nadie puede asegurar un premio.`;
  const autorizacion = AUTORIZACION.exec(texto)?.[0];
  return autorizacion ? `Quita «${autorizacion}». La autorización la muestra Clover en cada rifa.` : '';
}

/** `2025-03` → `03/2025`. */
export const mesAnio = (aaaamm: string) => `${aaaamm.slice(5, 7)}/${aaaamm.slice(0, 4)}`;

/** Ciudades que se ofrecen de una vez; las demás se escriben con «Otra ciudad». */
export const CIUDADES = [
  'Armenia', 'Barranquilla', 'Bogotá', 'Bucaramanga', 'Buenaventura', 'Cali', 'Cartagena', 'Cúcuta', 'Florencia',
  'Ibagué', 'Manizales', 'Medellín', 'Montería', 'Neiva', 'Palmira', 'Pasto', 'Pereira', 'Popayán', 'Quibdó',
  'Riohacha', 'Santa Marta', 'Sincelejo', 'Tuluá', 'Tunja', 'Valledupar', 'Villavicencio', 'Yopal',
] as const;
