import { Tabs } from "expo-router";
import { BarraPestanas, type PropsBarraNavegador } from "@/navegacion/BarraPestanas";

export const unstable_settings = { anchor: "(descubrir)" };

/** Cinco pestañas, cada una con su propia pila: Descubrir · Rifas · Boletos · Mensajes · Perfil. */
export default function Pestanas() {
  return (
    <Tabs
      backBehavior="initialRoute"
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <BarraPestanas {...(props as unknown as PropsBarraNavegador)} avisos={{ mensajes: 2 }} />}
    >
      <Tabs.Screen name="(descubrir)" />
      <Tabs.Screen name="(rifas)" />
      <Tabs.Screen name="(boletos)" />
      <Tabs.Screen name="(mensajes)" />
      <Tabs.Screen name="(perfil)" />
    </Tabs>
  );
}
