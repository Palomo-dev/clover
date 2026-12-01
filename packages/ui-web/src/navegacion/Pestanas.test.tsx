import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Pestanas } from "./Pestanas";
import { Segmentado } from "./Segmentado";

function PruebaPestanas() {
  const [activa, setActiva] = useState("videos");
  return (
    <Pestanas
      etiqueta="Perfil"
      pestanas={[
        { clave: "videos", etiqueta: "Videos" },
        { clave: "activas", etiqueta: "Rifas activas", cuenta: 3 },
        { clave: "entregados", etiqueta: "Entregados" },
      ]}
      activa={activa}
      alCambiar={setActiva}
    />
  );
}

describe("Pestanas", () => {
  it("tablist con la activa seleccionada y tabindex itinerante", () => {
    render(<PruebaPestanas />);
    expect(screen.getByRole("tablist", { name: "Perfil" })).toHaveClass("cl-pestanas");
    expect(screen.getByRole("tab", { name: "Videos" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Rifas activas3" })).toHaveAttribute("tabindex", "-1");
  });

  it("flechas, Inicio y Fin cambian la pestaña", async () => {
    render(<PruebaPestanas />);
    await userEvent.tab();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: /Rifas activas/ })).toHaveFocus();
    expect(screen.getByRole("tab", { name: /Rifas activas/ })).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Entregados" })).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Videos" })).toHaveFocus();
  });
});

describe("Segmentado", () => {
  it("es un tablist en píldora y cambia con clic", async () => {
    function Prueba() {
      const [v, setV] = useState<"activas" | "pasadas">("activas");
      return (
        <Segmentado
          etiqueta="Estado"
          opciones={[
            { clave: "activas", etiqueta: "Activas" },
            { clave: "pasadas", etiqueta: "Pasadas" },
          ]}
          activa={v}
          alCambiar={setV}
        />
      );
    }
    render(<Prueba />);
    expect(screen.getByRole("tablist", { name: "Estado" })).toHaveClass("cl-segmentado");
    await userEvent.click(screen.getByRole("tab", { name: "Pasadas" }));
    expect(screen.getByRole("tab", { name: "Pasadas" })).toHaveAttribute("aria-selected", "true");
  });
});
