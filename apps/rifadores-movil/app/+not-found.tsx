/** Un enlace que ya no existe o llegó incompleto. */
import { router } from "expo-router";
import { Boton, Pantalla, Vacio } from "@/locales";

export default function NoEncontrada() {
  return (
    <Pantalla testID="no-encontrada">
      <Vacio
        icono="buscar"
        titulo="No encontramos esta página"
        texto="Puede que el enlace esté incompleto o que ya no exista."
        accion={<Boton texto="Ir a Inicio" onPress={() => router.replace("/")} />}
      />
    </Pantalla>
  );
}
