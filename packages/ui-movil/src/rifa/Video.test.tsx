import { fireEvent, render, screen } from "@testing-library/react-native";
import { Video } from "./Video";
import { esMono } from "../utiles-prueba";

describe("Video", () => {
  it("muestra los datos de la rifa en mono, el sello y la línea responsable", async () => {
    await render(
      <Video
        titulo="Moto Yamaha MT-03 2027"
        rifador="Motos del Valle S.A.S."
        precio="$ 80.000"
        fechaSorteo="15/01/2027 23:00"
        vendidos={640}
        total={1000}
        resolucion="Res. 0000 de 2026"
      />,
    );
    expect(esMono(screen.getByText("$ 80.000"))).toBe(true);
    expect(esMono(screen.getByText("Res. 0000 de 2026"))).toBe(true);
    expect(screen.getByLabelText("Garantías 5 de 5")).toBeTruthy();
    expect(screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones")).toBeTruthy();
  });

  it("seguir y las acciones laterales son botones con nombre", async () => {
    const alSeguir = jest.fn();
    const alGuardar = jest.fn();
    await render(
      <Video
        titulo="Moto"
        rifador="Motos del Valle S.A.S."
        precio="$ 80.000"
        fechaSorteo="15/01/2027"
        vendidos={1}
        total={2}
        alSeguir={alSeguir}
        alGuardar={alGuardar}
        guardados={1204}
      />,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Seguir a Motos del Valle S.A.S." }));
    await fireEvent.press(screen.getByRole("button", { name: "Guardar, 1.204" }));
    expect(alSeguir).toHaveBeenCalled();
    expect(alGuardar).toHaveBeenCalled();
  });
});
