/** El asistente con compra mínima y con rifas que no se venden donde está la persona. */
import { mockRouter, reiniciar } from "../f3/simulaciones";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import C30Asistente from "@/pantallas/f3/C30Asistente";
import { ProveedorDePrueba, crearRepoPrueba } from "../utilidades";

const preguntar = async (texto: string) => {
  const repo = crearRepoPrueba({ rifasNuevas: true });
  await render(
    <ProveedorDePrueba repositorio={repo}>
      <C30Asistente />
    </ProveedorDePrueba>,
  );
  await screen.findByText(/Tu boleto 0058 ganó la nevera/);
  await fireEvent.changeText(screen.getByLabelText("Mensaje"), texto);
  await fireEvent.press(screen.getByLabelText("Enviar"));
  return repo;
};

beforeEach(() => reiniciar());

it("propone los boletos del mínimo y solo reserva al tocar «Sí, reservar los 5»", async () => {
  const repo = await preguntar("Quiero 1 boleto del carro eléctrico");
  const reservar = jest.spyOn(repo, "reservar");
  expect(await screen.findByText(/Esa rifa se compra desde 5 boletos/)).toBeTruthy();
  expect(reservar).not.toHaveBeenCalled();
  await fireEvent.press(await screen.findByRole("button", { name: "Sí, reservar los 5" }));
  /* Antes de reservar mira la ubicación, con un techo de 3 segundos. */
  await waitFor(() => expect(reservar).toHaveBeenCalledTimes(1), { timeout: 10000 });
  expect(reservar.mock.calls[0]?.[1]).toHaveLength(5);
});

it("si la rifa no se vende ahí, lo explica y ofrece las de su ciudad", async () => {
  await preguntar("¿Por qué no puedo comprar el iPhone?");
  expect(await screen.findByText(/Esa rifa solo se vende en Cali/)).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: /^Ver rifas para/ }));
  expect(mockRouter.navigate).toHaveBeenCalledWith("/rifas?orden=cerca");
});
