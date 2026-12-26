import { render, screen } from "@testing-library/react-native";
import { Perfil } from "./Perfil";
import { tipo } from "@clover/tokens";
import { esMono, estilo } from "../utiles-prueba";

describe("Perfil", () => {
  it("nombre como encabezado, insignia y cifras completas en mono", async () => {
    await render(
      <Perfil
        nombre="Motos del Valle S.A.S."
        verificado="Rifador verificado"
        usuario="@motosdelvalle · Cali"
        cifras={[{ valor: "3.480", etiqueta: "Seguidores" }]}
      />,
    );
    expect(screen.getByRole("header", { name: "Motos del Valle S.A.S." })).toBeTruthy();
    expect(screen.getByText("Rifador verificado")).toBeTruthy();
    expect(esMono(screen.getByText("3.480"))).toBe(true);
    expect(screen.getByLabelText("3.480 Seguidores")).toBeTruthy();
    expect(estilo(screen.getByText("3.480")).fontSize).toBe(tipo.precio.tamano);
  });
});
