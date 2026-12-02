'use client';

/**
 * Sesión única (Coljuegos 2025, A-06): si la persona entra en otro dispositivo, la API cierra esta sesión
 * (`401 SESION_REEMPLAZADA`). El repositorio avisa por aquí y la raíz de la app muestra el aviso.
 */
import { useEffect, useState } from 'react';

const EVENTO = 'clover-sesion-reemplazada';

/** Lo llama el repositorio de la API (`alSesionReemplazada`). */
export function avisarSesionReemplazada(mensaje: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<string>(EVENTO, { detail: mensaje }));
}

/** Mensaje de la API si la sesión se reemplazó; `null` mientras no pase. */
export function useSesionReemplazada(): string | null {
  const [mensaje, setMensaje] = useState<string | null>(null);
  useEffect(() => {
    const oir = (e: Event) => setMensaje((e as CustomEvent<string>).detail || 'Abriste Clover en otro dispositivo.');
    window.addEventListener(EVENTO, oir);
    return () => window.removeEventListener(EVENTO, oir);
  }, []);
  return mensaje;
}
