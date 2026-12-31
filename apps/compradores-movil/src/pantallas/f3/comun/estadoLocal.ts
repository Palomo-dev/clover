/**
 * Estado local del flujo 3: la foto de perfil (el repositorio todavía no la guarda) y, mientras la app está abierta,
 * los cambios de cada conversación que ya se mandaron al repositorio, para que se vean de una vez en todas las pantallas.
 */
import { type Conversacion, type RepositorioCompradores } from "@clover/datos-compradores";
import { fotoEnAncho } from "@clover/tokens/fotos";
import { useSyncExternalStore } from "react";
import { aDataUrl } from "@/datos/documentos";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";

interface AjustesConversacion {
  silenciada?: boolean;
  archivada?: boolean;
}

interface EstadoF3 {
  /** La que eligió cada cuenta en esta visita; sin ella se ve la del servidor. */
  fotoPerfil: Record<string, string | null>;
  ajustes: Record<string, AjustesConversacion>;
  gruposSalidos: string[];
}

let estado: EstadoF3 = { fotoPerfil: {}, ajustes: {}, gruposSalidos: [] };
const oyentes = new Set<() => void>();

export function cambiarEstadoF3(f: (e: EstadoF3) => EstadoF3) {
  estado = f(estado);
  oyentes.forEach((o) => o());
}

export function useEstadoF3(): EstadoF3 {
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => estado,
    () => estado,
  );
}

/** La API da la foto propia como ruta: una imagen se pide sin la sesión, y si está oculta no la entrega. */
export const esFotoPropia = (foto: string | null | undefined): foto is string => Boolean(foto?.startsWith("/perfiles/"));

/** Lista para pintar. La que ya es una dirección completa, o la que se acaba de elegir, queda igual. */
export const bajarFotoPropia = async (r: RepositorioCompradores, foto: string): Promise<string> => (esFotoPropia(foto) ? aDataUrl((await r.descargar(fotoEnAncho(foto, 320))).contenido) : foto);

/** La foto de quien usa la app, donde salga: la recién elegida o la del servidor. */
export function useMiFoto(): string | null {
  const { sesion } = useApp();
  const { fotoPerfil } = useEstadoF3();
  const id = sesion?.id;
  const carga = useCarga(
    async (r) => {
      const foto = id ? (await r.perfilComprador(id).catch(() => null))?.foto : undefined;
      return foto ? bajarFotoPropia(r, foto).catch(() => null) : null;
    },
    [id],
  );
  if (!id) return null;
  return id in fotoPerfil ? (fotoPerfil[id] ?? null) : (carga.datos ?? null);
}

export const marcarSalida = (grupoId: string) => cambiarEstadoF3((e) => ({ ...e, gruposSalidos: [...e.gruposSalidos.filter((x) => x !== grupoId), grupoId] }));

type ConAjustes = Pick<Conversacion, "id" | "silenciada" | "archivada">;

/** Silenciar y archivar: se ve de una vez, se guarda en el repositorio y, si falla, se devuelve y se avisa. */
export function useAjustesConversacion() {
  const repo = useRepositorio();
  const { avisar } = useApp();
  const { ajustes } = useEstadoF3();
  const poner = (id: string, cambio: AjustesConversacion) => cambiarEstadoF3((e) => ({ ...e, ajustes: { ...e.ajustes, [id]: { ...e.ajustes[id], ...cambio } } }));
  const estaSilenciada = (c: ConAjustes | null | undefined) => (c ? (ajustes[c.id]?.silenciada ?? c.silenciada ?? false) : false);
  const estaArchivada = (c: ConAjustes) => ajustes[c.id]?.archivada ?? c.archivada ?? false;
  const ajustar = async (c: ConAjustes, cambio: AjustesConversacion): Promise<boolean> => {
    const antes: AjustesConversacion = { silenciada: estaSilenciada(c), archivada: estaArchivada(c) };
    poner(c.id, cambio);
    /* Un chat nuevo todavía no existe en el repositorio. */
    if (/^nuev[ao]-/.test(c.id)) return true;
    try {
      await repo.ajustarConversacion(c.id, cambio);
      return true;
    } catch {
      poner(c.id, antes);
      avisar("No pudimos guardar el cambio. Intenta de nuevo.");
      return false;
    }
  };
  return { estaSilenciada, estaArchivada, ajustar };
}
