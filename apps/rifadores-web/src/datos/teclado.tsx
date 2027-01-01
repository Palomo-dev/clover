'use client';

/** En el celular, el teclado tapa lo pegado abajo y el botón queda al final de la página. Las reglas están en `estilos/teclado.css`. */
import { useEffect } from 'react';
import { vigilarTeclado } from '@clover/tokens/teclado-web';

/** Las bandejas de abajo. Las mismas de `estilos/teclado.css`. */
export const BANDEJAS =
  '.rw-accion,.rw-c-pie,.rw-fija,.rw-cta .rw-m-editor__pie,.rw-q__cuerpo .rw-q__pie,.rw-pasos-raiz .rw-al-acciones,.rw-alta-suelta .rw-al-acciones,.rw-bien__dock,.rwa-dock,.rw-auto__guardar';

export function TecladoDelCelular() {
  useEffect(() => vigilarTeclado(BANDEJAS), []);
  return null;
}
