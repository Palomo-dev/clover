import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Campo } from "./Campo";
import { CodigoVerificacion } from "./CodigoVerificacion";

function Prueba({ alCompletar }: { alCompletar?: (v: string) => void }) {
  const [v, setV] = useState("");
  return (
    <Campo etiqueta="Código que te enviamos" como="grupo" ayuda="Lo enviamos al 300 000 0000.">
      <CodigoVerificacion valor={v} alCambiar={setV} alCompletar={alCompletar} />
    </Campo>
  );
}

describe("CodigoVerificacion", () => {
  it("seis casillas numéricas dentro de un grupo con nombre", () => {
    render(<Prueba />);
    expect(screen.getByRole("group", { name: "Código que te enviamos" })).toBeInTheDocument();
    const cifras = screen.getAllByRole("textbox");
    expect(cifras).toHaveLength(6);
    expect(cifras[0]).toHaveAccessibleName("Cifra 1 de 6");
    expect(cifras[0]).toHaveAttribute("inputmode", "numeric");
    expect(cifras[0]).toHaveAttribute("autocomplete", "one-time-code");
    expect(cifras[0]!.parentElement).toHaveClass("cl-codigo");
  });

  it("escribir salta, Retroceso vuelve y al completar avisa", async () => {
    const alCompletar = vi.fn();
    render(<Prueba alCompletar={alCompletar} />);
    const cifras = screen.getAllByRole("textbox");
    await userEvent.click(cifras[0]!);
    await userEvent.keyboard("48");
    expect(cifras[1]).toHaveValue("8");
    expect(cifras[2]).toHaveFocus();
    await userEvent.keyboard("{Backspace}");
    expect(cifras[1]).toHaveFocus();
    expect(cifras[1]).toHaveValue("");
    await userEvent.keyboard("81234");
    expect(alCompletar).toHaveBeenCalledWith("481234");
  });

  it("pegar llena todas las casillas y descarta lo que no es cifra", async () => {
    render(<Prueba />);
    const cifras = screen.getAllByRole("textbox");
    await userEvent.click(cifras[0]!);
    await userEvent.paste("12-34 56");
    expect(cifras.map((c) => (c as HTMLInputElement).value).join("")).toBe("123456");
  });

  it("volver a escribir la misma cifra también avanza", async () => {
    render(<Prueba />);
    const cifras = screen.getAllByRole("textbox");
    await userEvent.click(cifras[0]!);
    await userEvent.keyboard("4");
    await userEvent.click(cifras[0]!);
    await userEvent.keyboard("48");
    expect(cifras.map((c) => (c as HTMLInputElement).value).join("")).toBe("48");
  });

  it("el autocompletado llena todo desde la primera casilla", () => {
    render(<Prueba />);
    const cifras = screen.getAllByRole("textbox");
    fireEvent.change(cifras[0]!, { target: { value: "123456" } });
    expect(cifras.map((c) => (c as HTMLInputElement).value).join("")).toBe("123456");
  });

  it("después de un código errado, escribir empieza de nuevo y no envía hasta completarlo", async () => {
    const alCompletar = vi.fn();
    function Errado() {
      const [v, setV] = useState("111111");
      return <CodigoVerificacion error={v === "111111"} valor={v} alCambiar={setV} alCompletar={alCompletar} />;
    }
    render(<Errado />);
    await userEvent.click(screen.getAllByRole("textbox")[0]!);
    await userEvent.keyboard("12345");
    expect(alCompletar).not.toHaveBeenCalled();
    await userEvent.keyboard("6");
    expect(alCompletar).toHaveBeenCalledExactlyOnceWith("123456");
  });
});
