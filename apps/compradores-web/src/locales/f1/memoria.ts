/**
 * Memoria de la compra en la pestaña (sessionStorage) y preferencias del navegador (localStorage).
 * Nada de esto es la fuente de verdad: la reserva y los boletos viven en el repositorio.
 * Solo recuerda lo que el repositorio no devuelve: de dónde empezó la compra, el medio elegido
 * y qué boletos salieron de cada pago, para que C7 y C8 puedan mostrarse al recargar.
 */
import { useSyncExternalStore } from 'react';
import type { CodigoColjuegosPago, MedioPago } from '@clover/datos-compradores';

const EVENTO = 'clover-f1-memoria';

function leer<T>(almacen: 'session' | 'local', clave: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const crudo = (almacen === 'session' ? window.sessionStorage : window.localStorage).getItem(clave);
    return crudo ? (JSON.parse(crudo) as T) : null;
  } catch {
    return null;
  }
}

function escribir(almacen: 'session' | 'local', clave: string, valor: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    const a = almacen === 'session' ? window.sessionStorage : window.localStorage;
    if (valor === null) a.removeItem(clave);
    else a.setItem(clave, JSON.stringify(valor));
    window.dispatchEvent(new Event(EVENTO));
  } catch {
    /* almacenamiento bloqueado: se sigue sin memoria */
  }
}

export interface CompraRecordada {
  rifaId: string;
  numeros: string[];
  /** Pantalla donde empezó la compra (C17 o C2): ahí lleva «Salir de la compra» en C8. */
  origen: string;
}

export interface PagoRecordado {
  /** Vacío si el pago se rechazó. */
  boletos: string[];
  medio: MedioPago;
  /** Código del medio en la norma (A-12: BC, CR, IN), si los parámetros lo dan. No se muestra. */
  codigoColjuegos?: CodigoColjuegosPago;
  fecha: string;
  /** Referencia del intento en la pasarela («PG-…»), para C8. */
  referencia?: string;
}

export interface CuentaNueva {
  /** Celular o correo con el que confirmó el código en C5. */
  contacto: string;
}

const CLAVE_CUENTA_NUEVA = 'clover-f1-cuenta-nueva';

export const memoria = {
  compra: (reservaId: string) => leer<CompraRecordada>('session', `clover-f1-compra-${reservaId}`),
  guardarCompra: (reservaId: string, c: CompraRecordada) => escribir('session', `clover-f1-compra-${reservaId}`, c),
  pago: (reservaId: string) => leer<PagoRecordado>('session', `clover-f1-pago-${reservaId}`),
  guardarPago: (reservaId: string, p: PagoRecordado) => escribir('session', `clover-f1-pago-${reservaId}`, p),
  origen: (rifaId: string) => leer<string>('session', `clover-f1-origen-${rifaId}`),
  guardarOrigen: (rifaId: string, ruta: string) => escribir('session', `clover-f1-origen-${rifaId}`, ruta),
  /** Selección sin reservar: se conserva 10 minutos por si vuelves a C4. */
  seleccion: (rifaId: string): string[] => {
    const s = leer<{ numeros: string[]; hasta: number }>('session', `clover-f1-seleccion-${rifaId}`);
    return s && s.hasta > Date.now() ? s.numeros : [];
  },
  guardarSeleccion: (rifaId: string, numeros: string[]) =>
    escribir('session', `clover-f1-seleccion-${rifaId}`, numeros.length ? { numeros, hasta: Date.now() + 10 * 60 * 1000 } : null),
  medio: () => leer<MedioPago>('local', 'clover-f1-medio'),
  guardarMedio: (m: MedioPago) => escribir('local', 'clover-f1-medio', m),
  /** Aviso que se muestra una vez en la pantalla siguiente («Hola, Laura. Ya ingresaste.»). Se borra al cerrarlo. */
  borrarAviso: () => escribir('session', 'clover-f1-aviso', null),
  dejarAviso: (texto: string) => escribir('session', 'clover-f1-aviso', texto),
  /**
   * Cuenta nueva de C5 que todavía no completa el registro (norma §3.3.2.1): el registro la crea con los
   * datos del documento, así no se piden dos veces.
   */
  cuentaNueva: () => leer<CuentaNueva>('session', CLAVE_CUENTA_NUEVA),
  guardarCuentaNueva: (c: CuentaNueva | null) => escribir('session', CLAVE_CUENTA_NUEVA, c),
  interesesVistos: () => leer<boolean>('local', 'clover-f1-intereses-vistos') === true,
  marcarInteresesVistos: () => escribir('local', 'clover-f1-intereses-vistos', true),
  notificacionesRespondidas: () => leer<boolean>('local', 'clover-f1-permiso-notif') === true,
  marcarNotificaciones: () => escribir('local', 'clover-f1-permiso-notif', true),
  /** «¿Quieres ver más?» en Descubrir: una por sesión de uso. */
  propuestaMostrada: () => leer<boolean>('session', 'clover-f1-propuesta') === true,
  marcarPropuesta: () => escribir('session', 'clover-f1-propuesta', true),
  /** «Desliza hacia arriba…» en Descubrir: no vuelve después de pasar el primer video. */
  pistaVista: () => leer<boolean>('session', 'clover-f1-pista') === true,
  marcarPista: () => escribir('session', 'clover-f1-pista', true),
  /** «Así manejas el video» en Descubrir: una sola vez en este navegador. */
  toquesVistos: () => leer<boolean>('local', 'clover-f1-toques-2') === true,
  marcarToques: () => escribir('local', 'clover-f1-toques-2', true),
};

function crudo(almacen: 'session' | 'local', clave: string): string | null {
  try {
    return (almacen === 'session' ? window.sessionStorage : window.localStorage).getItem(clave);
  } catch {
    return null;
  }
}

function suscribir(aviso: () => void): () => void {
  window.addEventListener('storage', aviso);
  window.addEventListener(EVENTO, aviso);
  return () => {
    window.removeEventListener('storage', aviso);
    window.removeEventListener(EVENTO, aviso);
  };
}

/**
 * Lee un valor guardado como estado externo (useSyncExternalStore): en el servidor y al hidratar es null,
 * y se actualiza solo cuando la memoria cambia.
 */
export function useGuardado<T>(almacen: 'session' | 'local', clave: string): T | null {
  const texto = useSyncExternalStore(
    suscribir,
    () => crudo(almacen, clave),
    () => null,
  );
  if (!texto) return null;
  try {
    return JSON.parse(texto) as T;
  } catch {
    return null;
  }
}

export const CLAVES = {
  aviso: 'clover-f1-aviso',
  medio: 'clover-f1-medio',
  pago: (reservaId: string) => `clover-f1-pago-${reservaId}`,
  notificaciones: 'clover-f1-permiso-notif',
  cuentaNueva: CLAVE_CUENTA_NUEVA,
};
