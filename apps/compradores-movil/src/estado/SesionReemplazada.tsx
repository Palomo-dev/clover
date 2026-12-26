/** Una cuenta, una sesión: si se abrió Clover en otro dispositivo, aquí se dice y se invita a ingresar de nuevo. */
import { router, usePathname } from "expo-router";
import { Dialogo } from "@/locales";
import { useApp } from "./app";

export function SesionReemplazada() {
  const { sesionReemplazada, olvidarReemplazo, setDespuesDeIngresar } = useApp();
  const enIngreso = usePathname() === "/ingreso";
  return (
    <Dialogo
      visible={sesionReemplazada}
      titulo="Abriste Clover en otro dispositivo"
      texto="Cerramos esta sesión para cuidar tu cuenta. Ingresa de nuevo para seguir aquí."
      confirmar={{
        texto: "Ingresar de nuevo",
        onPress: () => {
          olvidarReemplazo();
          if (enIngreso) return;
          setDespuesDeIngresar(null);
          router.push("/ingreso");
        },
      }}
      cancelar={{ texto: "Ahora no", onPress: olvidarReemplazo }}
    />
  );
}
