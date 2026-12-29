import { render, screen } from "@testing-library/react-native";
import { Qr } from "./Qr";
import { modulosQr } from "./modulosQr";

it("pinta un QR con el nombre de lo que abre", async () => {
  await render(<Qr valor="https://clover.co/rc/00142" />);
  expect(screen.getByLabelText("Código QR de clover.co/rc/00142")).toBeTruthy();
  expect(modulosQr("https://clover.co/rc/00142")).toHaveLength(25);
});

it("si el enlace no cabe, no pinta nada", async () => {
  await render(<Qr valor={`https://clover.co/${"x".repeat(60)}`} testID="qr" />);
  expect(screen.queryByTestId("qr")).toBeNull();
});
