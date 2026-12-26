/**
 * Recorre el panel con datos de ejemplo, por persona, y lista cada estado alcanzable por URL:
 * pantalla + pestaña + segmento + diálogo (`accion=`). Sirve de inventario para que el rediseño
 * no pierda nada. Uso: node rediseno/descubrir.mjs
 * Conviene correrlo contra una compilación (`next build` + `next start`) y no contra `next dev`.
 */
import { writeFileSync } from "node:fs";

const BASE = process.env.CLOVER_PANEL_URL ?? "http://localhost:3103";
// Cada persona recorre las pantallas donde su rol decide (las demás se ven igual, sin botones).
const ZONAS = {
  smejia: ["/videos", "/reportes", "/sanciones", "/asistente"],
  crios: ["/finanzas", "/bitacora", "/sellado"],
  dcardenas: ["/configuracion", "/sorteos", "/finanzas", "/autorizaciones"],
  agomez: ["/tablero", "/perfiles", "/rifas", "/autorizaciones", "/sorteos", "/entregas", "/reclamos"],
  vortiz: ["/sellado", "/sanciones", "/sorteos", "/rifas"],
  jtorres: ["/sorteos/transmision", "/rifas", "/perfiles"],
  "fiscal.01": ["/fiscalizacion/rifas", "/fiscalizacion/ventas", "/fiscalizacion/resultados", "/fiscalizacion/derechos", "/fiscalizacion/bitacora", "/fiscalizacion/sorteos", "/fiscalizacion/sellos", "/fiscalizacion/transmisiones"],
};
const PERSONAS = Object.keys(ZONAS);
const EXCLUIR = /exportar$|\/corte|\/partidas|boleteria|\/comprobante|^\/ensayo|salir|^\/_next|\.(css|js|svg|png|ico|woff2?)$/;
const MAX_IDS = 6;
const inicio = await fetch(`${BASE}/ensayo/reiniciar`, { redirect: "manual" });
if (inicio.status >= 400) throw new Error(`/ensayo/reiniciar respondió ${inicio.status}: faltan las rutas de ensayo`);
const una = async (persona) => {
  const r = await fetch(`${BASE}/ensayo/entrar?como=${persona}&ir=/tablero`, { redirect: "manual" });
  const cookie = (r.headers.getSetCookie() ?? []).map((c) => c.split(";")[0]).join("; ");
  const pendientes = [...ZONAS[persona]];
  const vistas = new Set();
  const ids = new Map();
  const firmas = new Map();
  while (pendientes.length) {
    const ruta = pendientes.shift();
    const res = await fetch(BASE + ruta, { headers: { cookie } });
    const html = await res.text();
    const final = new URL(res.url);
    const f = final.searchParams;
    const base = [final.pathname, f.get("pestana") ?? "", f.get("segmento") ?? ""].join("|");
    const apuntar = (firma, dato) => { if (!firmas.has(firma)) firmas.set(firma, dato); };
    apuntar(`${base}||${f.has("id") ? "id" : ""}`, { ruta: final.pathname + final.search, estado: res.status });
    for (const m of html.matchAll(/href="(\/[^"#]*)"/g)) {
      const h = m[1].replaceAll("&amp;", "&");
      const u = new URL(BASE + h);
      if (EXCLUIR.test(u.pathname) || !ZONAS[persona].includes(u.pathname)) continue;
      const q = u.searchParams;
      const b = [u.pathname, q.get("pestana") ?? "", q.get("segmento") ?? ""].join("|");
      if (q.get("accion")) { apuntar(`${b}|${q.get("accion")}|`, { ruta: h, estado: 0 }); continue; }
      const otras = [...q.keys()].filter((k) => !["pestana", "segmento", "id"].includes(k));
      if (otras.length) continue; // filtros y páginas: misma pantalla
      const marca = `${b}|${q.get("id") ?? ""}`;
      if (vistas.has(marca)) continue;
      vistas.add(marca);
      if (q.has("id")) {
        const n = (ids.get(b) ?? 0) + 1;
        ids.set(b, n);
        if (n > MAX_IDS) continue;
      }
      pendientes.push(h);
    }
  }
  console.error(persona, firmas.size, "estados;", vistas.size, "rutas");
  return [persona, [...firmas].map(([firma, v]) => ({ firma, ...v }))];
};
const salida = {};
for (const p of PERSONAS) {
  const [k, v] = await una(p);
  salida[k] = v;
  writeFileSync(new URL("./inventario.json", import.meta.url), JSON.stringify(salida, null, 1));
}
