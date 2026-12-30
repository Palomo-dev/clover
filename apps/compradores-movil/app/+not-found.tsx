/** Un enlace que ya no existe o llegó incompleto. */
import { router } from "expo-router";
import { Desplazable, Estado, Pantalla } from "@/locales";

export default function NoEncontrada() {
  return (
    <Pantalla testID="no-encontrada">
      <Desplazable>
        <Estado
          icono="buscar"
          titulo="No encontramos esta página"
          texto="Puede que el enlace esté incompleto o que ya no exista."
          accion={{ texto: "Ver las rifas", onPress: () => router.replace("/rifas") }}
        />
      </Desplazable>
    </Pantalla>
  );
}
