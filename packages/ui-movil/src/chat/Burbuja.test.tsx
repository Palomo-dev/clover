import { render, screen } from "@testing-library/react-native";
import { color } from "@clover/tokens";
import { Burbuja } from "./Burbuja";
import { DatoOculto } from "./DatoOculto";
import { esMono, estilo } from "../utiles-prueba";

describe("Burbuja", () => {
  it("propia: Trébol con texto negro y la esquina de abajo a la derecha recta", async () => {
    await render(
      <Burbuja tipo="propia" hora="10:41" testID="b">
        Hola
      </Burbuja>,
    );
    const s = estilo(screen.getByTestId("b"));
    expect(s.backgroundColor).toBe(color.protagonista);
    expect(estilo(screen.getByText("Hola")).color).toBe(color.sobreProtagonista);
    expect(s.borderBottomRightRadius).toBe(0);
    expect(esMono(screen.getByText("10:41"))).toBe(true);
  });

  it("el asistente se identifica como IA", async () => {
    await render(<Burbuja tipo="asistente">Te quedan 360 boletos.</Burbuja>);
    expect(screen.getByText("Asistente de Clover")).toBeTruthy();
    expect(screen.getByLabelText("Inteligencia artificial")).toBeTruthy();
  });

  it("ajena: blanca, con la esquina de abajo a la izquierda recta", async () => {
    await render(
      <Burbuja tipo="ajena" testID="b">
        Hola
      </Burbuja>,
    );
    expect(estilo(screen.getByTestId("b"))).toMatchObject({ backgroundColor: color.lienzo, borderBottomLeftRadius: 0 });
  });

  it("automática: rótulo y fondo Menta, sin borde", async () => {
    await render(
      <Burbuja tipo="automatica" testID="b">
        Te respondemos en la mañana.
      </Burbuja>,
    );
    expect(screen.getByText("Respuesta automática")).toBeTruthy();
    expect(estilo(screen.getByTestId("b")).backgroundColor).toBe(color.energia);
    expect(estilo(screen.getByTestId("b")).borderStyle).toBeUndefined();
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
