/**
 * Comprobación de C17 en Expo para web (8101): información visible, oculta a los 4 s, un toque la
 * devuelve, mantener un costado (2×) y mantener el centro (pausa). Capturas en capturas/descubrir/.
 * Uso: node herramientas/descubrir-web.mjs
 */
import { abrirNavegador, esperar } from "./cdp.mjs";

const SALIDA = new URL("../capturas/descubrir/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const n = await abrirNavegador({ salida: SALIDA, puerto: 9335 });
const mantener = async (x, y, ms) => {
  await n.cdp.enviar("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await esperar(ms);
};
const soltar = (x, y) => n.cdp.enviar("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
try {
  await n.ir("/descubrir");
  await n.esperarTexto("Elegir números", 240000);
  await esperar(800);
  await n.capturar("01-info-visible");
  await esperar(5000);
  await n.capturar("02-info-oculta");
  await n.cdp.enviar("Input.dispatchMouseEvent", { type: "mousePressed", x: 195, y: 300, button: "left", clickCount: 1 });
  await n.cdp.enviar("Input.dispatchMouseEvent", { type: "mouseReleased", x: 195, y: 300, button: "left", clickCount: 1 });
  await esperar(900);
  await n.capturar("03-toque-muestra");
  await esperar(5000);
  await mantener(340, 300, 1200);
  await n.capturar("04-mantener-costado-2x");
  await soltar(340, 300);
  await esperar(600);
  await mantener(195, 300, 1200);
  await n.capturar("05-mantener-centro-pausa");
  await soltar(195, 300);
  console.log("errores:", n.errores.filter((e) => !e.startsWith("warning")).join("\n") || "ninguno");
} finally {
  await n.cerrar();
}
