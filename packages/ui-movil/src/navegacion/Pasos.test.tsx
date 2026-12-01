import { render, screen } from "@testing-library/react-native";
import { Pasos } from "./Pasos";
import { esMono } from "../utiles-prueba";

describe("Pasos", () => {
  it("cada paso dice número, título y estado; la fecha va en mono", async () => {
    await render(
      <Pasos
        pasos={[
          { titulo: "Enviada a revisión", fecha: "28/11/2026 10:42", estado: "hecho" },
          { titulo: "Radicada", estado: "actual" },
          { titulo: "Autorizada", estado: "pendiente" },
        ]}
      />,
    );
    expect(screen.getByLabelText("Paso 1: Enviada a revisión, hecho, 28/11/2026 10:42")).toBeTruthy();
    expect(screen.getByLabelText("Paso 2: Radicada, en curso")).toBeTruthy();
    expect(esMono(screen.getByText("28/11/2026 10:42"))).toBe(true);
  });
});
