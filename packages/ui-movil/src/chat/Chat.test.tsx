import { render, screen } from "@testing-library/react-native";
import { Chat } from "./Chat";
import { DiaChat } from "./DiaChat";
import { esMono } from "../utiles-prueba";

describe("Chat y DiaChat", () => {
  it("la conversación es un log con nombre y el día va en mono", async () => {
    await render(
      <Chat etiqueta="Conversación con Motos del Valle S.A.S." testID="c">
        <DiaChat>HOY</DiaChat>
      </Chat>,
    );
    const c = screen.getByTestId("c");
    expect(c.props.role).toBe("log");
    expect(c.props.accessibilityLabel).toBe("Conversación con Motos del Valle S.A.S.");
    expect(esMono(screen.getByText("HOY"))).toBe(true);
  });
});
