import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Campo } from "./Campo";
import { Entrada } from "./Entrada";

describe("Campo", () => {
  it("enlaza la etiqueta y la ayuda con el control", () => {
    render(
      <Campo etiqueta="Correo o celular" ayuda="Te enviamos un código para entrar.">
        <Entrada placeholder="nombre@correo.com" />
      </Campo>,
    );
    const entrada = screen.getByRole("textbox", { name: "Correo o celular" });
    expect(entrada).toHaveAccessibleDescription("Te enviamos un código para entrar.");
    expect(entrada).not.toHaveAttribute("aria-invalid");
    expect(entrada.closest(".cl-campo")?.tagName).toBe("LABEL");
  });

  it("con error marca aria-invalid, describe el error y pinta is-error", () => {
    render(
      <Campo etiqueta="Número de cédula" error="Faltan cifras. La cédula tiene entre 8 y 10 números.">
        <Entrada mono valor="1.036.12" onChange={() => undefined} />
      </Campo>,
    );
    const entrada = screen.getByRole("textbox", { name: "Número de cédula" });
    expect(entrada).toHaveAttribute("aria-invalid", "true");
    expect(entrada).toHaveAccessibleDescription(/Faltan cifras/);
    expect(entrada.closest(".cl-campo")).toHaveClass("is-error");
    expect(screen.getByText(/Faltan cifras/)).toHaveClass("cl-campo__error");
  });

  it("deshabilitado atenúa el campo y deshabilita el control", () => {
    render(
      <Campo etiqueta="Lotería" deshabilitado ayuda="No se cambia después de radicar.">
        <Entrada valor="Lotería de Medellín" readOnly />
      </Campo>,
    );
    const entrada = screen.getByRole("textbox", { name: "Lotería" });
    expect(entrada).toBeDisabled();
    expect(entrada.closest(".cl-campo")).toHaveClass("is-deshabilitado");
  });

  it("opcional lo dice en la etiqueta", () => {
    render(
      <Campo etiqueta="Apodo" opcional>
        <Entrada />
      </Campo>,
    );
    expect(screen.getByRole("textbox", { name: /^Apodo\s*\(opcional\)$/ })).toBeInTheDocument();
  });

  it("como grupo usa role=group con la etiqueta", () => {
    render(
      <Campo etiqueta="Código que te enviamos" como="grupo">
        <input aria-label="Cifra 1" />
      </Campo>,
    );
    expect(screen.getByRole("group", { name: "Código que te enviamos" })).toHaveClass("cl-campo");
  });
});
