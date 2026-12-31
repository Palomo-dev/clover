// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({ decidir: vi.fn(), cambiar: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));
vi.mock("@/acciones/lectura", () => ({ decidirSorteo: h.decidir, cambiarFechaSorteo: h.cambiar }));

import type { OpcionResultado } from "@/datos/tipos/lectura";
import { BotonDecidir, CamposEscritos, CasillaRevise, DialogoFecha, ErrorDecision, FormaDecision, OpcionesNumero } from "./decidir";

HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
beforeEach(() => {
  h.decidir.mockReset().mockResolvedValue({ ok: true });
  h.cambiar.mockReset().mockResolvedValue({ ok: true });
});
afterEach(cleanup);

const OPCIONES: OpcionResultado[] = [
  { fuente: 1, numero: "4667", serie: "223", boleto: "0067", titular: "Laura R." },
  { fuente: 2, numero: "4697", serie: "223", boleto: "0097" },
];
const enviado = (f: typeof h.decidir) => Object.fromEntries((f.mock.calls.at(-1)?.[1] as FormData).entries());

function Duda({ alDia }: { alDia?: string }) {
  return (
    <FormaDecision id="RF-1" volver="/sorteos" opciones={OPCIONES} inicial="" pasaDia={Boolean(alDia)}>
      <OpcionesNumero opciones={OPCIONES.map((o) => ({ valor: String(o.fuente), numero: o.numero, titulo: `Fuente ${o.fuente}` }))} ninguno="Ninguno de los dos" />
      <CamposEscritos soloSi />
      <CasillaRevise texto="Abrí las dos copias y comparé" />
      <ErrorDecision />
      <BotonDecidir {...(alDia ? { alDia } : {})} />
    </FormaDecision>
  );
}

describe("A6 · Decidir una duda", () => {
  it("no deja confirmar sin elegir y el botón dice el número", async () => {
    render(<Duda />);
    expect(screen.getByRole("button", { name: "Guardar y pedir confirmación" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("Gana el boleto 0067 · Laura R.")).toBeTruthy();
    expect(screen.getByText("Gana el boleto 0097 · nadie lo compró")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: /4667/ }));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar 4667" }));
    await waitFor(() => expect(h.decidir).toHaveBeenCalled());
    expect(enviado(h.decidir)).toMatchObject({ id: "RF-1", fuente: "1", revise: "on", pide_revise: "si" });
  });

  it("al escribir otro número lo confirma otra persona, y si coincide con uno lo dice", () => {
    render(<Duda />);
    fireEvent.click(screen.getByRole("radio", { name: /Ninguno de los dos/ }));
    expect(screen.queryByRole("checkbox")).toBeNull();
    fireEvent.change(screen.getByLabelText("Premio mayor"), { target: { value: "12a34" } });
    fireEvent.change(screen.getByLabelText("Serie"), { target: { value: "111" } });
    expect(screen.getByText(/lo confirma otra persona$/, { selector: "p" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar y pedir confirmación" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Premio mayor"), { target: { value: "4667" } });
    fireEvent.change(screen.getByLabelText("Serie"), { target: { value: "223" } });
    expect(screen.getByRole("button", { name: "Confirmar 4667" })).toBeTruthy();
  });

  it("si la rifa cambia de día, el botón lo dice", () => {
    render(<Duda alDia="sábado 26" />);
    fireEvent.click(screen.getByRole("radio", { name: /4697/ }));
    expect(screen.getByRole("button", { name: "Pasar al sábado 26 y confirmar 4697" })).toBeTruthy();
  });

  it("un error del servidor no borra lo escrito", async () => {
    h.decidir.mockResolvedValue({ ok: false, mensaje: "Ya la decidió otra persona." });
    render(<Duda />);
    fireEvent.click(screen.getByRole("radio", { name: /Ninguno de los dos/ }));
    fireEvent.change(screen.getByLabelText("Premio mayor"), { target: { value: "1234" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar y pedir confirmación" }));
    expect(await screen.findByText("Ya la decidió otra persona.")).toBeTruthy();
    expect((screen.getByLabelText("Premio mayor") as HTMLInputElement).value).toBe("1234");
  });
});

describe("A6 · Cambiar la fecha del sorteo", () => {
  const dialogo = (conAutorizacion: boolean, inicial = "2027-01-02") => (
    <DialogoFecha
      id="RF-1" abierto hrefCerrar="/sorteos" detalle="PlayStation 5" inicial={inicial} minima="2026-12-31" hora="23:00"
      loteria="Lotería de Medellín" diasDeJuego={["2027-01-02", "2027-01-08", "2027-01-15"]}
      motivo="El viernes 1 es festivo" deClover conAutorizacion={conAutorizacion} efectos={[{ fuerte: "12 compradores", resto: "reciben el aviso", icono: "check" }]}
    />
  );
  it("trae la fecha que propuso Clover y la manda con el motivo", async () => {
    render(dialogo(false));
    expect(screen.queryByLabelText("Acto que autoriza el cambio")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cambiar la fecha" }));
    await waitFor(() => expect(h.cambiar).toHaveBeenCalled());
    expect(enviado(h.cambiar)).toMatchObject({ id: "RF-1", fecha: "2027-01-02", motivo: "El viernes 1 es festivo", con_autorizacion: "no" });
  });
  it("si la lotería no juega ese día lo advierte, y deja cambiarla", async () => {
    h.cambiar.mockClear();
    render(dialogo(false, ""));
    expect(screen.queryByText(/no juega el/)).toBeNull(); // todavía no hay fecha
    fireEvent.change(screen.getByLabelText("Nueva fecha"), { target: { value: "2027-01-08" } });
    expect(screen.queryByText(/no juega el/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Nueva fecha"), { target: { value: "2027-01-06" } });
    expect(screen.getByRole("status").textContent).toBe(
      "Según el calendario, la Lotería de Medellín no juega el miércoles 6 de enero. Revisa su aviso antes de cambiar la fecha.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Cambiar la fecha" }));
    await waitFor(() => expect(h.cambiar).toHaveBeenCalled());
    expect(enviado(h.cambiar)).toMatchObject({ fecha: "2027-01-06" });
  });
  it("con autorización pide el acto y queda por firmar", () => {
    render(dialogo(true));
    expect(screen.getByLabelText("Acto que autoriza el cambio")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pedir el cambio" })).toBeTruthy();
  });
});
