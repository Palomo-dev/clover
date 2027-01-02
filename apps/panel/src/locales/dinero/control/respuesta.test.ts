import { describe, expect, it } from "vitest";
import { pasarVideo, pedazoPedido, respuestaArchivo } from "./respuesta";

describe("video por pedazos", () => {
  it("le pide al servidor solo el pedazo que quiere el navegador", () => {
    expect(pedazoPedido(new Headers({ range: "bytes=2-4", "if-range": '"a"', cookie: "secreta" }))).toEqual({ range: "bytes=2-4", "if-range": '"a"' });
    expect(pedazoPedido(new Headers())).toEqual({});
  });

  it("lo pasa mientras llega, con sus cabeceras y sin las demás", async () => {
    let leidos = 0;
    const cuerpo = new ReadableStream({
      pull(c) {
        leidos += 1;
        c.enqueue(new Uint8Array([leidos]));
      },
    });
    const cabeceras = { "content-type": "video/mp4", "content-range": "bytes 2-4/10", "accept-ranges": "bytes", "set-cookie": "x=1" };
    const r = pasarVideo(new Response(cuerpo, { status: 206, headers: cabeceras }));
    expect([r.status, r.headers.get("content-range"), r.headers.get("accept-ranges"), r.headers.get("set-cookie")]).toEqual([206, "bytes 2-4/10", "bytes", null]);
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    const lector = r.body!.getReader();
    await lector.read();
    expect(leidos).toBeLessThan(5); // no lo juntó todo antes de responder
    await lector.cancel();
  });

  it("un enlace firmado se lo deja al navegador; lo que no es video no se abre", async () => {
    const r = pasarVideo(new Response(null, { status: 307, headers: { location: "https://balde.test/v?firma" } }));
    expect([r.status, r.headers.get("location")]).toEqual([307, "https://balde.test/v?firma"]);
    expect(pasarVideo(new Response("x", { headers: { "content-type": "application/pdf" } })).status).toBe(400);
    expect(pasarVideo(new Response(null, { status: 416, headers: { "content-range": "bytes */10" } })).status).toBe(416);
  });
});

const archivo = (tipoContenido: string) => ({ nombre: "declaración firmada.pdf", tipoContenido, contenido: new Uint8Array([1]) });
const modo = (tipo: string, mostrar?: boolean) => respuestaArchivo(archivo(tipo), mostrar).headers.get("content-disposition")?.split(";")[0];

describe("respuesta con un archivo", () => {
  it("una descarga se baja; «Ver» la muestra en la pestaña", () => {
    expect(modo("application/pdf")).toBe("attachment");
    expect(modo("application/pdf", true)).toBe("inline");
    expect(modo("image/jpeg", true)).toBe("inline");
  });

  it("lo que puede traer código nunca se muestra, aunque lo pidan", () => {
    for (const tipo of ["text/html; charset=utf-8", "image/svg+xml", "application/octet-stream"]) expect(modo(tipo, true)).toBe("attachment");
  });

  it("el navegador no adivina el tipo", () => {
    expect(respuestaArchivo(archivo("image/png"), true).headers.get("x-content-type-options")).toBe("nosniff");
  });
});
