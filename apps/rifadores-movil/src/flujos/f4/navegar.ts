/**
 * Navegación del alta: los puntos sin retorno (código validado, verificación enviada, llegada
 * a Inicio) reinician la pila para que deslizar no reabra pasos cerrados.
 */
import { router, type Href } from "expo-router";

export function reiniciarPila(ruta: Href) {
  try {
    if (router.canDismiss()) router.dismissAll();
  } catch {
    // Sin pila que cerrar (p. ej. primera pantalla en web).
  }
  router.replace(ruta);
}

/** Vuelve a R3.0 cerrando las capturas abiertas encima. */
export function volverAlResumen() {
  router.dismissTo("/alta/verificacion");
}

export function atrasO(ruta: Href) {
  if (router.canGoBack()) router.back();
  else router.replace(ruta);
}
