/**
 * Repositorio de datos de la app. Las pantallas leen y escriben SOLO por aquí.
 * `EXPO_PUBLIC_DATOS=ejemplo` (por defecto) usa los datos de ejemplo en memoria de `@clover/datos-compradores`;
 * `EXPO_PUBLIC_DATOS=api` usa la implementación de API del mismo paquete cuando exista (ver `BRECHAS-api.md`).
 */
import { type RepositorioCompradores } from "@clover/datos-compradores";
import { crearRepositorioApi } from "@clover/datos-compradores/api";
import { crearRepositorioEjemplo } from "@clover/datos-compradores/ejemplo";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform } from "react-native";
import { configuracion } from "../config";

/** En el emulador de Android, «localhost» es el propio emulador: el equipo se ve como 10.0.2.2. */
function urlApi(url: string): string {
  return Platform.OS === "android" ? url.replace(/\/\/(localhost|127\.0\.0\.1)(?=[:/]|$)/, "//10.0.2.2") : url;
}

/**
 * Dónde vive el token de sesión. En web, en `localStorage` (sobrevive a recargar la página).
 * En el teléfono, en memoria: falta un almacén seguro (`expo-secure-store`; ver BRECHAS-api.md).
 */
function almacenToken(): { token?: () => string | null; guardarToken?: (t: string | null) => void } {
  const almacen = Platform.OS === "web" ? (globalThis as { localStorage?: Storage }).localStorage : undefined;
  if (!almacen) return {};
  const CLAVE = "clover.compradores.token";
  return {
    token: () => almacen.getItem(CLAVE),
    guardarToken: (t) => (t ? almacen.setItem(CLAVE, t) : almacen.removeItem(CLAVE)),
  };
}

export function crearRepositorio(): RepositorioCompradores {
  if (configuracion.datos === "api") {
    /* Lo que el contrato aún no ofrece (social, premio C12–C14, Descubrir) sale del repositorio de ejemplo.
       El token de sesión queda en memoria (falta un almacén seguro; ver BRECHAS-api.md). */
    return crearRepositorioApi({
      baseUrl: urlApi(configuracion.apiUrl),
      respaldo: crearRepositorioEjemplo({ latenciaMs: 0 }),
      ...almacenToken(),
    });
  }
  return crearRepositorioEjemplo({ latenciaMs: 250 });
}

const Contexto = createContext<RepositorioCompradores | null>(null);

export function ProveedorRepositorio({ children, repositorio }: { children: ReactNode; repositorio?: RepositorioCompradores }) {
  const repo = useMemo(() => repositorio ?? crearRepositorio(), [repositorio]);
  return <Contexto.Provider value={repo}>{children}</Contexto.Provider>;
}

export function useRepositorio(): RepositorioCompradores {
  const repo = useContext(Contexto);
  if (!repo) throw new Error("useRepositorio debe usarse dentro de ProveedorRepositorio");
  return repo;
}

export type EstadoCarga<T> =
  | { estado: "cargando"; datos?: undefined; error?: undefined }
  | { estado: "listo"; datos: T; error?: undefined }
  | { estado: "error"; datos?: undefined; error: unknown };

/**
 * Carga asíncrona desde el repositorio con estados cargando / listo / error y recarga
 * (para «arrastrar para actualizar»). `deps` vuelve a cargar cuando cambian.
 */
export function useCarga<T>(cargar: (repo: RepositorioCompradores) => Promise<T>, deps: readonly unknown[] = []) {
  const repo = useRepositorio();
  const [estado, setEstado] = useState<EstadoCarga<T>>({ estado: "cargando" });
  const [actualizando, setActualizando] = useState(false);
  const cargarRef = useRef(cargar);
  useEffect(() => {
    cargarRef.current = cargar;
  });
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  const ejecutar = useCallback(
    async (silencioso: boolean) => {
      if (!silencioso) setEstado({ estado: "cargando" });
      try {
        const datos = await cargarRef.current(repo);
        if (vivo.current) setEstado({ estado: "listo", datos });
      } catch (error) {
        if (__DEV__) console.warn("Clover · falló una carga de datos:", error);
        if (vivo.current) setEstado({ estado: "error", error });
      }
    },
    [repo],
  );

  /* El estado inicial ya es «cargando»: la primera carga y las de cambio de deps no lo vuelven a poner. */
  useEffect(() => {
    let vigente = true;
    cargarRef
      .current(repo)
      .then((datos) => vigente && setEstado({ estado: "listo", datos }))
      .catch((error: unknown) => {
        if (__DEV__) console.warn("Clover · falló una carga de datos:", error);
        if (vigente) setEstado({ estado: "error", error });
      });
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, ...deps]);

  const recargar = useCallback(async () => {
    setActualizando(true);
    await ejecutar(true);
    if (vivo.current) setActualizando(false);
  }, [ejecutar]);

  const reintentar = useCallback(() => void ejecutar(false), [ejecutar]);

  /** Cambia los datos en memoria sin volver a pedirlos (p. ej. tras seguir o guardar). */
  const actualizar = useCallback((f: (d: T) => T) => {
    setEstado((e) => (e.estado === "listo" ? { estado: "listo", datos: f(e.datos) } : e));
  }, []);

  return { ...estado, actualizando, recargar, reintentar, actualizar };
}

/** Texto del error para mostrar: usa el código de `ErrorDatos` si lo hay. */
export function codigoError(error: unknown): string {
  if (error && typeof error === "object" && "codigo" in error) return String((error as { codigo: unknown }).codigo);
  return "desconocido";
}
