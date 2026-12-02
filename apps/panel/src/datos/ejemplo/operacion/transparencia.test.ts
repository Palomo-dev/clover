/**
 * TA1 · Sorteo con número aleatorio y TA2 · Transmisión: doble control, firma del acta,
 * ningún camino para pedir un número, falla sin respuesta y separación de funciones.
 */
import { describe, expect, it } from "vitest";
import { crearRepositorioEjemplo } from "../index";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO } from "../equipo";
import type { ClavePersona } from "../../tipos/comun";
import { ALEATORIOS_SEMILLA, ganadorDelNumero } from "./aleatorio";

type Repo = ReturnType<typeof crearRepositorioEjemplo>;

async function entrar(repo: Repo, clave: ClavePersona): Promise<string> {
  const paso1 = await repo.ingresar(clave, CONTRASENA_ENSAYO);
  if (!paso1.ok) throw new Error(paso1.mensaje);
  const paso2 = await repo.verificarCodigo(paso1.valor.intento, CODIGO_ENSAYO);
  if (!paso2.ok) throw new Error(paso2.mensaje);
  return paso2.valor.token;
}

async function preparar() {
  const repo = crearRepositorioEjemplo("ensayo");
  return {
    repo,
    andrea: await entrar(repo, "agomez"),
    valentina: await entrar(repo, "vortiz"),
    julian: await entrar(repo, "jtorres"),
    daniel: await entrar(repo, "dcardenas"),
    fiscal: await entrar(repo, "fiscal.01"),
  };
}

const motivo = (codigo: string, detalle = "Sin respuesta en 10 min; red congestionada según el proveedor.") => ({ codigo, detalle });

describe("TA1 · momentos del diseño a las 10:42", () => {
  it("cada rifa está en su momento y el ganador son las últimas cifras según el tamaño", async () => {
    const { repo, andrea } = await preparar();
    const filas = await repo.sorteosAleatorios(andrea);
    expect(Object.fromEntries(filas.map((f) => [f.id, f.momento]))).toEqual({
      "RF-00231": "armado_1", "RF-00232": "resultado", "RF-00233": "esperando", "RF-00234": "falla",
    });
    const d = await repo.detalleSorteoAleatorio(andrea, "RF-00232");
    expect(d?.cifras).toBe(5);
    expect(d?.ganador).toMatchObject({ numero: "31508", vendido: true, comprador: "Ana P." });
    expect(d?.respuesta?.pruebaVerificada).toBe(true);
    expect(d?.publicaciones.map((p) => p.donde)).toContain("Aviso a la autoridad");
    expect(ganadorDelNumero("98765432101234", 100)).toBe("34");
    expect(ganadorDelNumero("98765432101234", 1_000)).toBe("234");
    expect(ganadorDelNumero("98765432101234", 100_000)).toBe("01234");
  });

  it("la rifa de lotería no se conduce como sorteo aleatorio", async () => {
    const { repo, andrea } = await preparar();
    expect(await repo.detalleSorteoAleatorio(andrea, "RF-00139")).toBeNull();
  });
});

describe("TA1 · doble control al armar", () => {
  it("la persona 2 es otra; quien armó espera y quien aprobó la rifa no arma", async () => {
    const { repo, andrea, valentina, daniel } = await preparar();
    const vista = await repo.detalleSorteoAleatorio(andrea, "RF-00231");
    expect(vista?.acciones.find((a) => a.accion === "aprobar_armado")?.bloqueo?.razon).toBe("misma_persona");
    expect(await repo.aprobarArmado(andrea, "RF-00231")).toMatchObject({ ok: false, error: "misma_persona" });
    expect(await repo.aprobarArmado(daniel, "RF-00231")).toMatchObject({ ok: false, error: "separacion_funciones" });
    const r = await repo.aprobarArmado(valentina, "RF-00231");
    expect(r).toMatchObject({ ok: true, mensaje: "Sorteo armado. A las 20:00:00 el sistema envía la solicitud. Queda en la bitácora." });
    const d = await repo.detalleSorteoAleatorio(valentina, "RF-00231");
    expect(d?.momento).toBe("armado");
    expect(d?.historial.map((h) => h.accion)).toContain("Aprobó el armado (persona 2)");
    expect(d?.solicitud).toBeUndefined(); // la solicitud sale sola a la hora, no antes
  });

  it("armar desde cero: quien aprobó la rifa no puede; otra persona sí", async () => {
    const s = ALEATORIOS_SEMILLA.find((x) => x.id === "RF-00231");
    if (!s) throw new Error("falta la RF-00231");
    const armo = s.armo;
    delete s.armo;
    try {
      const { repo, daniel, julian } = await preparar();
      expect((await repo.detalleSorteoAleatorio(daniel, "RF-00231"))?.acciones.find((a) => a.accion === "armar")?.bloqueo?.razon).toBe("aprobo_la_rifa");
      expect(await repo.armarSorteo(daniel, "RF-00231")).toMatchObject({ ok: false, error: "separacion_funciones" });
      expect(await repo.armarSorteo(julian, "RF-00231")).toMatchObject({ ok: true });
      expect((await repo.detalleSorteoAleatorio(julian, "RF-00231"))?.momento).toBe("armado_1");
    } finally {
      if (armo) s.armo = armo;
    }
  });

  it("detener pide dos personas y motivo", async () => {
    const { repo, andrea, valentina } = await preparar();
    expect(await repo.detenerSorteo(andrea, "RF-00231", { codigo: "", detalle: "" })).toMatchObject({ ok: false, error: "motivo_requerido" });
    expect(await repo.detenerSorteo(andrea, "RF-00231", motivo("orden_autoridad", "Coljuegos pidió detenerlo por una queja."))).toMatchObject({ ok: true });
    expect(await repo.detenerSorteo(andrea, "RF-00231", motivo("orden_autoridad"))).toMatchObject({ ok: false, error: "misma_persona" });
    expect(await repo.detenerSorteo(valentina, "RF-00231", motivo("orden_autoridad"))).toMatchObject({ ok: true });
    expect((await repo.detalleSorteoAleatorio(andrea, "RF-00231"))?.momento).toBe("detenido");
  });
});

describe("TA1 · firma del acta", () => {
  it("dos firmas distintas, con la casilla; quien aprobó la rifa no firma", async () => {
    const { repo, andrea, valentina, daniel } = await preparar();
    expect(await repo.firmarActa(andrea, "RF-00232", { vioElSorteo: true })).toMatchObject({ ok: false, error: "misma_persona" });
    expect(await repo.firmarActa(daniel, "RF-00232", { vioElSorteo: true })).toMatchObject({ ok: false, error: "separacion_funciones" });
    expect(await repo.firmarActa(valentina, "RF-00232", { vioElSorteo: false })).toMatchObject({ ok: false, error: "motivo_requerido" });
    expect(await repo.firmarActa(valentina, "RF-00232", { vioElSorteo: true })).toMatchObject({ ok: true, mensaje: "Acta firmada por las dos personas. Queda en la bitácora." });
    const d = await repo.detalleSorteoAleatorio(valentina, "RF-00232");
    expect(d?.acta.firmas.map((f) => f.quien)).toEqual(["agomez", "vortiz"]);
    expect(d?.acciones.find((a) => a.accion === "firmar_acta")).toBeUndefined();
  });
});

describe("TA1 · nadie pide, repite ni elige el número", () => {
  it("el repositorio no tiene ningún método ni acción para pedir un número", async () => {
    const { repo, andrea } = await preparar();
    const metodos = Object.keys(repo).filter((k) => /numero|azar|solicit/i.test(k) && /pedir|repetir|elegir|generar|solicitar|reenviar|nuevo/i.test(k));
    expect(metodos).toEqual([]);
    const acciones = new Set<string>();
    for (const f of await repo.sorteosAleatorios(andrea)) {
      for (const a of (await repo.detalleSorteoAleatorio(andrea, f.id))?.acciones ?? []) acciones.add(a.accion);
    }
    for (const a of acciones) expect(a).not.toMatch(/numero|solicitud|reenviar|repetir|elegir/);
  });

  it("reenviar la solicitud es pregunta abierta: el servidor lo rechaza", async () => {
    const { repo, andrea } = await preparar();
    const r = await repo.proponerFalla(andrea, "RF-00234", "reenviar" as never, motivo("sin_respuesta_red"));
    expect(r).toMatchObject({ ok: false, error: "dato_invalido" });
  });

  it("la transmisión no deja escribir números en pantalla", async () => {
    const { repo, julian } = await preparar();
    expect(await repo.mostrarAvisoEnPantalla(julian, "RF-00233", "El número ganador es 31508")).toMatchObject({ ok: false, error: "dato_invalido" });
  });
});

describe("TA1 · falla sin respuesta", () => {
  it("a los 10 minutos sin respuesta se abre la falla con lo que ya pasó solo", async () => {
    const { repo, andrea, julian } = await preparar();
    const d = await repo.detalleSorteoAleatorio(andrea, "RF-00234");
    expect(d?.momento).toBe("falla");
    expect(d?.falla?.yaPaso.map((y) => y.que)).toEqual([
      "Aviso a la autoridad por correo (§2, p. 22)", "Aviso en la página pública y en la app", "Registro en la bitácora", "Estado de la red · servicio de azar",
    ]);
    // La RF-00233 espera desde las 10:41; el reloj de ejemplo avanza un minuto por acción.
    expect((await repo.detalleSorteoAleatorio(andrea, "RF-00233"))?.momento).toBe("esperando");
    for (let i = 0; i < 10; i++) await repo.mostrarAvisoEnPantalla(julian, "RF-00233", "Estamos esperando el número del servicio de azar");
    expect((await repo.detalleSorteoAleatorio(andrea, "RF-00233"))?.momento).toBe("falla");
  });

  it("seguir esperando o suspender va con motivo y dos firmas", async () => {
    const { repo, andrea, valentina } = await preparar();
    expect(await repo.proponerFalla(andrea, "RF-00234", "seguir_esperando", { codigo: "", detalle: "" })).toMatchObject({ ok: false, error: "motivo_requerido" });
    expect(await repo.proponerFalla(andrea, "RF-00234", "suspender_reprogramar", motivo("sin_respuesta_red"))).toMatchObject({ ok: true });
    expect(await repo.aprobarFalla(andrea, "RF-00234")).toMatchObject({ ok: false, error: "misma_persona" });
    expect(await repo.aprobarFalla(valentina, "RF-00234")).toMatchObject({ ok: true, mensaje: "Sorteo suspendido. Se pide la reprogramación a la autoridad. Queda en la bitácora." });
    expect((await repo.detalleSorteoAleatorio(andrea, "RF-00234"))?.momento).toBe("suspendido");
  });
});

describe("TA2 · transmisión", () => {
  it("en vivo, alterna y prueba; operar pide transmision.operar", async () => {
    const { repo, julian, valentina, fiscal } = await preparar();
    expect((await repo.transmision(julian, "RF-00233"))?.momento).toBe("en_vivo");
    const alterna = await repo.transmision(julian, "RF-00232");
    expect(alterna?.momento).toBe("alterna");
    expect(alterna?.monitor.numero).toBe("31508");
    expect(alterna?.senales.map((s) => s.estado)).toEqual(["caida", "al_aire"]);
    expect((await repo.transmision(julian, "RF-00231"))?.momento).toBe("prueba");
    expect(await repo.pasarSenalAlterna(valentina, "RF-00233")).toMatchObject({ ok: false, error: "sin_permiso" });
    expect(await repo.transmision(fiscal, "RF-00233")).toBeNull();
    const r = await repo.pasarSenalAlterna(julian, "RF-00233");
    expect(r).toMatchObject({ ok: true });
    expect((await repo.transmision(julian, "RF-00233"))?.momento).toBe("alterna");
  });

  it("guarda la prueba del canal alterno con lo que quedó pendiente", async () => {
    const { repo, julian } = await preparar();
    const r = await repo.guardarPruebaTransmision(julian, "RF-00231", { ok: ["imagen", "sincronia", "fibra", "alterna", "redes"], notas: "Todo en orden salvo el gráfico; repetir a las 16:00" });
    expect(r).toMatchObject({ ok: true, mensaje: "Prueba guardada con 1 punto pendiente. Queda en la bitácora." });
    const t = await repo.transmision(julian, "RF-00231");
    expect(t?.prueba?.guardada?.quien).toBe("jtorres");
    expect(t?.acciones.find((a) => a.accion === "guardar_prueba")).toBeUndefined();
  });
});
