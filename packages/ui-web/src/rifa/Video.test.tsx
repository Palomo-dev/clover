import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Video } from "./Video";

describe("Video", () => {
  it("muestra rifa, precio, progreso, sello, compra y juego responsable", () => {
    render(
      <Video
        titulo="Moto Yamaha MT-03 2027"
        rifador="Motos del Valle S.A.S."
        precio="$ 80.000"
        fechaSorteo="15/01/2027 23:00"
        vendidos={640}
        total={1000}
        loteria="Lotería de Medellín"
        resolucion="Res. 0000 de 2026"
        alElegir={() => undefined}
      />,
    );
    expect(screen.getByRole("heading", { name: "Moto Yamaha MT-03 2027" })).toHaveClass("cl-video__premio");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "64");
    expect(screen.getByText("Res. 0000 de 2026")).toHaveClass("cl-video__legal");
    expect(screen.getByRole("button", { name: "Elegir números" })).toHaveClass("cl-btn--compra");
    expect(screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones")).toBeInTheDocument();
  });

  it("acciones laterales con nombre, estado y conteo sin abreviar", async () => {
    const alSeguir = vi.fn();
    render(
      <Video
        titulo="Moto"
        rifador="Motos del Valle S.A.S."
        precio="$ 80.000"
        fechaSorteo="15/01/2027 23:00"
        vendidos={640}
        total={1000}
        alSeguir={alSeguir}
        guardado
        alGuardar={() => undefined}
        guardados={1204}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Seguir a Motos del Valle S.A.S." }));
    expect(alSeguir).toHaveBeenCalledOnce();
    const guardar = screen.getByRole("button", { name: "Guardar (1.204)", pressed: true });
    expect(guardar).toHaveClass("is-activo");
    expect(guardar).toHaveTextContent("1.204");
  });
});
