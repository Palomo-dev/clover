/**
 * Repositorio de datos de la app. Las pantallas leen y escriben SOLO por aquí.
 * `EXPO_PUBLIC_DATOS=ejemplo` (por defecto) usa los datos de ejemplo en memoria del paquete;
 * `EXPO_PUBLIC_DATOS=api` usa la implementación de API del paquete compartido, cuando exista
 * (la escribe la sesión web; ver `BRECHAS-api.md`).
 */
import { crearRepositorioEjemplo, type OpcionesEjemplo, type RepositorioRifadores } from "@clover/datos-rifadores";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { crearRepositorioApi } from "./api";

export type OrigenDatos = "ejemplo" | "api";

export const configuracion = {
  datos: (process.env.EXPO_PUBLIC_DATOS === "api" ? "api" : "ejemplo") as OrigenDatos,
  ensayo: process.env.EXPO_PUBLIC_ENTORNO !== "produccion",
  apiUrl: process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000",
};

export function crearRepositorio(opciones: OpcionesEjemplo = {}): RepositorioRifadores {
  if (configuracion.datos === "api") {
    const api = crearRepositorioApi(configuracion.apiUrl);
    if (api) return api;
    console.warn("La implementación de API aún no existe en @clover/datos-rifadores; se usan los datos de ejemplo.");
  }
  return crearRepositorioEjemplo({ latencia: 250, ensayo: configuracion.ensayo, completo: true, ...opciones });
}

const Contexto = createContext<RepositorioRifadores | null>(null);

export function ProveedorRepositorio({ children, repositorio }: { children: ReactNode; repositorio?: RepositorioRifadores }) {
  const repo = useMemo(() => repositorio ?? crearRepositorio(), [repositorio]);
  return <Contexto.Provider value={repo}>{children}</Contexto.Provider>;
}

export function useRepositorio(): RepositorioRifadores {
  const repo = useContext(Contexto);
  if (!repo) throw new Error("useRepositorio debe usarse dentro de ProveedorRepositorio");
  return repo;
}

export type EstadoCarga<T> =
  | { estado: "cargando"; datos?: undefined; error?: undefined }
  | { estado: "listo"; datos: T; error?: undefined }
  | { estado: "error"; datos?: undefined; error: string };

/**
 * Carga asíncrona desde el repositorio con estados cargando / listo / error y recarga
 * (para «arrastrar para actualizar»). `deps` vuelve a cargar cuando cambian.
 */
export function useCarga<T>(cargar: (repo: RepositorioRifadores) => Promise<T>, deps: readonly unknown[] = []) {
  const repo = useRepositorio();
  const clave = JSON.stringify(deps);
  const [resultado, setResultado] = useState<{ clave: string; estado: EstadoCarga<T> } | null>(null);
  const [intento, setIntento] = useState(0);
  const [actualizando, setActualizando] = useState(false);
  const cargarRef = useRef(cargar);
  useEffect(() => {
    cargarRef.current = cargar;
  });

  useEffect(() => {
    let vivo = true;
    cargarRef
      .current(repo)
      .then((datos) => vivo && setResultado({ clave, estado: { estado: "listo", datos } }))
      .catch((e: unknown) =>
        vivo && setResultado({ clave, estado: { estado: "error", error: e instanceof Error ? e.message : "Algo salió mal." } }),
      )
      .finally(() => vivo && setActualizando(false));
    return () => {
      vivo = false;
    };
  }, [repo, clave, intento]);

  const estado: EstadoCarga<T> = resultado && resultado.clave === clave ? resultado.estado : { estado: "cargando" };

  /** Recarga sin ocultar lo que ya se ve (arrastrar para actualizar). */
  const recargar = useCallback(() => {
    repo.olvidar?.();
    setActualizando(true);
    setIntento((n) => n + 1);
  }, [repo]);
  /** Vuelve a intentar después de un error, mostrando «cargando». */
  const reintentar = useCallback(() => {
    repo.olvidar?.();
    setResultado(null);
    setIntento((n) => n + 1);
  }, [repo]);
  const fijar = useCallback((datos: T) => setResultado({ clave, estado: { estado: "listo", datos } }), [clave]);

  return { ...estado, recargar, actualizando, fijar, reintentar };
}

/** Los últimos datos buenos de una carga: siguen a la vista mientras se piden otros o si la red se cae. */
export function useUltimos<T>(datos: T | undefined): T | undefined {
  const [ultimos, setUltimos] = useState(datos);
  if (datos !== undefined && datos !== ultimos) setUltimos(datos);
  return datos ?? ultimos;
}
