'use client';

/** En el celular, el teclado tapa lo pegado abajo y el botón queda al final de la página. Las reglas están en `estilos/teclado.css`. */
import { useEffect } from 'react';
import { vigilarTeclado } from '@clover/tokens/teclado-web';

/** Las bandejas de abajo. Las mismas de `estilos/teclado.css`. */
export const BANDEJAS =
  '.ca-pie-fijo,.cc-dock,.cs-pie,.cw-accion,.cl-dock--fijo';

export function TecladoDelCelular() {
  useEffect(() => vigilarTeclado(BANDEJAS), []);
  return null;
}
