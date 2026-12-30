import { destinoDeNotificacion } from "@/navegacion/AvisosDelTelefono";

describe("Al tocar una notificación", () => {
  it("abre la pantalla de ese aviso", () => {
    expect(destinoDeNotificacion({ aviso: "1", enlace: { pantalla: "mi_rifa", ruta: "/rifas/RF-00142", datos: { rifa: "RF-00142" } } })).toBe("/rifa/RF-00142/panel");
  });
  it.each([[undefined], [null], [{}], [{ enlace: { ruta: "https://otro.sitio" } }], [{ enlace: { ruta: 3 } }]])("con algo que no se entiende (%j) abre la bandeja", (datos) => {
    expect(destinoDeNotificacion(datos)).toBe("/cuenta/avisos");
  });
});
