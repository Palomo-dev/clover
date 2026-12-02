'use client';

/**
 * Ubicación del comprador (norma de Coljuegos §3.3.2.1, RQ-109): el municipio del registro y la
 * ubicación que va con cada compra. Usa la Permissions API para no volver a preguntar a quien ya negó
 * el permiso y para leer la ubicación sin aviso del navegador cuando ya lo dio.
 */
import type { Ubicacion } from '@clover/datos-compradores';

export type PermisoUbicacion = 'concedido' | 'negado' | 'preguntar' | 'sin-soporte';

/** Estado del permiso de ubicación sin pedirlo. Sin Permissions API: «preguntar» si hay geolocalización. */
export async function permisoUbicacion(): Promise<PermisoUbicacion> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return 'sin-soporte';
  try {
    const estado = await navigator.permissions?.query({ name: 'geolocation' as PermissionName });
    if (!estado) return 'preguntar';
    return estado.state === 'granted' ? 'concedido' : estado.state === 'denied' ? 'negado' : 'preguntar';
  } catch {
    return 'preguntar';
  }
}

/**
 * Pide la ubicación (si el permiso está por preguntar, el navegador muestra su aviso: explícalo antes).
 * Devuelve null si se niega, falla o tarda más de `esperaMs`.
 */
export function pedirUbicacion(esperaMs = 10000): Promise<{ ubicacion: Ubicacion | null; negado: boolean }> {
  return new Promise((resolver) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolver({ ubicacion: null, negado: false });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolver({
          ubicacion: { latitud: p.coords.latitude, longitud: p.coords.longitude, precision: Math.round(p.coords.accuracy) },
          negado: false,
        }),
      (e) => resolver({ ubicacion: null, negado: e.code === e.PERMISSION_DENIED }),
      { enableHighAccuracy: false, maximumAge: 5 * 60 * 1000, timeout: esperaMs },
    );
  });
}

/**
 * Ubicación para una compra (C4 reservar, C6 pagar): solo si el permiso ya está dado, sin preguntar.
 * `negado` es true cuando la persona lo negó (para el aviso de ensayo).
 */
export async function ubicacionParaCompra(): Promise<{ ubicacion: Ubicacion | null; permiso: PermisoUbicacion }> {
  const permiso = await permisoUbicacion();
  if (permiso !== 'concedido') return { ubicacion: null, permiso };
  const { ubicacion, negado } = await pedirUbicacion(5000);
  return { ubicacion, permiso: negado ? 'negado' : permiso };
}
