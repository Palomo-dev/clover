/** Tocar una notificación abre lo mismo que tocar ese aviso en la bandeja, y lo deja leído. */
import type { AvisoBandeja } from "@clover/datos-compradores";
import { router, type Href } from "expo-router";
import { useEffect } from "react";
import { useRegistrarTelefono } from "@clover/ui-movil";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { useIdioma } from "@/idiomas";
import { ponerSinLeer } from "@/pantallas/cuenta/avisos-comun";
import { rutaDeAviso } from "@/pantallas/cuenta/rutas";
import { alTocarNotificacion, avisosDelSistema, PROYECTO_EXPO } from "./permisos";

/** Lo que manda el servidor: `{aviso, app, enlace: {pantalla, ruta, datos}}`. Lo que no se entiende abre la bandeja. */
export function destinoDeNotificacion(datos: unknown): { ruta: string; aviso?: string } {
  const d = (datos && typeof datos === "object" ? datos : {}) as { aviso?: unknown; enlace?: unknown };
  const e = (d.enlace && typeof d.enlace === "object" ? d.enlace : null) as { pantalla?: unknown; ruta?: unknown; datos?: unknown } | null;
  const enlace: AvisoBandeja["enlace"] | null =
    e && typeof e.ruta === "string" && /^\/(?!\/)/.test(e.ruta) ? { pantalla: typeof e.pantalla === "string" ? e.pantalla : "", ruta: e.ruta, datos: (e.datos && typeof e.datos === "object" ? e.datos : {}) as Record<string, string> } : null;
  return { ruta: rutaDeAviso(enlace) ?? "/avisos", ...(typeof d.aviso === "string" ? { aviso: d.aviso } : {}) };
}

export function AlTocarNotificacion() {
  const repo = useRepositorio();
  const { sesion } = useApp();
  const { t } = useIdioma();
  useRegistrarTelefono({ avisos: avisosDelSistema(), proyecto: PROYECTO_EXPO, cuenta: sesion?.id ?? null, nombreCanal: t("Avisos"), registrar: (token, plataforma) => repo.registrarTelefono(token, plataforma) });
  useEffect(
    () =>
      alTocarNotificacion((datos) => {
        const { ruta, aviso } = destinoDeNotificacion(datos);
        router.push(ruta as Href);
        if (aviso) repo.leerAviso(aviso).then(ponerSinLeer, () => undefined);
      }),
    [repo],
  );
  return null;
}
