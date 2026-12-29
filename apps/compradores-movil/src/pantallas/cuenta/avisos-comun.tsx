/** La campana con los avisos sin leer. El número se pide al abrir la app, al volver a ella y al cambiar de pantalla. */
import type { IconoAviso } from "@clover/datos-compradores";
import type { NombreIcono } from "@clover/tokens/iconos";
import { router, usePathname } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";
import { AppState, View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { useIdioma } from "@/idiomas";
import { BotonIcono, Texto } from "@/locales";
import { color } from "@/tema";

export const DIBUJO: Record<IconoAviso, NombreIcono> = {
  boleto: "boleto",
  regalo: "regalo",
  corona: "ganador",
  reloj: "reloj",
  cadena: "enlace",
  persona: "perfil",
  campana: "notificaciones",
  chat: "mensajes",
  video: "video",
  plata: "tarjeta",
  escudo: "verificado",
  alerta: "alerta",
};

let sinLeer = 0;
const oyentes = new Set<() => void>();
/** Lo que dice el servidor al leer uno o todos. */
export function ponerSinLeer(n: number) {
  if (n === sinLeer) return;
  sinLeer = n;
  oyentes.forEach((o) => o());
}
const suscribir = (o: () => void) => {
  oyentes.add(o);
  return () => void oyentes.delete(o);
};
export const useSinLeer = () => useSyncExternalStore(suscribir, () => sinLeer, () => sinLeer);

export function Campana() {
  const repo = useRepositorio();
  const { sesion } = useApp();
  const { t } = useIdioma();
  const ruta = usePathname();
  const n = useSinLeer();
  const id = sesion?.id;
  useEffect(() => {
    if (!id) return ponerSinLeer(0);
    let vivo = true;
    // Si no se puede saber, se queda con lo último: la campana no muestra errores.
    const pedir = () => void repo.avisosNoLeidos().then((x) => vivo && ponerSinLeer(x), () => undefined);
    pedir();
    const s = AppState.addEventListener("change", (estado) => estado === "active" && pedir());
    return () => {
      vivo = false;
      s.remove();
    };
  }, [repo, id, ruta]);
  return (
    <View>
      <BotonIcono variante="relleno" icono="notificaciones" etiqueta={n > 0 ? t(`Avisos, ${n} sin leer`) : t("Avisos")} onPress={() => router.push("/avisos")} />
      {n > 0 ? (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ position: "absolute", top: 0, right: 0, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: "center", justifyContent: "center", backgroundColor: color.protagonista }}
        >
          <Texto nivel="datoPie" maxFontSizeMultiplier={1} style={{ color: color.sobreProtagonista, fontSize: 12, lineHeight: 16 }}>
            {n > 9 ? "9+" : String(n)}
          </Texto>
        </View>
      ) : null}
    </View>
  );
}
