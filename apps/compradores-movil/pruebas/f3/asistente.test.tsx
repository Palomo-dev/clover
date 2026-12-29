import { AVISO_TARJETA } from "@clover/datos-compradores";
import { reiniciar } from "./simulaciones";
import { fireEvent, render, screen } from "@testing-library/react-native";
import C30Asistente from "@/pantallas/f3/C30Asistente";
import { ResumenCompra } from "@/pantallas/f3/comun/asistente";
import { ProveedorDePrueba, crearRepoPrueba } from "../utilidades";

const RESPONSABLE = "Juega con responsabilidad · +18 · Aplican condiciones";

async function pintar(opciones: Parameters<typeof crearRepoPrueba>[0] = {}) {
  const repo = crearRepoPrueba(opciones);
  await render(
    <ProveedorDePrueba repositorio={repo}>
      <C30Asistente />
    </ProveedorDePrueba>,
  );
  return repo;
}

async function preguntar(texto: string) {
  await fireEvent.changeText(screen.getByLabelText("Mensaje"), texto);
  await fireEvent.press(screen.getByLabelText("Enviar"));
}

describe("C30 · Asistente", () => {
  beforeEach(() => reiniciar());

  it("se identifica como inteligencia artificial y pinta el hilo con tarjetas, garantías y boletos", async () => {
    await pintar();
    expect(await screen.findByText(/Tu boleto 0058 ganó la nevera/)).toBeTruthy();
    expect(screen.getByText("Inteligencia artificial")).toBeTruthy();
    expect(screen.getByText("Es una inteligencia artificial y puede equivocarse")).toBeTruthy();
    expect(screen.queryByText("Autorizada · Res. 0000 de 2026")).toBeNull();
    expect(screen.getAllByText(RESPONSABLE).length).toBeGreaterThan(0);
    expect(screen.getByText("Tu boleto 0058 ganó la nevera. Sigue los pasos para reclamarla.")).toBeTruthy();
  });

  it("no envía un mensaje que parece un número de tarjeta", async () => {
    await pintar();
    await screen.findByText(/Tu boleto 0058 ganó la nevera/);
    await preguntar("mi tarjeta es 4111 1111 1111 1111");
    expect(screen.getByText(AVISO_TARJETA)).toBeTruthy();
    expect(screen.queryByText("mi tarjeta es 4111 1111 1111 1111")).toBeNull();
  });

  it("no recomienda números por suerte", async () => {
    await pintar();
    await screen.findByText(/Tu boleto 0058 ganó la nevera/);
    await preguntar("¿Qué número me da suerte?");
    expect(await screen.findByText("No puedo recomendarte números por suerte ni predecir resultados. Sí puedo ayudarte a comparar rifas por premio, precio y fecha.")).toBeTruthy();
  });
});

describe("C31 · Compra guiada", () => {
  beforeEach(() => reiniciar());

  it("resume, reserva solo con «Sí, reservar» y paga en el formulario de la pasarela", async () => {
    const repo = await pintar();
    await screen.findByText(/Tu boleto 0058 ganó la nevera/);
    await preguntar("Quiero un boleto de la moto. ¿Está libre el 0426?");
    expect(await screen.findByText("Sí, el 0426 está disponible. Este es el resumen:")).toBeTruthy();
    expect(await screen.findByText("¿Lo reservo? Lo apartamos 10 minutos a tu nombre mientras pagas.")).toBeTruthy();
    expect(screen.getAllByText(/C\.C\. \*4821/).length).toBeGreaterThan(0);
    expect(screen.queryByTestId("pasarela-chat")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Sí, reservar" }));
    expect(await screen.findByText(/^Listo, el 0426 está reservado a tu nombre\./)).toBeTruthy();
    expect(screen.getByTestId("pasarela-chat")).toBeTruthy();
    expect(screen.getByText("Formulario de la pasarela de pagos. El asistente no ve tus datos.")).toBeTruthy();
    expect(screen.getByLabelText(/^Guardamos .* por /)).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: /Confirmar y pagar/ }));
    expect(await screen.findByText("Pago aprobado. El 0426 es tuyo.")).toBeTruthy();
    expect(screen.getAllByText("Te uniste al canal de la rifa.").length).toBeGreaterThan(0);
    expect((await repo.boletos()).some((b) => b.boleto.numero === "0426")).toBe(true);
  });

  it("si la pasarela rechaza, dice que el número quedó libre y deja reservarlo otra vez", async () => {
    await pintar({ pagoRechazado: true });
    await screen.findByText(/Tu boleto 0058 ganó la nevera/);
    await preguntar("¿Está libre el 0430?");
    await fireEvent.press(await screen.findByRole("button", { name: "Sí, reservar" }));
    await fireEvent.press(await screen.findByRole("button", { name: /Confirmar y pagar/ }));
    expect(await screen.findByText("El pago no pasó y el 0430 quedó libre. No se cobró nada.")).toBeTruthy();
    expect(screen.queryByTestId("pasarela-chat")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Volver a reservar" }));
    expect(await screen.findByTestId("pasarela-chat")).toBeTruthy();
  });

  it("si el número no está libre, ofrece otros", async () => {
    await pintar();
    await screen.findByText(/Tu boleto 0058 ganó la nevera/);
    await preguntar("¿Está libre el 0427?");
    expect(await screen.findByText(/El 0427 ya no está disponible. Estos están libres:/)).toBeTruthy();
    expect(screen.getByText("Uno al azar")).toBeTruthy();
  });

  it("en una rifa de 100.000 boletos escribe los números con cinco cifras", async () => {
    const repo = crearRepoPrueba();
    const { rifa, rifador } = await repo.rifa("carro-electrico-2027");
    await render(
      <ProveedorDePrueba repositorio={repo}>
        <ResumenCompra rifa={rifa} rifador={rifador} numero="427" comprador={null} activo reservando={false} pregunta="¿Lo reservo?" onReservar={jest.fn()} onCambiar={jest.fn()} />
      </ProveedorDePrueba>,
    );
    expect(screen.getByText("00427")).toBeTruthy();
    expect(screen.getByText(RESPONSABLE)).toBeTruthy();
  });
});
