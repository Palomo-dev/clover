import { render, screen } from "@testing-library/react-native";
import { Avatar, iniciales } from "./Avatar";
import { estilo } from "../utiles-prueba";

describe("Avatar", () => {
  it("iniciales sin las palabras en minúscula ni las siglas", () => {
    expect(iniciales("Motos del Valle S.A.S.")).toBe("MV");
    expect(iniciales("Laura Restrepo")).toBe("LR");
  });

  it("es una imagen con el nombre; persona redonda, rifador con esquina ganadora", async () => {
    await render(
      <>
        <Avatar nombre="Laura Restrepo" testID="p" />
        <Avatar nombre="Motos del Valle S.A.S." rifador testID="r" />
      </>,
    );
    expect(screen.getByRole("image", { name: "Laura Restrepo" })).toBeTruthy();
    expect(estilo(screen.getByTestId("p")).borderRadius).toBe(20);
    expect(estilo(screen.getByTestId("r")).borderTopRightRadius).toBe(0);
  });
});
