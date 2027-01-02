/**
 * Repositorio de datos de la app. Las pantallas leen y escriben SOLO por aquí.
 * `EXPO_PUBLIC_DATOS=ejemplo` (por defecto) usa los datos de ejemplo en memoria de `@clover/datos-compradores`;
 * `EXPO_PUBLIC_DATOS=api` usa la implementación de API del mismo paquete cuando exista (ver `BRECHAS-api.md`).
 */
import { conInvitado, type RepositorioCompradores } from "@clover/datos-compradores";
import { crearRepositorioApi } from "@clover/datos-compradores/api";
import { crearRepositorioEjemplo, ESCENAS_CONTROL, ESCENAS_VIVO, type EscenaControl, type OpcionesVivoEjemplo } from "@clover/datos-compradores/ejemplo";
import * as WebBrowser from "expo-web-browser";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Linking, Platform } from "react-native";
import { configuracion } from "../config";
import { almacenInvitado } from "./invitado";
import { leerArchivo } from "./selector";
import { avisarSesionPerdida } from "./sesion-perdida";
import { almacenToken } from "./token";

/** En el emulador de Android, «localhost» es el propio emulador: el equipo se ve como 10.0.2.2. */
function urlApi(url: string): string {
  return Platform.OS === "android" ? url.replace(/\/\/(localhost|127\.0\.0\.1)(?=[:/]|$)/, "//10.0.2.2") : url;
}

/** En web y con datos de ejemplo, `?control=pausa` abre «Tu control» en ese estado para mirarlo. */
function escenaControl(): EscenaControl | undefined {
  if (Platform.OS !== "web") return undefined;
  const pedida = new URLSearchParams((globalThis as { location?: { search: string } }).location?.search ?? "").get("control");
  return ESCENAS_CONTROL.find((e) => e === pedida);
}

/** Igual con `?vivo=cortado`: el en vivo de la moto en ese momento. */
function escenaVivo(): OpcionesVivoEjemplo | undefined {
  if (Platform.OS !== "web") return undefined;
  const pedida = new URLSearchParams((globalThis as { location?: { search: string } }).location?.search ?? "").get("vivo");
  const escena = ESCENAS_VIVO.find((e) => e === pedida);
  return escena && { escenas: { "moto-yamaha-mt03": escena } };
}

/**
 * La página de pago, en una ventana encima de la app: nadie sale de Clover. Devuelve cómo cerrarla cuando el pago ya
 * se resolvió. En iPhone `openBrowserAsync` no termina hasta que se cierra, así que no se espera: solo se mira que abra.
 */
export async function abrirPasarela(url: string): Promise<(() => void) | undefined> {
  if (Platform.OS === "web") {
    await Linking.openURL(url);
    return undefined;
  }
  const ventana = WebBrowser.openBrowserAsync(url, { dismissButtonStyle: "close", createTask: false });
  await Promise.race([ventana, new Promise((listo) => setTimeout(listo, 400))]);
  ventana.catch(() => undefined);
  return () => {
    /* En Android no se puede cerrar desde la app: la persona vuelve con «atrás» y ya encuentra su boleto. */
    if (Platform.OS === "ios") void WebBrowser.dismissBrowser();
  };
}

/** Con cuenta o sin ella, las pantallas llaman lo mismo: sin sesión, seguir, guardar e intereses quedan en el teléfono. */
export const crearRepositorio = (): RepositorioCompradores => conInvitado(crearSegunEntorno(), almacenInvitado);

function crearSegunEntorno(): RepositorioCompradores {
  if (configuracion.datos === "api") {
    /* En modo API no hay datos de ejemplo: lo que no tiene ruta falla con `no_implementado`. */
    return crearRepositorioApi({
      baseUrl: urlApi(configuracion.apiUrl),
      ...(Platform.OS === "web" ? {} : { leerArchivo }),
      ...almacenToken(),
      alPerderSesion: avisarSesionPerdida,
      abrirPasarela,
    });
  }
  return crearRepositorioEjemplo({ latenciaMs: 250, rifasNuevas: true, alPerderSesion: avisarSesionPerdida, control: escenaControl(), vivo: escenaVivo() });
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

  /* Cada pedido lleva su turno: una respuesta vieja que llega tarde no tapa la nueva. */
  const turno = useRef({ pedido: 0, puesto: 0 });
  const entra = useCallback((mio: number) => {
    if (!vivo.current || mio <= turno.current.puesto) return false;
    turno.current.puesto = mio;
    return true;
  }, []);

  const ejecutar = useCallback(
    async (silencioso: boolean) => {
      const mio = ++turno.current.pedido;
      repo.olvidar?.();
      if (!silencioso) setEstado({ estado: "cargando" });
      try {
        const datos = await cargarRef.current(repo);
        if (entra(mio)) setEstado({ estado: "listo", datos });
      } catch (error) {
        if (__DEV__) console.warn("Clover · falló una carga de datos:", error);
        if (entra(mio)) setEstado({ estado: "error", error });
      }
    },
    [repo, entra],
  );

  /* El estado inicial ya es «cargando»: la primera carga y las de cambio de deps no lo vuelven a poner. */
  useEffect(() => {
    let vigente = true;
    /* Con otros datos que pedir, lo que venía en camino ya no sirve. */
    turno.current.puesto = turno.current.pedido;
    const mio = ++turno.current.pedido;
    cargarRef
      .current(repo)
      .then((datos) => vigente && entra(mio) && setEstado({ estado: "listo", datos }))
      .catch((error: unknown) => {
        if (__DEV__) console.warn("Clover · falló una carga de datos:", error);
        if (vigente && entra(mio)) setEstado({ estado: "error", error });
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

  /** Vuelve a pedir sin que se note: al regresar a la pantalla. Si falla, queda lo que ya se veía. */
  const refrescar = useCallback(async () => {
    const mio = ++turno.current.pedido;
    try {
      const datos = await cargarRef.current(repo);
      if (entra(mio)) setEstado({ estado: "listo", datos });
    } catch (error) {
      if (vivo.current && mio > turno.current.puesto) setEstado((e) => (e.estado === "listo" ? e : { estado: "error", error }));
    }
  }, [repo, entra]);

  /** Cambia los datos en memoria sin volver a pedirlos (p. ej. tras seguir o guardar). */
  const actualizar = useCallback((f: (d: T) => T) => {
    setEstado((e) => (e.estado === "listo" ? { estado: "listo", datos: f(e.datos) } : e));
  }, []);

  return { ...estado, actualizando, recargar, refrescar, reintentar, actualizar };
}

/** Texto del error para mostrar: usa el código de `ErrorDatos` si lo hay. */
export function codigoError(error: unknown): string {
  if (error && typeof error === "object" && "codigo" in error) return String((error as { codigo: unknown }).codigo);
  return "desconocido";
}
