// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { afterEach, describe, expect, it } from "vitest";
import { ProveedorIdioma } from "./Idioma";

const EN = {
  "Crear rifa": "Create raffle",
  "Te faltan {n} fotos": "You need {n} more photos",
  "Te falta 1 foto": "You need 1 more photo",
  Cerrar: "Close",
  "Escribe el nombre": "Type the name",
  "Con tu": "With your",
  factura: "invoice",
  "Ya casi": "Almost there",
  Moto: "Motorcycle",
};
const catalogos = { en: EN, pt: {} };
const asentar = () => act(async () => void (await Promise.resolve()));

function Pantalla() {
  const [n, setN] = useState(3);
  const [abierto, setAbierto] = useState(false);
  return (
    <main>
      <h1>Crear rifa</h1>
      <p data-testid="faltan">{n === 1 ? "Te falta 1 foto" : <>Te faltan {n} fotos</>}</p>
      <p data-testid="mezcla">
        Con tu <b>factura</b>
      </p>
      <span translate="no">Moto</span>
      <input placeholder="Escribe el nombre" defaultValue="Moto" />
      <button type="button" aria-label="Cerrar" onClick={() => setN(n - 1)} />
      <button type="button" data-testid="abre" onClick={() => setAbierto(!abierto)} />
      {abierto && createPortal(<div role="dialog">Ya casi</div>, document.body)}
    </main>
  );
}
const pintar = (idioma: "es" | "en", pagina = true) => (
  <ProveedorIdioma idioma={idioma} catalogos={catalogos} pagina={pagina}>
    <Pantalla />
  </ProveedorIdioma>
);

afterEach(cleanup);

describe("la página entera en otro idioma", () => {
  it("traduce textos, líneas por pedazos y etiquetas, y respeta lo que escribió una persona", () => {
    render(pintar("en"));
    expect(screen.getByRole("heading").textContent).toBe("Create raffle");
    expect(screen.getByTestId("faltan").textContent).toBe("You need 3 more photos");
    expect(screen.getByTestId("mezcla").textContent).toBe("With your invoice");
    expect(screen.getByText("Moto")).toBeTruthy();
    expect((screen.getByPlaceholderText("Type the name") as HTMLInputElement).value).toBe("Moto");
  });
  it("sigue los cambios de React, también en un diálogo", async () => {
    render(pintar("en"));
    const boton = screen.getByRole("button", { name: "Close" });
    act(() => boton.click());
    await asentar();
    expect(screen.getByTestId("faltan").textContent).toBe("You need 2 more photos");
    act(() => boton.click());
    await asentar();
    expect(screen.getByTestId("faltan").textContent).toBe("You need 1 more photo");
    act(() => screen.getByTestId("abre").click());
    await asentar();
    expect(screen.getByRole("dialog").textContent).toBe("Almost there");
  });
  it("una cuenta regresiva no es una hora del día", () => {
    const { container } = render(
      <ProveedorIdioma idioma="en" catalogos={catalogos} pagina>
        <p role="timer">09:53</p>
        <p>21:00</p>
      </ProveedorIdioma>,
    );
    expect(container.textContent).toBe("09:539:00 PM");
  });
  it("al volver al español, o a una página sin traducir, queda como estaba y React sigue escribiendo bien", async () => {
    const { rerender } = render(pintar("en"));
    rerender(pintar("es"));
    expect(screen.getByRole("heading").textContent).toBe("Crear rifa");
    act(() => screen.getByRole("button", { name: "Cerrar" }).click());
    expect(screen.getByTestId("faltan").textContent).toBe("Te faltan 2 fotos");
    rerender(pintar("en"));
    expect(screen.getByTestId("faltan").textContent).toBe("You need 2 more photos");
    rerender(pintar("en", false));
    expect(screen.getByRole("heading").textContent).toBe("Crear rifa");
  });
});
