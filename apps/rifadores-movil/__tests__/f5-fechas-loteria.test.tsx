/** R9 · Los días en que juega la lotería, como los da el servidor. */
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { FechaDeLoteria } from "@clover/datos-rifadores";
import { FechasLoteria } from "@/flujos/f5/FechasLoteria";

const FECHAS: FechaDeLoteria[] = [
  { fecha: "2027-01-02", cierreVentas: "2026-12-31T23:00:00-05:00", enVezDe: "2027-01-01" },
  ...["08", "15", "22", "29"].map((d) => ({ fecha: `2027-01-${d}`, cierreVentas: "2027-01-07T23:00:00-05:00" })),
  ...["05", "12", "19"].map((d) => ({ fecha: `2027-02-${d}`, cierreVentas: "2027-02-04T23:00:00-05:00" })),
];

it("el festivo sale con el día que juega de verdad y su porqué, y se puede elegir", async () => {
  const elegir = jest.fn();
  await render(<FechasLoteria fechas={FECHAS} elegida={null} alElegir={elegir} />);
  expect(screen.getByText("Sábado 2 de enero")).toBeTruthy();
  expect(screen.getByText("Cierra la venta el jueves 31, 23:00")).toBeTruthy();
  expect(screen.getByText("El viernes 1 es festivo: la lotería juega el sábado")).toBeTruthy();
  await fireEvent.press(screen.getByRole("radio", { name: /Sábado 2 de enero/ }));
  expect(elegir).toHaveBeenCalledWith("2027-01-02");
});

it("muestra seis y suma más al pedirlas; la elegida siempre se ve", async () => {
  await render(<FechasLoteria fechas={FECHAS} elegida="2027-01-08" alElegir={jest.fn()} />);
  expect(screen.getAllByRole("radio")).toHaveLength(6);
  expect(screen.getByRole("radio", { name: /Viernes 8 de enero/, checked: true })).toBeTruthy();
  await fireEvent.press(screen.getByText("Ver más fechas"));
  expect(screen.getAllByRole("radio")).toHaveLength(8);
  expect(screen.queryByText("Ver más fechas")).toBeNull();
});
