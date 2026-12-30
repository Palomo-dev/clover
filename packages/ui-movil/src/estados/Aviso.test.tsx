import { render, screen, within } from "@testing-library/react-native";
import { Text } from "react-native";
import { color, contraste, temas } from "@clover/tokens";
import { Aviso } from "./Aviso";
import { estilo } from "../utiles-prueba";

describe("Aviso", () => {
  it("alerta: role alert, con el texto en negro, nunca en rojo", async () => {
    await render(
      <Aviso tono="alerta" titulo="El premio vale menos del 40 %." testID="a">
        Sube el valor del premio.
      </Aviso>,
    );
    expect(screen.getByTestId("a").props.role).toBe("alert");
    expect(estilo(screen.getByText("El premio vale menos del 40 %.")).color).not.toBe(color.alertaTexto);
  });

  it("sin título ni texto, lo de adentro queda a la altura del ícono, sin un renglón vacío encima", async () => {
    await render(<Aviso testID="a" accion={<Text>Están apagadas</Text>} />);
    expect(within(screen.getByTestId("a")).getAllByText(/^.*$/)).toHaveLength(1);
  });

  it("éxito: role status", async () => {
    await render(
      <Aviso tono="exito" titulo="Pago aprobado." testID="a">
        Tu boleto ya está a tu nombre.
      </Aviso>,
    );
    expect(screen.getByTestId("a").props.role).toBe("status");
  });

  it("cada tono pone su fondo y el texto pasa AA encima", async () => {
    const casos = [
      { tono: "info", fondo: temas.claro.superficieElevada },
      { tono: "exito", fondo: color.energia },
      { tono: "alerta", fondo: color.alertaSuave },
      { tono: "tinta", fondo: color.estructura },
    ] as const;
    for (const { tono, fondo } of casos) {
      const { unmount } = await render(<Aviso tono={tono} titulo={tono} testID="a" />);
      expect(estilo(screen.getByTestId("a")).backgroundColor).toBe(fondo);
      expect(contraste(String(estilo(screen.getByText(tono)).color), fondo)).toBeGreaterThanOrEqual(4.5);
      await unmount();
    }
  });
});
