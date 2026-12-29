import { render, screen } from "@testing-library/react-native";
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

  it("con imagen la muestra y no pinta el marcador", async () => {
    await render(<FotoPremio imagen="https://ejemplo.test/moto.jpg" alt="Moto" etiqueta="Foto del premio pendiente" testID="f" />);
    const f = screen.getByTestId("f");
    expect(buscar(f, (n) => JSON.stringify(n.props.source ?? "").includes("moto.jpg")).length).toBeGreaterThan(0);
    expect(screen.queryByText("Foto del premio pendiente")).toBeNull();
    expect(buscar(f, (n) => typeof n.props.d === "string")).toHaveLength(0);
  });
});
