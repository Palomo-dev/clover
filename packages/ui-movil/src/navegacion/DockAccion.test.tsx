import { Dimensions, Text } from "react-native";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { color, medida, radio } from "@clover/tokens";
import { Boton } from "../base/Boton";
import { LineaResponsable } from "../estados/LineaResponsable";
import { DockAccion } from "./DockAccion";
import { estilo } from "../utiles-prueba";

const boton = (
  <Boton variante="compra" grande bloque dato="$ 160.000">
    Reservar
  </Boton>
);

/** El simulacro de React Native arranca con la letra al 200 %: cada prueba fija la suya. */
const conLetra = (fontScale: number) => {
  const ventana = { width: 390, height: 844, scale: 3, fontScale };
  Dimensions.set({ window: ventana, screen: ventana });
};
beforeEach(() => conLetra(1));

describe("DockAccion", () => {
  it("lleva el botón con el precio dentro y la nota", async () => {
    await render(<DockAccion nota="Elegiste 2 números">{boton}</DockAccion>);
    expect(within(screen.getByRole("button")).getByText("$ 160.000")).toBeTruthy();
    expect(screen.getByText("Elegiste 2 números")).toBeTruthy();
  });

  it("las fichas son negras y se quitan con un botón de 48 que dice cuál quita", async () => {
    const alQuitar = jest.fn();
    await render(
      <DockAccion
        fichas={[
          { clave: "a", texto: "0003" },
          { clave: "b", texto: "0427", etiqueta: "Soltar el 0427" },
        ]}
        alQuitarFicha={alQuitar}
      >
        {boton}
      </DockAccion>,
    );
    expect(estilo(screen.getByText("0003")).color).toBe(color.sobreEstructura);
    const quitar = screen.getByRole("button", { name: "Quitar el 0003" });
    expect(estilo(quitar)).toMatchObject({ width: medida.areaTactil, height: medida.areaTactil });
    await fireEvent.press(quitar);
    expect(alQuitar).toHaveBeenCalledWith("a");
    expect(screen.getByRole("button", { name: "Soltar el 0427" })).toBeTruthy();
  });

  it("sin `alQuitarFicha` las fichas se leen pero no se quitan", async () => {
    await render(<DockAccion fichas={[{ clave: "a", texto: "0003" }]}>{boton}</DockAccion>);
    expect(screen.getByText("0003")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Quitar el 0003" })).toBeNull();
  });

  it("lo legal queda fuera del vidrio, sobre fondo sólido", async () => {
    await render(
      <DockAccion testID="d" legal={<LineaResponsable testID="legal" />}>
        {boton}
      </DockAccion>,
    );
    const [marco, legal] = screen.getByTestId("d").children;
    const vidrio = typeof marco === "string" ? undefined : marco?.children[0];
    if (!vidrio || typeof vidrio === "string" || !legal || typeof legal === "string") throw new Error("faltan partes del dock");
    expect(estilo(vidrio).borderRadius).toBe(radio.bloque);
    expect(within(vidrio).queryByTestId("legal")).toBeNull();
    expect(within(legal).getByTestId("legal")).toBeTruthy();
    expect(estilo(legal).backgroundColor).toBe(color.lienzo);
  });

  it("`fijo` lo pega abajo y respeta el margen seguro", async () => {
    await render(
      <DockAccion fijo margenInferior={34} testID="d">
        <Text>Acción</Text>
      </DockAccion>,
    );
    expect(estilo(screen.getByTestId("d"))).toMatchObject({ position: "absolute", bottom: 0 });
    const [marco] = screen.getByTestId("d").children;
    const vidrio = typeof marco === "string" ? undefined : marco?.children[0];
    if (!vidrio || typeof vidrio === "string") throw new Error("falta el vidrio del dock");
    // Va de lado a lado: el margen seguro queda dentro del vidrio.
    expect(estilo(vidrio).paddingBottom).toBe(14 + 34);
  });

  it("junto a las fichas la nota mide 108; con la letra grande baja a su línea", async () => {
    const dock = (
      <DockAccion nota="Guardamos tus números 10 minutos" fichas={[{ clave: "a", texto: "0003" }]}>
        {boton}
      </DockAccion>
    );
    const { unmount } = await render(dock);
    expect(estilo(screen.getByText(/^Guardamos/)).width).toBe(108);
    await unmount();
    conLetra(2);
    await render(dock);
    expect(estilo(screen.getByText(/^Guardamos/)).width).toBeUndefined();
  });

  it("dos botones crecen según su texto, no a partes iguales", async () => {
    await render(
      <DockAccion>
        <>
          <Boton variante="secundario">Ver números</Boton>
          {boton}
        </>
      </DockAccion>,
    );
    const botones = screen.getAllByRole("button");
    expect(botones).toHaveLength(2);
    for (const b of botones) expect(estilo(b)).toMatchObject({ flexGrow: 1, flexShrink: 1, flexBasis: "auto" });
  });
});
