import { describe, expect, it } from "vitest";
import { respuestaPorPartes } from "./respuesta";

const video = { tipoContenido: "video/mp4", contenido: new TextEncoder().encode("0123456789") } as unknown as Parameters<typeof respuestaPorPartes>[1];
const pedir = async (rango: string | null) => {
  const r = respuestaPorPartes(rango, video);
  return [r.status, r.headers.get("content-range"), await r.text()];
};

describe("video por partes", () => {
  it("entero, un pedazo, el final y un rango que no existe", async () => {
    expect(await pedir(null)).toEqual([200, null, "0123456789"]);
    expect(await pedir("bytes=2-4")).toEqual([206, "bytes 2-4/10", "234"]);
    expect(await pedir("bytes=-3")).toEqual([206, "bytes 7-9/10", "789"]);
    expect(await pedir("bytes=20-")).toEqual([416, "bytes */10", ""]);
  });
});
