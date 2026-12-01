import { render, screen } from "@testing-library/react-native";
import { temas } from "@clover/tokens";
import { Burbuja } from "./Burbuja";
import { DatoOculto } from "./DatoOculto";
import { esMono, estilo } from "../utiles-prueba";

describe("Burbuja", () => {
  it("propia: negra con la esquina superior derecha recta; hora en mono", async () => {
    await render(
      <Burbuja tipo="propia" hora="10:41" testID="b">
        Hola
      </Burbuja>,
    );
    const s = estilo(screen.getByTestId("b"));
    expect(s.backgroundColor).toBe(temas.claro.accion);
    expect(s.borderTopRightRadius).toBe(0);
    expect(esMono(screen.getByText("10:41"))).toBe(true);
  });

  it("el asistente se identifica como IA", async () => {
    await render(<Burbuja tipo="asistente">Te quedan 360 boletos.</Burbuja>);
    expect(screen.getByText("Asistente de Clover")).toBeTruthy();
    expect(screen.getByLabelText("Inteligencia artificial")).toBeTruthy();
  });

  it("la automática se marca y el dato oculto va en línea", async () => {
    await render(
      <Burbuja tipo="ajena">
        Escríbeme al <DatoOculto>número oculto</DatoOculto>
      </Burbuja>,
    );
    expect(screen.getByLabelText("número oculto, bloqueado por seguridad")).toBeTruthy();
  });
});
