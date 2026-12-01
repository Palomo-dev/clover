import { render, screen } from "@testing-library/react-native";
import { Boleto, LineaResponsable, Pantalla, Texto } from "@/locales";
import { ProveedorDePrueba } from "./utilidades";

describe("base de la app", () => {
  it("muestra la banda de ensayo y la línea de juego responsable", async () => {
    await render(
      <ProveedorDePrueba>
        <Pantalla>
          <Texto nivel="h1">Hola</Texto>
          <LineaResponsable />
        </Pantalla>
      </ProveedorDePrueba>,
    );
    expect(screen.getByLabelText("Entorno de ensayo · Ninguna compra es real")).toBeTruthy();
    expect(screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones")).toBeTruthy();
  });

  it("el boleto muestra el número con todas sus cifras", async () => {
    await render(
      <ProveedorDePrueba>
        <Boleto rifa="Moto Yamaha MT-03 2027" numero="00427" codigo="CLV-0427-7KQ2" datos={[{ rotulo: "SORTEO", valor: "15/01/2027 · 23:00" }]} />
      </ProveedorDePrueba>,
    );
    expect(screen.getByText("00427")).toBeTruthy();
  });
});
