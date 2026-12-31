import { render, screen } from "@testing-library/react-native";
import { Boleto } from "@clover/ui-movil";
import { LineaResponsable, Pantalla, Texto } from "@/locales";
import { ProveedorDePrueba } from "./utilidades";

jest.mock("expo-router", () => ({ useSegments: () => [] }));

describe("base de la app", () => {
  it("muestra la línea de juego responsable, sin franja de ensayo", async () => {
    await render(
      <ProveedorDePrueba>
        <Pantalla>
          <Texto nivel="h1">Hola</Texto>
          <LineaResponsable />
        </Pantalla>
      </ProveedorDePrueba>,
    );
    expect(screen.queryByText(/ninguna compra es real/i)).toBeNull();
    expect(screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones")).toBeTruthy();
  });

  it("el boleto muestra el número con todas sus cifras", async () => {
    await render(
      <ProveedorDePrueba>
        <Boleto rifa="Moto Yamaha MT-03 2027" numero="00427" codigo="CLV-0427-7KQ2" sorteo="15/01/2027 · 23:00" valor="$ 80.000" titular="Laura Restrepo" loteria="Lotería de Medellín" estado="vigente" />
      </ProveedorDePrueba>,
    );
    expect(screen.getByText("00427")).toBeTruthy();
  });
});
