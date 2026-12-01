import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Burbuja } from "./Burbuja";
import { Chat } from "./Chat";
import { DiaChat } from "./DiaChat";

describe("Chat", () => {
  it("es un registro (role=log) con su separador de día", () => {
    render(
      <Chat etiqueta="Conversación con Motos del Valle S.A.S.">
        <DiaChat>HOY</DiaChat>
        <Burbuja tipo="ajena">Hola</Burbuja>
      </Chat>,
    );
    expect(screen.getByRole("log", { name: "Conversación con Motos del Valle S.A.S." })).toHaveClass("cl-chat");
    expect(screen.getByText("HOY")).toHaveClass("cl-chat__dia");
  });
});
