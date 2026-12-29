import { render, screen } from "@testing-library/react-native";
import { color } from "@clover/tokens";
import { Avatar, iniciales } from "./Avatar";
import { estilo } from "../utiles-prueba";

describe("Avatar", () => {
  it("iniciales sin las palabras en minúscula ni las siglas", () => {
    expect(iniciales("Motos del Valle S.A.S.")).toBe("MV");
    expect(iniciales("Laura Restrepo")).toBe("LR");
  });

  it("las personas, en círculo Menta; los rifadores, en Esquina Ganadora y Pino", async () => {
    await render(
      <>
        <Avatar nombre="Laura Restrepo" testID="p" />
        <Avatar nombre="Motos del Valle S.A.S." rifador testID="r" />
      </>,
    );
    expect(screen.getByRole("image", { name: "Laura Restrepo" })).toBeTruthy();
    expect(estilo(screen.getByTestId("p"))).toMatchObject({ borderRadius: 20, backgroundColor: color.energia });
    expect(estilo(screen.getByTestId("r"))).toMatchObject({ borderTopRightRadius: 0, backgroundColor: color.autoridad });
    expect(estilo(screen.getByText("LR")).color).toBe(color.sobreEnergia);
    expect(estilo(screen.getByText("MV")).color).toBe(color.energia);
  });
});
