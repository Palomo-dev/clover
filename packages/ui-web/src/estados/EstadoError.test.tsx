import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Boton } from "../base/Boton";
import { EstadoError } from "./EstadoError";

describe("EstadoError", () => {
  it("dice el error con ícono y palabra, y ofrece reintentar", () => {
    render(<EstadoError titulo="No pudimos cargar la rifa" accion={<Boton>Intentar de nuevo</Boton>} />);
    expect(screen.getByRole("heading", { name: "No pudimos cargar la rifa" })).toBeInTheDocument();
    expect(screen.getByRole("alert").querySelector(".cl-icono-caja svg")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Intentar de nuevo" })).toBeInTheDocument();
  });
});
