/** Tocar una notificación lleva a lo mismo que el aviso de la bandeja. */
import { destinoDeNotificacion } from "@/permisos/notificaciones";

jest.mock("expo-router", () => (jest.requireActual("./simulado") as { fabrica: () => unknown }).fabrica());

it.each([
  [{ pantalla: "regalo", ruta: "/perfil/regalos/RG-1", datos: { id: "RG-1" } }, "/regalos/RG-1"],
  [{ pantalla: "regalo_datos", ruta: "/perfil/regalos/RG-1/datos", datos: { id: "RG-1" } }, "/regalos/RG-1/datos"],
])("abre %j", (enlace, ruta) => {
  expect(destinoDeNotificacion({ aviso: "a1", app: "compradores", enlace })).toEqual({ ruta, aviso: "a1" });
});

it.each([[undefined], ["texto"], [{ aviso: 3 }], [{ enlace: { ruta: "//otro.sitio/x" } }], [{ enlace: { ruta: "https://otro.sitio" } }]])("si no se entiende (%j), abre la bandeja", (datos) => {
  expect(destinoDeNotificacion(datos)).toEqual({ ruta: "/avisos" });
});
