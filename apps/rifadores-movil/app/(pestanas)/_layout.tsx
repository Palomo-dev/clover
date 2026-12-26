/**
 * Pestañas: Inicio · Mis rifas · Crear · Mensajes · Perfil, con la barra de vidrio de `@clover/ui-movil`.
 * Crear no navega: abre la hoja «¿Qué quieres crear?».
 */
import { BarraPestanas as Barra, type ClavePestana } from "@clover/ui-movil";
import { Tabs, type BottomTabBarProps } from "expo-router/tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMensajesNuevos } from "@/datos/enVivo";
import { useCarga, useUltimos } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { conCambios, useBandeja } from "@/flujos/f7/estado-bandeja";
import { Traducida } from "@/idiomas";

function BarraPestanas({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { bottom } = useSafeAreaInsets();
  const { abrirHojaCrear } = useApp();
  const cambios = useBandeja();
  const conversaciones = useCarga((r) => r.listarConversaciones());
  useMensajesNuevos(conversaciones.recargar);
  const vistas = useUltimos(conversaciones.datos) ?? [];
  // Lo silenciado no suma; lo que se acaba de leer se descuenta al momento.
  const sinLeer = vistas.map((c) => conCambios(c, cambios)).reduce((n, c) => n + (c.silenciada || c.archivada ? 0 : c.sinLeer), 0);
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
    <Tabs
      tabBar={(props) => (
        <Traducida>
          <BarraPestanas {...props} />
        </Traducida>
      )}
      screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="inicio" />
      <Tabs.Screen name="mis-rifas" />
      <Tabs.Screen name="crear" />
      <Tabs.Screen name="mensajes" />
      <Tabs.Screen name="perfil" />
    </Tabs>
  );
}
