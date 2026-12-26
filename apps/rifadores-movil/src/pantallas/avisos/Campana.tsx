/** La campana con los avisos sin leer. El número se pide al abrir la app, al volver a ella y al cambiar de pantalla. */
import { router, usePathname } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";
import { AppState, View } from "react-native";
import { haySesionGuardada } from "@/datos/api";
import { useRepositorio } from "@/datos/repositorio";
import { BotonIcono, Texto } from "@/locales";
import { color } from "@/tema";

let sinLeer = 0;
const oyentes = new Set<() => void>();
export function ponerSinLeer(n: number): void {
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
  const ruta = usePathname();
  const n = useSinLeer();
  useEffect(() => {
    if (repo.origen === "api" && !haySesionGuardada()) return ponerSinLeer(0);
    let vivo = true;
    // Si no se puede saber, se queda con lo último: la campana no muestra errores.
    const pedir = () => void repo.contarAvisosSinLeer().then((x) => vivo && ponerSinLeer(x), () => undefined);
    pedir();
    const s = AppState.addEventListener("change", (estado) => estado === "active" && pedir());
    return () => {
      vivo = false;
      s.remove();
    };
  }, [repo, ruta]);
  return (
    <View>
      <BotonIcono relleno icono="notificaciones" etiqueta={n > 0 ? `Avisos, ${n} sin leer` : "Avisos"} onPress={() => router.push("/cuenta/avisos")} />
      {n > 0 ? (
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", top: 0, right: 0, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: "center", justifyContent: "center", backgroundColor: color.protagonista }}>
          <Texto nivel="datoPie" maxFontSizeMultiplier={1} style={{ color: color.sobreProtagonista, fontSize: 12, lineHeight: 16 }}>
            {n > 9 ? "9+" : String(n)}
          </Texto>
        </View>
      ) : null}
    </View>
  );
}
