'use client';

/**
 * Sesión perdida (norma de Coljuegos, sesión única: plan A-06). El repositorio avisa con `alPerderSesion` y,
 * por si una pantalla recibe el error sin aviso, el proveedor también mira cada `ErrorDatos('sesion_reemplazada')`.
 * Aquí queda el último aviso para que `AvisoSesionPerdida` lo muestre una vez.
 */
import { useSyncExternalStore } from 'react';
import { ErrorDatos } from '@clover/datos-compradores';

export type MotivoSesionPerdida = 'reemplazada' | 'vencida';

export interface SesionPerdida {
  motivo: MotivoSesionPerdida;
  /** El texto que dio la API («Abriste Clover en otro dispositivo y cerramos esta sesión…»), si vino. */
  mensaje?: string;
  /** Cambia con cada aviso nuevo. */
  vez: number;
}

let actual: SesionPerdida | null = null;
let veces = 0;
const oyentes = new Set<() => void>();

function avisarOyentes() {
  for (const o of oyentes) o();
}

/** Anota que la sesión se perdió. Un segundo aviso del mismo motivo solo completa el mensaje. */
export function avisarSesionPerdida(motivo: MotivoSesionPerdida, mensaje?: string): void {
  if (actual && actual.motivo === motivo) {
    if (!mensaje || actual.mensaje === mensaje) return;
    actual = { ...actual, mensaje };
  } else if (actual?.motivo === 'reemplazada' && motivo === 'vencida') {
    // La reemplazada dice más: no se tapa con un 401 genérico que llegue después.
    return;
  } else {
    actual = { motivo, ...(mensaje ? { mensaje } : {}), vez: ++veces };
  }
  avisarOyentes();
}

/** Ya se mostró (o la persona volvió a ingresar). */
export function olvidarSesionPerdida(): void {
  if (!actual) return;
  actual = null;
  avisarOyentes();
}

function suscribir(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}

export function useSesionPerdida(): SesionPerdida | null {
  return useSyncExternalStore(
    suscribir,
    () => actual,
    () => null,
  );
}

/** Escucha los cambios fuera de React (el proveedor, para refrescar la sesión). */
export function alCambiarSesionPerdida(oyente: () => void): () => void {
  return suscribir(oyente);
}

export function sesionPerdidaActual(): SesionPerdida | null {
  return actual;
}

/** `ErrorDatos('sesion_reemplazada')` (también si viene de otra copia del paquete: se mira el código). */
export function esSesionReemplazada(e: unknown): e is ErrorDatos {
  return (e instanceof ErrorDatos || (typeof e === 'object' && e !== null)) && (e as { codigo?: unknown }).codigo === 'sesion_reemplazada';
}

/**
 * Envuelve el repositorio: si cualquier llamada rechaza con `sesion_reemplazada`, avisa (con el texto del error)
 * y vuelve a lanzar el mismo error, para que la pantalla siga con su manejo de siempre.
 */
export function conAvisoDeSesion<T extends object>(repo: T): T {
  const envueltas = new Map<PropertyKey, unknown>();
  return new Proxy(repo, {
    get(objetivo, clave) {
      const valor = Reflect.get(objetivo, clave, objetivo) as unknown;
      if (typeof valor !== 'function') return valor;
      const guardada = envueltas.get(clave);
      if (guardada) return guardada;
      const funcion = valor as (...a: unknown[]) => unknown;
      const envuelta = (...argumentos: unknown[]) => {
        const r = funcion.apply(objetivo, argumentos);
        if (r && typeof (r as Promise<unknown>).then === 'function') {
          return (r as Promise<unknown>).catch((e: unknown) => {
            if (esSesionReemplazada(e)) avisarSesionPerdida('reemplazada', e.message && e.message !== e.codigo ? e.message : undefined);
            throw e;
          });
        }
        return r;
      };
      envueltas.set(clave, envuelta);
      return envuelta;
    },
  });
}
