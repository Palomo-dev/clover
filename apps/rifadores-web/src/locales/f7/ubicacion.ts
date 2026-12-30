/** Dónde está quien usa la web, para proponer su ciudad. `preguntar`: deja que el navegador pida el permiso. */
export async function puntoActual(preguntar: boolean): Promise<{ latitud: number; longitud: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
  if (!preguntar) {
    const permiso = await navigator.permissions?.query({ name: 'geolocation' as PermissionName }).catch(() => null);
    if (permiso?.state !== 'granted') return null;
  }
  return new Promise((resolver) =>
    navigator.geolocation.getCurrentPosition(
      (p) => resolver({ latitud: p.coords.latitude, longitud: p.coords.longitude }),
      () => resolver(null),
      { enableHighAccuracy: false, maximumAge: 3_600_000, timeout: 10_000 },
    ),
  );
}
