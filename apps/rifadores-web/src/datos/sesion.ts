'use client';

/**
 * Sesión única (Coljuegos 2025, A-06): si la persona entra en otro dispositivo, la API cierra esta sesión
 * (`401 SESION_REEMPLAZADA`). El repositorio avisa por aquí y la raíz de la app muestra el aviso.
 */
import { useEffect, useState } from 'react';
import { guardaDeSesion } from '@clover/tokens/red';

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

const EVENTO_VENCIDA = 'clover-sesion-vencida';

/** Lo llama el repositorio de la API (`alSesionVencida`) cuando la sesión venció o no hay ninguna. */
export function avisarSesionVencida(huboSesion = true) {
  if (typeof window === 'undefined') return;
  // Ya está ingresando, o mira una página pública: no hace falta avisarle.
  if (/^\/(bienvenida|registro|rc)(\/|$)/.test(window.location.pathname)) return;
  // Quien llega por primera vez no tenía sesión que cerrar: va a la bienvenida, donde puede ingresar o crear su cuenta.
  if (!huboSesion) return window.location.replace('/bienvenida');
  window.dispatchEvent(new Event(EVENTO_VENCIDA));
}

/** `true` desde que venció la sesión. */
export function useSesionVencida(): boolean {
  const [vencida, setVencida] = useState(false);
  useEffect(() => {
    const oir = () => setVencida(true);
    window.addEventListener(EVENTO_VENCIDA, oir);
    return () => window.removeEventListener(EVENTO_VENCIDA, oir);
  }, []);
  return vencida;
}

export const LLAVE_SESION = 'clover-rifadores-token';

/** Dice que hay sesión en este navegador; la sesión de verdad va en una cookie que la página no puede leer. */
export const marcaSesion = guardaDeSesion(LLAVE_SESION);
