import { Stack } from "expo-router";
import { claro } from "@/tema";

/** Pila de cada pestaña. Las rutas compartidas (ficha, boleto, perfiles…) se apilan en la pestaña actual. */
export const unstable_settings = {
  descubrir: { anchor: "descubrir" },
  rifas: { anchor: "rifas" },
  boletos: { anchor: "boletos" },
  mensajes: { anchor: "mensajes" },
  perfil: { anchor: "perfil/index" },
};

export default function PilaPestana() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: claro.pagina } }} />;
}
