import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Video } from "./Video";

describe("Video", () => {
  it("muestra solo rifa, cuándo se sortea, cuántos quedan, la compra con su precio y la línea legal", () => {
    render(
      <Video
        titulo="Moto Yamaha MT-03 2027"
        rifador="Motos del Valle S.A.S."
        precio="$ 80.000"
        fechaSorteo="15/01/2027 23:00"
        vendidos={640}
        total={1000}
        fichas={["Mínimo 5"]}
        alElegir={() => undefined}
      />,
    );
    expect(screen.getByRole("heading", { name: "Moto Yamaha MT-03 2027" })).toHaveClass("cl-video__premio");
    expect(screen.getByText("Sortea el 15/01/2027 23:00 · 360 disponibles")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByText("Mínimo 5").tagName).toBe("LI");
    expect(screen.getByRole("button", { name: "Elegir números $ 80.000" })).toHaveClass("cl-video__compra");
    expect(screen.getByText("Verificada por Clover · +18 · Juega con responsabilidad")).toHaveClass("cl-video__legal");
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
    expect(guardar).toHaveTextContent("Guardado");
  });

  it("dice cuántos quedan, en singular cuando es uno", () => {
    const base = { titulo: "Moto", rifador: "Motos del Valle S.A.S.", precio: "$ 80.000", fechaSorteo: "26 feb", total: 1000 };
    const { rerender } = render(<Video {...base} vendidos={658} nivel="cinco" />);
    expect(screen.getByText("Sortea el 26 feb · 342 disponibles")).toBeInTheDocument();
    expect(screen.getByText(/^5 garantías ·/)).toBeInTheDocument();
    rerender(<Video {...base} vendidos={999} />);
    expect(screen.getByText("Sortea el 26 feb · 1 disponible")).toBeInTheDocument();
  });

  it("la barra de estado va en su propia capa, encima del degradado", () => {
    render(
      <Video
        titulo="Moto"
        rifador="Motos del Valle S.A.S."
        precio="$ 80.000"
        fechaSorteo="15/01/2027 23:00"
        vendidos={640}
        total={1000}
        estadoSistema={<span>9:41</span>}
        arriba={<span>Para ti</span>}
      />,
    );
    expect(screen.getByText("9:41").parentElement).toHaveClass("cl-video__estado");
    expect(screen.getByText("Para ti").parentElement).toHaveClass("cl-video__arriba--con-estado");
  });
});
