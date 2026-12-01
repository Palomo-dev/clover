// Solo ensayo: muestra el último código de un solo uso que el buzón simulado de la API
// recibió para un correo. Uso: node herramientas/codigo-buzon.mjs andrea.gomez@clover.example
const correo = process.argv[2];
if (!correo) {
  console.error("Uso: node herramientas/codigo-buzon.mjs <correo>");
  process.exit(1);
}
const base = (process.env.CLOVER_API_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
const res = await fetch(`${base}/ensayo/buzon?destino=${encodeURIComponent(correo)}`);
const mensajes = await res.json();
const ultimo = [...mensajes].sort((a, b) => String(a.creado_en).localeCompare(String(b.creado_en))).at(-1);
const codigo = ultimo?.cuerpo?.match(/\b\d{6}\b/)?.[0];
process.stdout.write(`${codigo ?? "sin código"} · ${ultimo?.creado_en ?? ""}\n`);
