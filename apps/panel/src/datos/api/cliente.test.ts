import { describe, expect, it, vi } from "vitest";
import { ErrorApi, comoResultado, crearCliente, leerError, traducirCodigo } from "./cliente";

function respuesta(estado: number, cuerpo?: unknown): Response {
  return new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), {
    status: estado,
    headers: { "Content-Type": "application/json" },
  });
}

const errorApi = (codigo: string, mensaje: string, detalles = {}) => ({ error: { codigo, mensaje, detalles } });

describe("cliente · lectura de errores con el formato real del backend", () => {
  it("lee {error: {codigo, mensaje, detalles}} y deja el mensaje tal cual", () => {
    const e = leerError(403, errorApi("SEPARACION_DE_FUNCIONES", "No puedes capturar el resultado de esta rifa: aprobaste esta rifa.", { x: 1 }));
    expect(e).toBeInstanceOf(ErrorApi);
    expect(e.codigo).toBe("separacion_funciones");
    expect(e.codigoApi).toBe("SEPARACION_DE_FUNCIONES");
    expect(e.message).toBe("No puedes capturar el resultado de esta rifa: aprobaste esta rifa.");
    expect(e.detalles).toEqual({ x: 1 });
  });

  it.each([
    ["MOTIVO_OBLIGATORIO", 422, "motivo_requerido"],
    ["MOTIVO_REQUERIDO", 422, "motivo_requerido"],
    ["CASILLAS_SIN_MARCAR", 422, "motivo_requerido"],
    ["CODIGO_INCORRECTO", 400, "codigo_invalido"],
    ["CODIGO_VENCIDO", 400, "codigo_invalido"],
    ["DEMASIADOS_INTENTOS", 429, "cuenta_bloqueada"],
    ["NO_AUTENTICADO", 401, "sin_permiso"],
    ["SIN_PERMISO", 403, "sin_permiso"],
    ["RIFA_NO_ENCONTRADA", 404, "no_encontrado"],
    ["SORTEO_NO_ENCONTRADO", 404, "no_encontrado"],
    ["DATOS_INVALIDOS", 422, "dato_invalido"],
    ["RESULTADO_INVALIDO", 422, "dato_invalido"],
    ["TRANSICION_NO_PERMITIDA", 409, "estado_invalido"],
    ["REGLAS_NO_CUMPLIDAS", 409, "estado_invalido"],
    ["RESULTADOS_NO_COINCIDEN", 409, "estado_invalido"],
    ["OPERADOR_NO_DISPONIBLE", 503, "red"],
    ["UN_CODIGO_NUEVO", 409, "estado_invalido"],
    ["UN_CODIGO_NUEVO", 422, "dato_invalido"],
    ["", 500, "red"],
  ])("%s (%i) → %s", (codigo, estado, esperado) => {
    expect(traducirCodigo(codigo, estado)).toBe(esperado);
  });

  it("tolera un cuerpo vacío o que no es JSON", async () => {
    const cli = crearCliente({ base: "http://api.prueba", fetch: async () => new Response("<html>", { status: 502 }) });
    await expect(cli.pedir("GET", "/entorno")).rejects.toMatchObject({ codigo: "red", estado: 502 });
  });

  it("sin conexión devuelve «red»", async () => {
    const cli = crearCliente({
      base: "http://api.prueba",
      fetch: async () => {
        throw new TypeError("fetch failed");
      },
    });
    await expect(cli.pedir("GET", "/entorno")).rejects.toMatchObject({ codigo: "red", estado: 0 });
  });
});

describe("cliente · pedidos", () => {
  it("manda el token como Bearer, el cuerpo como JSON y la consulta sin vacíos", async () => {
    let visto: { url: string; init?: RequestInit } | undefined;
    const cli = crearCliente({
      base: "http://api.prueba/",
      fetch: async (url, init) => {
        visto = { url: String(url), init };
        return respuesta(200, { ok: 1 });
      },
    });
    const r = await cli.pedir<{ ok: number }>("POST", "/admin/rifas/RF-00170/decision", {
      token: "tk",
      cuerpo: { decision: "aprobar" },
      consulta: { pagina: 2, vacio: "", nada: undefined },
    });
    expect(r).toEqual({ ok: 1 });
    expect(visto?.url).toBe("http://api.prueba/admin/rifas/RF-00170/decision?pagina=2");
    const h = visto?.init?.headers as Record<string, string>;
    expect(h.Authorization).toBe("Bearer tk");
    expect(h["Content-Type"]).toBe("application/json");
    expect(visto?.init?.body).toBe(JSON.stringify({ decision: "aprobar" }));
  });

  it("bajar conserva los bytes y toma nombre, huella, filas y exportación de las cabeceras", async () => {
    // Todos los valores de byte: leídos como texto, los mayores de 127 se dañan.
    const original = new Uint8Array([...new TextEncoder().encode("%PDF-1.7\n"), ...Array.from({ length: 256 }, (_, i) => i)]);
    const cli = crearCliente({
      base: "http://api.prueba",
      fetch: async () => new Response(original, {
        headers: {
          "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="clover-ficha-rf-00142.pdf"`,
          "X-Huella": "f".repeat(64), "X-Filas": "12", "X-Exportacion": "EX-00007",
        },
      }),
    });
    const a = await cli.bajar("GET", "/x");
    expect(a.bytes).toEqual(original);
    expect(a).toMatchObject({ tipo: "application/pdf", nombre: "clover-ficha-rf-00142.pdf", huella: "f".repeat(64), filas: 12, exportacion: "EX-00007" });
  });

  it("bajar lee el error de la API aunque pida un archivo", async () => {
    const mensaje = "Son 3.120 registros y en PDF caben 2.000. Expórtalo en Excel o acota las fechas.";
    const cli = crearCliente({ base: "http://api.prueba", fetch: async () => respuesta(422, errorApi("PDF_MUY_LARGO", mensaje)) });
    await expect(cli.bajar("POST", "/x")).rejects.toMatchObject({ estado: 422, message: mensaje });
  });

  it("204 sin cuerpo no falla", async () => {
    const cli = crearCliente({ base: "http://api.prueba", fetch: async () => new Response(null, { status: 204 }) });
    await expect(cli.pedir("DELETE", "/acceso/sesiones/actual", { token: "tk" })).resolves.toBeUndefined();
  });

  it("comoResultado envuelve el error de la API en un Resultado con su mensaje", async () => {
    const cli = crearCliente({
      base: "http://api.prueba",
      fetch: async () => respuesta(409, errorApi("TRANSICION_NO_PERMITIDA", "No se puede pasar la rifa de «en_venta» a «aprobada».")),
    });
    const r = await comoResultado("Listo.", () => cli.pedir("POST", "/admin/rifas/RF-1/decision"));
    expect(r).toEqual({ ok: false, error: "estado_invalido", mensaje: "No se puede pasar la rifa de «en_venta» a «aprobada»." });
  });
});

describe("procedencia", () => {
  it("manda la dirección de la persona, no la del servidor del panel", async () => {
    vi.doMock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.9, 10.20.0.4" }) }));
    let visto: Record<string, string> = {};
    const cli = crearCliente({
      base: "http://api.test",
      fetch: async (_u, init) => {
        visto = init?.headers as Record<string, string>;
        return new Response("{}", { status: 200 });
      },
    });
    await cli.pedir("GET", "/salud");
    expect(visto["X-Forwarded-For"]).toBe("203.0.113.9, 10.20.0.4");
    vi.doUnmock("next/headers");
  });
});
