/**
 * Recorrido en vivo contra la API de ensayo (EXPO_PUBLIC_DATOS=api), en Expo para web (8101):
 * catálogo → ficha → números → reservar → registro con el código del buzón de ensayo → pago con la
 * pasarela simulada → boleto → mis boletos → detalle → verificador; y C4 con una rifa de 100.000.
 *
 * Uso (desde apps/compradores-movil):
 *   node herramientas/recorrido-api.mjs [RF-de-1000] [RF-de-100000]
 * Capturas en capturas/api/. Crea una cuenta de comprador nueva en cada corrida.
 */
import { abrirNavegador, esperar } from "./cdp.mjs";

const API = "http://127.0.0.1:8000";
const RIFA = process.argv[2] ?? "RF-00142";
const RIFA_100K = process.argv[3] ?? "RF-00201";
const SALIDA = new URL("../capturas/api/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const sello = Date.now() % 1_000_000;
const correo = `comp-movil-${sello}@ejemplo.com`;

async function codigoDelBuzon(destino) {
  for (let i = 0; i < 20; i++) {
    const r = await fetch(`${API}/ensayo/buzon?destino=${encodeURIComponent(destino)}&canal=correo`);
    if (r.ok) {
      const mensajes = await r.json();
      const m = mensajes.map((x) => /\b(\d{6})\b/.exec(x.cuerpo)).find(Boolean);
      if (m) return m[1];
    }
    await esperar(1500);
  }
  throw new Error(`No llegó el código a ${destino}`);
}

const n = await abrirNavegador({ salida: SALIDA });
const paso = (t) => console.log(`\n== ${t}`);
try {
  paso("C1 · catálogo");
  await n.ir("/rifas");
  await n.esperarTexto("rifas en venta", 240000);
  await n.capturar("01-C1-catalogo");

  paso(`C2 · ficha ${RIFA}`);
  await n.ir(`/rifa/${RIFA}`);
  await n.esperarTexto("por boleto", 120000);
  await n.capturar("02-C2-ficha");

  paso("C4 · elegir números");
  await n.tocar("Elegir números");
  await n.esperarTexto("Elige tus números", 120000);
  await n.esperarTexto(/disponibles/, 120000);
  await n.capturar("03-C4-numeros");
  await n.tocar(/^\d+ a \d+, (100|[1-9]\d?) disponibles/);
  await esperar(2000);
  await n.tocar(/^\d+, disponible$/);
  await n.capturar("04-C4-elegido");
  const elegido = await n.evaluar(`(document.body.innerText.match(/(\\d+) número/) || [])[0] || ''`);
  console.log("selección:", elegido);

  paso("C4 → reservar (sin sesión) → C5");
  await n.tocar(/^Reservar/);
  await n.esperarTexto("Ingresa o crea tu cuenta", 120000);
  await n.capturar("05-C5-contacto");
  await n.tocar("Correo");
  await n.escribir("Correo", correo);
  await n.tocar("Enviar código");
  await n.esperarTexto(/Código de 6 cifras|Escribe el código/, 120000);
  const codigo = await codigoDelBuzon(correo);
  console.log("código del buzón de ensayo:", codigo);
  await n.capturar("06-C5-codigo");
  await n.escribir("Código", codigo);
  await esperar(1500);
  await n.tocar(/^(Verificar|Continuar)/).catch(() => undefined);
  await n.esperarTexto(/Tus datos|Nombre/, 120000);
  await n.capturar("07-C5-datos");
  await n.escribir("Nombres", "Prueba");
  await n.escribir("Apellidos", "Móvil");
  await n.escribir("Número de documento", `10${sello}`);
  await n.tocar(/mayor de 18/);
  await n.tocar(/Acepto los Términos/);
  await n.tocar(/Autorizo el tratamiento/);
  await n.capturar("08-C5-datos-llenos");
  await n.tocar(/^Continuar al pago/);

  paso("C6 · resumen y pago");
  await n.esperarTexto(/Tu reserva vence|vence en/, 120000);
  await n.capturar("09-C6-resumen");
  await n.tocar("Elige un medio de pago");
  await esperar(2500);
  await n.tocar(/^Tarjeta débito o crédito/);
  await esperar(2500);
  await n.capturar("10-C6-medio");
  console.log("controles tras elegir medio:", (await n.controles()).filter((c) => /Pagar|Usar|Continuar|Confirmar/.test(c)).join(" || "));
  await n.tocar(/^Pagar \$/);
  await n.esperarTexto("Pasarela de pagos", 60000);
  await esperar(1500);
  await n.capturar("11-C6-pasarela");
  const botonesPagar = (await n.controles()).filter((c) => /Pagar \$/.test(c));
  console.log("botones de pagar:", botonesPagar.join(" || "));
  await n.tocar(/^Pagar \$/, { indice: botonesPagar.length - 1 });

  paso("C7 · boleto");
  await n.esperarTexto(/CLV-|Código de verificación/i, 180000);
  await n.capturar("12-C7-boleto");
  const clv = await n.evaluar(`(document.body.innerText.match(/CLV-[0-9A-Z]+-[0-9A-Z]+/) || [''])[0]`);
  console.log("código del boleto:", clv);

  paso("C9 · mis boletos");
  await n.ir("/boletos");
  await n.esperarTexto(/Boletos/, 120000);
  await esperar(4000);
  await n.capturar("13-C9-boletos");

  paso("C15 · verificador público");
  await n.ir(`/verificar/${clv}`);
  await n.esperarTexto(/Boleto válido|no es válido|anulado/i, 120000);
  await n.capturar("14-C15-verificador");

  paso(`C4 · rifa de 100.000 (${RIFA_100K})`);
  await n.ir(`/numeros/${RIFA_100K}`);
  await n.esperarTexto(/00000.00999/, 180000);
  await n.capturar("15-C4-100k-bloques");
  await n.tocar(/^Bloque 74000|74000/).catch(async () => n.tocar(/00000/));
  await n.esperarTexto(/Cambiar bloque|disponible/, 120000);
  await n.capturar("16-C4-100k-numeros");
  await n.escribir("Número", "74058");
  await esperar(4000);
  await n.capturar("17-C4-100k-buscar");
} catch (e) {
  console.error("FALLÓ:", e.message);
  await n.capturar("ZZ-fallo").catch(() => undefined);
  console.error("controles:", (await n.controles().catch(() => [])).join(" || ").slice(0, 2500));
  process.exitCode = 1;
} finally {
  const malos = n.errores.filter((e) => e.includes("Clover") || !e.startsWith("warning"));
  if (malos.length) console.log("\nerrores de la página:\n" + malos.join("\n"));
  console.log(`\ncuenta de prueba: ${correo}`);
  await n.cerrar();
}
