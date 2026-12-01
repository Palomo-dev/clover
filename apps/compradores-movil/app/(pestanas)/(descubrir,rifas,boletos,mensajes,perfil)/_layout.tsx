import { Stack } from "expo-router";
import { color } from "@/tema";

/** Pila de cada pestaña. Las rutas compartidas (ficha, boleto, perfiles…) se apilan en la pestaña actual. */
export const unstable_settings = {
  descubrir: { initialRouteName: "descubrir" },
  rifas: { initialRouteName: "rifas" },
  boletos: { initialRouteName: "boletos" },
  mensajes: { initialRouteName: "mensajes" },
  perfil: { initialRouteName: "perfil/index" },
};

export default function PilaPestana() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.papel } }} />;
}
