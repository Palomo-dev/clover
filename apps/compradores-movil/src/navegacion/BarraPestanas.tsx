/**
 * Barra de pestañas de la base (cl-tabbar): 64 px + zona segura, borde superior, ícono de 24 y
 * rótulo 12/500. La activa va en negro (no en verde). En Descubrir va en negativo y opaca.
 */
import { useSegments } from "expo-router";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { claro, espacio, medida, negativo } from "../tema";
import { Icono, type NombreIcono } from "../locales/Icono";
import { Texto } from "../locales/Texto";

/** Lo mínimo que usa la barra de las props que entrega el navegador de pestañas de Expo Router 58. */
export interface PropsBarraNavegador {
  state: { index: number; routes: { key: string; name: string }[] };
  emitter: { emit: (e: { type: "tabPress"; target: string; canPreventDefault: true }) => { defaultPrevented: boolean } };
  navigateToTab: (routeKey: string) => void;
}

export interface PestanaDef {
  ruta: string;
  texto: string;
  icono: NombreIcono;
}

export const PESTANAS: PestanaDef[] = [
  { ruta: "descubrir", texto: "Descubrir", icono: "descubrir" },
  { ruta: "rifas", texto: "Rifas", icono: "rifas" },
  { ruta: "boletos", texto: "Boletos", icono: "boleto" },
  { ruta: "mensajes", texto: "Mensajes", icono: "mensajes" },
  { ruta: "perfil", texto: "Perfil", icono: "perfil" },
];

export function BarraPestanas({ state, emitter, navigateToTab, avisos = {} }: PropsBarraNavegador & { avisos?: Record<string, number> }) {
  const zonas = useSafeAreaInsets();
  const segmentos = useSegments() as string[];
  /* Negativa solo sobre el feed de videos (C17), no cuando se apila una ficha encima. */
  const enNegativo = segmentos[segmentos.length - 1] === "descubrir";
  const tema = enNegativo ? negativo : claro;
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: "row",
        height: medida.tabbarAlto + zonas.bottom,
        paddingBottom: zonas.bottom,
        paddingHorizontal: espacio[2],
        borderTopWidth: 1,
        borderTopColor: tema.linea,
        backgroundColor: tema.fondo,
      }}
    >
      {state.routes.map((ruta, i) => {
        const def = PESTANAS.find((p) => ruta.name.replace(/[()]/g, "") === p.ruta);
        if (!def) return null;
        const activa = i === state.index;
        const c = activa ? tema.texto : tema.texto2;
        const cuenta = avisos[def.ruta] ?? 0;
        return (
          <Pressable
            key={ruta.key}
            testID={`pestana-${def.ruta}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: activa }}
            accessibilityLabel={cuenta > 0 ? `${def.texto}, ${cuenta} sin leer` : def.texto}
            onPress={() => {
              const evento = emitter.emit({ type: "tabPress", target: ruta.key, canPreventDefault: true });
              if (!activa && !evento.defaultPrevented) navigateToTab(ruta.key);
            }}
            style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 4, minHeight: medida.areaTactil }}
          >
            <Icono nombre={def.icono} tamano={24} color={c} />
            <Texto nivel="pieFuerte" style={[{ color: c, letterSpacing: 0.12 }, activa ? { fontWeight: "600" } : null]} numberOfLines={1}>
              {def.texto}
            </Texto>
            {cuenta > 0 ? (
              <View style={{ position: "absolute", top: 6, left: "50%", marginLeft: 6, minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, backgroundColor: tema.accion, alignItems: "center", justifyContent: "center" }}>
                <Texto nivel="datoPie" style={{ color: tema.sobreAccion, fontSize: 11, lineHeight: 14 }}>
                  {String(cuenta)}
                </Texto>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
