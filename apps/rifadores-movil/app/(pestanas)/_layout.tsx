/**
 * Pestañas: Inicio · Mis rifas · Crear · Mensajes · Perfil, con la barra de vidrio de `@clover/ui-movil`.
 * Crear no navega: abre la hoja «¿Qué quieres crear?».
 */
import { BarraPestanas as Barra, type ClavePestana } from "@clover/ui-movil";
import { Tabs, type BottomTabBarProps } from "expo-router/tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";

function BarraPestanas({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { bottom } = useSafeAreaInsets();
  const { abrirHojaCrear } = useApp();
  const inicio = useCarga((r) => r.obtenerInicio());
  const sinLeer = inicio.estado === "listo" ? inicio.datos.mensajesSinLeer : 0;
  return (
    <Barra
      conjunto="rifadores"
      activa={(state.routes[state.index]?.name ?? "inicio") as ClavePestana}
      insignias={sinLeer ? { mensajes: sinLeer } : undefined}
      margenInferior={bottom}
      alCambiar={(clave) => {
        if (clave === "crear") return abrirHojaCrear();
        const ruta = state.routes.find((r) => r.name === clave);
        if (!ruta) return;
        const e = emitter.emit({ type: "tabPress", target: ruta.key, canPreventDefault: true });
        if (ruta.key !== state.routes[state.index]?.key && !e.defaultPrevented) navigateToTab(ruta.key);
      }}
    />
  );
}

export default function LayoutPestanas() {
  return (
    <Tabs tabBar={(props) => <BarraPestanas {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="inicio" />
      <Tabs.Screen name="mis-rifas" />
      <Tabs.Screen name="crear" />
      <Tabs.Screen name="mensajes" />
      <Tabs.Screen name="perfil" />
    </Tabs>
  );
}
