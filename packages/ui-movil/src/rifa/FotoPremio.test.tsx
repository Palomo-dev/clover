import { fireEvent, render, screen } from "@testing-library/react-native";
import { PixelRatio } from "react-native";
import { color } from "@clover/tokens";
import { iconos } from "@clover/tokens/iconos";
import { FotoPremio } from "./FotoPremio";
import { estilo } from "../utiles-prueba";

type Nodo = { props: Record<string, unknown>; type: unknown };
const buscar = (raiz: unknown, f: (n: Nodo) => boolean): Nodo[] => (raiz as { queryAll: (g: (n: Nodo) => boolean) => Nodo[] }).queryAll(f);
/** Primer trazo de un ícono, para saber cuál se pintó. */
const trazoDe = (nombre: keyof typeof iconos): unknown => JSON.stringify(iconos[nombre].nodos).match(/"d":"([^"]+)"/)?.[1];

describe("FotoPremio", () => {
  it("respeta la proporción y es decorativa sin etiqueta", async () => {
    await render(<FotoPremio proporcion="4:3" testID="f" />);
    const f = screen.getByTestId("f");
    expect(estilo(f).aspectRatio).toBeCloseTo(4 / 3);
    expect(f.props.accessible).toBe(false);
  });

  it("con alt es una imagen accesible; la etiqueta es la nota visible", async () => {
    await render(<FotoPremio alt="Moto Yamaha MT-03" etiqueta="FOTO DEL PREMIO" />);
    expect(screen.getByRole("image", { name: "Moto Yamaha MT-03" })).toBeTruthy();
    expect(screen.getByText("FOTO DEL PREMIO")).toBeTruthy();
  });

  it("sin foto: bloque Menta con el ícono de la categoría, nunca el regalo", async () => {
    await render(<FotoPremio categoria="celular" testID="f" />);
    const f = screen.getByTestId("f");
    expect(estilo(f).backgroundColor).toBe(color.energia);
    const trazos = buscar(f, (n) => typeof n.props.d === "string").map((n) => n.props.d);
    expect(trazos).toContain(trazoDe("celular"));
    expect(trazos).not.toContain(trazoDe("premio"));
  });

  it("si la foto no carga, vuelve el dibujo de la categoría y no queda un cuadro gris", async () => {
    await render(<FotoPremio imagen="https://ejemplo.test/moto.jpg" alt="Moto" etiqueta="Foto del premio pendiente" testID="f" />);
    const foto = () => screen.root!.queryAll((n) => n.type === "Image")[0];
    await fireEvent(foto()!, "error");
    expect(foto()).toBeUndefined();
    expect(screen.getByText("Foto del premio pendiente")).toBeTruthy();
  });

  it("con imagen la muestra y no pinta el marcador", async () => {
    await render(<FotoPremio imagen="https://ejemplo.test/moto.jpg" alt="Moto" etiqueta="Foto del premio pendiente" testID="f" />);
    const f = screen.getByTestId("f");
    expect(buscar(f, (n) => JSON.stringify(n.props.source ?? "").includes("moto.jpg")).length).toBeGreaterThan(0);
    expect(screen.queryByText("Foto del premio pendiente")).toBeNull();
    expect(buscar(f, (n) => typeof n.props.d === "string")).toHaveLength(0);
  });

  it("una miniatura no baja la foto grande: se mide y pide el ancho que ocupa", async () => {
    const foto = "https://api.test/rifas/RF-1/portada";
    await render(<FotoPremio imagen={foto} alt="Moto" testID="f" />);
    const f = screen.getByTestId("f");
    const fuentes = () => buscar(f, (n) => JSON.stringify(n.props.source ?? "").includes("portada")).map((n) => (n.props.source as { uri: string }).uri);
    expect(fuentes()).toHaveLength(0);
    const medir = async (width: number) => fireEvent(buscar(f, (n) => typeof n.props.onLayout === "function")[0] as never, "layout", { nativeEvent: { layout: { width, height: width } } });
    await medir(320 / PixelRatio.get());
    expect(fuentes()).toContain(`${foto}?ancho=320`);
    await medir(700 / PixelRatio.get());
    expect(fuentes()).toContain(`${foto}?ancho=800`);
  });
});
