/** Lo que comparten el formulario de escritorio y el de celular para abrir un reclamo. */

/** Lo que se lee en la opción y el tema con que queda guardado el reclamo. */
export const TIPOS = [
  { clave: 'pago', texto: 'Un pago', tema: 'Pago o cobro' },
  { clave: 'boleto', texto: 'Un boleto', tema: 'Mi boleto' },
  { clave: 'sorteo', texto: 'Un sorteo', tema: 'Sorteo o resultado' },
  { clave: 'entrega', texto: 'Un premio', tema: 'Entrega del premio' },
  { clave: 'rifador', texto: 'Un rifador', tema: 'Un rifador' },
  { clave: 'cuenta', texto: 'Mi cuenta', tema: 'Mi cuenta' },
  { clave: 'otro', texto: 'Otro', tema: 'Otro' },
] as const;
export type Tipo = (typeof TIPOS)[number]['clave'];
export const tipoDe = (clave: string | null): Tipo | null => (clave === 'venta' ? 'boleto' : (TIPOS.find((t) => t.clave === clave)?.clave ?? null));

export const MINIMO = 20;
export const MAXIMO = 1000;
export const MAXIMO_ARCHIVOS = 3;
