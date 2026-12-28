import { fireEvent, render, screen } from "@testing-library/react-native";
import { Preguntas } from "./Preguntas";

it("la respuesta aparece al tocar la pregunta y se vuelve a cerrar", async () => {
  await render(<Preguntas preguntas={[{ clave: "a", pregunta: "¿Cuándo?", respuesta: "En 10 minutos." }]} />);
  expect(screen.queryByText("En 10 minutos.")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "¿Cuándo?", expanded: false }));
  expect(screen.getByText("En 10 minutos.")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "¿Cuándo?", expanded: true }));
  expect(screen.queryByText("En 10 minutos.")).toBeNull();
});
