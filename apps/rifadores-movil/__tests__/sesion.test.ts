import { SESION_REEMPLAZADA, crearRepositorioApi } from "@clover/datos-rifadores";
import { alReemplazarSesion, avisarSesionReemplazada } from "@/datos/sesion";

describe("sesión única (Coljuegos A-06)", () => {
  it("reparte el aviso a quien esté suscrito y deja de avisar al quitarse", () => {
    const avisos: string[] = [];
    const quitar = alReemplazarSesion((m) => avisos.push(m));
    avisarSesionReemplazada("Abriste Clover en otro dispositivo.");
    quitar();
    avisarSesionReemplazada("otra vez");
    expect(avisos).toEqual(["Abriste Clover en otro dispositivo."]);
  });

  it("con el repositorio de API, un 401 SESION_REEMPLAZADA llega al aviso de la app", async () => {
    const falsa = (async (entrada: string | URL | Request) => {
      const url = new URL(String(entrada));
      if (url.pathname === "/entorno") return Response.json({ es_ensayo: true, hora_servidor: "2026-12-01T10:00:00-05:00" });
      return Response.json({ error: { codigo: SESION_REEMPLAZADA, mensaje: "Abriste Clover en otro dispositivo." } }, { status: 401 });
    }) as typeof fetch;
    let token: string | null = "viejo";
    const avisos: string[] = [];
    const quitar = alReemplazarSesion((m) => avisos.push(m));
    const repo = crearRepositorioApi({
      url: "http://api",
      fetch: falsa,
      token: () => token,
      guardarToken: (t) => (token = t),
      alSesionReemplazada: avisarSesionReemplazada,
    });
    await expect(repo.obtenerInicio()).rejects.toMatchObject({ codigoApi: SESION_REEMPLAZADA });
    expect(token).toBeNull();
    expect(avisos).toHaveLength(1);
    quitar();
  });
});
