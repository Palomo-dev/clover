import { router, type Href } from "expo-router";

/**
 * Vuelve a la pantalla anterior; si no hay (la pantalla se abrió por un enlace profundo o al
 * primer ingreso), va a `respaldo`. Evita el aviso «The action 'GO_BACK' was not handled».
 */
export function volverAtras(respaldo: Href = "/descubrir") {
  if (router.canGoBack()) router.back();
  else router.replace(respaldo);
}

type RutaDeBoleto = `/boleto/${string}` | `/premio/${string}`;

/** La abre en la pestaña Boletos, con «Tus boletos» debajo. Sin decir la pestaña, caería en Descubrir. */
const abrirEnBoletos = (ruta: RutaDeBoleto) => router.replace(`/(pestanas)/(boletos)${ruta}` as Href, { withAnchor: true });

/** Atrás hacia un boleto o su premio. */
export function volverAlBoleto(ruta: RutaDeBoleto) {
  if (router.canGoBack()) router.back();
  else abrirEnBoletos(ruta);
}

/**
 * Termina una pantalla suelta (las que tapan las pestañas) y sigue en una del boleto. Cambiarla con `replace` abre otra
 * copia de las pestañas, en Descubrir, y «atrás» ya no vuelve al boleto: primero se cierra y luego se sigue.
 */
export function seguirEnElBoleto(ruta: RutaDeBoleto) {
  if (!router.canGoBack()) return abrirEnBoletos(ruta);
  router.back();
  router.push(ruta as Href);
}
