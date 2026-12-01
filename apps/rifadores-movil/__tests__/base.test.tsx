import { render, screen } from "@testing-library/react-native";
import { crearRepositorioEjemplo } from "@clover/datos-rifadores";
import { ChipOrigen, Etiqueta, Resumen } from "@/locales";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);

describe("base de la app", () => {
  it("marca cada porcentaje como regla legal o supuesto", async () => {
    const reglas = await crearRepositorioEjemplo().obtenerReglas();
    await render(
      <>
        <ChipOrigen origen={reglas.porcentajes.derechos.origen} />
        <ChipOrigen origen={reglas.porcentajes.comision.origen} />
      </>,
    );
    expect(screen.getByLabelText("Regla legal")).toBeTruthy();
    expect(screen.getByLabelText("Supuesto")).toBeTruthy();
  });

  it("muestra estados con palabra, no solo color", async () => {
    await render(<Etiqueta texto="Autorizada" tipo="exito" />);
    expect(screen.getByText("Autorizada")).toBeTruthy();
  });

  it("desglosa cifras con su total", async () => {
    await render(<Resumen filas={[{ concepto: "Derechos", valor: "$ 11.200.000" }]} total={{ concepto: "Pagas por adelantado", valor: "$ 18.240.000" }} />);
    expect(screen.getByLabelText("Pagas por adelantado: $ 18.240.000")).toBeTruthy();
  });
});
