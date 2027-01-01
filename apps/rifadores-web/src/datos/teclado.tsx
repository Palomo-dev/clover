'use client';

/** En el celular, lo pegado abajo sube con el teclado. Las reglas están en `estilos/teclado.css`. */
import { useEffect } from 'react';
import { vigilarTeclado } from '@clover/tokens/teclado-web';

export function TecladoDelCelular() {
  useEffect(() => vigilarTeclado(), []);
  return null;
}
