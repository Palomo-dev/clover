/**
 * Decisiones EN VIVO contra la API de ensayo, pasando por el repositorio del panel
 * (segunda ronda). Usa los casos sembrados (`python -m scripts.sembrar --pendientes`).
 * Toma capturas a 1440 × 900 del panel (next dev en el 3103, en modo API) en plan/vivo2/.
 *
 *   node ../../node_modules/vitest/vitest.mjs run -c herramientas/vivo.config.mts decisiones
 *
 * Nunca imprime contraseñas, códigos ni tokens (ver vivo-sesion.mts).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crearRepositorioApi, type RepositorioApi } from "../src/datos/api";
import type { ClavePersona, Resultado } from "../src/datos/tipos/comun";
import { Navegador, espera } from "./cdp.mts";
import { BASE_API, ingresarEnVivo } from "./vivo-sesion.mts";

const PANEL = process.env.CLOVER_PANEL_URL ?? "http://localhost:3103";
const CARPETA = fileURLToPath(new URL("../plan/vivo2/", import.meta.url));
const informe: string[] = [];
const anotar = (t: string) => informe.push(t);
const res = (r: Resultado<unknown>) => (r.ok ? `ok · «${r.mensaje}»` : `${r.error} · «${r.mensaje}»`);

let repo: RepositorioApi;
const tokens: Partial<Record<ClavePersona, string>> = {};
let nav: Navegador | null = null;
const t = (clave: ClavePersona) => {
  const x = tokens[clave];
  if (!x) throw new Error(`Sin sesión de ${clave}`);
  return x;
};

/** Captura del panel con la sesión de `clave` (la cookie lleva el token; no se imprime). */
async function foto(clave: ClavePersona, ruta: string, archivo: string): Promise<void> {
  if (!nav) return;
  await nav.enviar("Network.setCookie", { name: "clover_panel_sesion", value: t(clave), domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" });
  await nav.ir(`${PANEL}${ruta}`, "document.readyState === 'complete' && document.querySelector('main, form')");
  await espera(800);
  await nav.foto(`${CARPETA}${archivo}`);
  anotar(`   captura plan/vivo2/${archivo} · ${clave} · ${ruta}`);
}

beforeAll(async () => {
  mkdirSync(CARPETA, { recursive: true });
  repo = crearRepositorioApi("ensayo", { base: BASE_API, tokenDeLaPeticion: async () => null, cacheSegundos: 5 });
  for (const clave of ["agomez", "jtorres", "vortiz", "dcardenas", "fiscal.01"] as const) tokens[clave] = await ingresarEnVivo(repo, clave);
  anotar(`Ingreso de dos pasos (usuario + contraseña → código del buzón) por el repositorio: agomez, jtorres, vortiz, dcardenas y fiscal.01 · ok`);
  try {
    nav = await Navegador.abrir(9341);
    await nav.preparar();
    await nav.enviar("Network.enable");
    await nav.ancho(1440, 900);
  } catch (e) {
    anotar(`Sin capturas: ${(e as Error).message}`);
    nav = null;
  }
}, 120_000);

afterAll(async () => {
  nav?.cerrar();
  for (const tk of Object.values(tokens)) if (tk) await repo.salir(tk);
  const texto = `Decisiones en vivo · ${new Date().toISOString()} · API ${BASE_API}\n${informe.join("\n")}\n`;
  writeFileSync(`${CARPETA}informe.txt`, texto, "utf8");
  process.stdout.write(`\n${texto}`);
});

describe("decisiones en vivo", () => {
  it("A3 · aprobar con nota, rechazar con motivo y el fiscalizador no escribe", async () => {
    const cola = await repo.colaPerfiles(t("agomez"), { pestana: "por_revisar" });
    const [a, b] = cola.elementos;
    expect(a && b, "faltan perfiles por revisar: reponer con sembrar --pendientes").toBeTruthy();
    if (!a || !b) return;
    const f = await repo.aprobarPerfil(t("fiscal.01"), b.id, { revisionConfirmada: true, nota: "Intento del fiscalizador, no debe pasar." });
    anotar(`A3 · fiscal.01 aprueba ${b.id} → ${res(f)}`);
    expect(f).toMatchObject({ ok: false, error: "solo_lectura" });
    await foto("agomez", `/perfiles?id=${b.id}`, "a3-1-antes-de-rechazar.png");
    const ap = await repo.aprobarPerfil(t("agomez"), a.id, { revisionConfirmada: true, nota: "Revisé la cédula y la selfie; son de la misma persona." });
    anotar(`A3 · agomez aprueba ${a.id} (${a.nombre}) con nota y confirma_revision → ${res(ap)}`);
    expect(ap.ok).toBe(true);
    const re = await repo.rechazarPerfil(t("jtorres"), b.id, { codigo: "cedula_borrosa", detalle: "El frente de la cédula no se lee completo." }, { permitirNuevoIntento: true });
    anotar(`A3 · jtorres rechaza ${b.id} (${b.nombre}) con «cedula_borrosa» y nuevo intento → ${res(re)}`);
    expect(re.ok).toBe(true);
    await foto("agomez", `/perfiles?pestana=rechazados&id=${b.id}`, "a3-2-despues-de-rechazar.png");
  });

  it("A4 · devolver con motivos, rechazar, reapertura con doble aprobación y aprobar", async () => {
    const cola = await repo.colaRevision(t("agomez"), { pestana: "por_revisar" });
    const [x, y] = cola.elementos;
    expect(x && y, "faltan rifas por revisar").toBeTruthy();
    if (!x || !y) return;
    const dev = await repo.devolverRifa(t("agomez"), x.id, { motivos: ["fotos_insuficientes"], mensaje: "Sube fotos del premio en su caja y del serial." });
    anotar(`A4 · agomez devuelve ${x.id} con motivos [fotos_insuficientes] → ${res(dev)}`);
    expect(dev.ok).toBe(true);
    await foto("agomez", `/rifas?pestana=devueltas&id=${x.id}`, "a4-1-devuelta.png");
    const rec = await repo.rechazarRifa(t("agomez"), y.id, { codigo: "documentos_falsos", detalle: "La factura tiene el NIT de otra empresa." });
    anotar(`A4 · agomez rechaza ${y.id} con «documentos_falsos» → ${res(rec)}`);
    expect(rec.ok).toBe(true);
    const propia = await repo.pedirReapertura(t("agomez"), y.id, { codigo: "rechazo_por_error", detalle: "Revisé de nuevo la factura y estaba bien." });
    anotar(`A4 · agomez (quien rechazó) pide la reapertura de ${y.id} → ${res(propia)}`);
    expect(propia.ok).toBe(false);
    const pide = await repo.pedirReapertura(t("jtorres"), y.id, { codigo: "rechazo_por_error", detalle: "La factura sí está a nombre del rifador." });
    anotar(`A4 · jtorres pide la reapertura de ${y.id} (1 de 2) → ${res(pide)}`);
    expect(pide.ok).toBe(true);
    const misma = await repo.aprobarReapertura(t("jtorres"), y.id, "La apruebo yo mismo.");
    anotar(`A4 · jtorres aprueba su propio pedido → ${res(misma)}`);
    expect(misma).toMatchObject({ ok: false, error: "misma_persona" });
    await foto("jtorres", `/rifas?pestana=rechazadas&id=${y.id}`, "a4-2-reapertura-quien-pide-no-aprueba.png");
    const segunda = await repo.aprobarReapertura(t("vortiz"), y.id, "Revisé la apelación y la factura.");
    anotar(`A4 · vortiz da la segunda aprobación → ${res(segunda)}`);
    expect(segunda.ok).toBe(true);
    const yo = await repo.aprobarRifa(t("agomez"), y.id);
    anotar(`A4 · agomez (quien la rechazó) decide la revisión reabierta → ${res(yo)}`);
    expect(yo.ok).toBe(false);
    const aprueba = await repo.aprobarRifa(t("jtorres"), y.id);
    anotar(`A4 · jtorres aprueba ${y.id} (reabierta) → ${res(aprueba)}`);
    expect(aprueba.ok).toBe(true);
  });

  it("A5 · radicar (esperando respuesta en ensayo), registrar la respuesta y la respuesta simulada", async () => {
    const cola = await repo.colaAutorizaciones(t("jtorres"), { pestana: "por_radicar" });
    const [x, y] = cola.elementos;
    expect(x, "faltan trámites por radicar").toBeTruthy();
    if (!x) return;
    const rad = await repo.radicar(t("jtorres"), x.id);
    anotar(`A5 · jtorres radica ${x.id} con esperar_respuesta → ${res(rad)}${rad.ok ? ` · radicado ${rad.valor.numero}` : ""}`);
    expect(rad.ok).toBe(true);
    await foto("jtorres", `/autorizaciones?pestana=esperando&id=${x.id}`, "a5-1-esperando-respuesta.png");
    const reg = await repo.registrarRespuesta(t("jtorres"), x.id, { tipo: "autorizada", numero: "Res. 0101 de 2026", fechaResolucion: "2026-12-01", vigenteHasta: "2027-03-31" });
    anotar(`A5 · jtorres registra la respuesta «autorizada» de ${x.id} → ${res(reg)}`);
    expect(reg.ok).toBe(true);
    await foto("jtorres", `/autorizaciones?pestana=autorizadas&id=${x.id}`, "a5-2-respuesta-registrada.png");
    if (!y) return;
    const rad2 = await repo.radicar(t("vortiz"), y.id);
    anotar(`A5 · vortiz radica ${y.id} → ${res(rad2)}`);
    const sim = await repo.simularRespuesta(t("vortiz"), y.id, { tipo: "con_observaciones", demoraDias: 5 });
    anotar(`A5 · vortiz simula la respuesta «con observaciones» de ${y.id} (sin registrar) → ${res(sim)}`);
    const obs = await repo.registrarRespuesta(t("vortiz"), y.id, { tipo: "con_observaciones", observacion: "Falta el reglamento firmado.", motivo: { codigo: "reglamento", detalle: "El reglamento llegó sin firma del rifador." } });
    anotar(`A5 · vortiz registra «con observaciones» de ${y.id} → ${res(obs)}`);
    expect(obs.ok).toBe(true);
  });

  it("A6 · capturas en dos fuentes, nueva captura, confirmación y corrección con doble aprobación", async () => {
    const pend = await repo.colaSorteos(t("dcardenas"), { pestana: "pendientes" });
    const porCapturar = pend.elementos.filter((f) => f.falta.tipo === "capturar_fuentes");
    const porConfirmar = pend.elementos.filter((f) => f.falta.tipo === "confirmar");
    anotar(`A6 · pendientes: ${pend.elementos.map((f) => `${f.id} (${f.falta.tipo})`).join(", ")}`);
    const [c1, c2] = porCapturar;
    const [k1] = porConfirmar;
    expect(c1 && c2 && k1, "faltan sorteos sembrados").toBeTruthy();
    if (!c1 || !c2 || !k1) return;
    const fecha = (id: string) => pend.elementos.find((f) => f.id === id)?.sorteo.slice(0, 10) ?? "";
    const datos = (tipo: string, numero: string, serie: string, id: string) => ({ tipo, premio: { numero, serie }, numeroSorteo: "4612", fechaSorteo: fecha(id), evidencia: { nombre: `${tipo.toLowerCase().replace(/\W+/g, "-")}.pdf`, peso: "" } });

    // c1: dos fuentes que coinciden y confirmación por una tercera persona.
    const a1 = await repo.capturarFuente(t("jtorres"), c1.id, 1, datos("Sitio oficial de la lotería", "4985", "087", c1.id));
    anotar(`A6 · jtorres captura la fuente 1 de ${c1.id} (4985 · 087, sorteo 4612) → ${res(a1)}`);
    const sep = await repo.capturarFuente(t("jtorres"), c1.id, 2, datos("Boletín de resultados", "4985", "087", c1.id));
    anotar(`A6 · jtorres intenta también la fuente 2 → ${res(sep)}`);
    expect(sep).toMatchObject({ ok: false, error: "separacion_funciones" });
    const ag = await repo.capturarFuente(t("agomez"), c1.id, 2, datos("Boletín de resultados", "4985", "087", c1.id));
    anotar(`A6 · agomez (aprobó la rifa) intenta la fuente 2 → ${res(ag)}`);
    expect(ag.ok).toBe(false);
    const a2 = await repo.capturarFuente(t("vortiz"), c1.id, 2, datos("Boletín de resultados", "4985", "087", c1.id));
    anotar(`A6 · vortiz captura la fuente 2 de ${c1.id} → ${res(a2)}`);
    expect(a1.ok && a2.ok).toBe(true);
    await foto("dcardenas", `/sorteos?pestana=pendientes&id=${c1.id}`, "a6-1-dos-fuentes.png");
    const conf = await repo.confirmarResultado(t("dcardenas"), c1.id, { revisoEvidencias: true });
    anotar(`A6 · dcardenas confirma ${c1.id} → ${res(conf)}${conf.ok ? ` · ganador ${conf.valor.numero}` : ""}`);
    expect(conf.ok).toBe(true);
    await foto("dcardenas", `/sorteos?pestana=confirmados&id=${c1.id}`, "a6-2-confirmado.png");

    // c2: fuentes que no coinciden → nueva captura → confirmación.
    await repo.capturarFuente(t("jtorres"), c2.id, 1, datos("Sitio oficial de la lotería", "7314", "112", c2.id));
    const dif = await repo.capturarFuente(t("vortiz"), c2.id, 2, datos("Boletín de resultados", "7341", "112", c2.id));
    anotar(`A6 · ${c2.id}: fuente 1 = 7314 · fuente 2 = 7341 → ${res(dif)}`);
    const noConf = await repo.confirmarResultado(t("dcardenas"), c2.id, { revisoEvidencias: true });
    anotar(`A6 · dcardenas intenta confirmar ${c2.id} con fuentes distintas → ${res(noConf)}`);
    expect(noConf.ok).toBe(false);
    const nueva = await repo.pedirNuevaCaptura(t("dcardenas"), c2.id, 2, "El boletín dice 7341; revisa la grabación del sorteo.");
    anotar(`A6 · dcardenas pide nueva captura de la fuente 2 de ${c2.id} → ${res(nueva)}`);
    expect(nueva.ok).toBe(true);
    const re2 = await repo.capturarFuente(t("vortiz"), c2.id, 2, datos("Grabación de la transmisión del sorteo", "7314", "112", c2.id));
    anotar(`A6 · vortiz vuelve a capturar la fuente 2 (7314) → ${res(re2)}`);
    const conf2 = await repo.confirmarResultado(t("dcardenas"), c2.id, { revisoEvidencias: true });
    anotar(`A6 · dcardenas confirma ${c2.id} → ${res(conf2)}`);
    expect(conf2.ok).toBe(true);

    // k1: confirmar (dos fuentes ya capturadas) y corregir con doble aprobación.
    const conf3 = await repo.confirmarResultado(t("dcardenas"), k1.id, { revisoEvidencias: true });
    anotar(`A6 · dcardenas confirma ${k1.id} → ${res(conf3)}`);
    expect(conf3.ok).toBe(true);
    const det = await repo.detalleSorteo(t("jtorres"), k1.id);
    const viejo = det?.resultado?.premio;
    // Solo cambia la serie: el número ganador (2 cifras) sigue igual y no hace falta otro sorteo.
    const numero = viejo?.numero ?? "5290";
    const nuevaSerie = viejo ? String((Number(viejo.serie) + 1) % 1000).padStart(3, "0") : "532";
    const fuente = (tipo: string) => ({ ...datos(tipo, numero, nuevaSerie, k1.id), numeroSorteo: "", quien: "jtorres" as const });
    const pide = await repo.pedirCorreccionResultado(t("jtorres"), k1.id, { codigo: "fe_de_erratas", detalle: "La lotería publicó una fe de erratas: la serie era otra." }, [fuente("Fe de erratas de la lotería"), fuente("Boletín corregido")]);
    anotar(`A6 · jtorres pide la corrección de ${k1.id} (serie ${viejo?.serie} → ${nuevaSerie}) · 1 de 2 → ${res(pide)}`);
    expect(pide.ok).toBe(true);
    const misma = await repo.aprobarCorreccionResultado(t("jtorres"), k1.id, { nota: "La apruebo yo.", revisoEvidencias: true });
    anotar(`A6 · jtorres aprueba su propia corrección → ${res(misma)}`);
    expect(misma).toMatchObject({ ok: false, error: "misma_persona" });
    const confirmo = await repo.aprobarCorreccionResultado(t("dcardenas"), k1.id, { nota: "Yo confirmé el original.", revisoEvidencias: true });
    anotar(`A6 · dcardenas (confirmó el resultado original) aprueba → ${res(confirmo)}`);
    expect(confirmo.ok).toBe(false);
    await foto("jtorres", `/sorteos?pestana=confirmados&id=${k1.id}`, "a6-3-correccion-pendiente-quien-pide-no-aprueba.png");
    const fiscal = await repo.aprobarCorreccionResultado(t("fiscal.01"), k1.id, { nota: "Intento.", revisoEvidencias: true });
    anotar(`A6 · fiscal.01 aprueba la corrección → ${res(fiscal)}`);
    expect(fiscal).toMatchObject({ ok: false, error: "solo_lectura" });
    const segunda = await repo.aprobarCorreccionResultado(t("vortiz"), k1.id, { nota: "Revisé la fe de erratas y el boletín corregido.", revisoEvidencias: true });
    anotar(`A6 · vortiz da la segunda aprobación de la corrección → ${res(segunda)}`);
    expect(segunda.ok).toBe(true);
    const despues = await repo.detalleSorteo(t("vortiz"), k1.id);
    anotar(`A6 · ${k1.id} después de corregir: premio ${despues?.resultado?.premio.numero} serie ${despues?.resultado?.premio.serie} · ganador ${despues?.ganador?.numero ?? "sin vender"} · capturas anteriores ${despues?.anteriores.length}`);
    await foto("vortiz", `/sorteos?pestana=confirmados&id=${k1.id}`, "a6-4-correccion-aprobada.png");
  });

  it("A12 · el fiscalizador entra sin acciones", async () => {
    await foto("fiscal.01", "/fiscalizacion/bitacora", "a12-fiscalizador-solo-lectura.png");
    const b = await repo.bitacoraTabla(t("fiscal.01"), { porPagina: 5 });
    anotar(`A12 · bitácora para fiscal.01: ${b.ok ? `${b.valor.filas.total} registros; el último «${b.valor.filas.elementos[0]?.accion}» de ${b.valor.filas.elementos[0]?.responsable}` : res(b)}`);
    expect(b.ok).toBe(true);
  });
});
