import { router, type Href } from "expo-router";

/**
 * Vuelve a la pantalla anterior; si no hay (la pantalla se abrió por un enlace profundo o al
 * primer ingreso), va a `respaldo`. Evita el aviso «The action 'GO_BACK' was not handled».
 */
export function volverAtras(respaldo: Href = "/descubrir") {
  if (router.canGoBack()) router.back();
  else router.replace(respaldo);
}
