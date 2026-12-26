/**
 * Conecta la barra de vidrio de `@clover/ui-movil` con el navegador de pestañas. Flota sobre el contenido:
 * las pantallas dejan su hueco con `useMargenInferior()` (lo hacen solas `Desplazable` y `PieFijo`).
 */
import { BarraPestanas as Barra, type ClavePestana } from "@clover/ui-movil";
import { useSegments } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Traducida } from "../idiomas";
import { rutaConBarra } from "./visibilidad";

/** Lo mínimo que usa la barra de las props que entrega el navegador de pestañas de Expo Router 58. */
export interface PropsBarraNavegador {
  state: { index: number; routes: { key: string; name: string }[] };
  emitter: { emit: (e: { type: "tabPress"; target: string; canPreventDefault: true }) => { defaultPrevented: boolean } };
  navigateToTab: (routeKey: string) => void;
}

const clave = (nombre: string): ClavePestana => nombre.replace(/[()]/g, "") as ClavePestana;

export function BarraPestanas({ state, emitter, navigateToTab, avisos = {} }: PropsBarraNavegador & { avisos?: Partial<Record<ClavePestana, number>> }) {
  const { bottom } = useSafeAreaInsets();
  const segmentos = useSegments() as string[];
  if (!rutaConBarra(segmentos)) return null;
  return (
    <Traducida>
    <Barra
      conjunto="compradores"
      activa={clave(state.routes[state.index]?.name ?? "")}
      /* Vidrio oscuro solo sobre el video de Descubrir. */
      negativo={segmentos[segmentos.length - 1] === "descubrir"}
      insignias={avisos}
      margenInferior={bottom}
      alCambiar={(c) => {
        const ruta = state.routes.find((r) => clave(r.name) === c);
        if (!ruta) return;
        const evento = emitter.emit({ type: "tabPress", target: ruta.key, canPreventDefault: true });
        if (ruta.key !== state.routes[state.index]?.key && !evento.defaultPrevented) navigateToTab(ruta.key);
      }}
    />
    </Traducida>
  );
}
