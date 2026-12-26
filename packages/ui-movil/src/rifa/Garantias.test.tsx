import { fireEvent, render, screen } from "@testing-library/react-native";
import { Garantias, type ItemGarantia } from "./Garantias";
import { FRASE_SIN_AUTORIZACION } from "./SelloGarantias";

const alVer = jest.fn();
const items: ItemGarantia[] = [
  { clave: "premio", titulo: "Premio verificado", detalle: "Factura revisada", alVer },
  { clave: "derechos", titulo: "Derechos pagados", detalle: "Todavía no. Se pagan al autorizar la rifa.", estado: "pendiente" },
];

describe("Garantias", () => {
  it("cada fila dice su estado y abre el comprobante", async () => {
    await render(<Garantias items={items} />);
    expect(screen.getByText("Falta 1")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Premio verificado: Factura revisada. Cumplida" }));
    expect(alVer).toHaveBeenCalled();
    expect(screen.getByLabelText("Derechos pagados: Todavía no. Se pagan al autorizar la rifa. Pendiente")).toBeTruthy();
  });

  it("verificada: avisa que no hay autorización; con las cinco, no", async () => {
    await render(<Garantias items={items} nivel="verificada" />);
    expect(screen.getByText("Verificada por Clover")).toBeTruthy();
    expect(screen.getByText(FRASE_SIN_AUTORIZACION)).toBeTruthy();
    await screen.rerender(<Garantias items={items.slice(0, 1)} nivel="cinco" />);
    expect(screen.queryByText(FRASE_SIN_AUTORIZACION)).toBeNull();
  });
});
