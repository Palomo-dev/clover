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
  await fireEvent.changeText(screen.getByLabelText("Pregúntale al asistente"), texto);
  await fireEvent.press(screen.getByLabelText("Enviar"));
}

describe("C30 · Asistente", () => {
  beforeEach(() => reiniciar());

  it("se identifica como inteligencia artificial y pinta el hilo con tarjetas, garantías y boletos", async () => {
    await pintar();
    expect(await screen.findByText("Asistente de Clover · IA")).toBeTruthy();
    expect(screen.getByText("Inteligencia artificial")).toBeTruthy();
    expect(screen.getByText("El asistente es una inteligencia artificial y puede equivocarse.")).toBeTruthy();
    expect(await screen.findByText("Autorizada · Res. 0000 de 2026")).toBeTruthy();
    expect(screen.getAllByText(RESPONSABLE).length).toBeGreaterThan(0);
    expect(screen.getByText("Tu boleto 0058 ganó la nevera. Sigue los pasos para reclamarla.")).toBeTruthy();
  });

  it("no envía un mensaje que parece un número de tarjeta", async () => {
    await pintar();
    await screen.findByText("Asistente de Clover · IA");
    await preguntar("mi tarjeta es 4111 1111 1111 1111");
    expect(screen.getByText("No enviamos ese mensaje porque parece un número de tarjeta.")).toBeTruthy();
    expect(screen.queryByText("mi tarjeta es 4111 1111 1111 1111")).toBeNull();
  });

  it("no recomienda números por suerte", async () => {
    await pintar();
    await screen.findByText("Asistente de Clover · IA");
    await preguntar("¿Qué número me da suerte?");
    expect(await screen.findByText("No puedo recomendarte números por suerte ni predecir resultados. Sí puedo ayudarte a comparar rifas por premio, precio y fecha.")).toBeTruthy();
  });
});

describe("C31 · Compra guiada", () => {
  beforeEach(() => reiniciar());

  it("resume, reserva solo con «Sí, reservar» y paga en el formulario de la pasarela", async () => {
    const repo = await pintar();
    await screen.findByText("Asistente de Clover · IA");
    await preguntar("Quiero un boleto de la moto. ¿Está libre el 0426?");
    expect(await screen.findByText("Sí, el 0426 está disponible. Este es el resumen:")).toBeTruthy();
    expect(await screen.findByText("¿Lo reservo? Lo apartamos 10:00 minutos a tu nombre mientras pagas.")).toBeTruthy();
    expect(screen.getAllByText("C.C. terminada en 4821").length).toBeGreaterThan(0);
    expect(screen.queryByTestId("pasarela-chat")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Sí, reservar" }));
    expect(await screen.findByText("Listo, reservé el 0426 a tu nombre. Paga en el formulario de la pasarela de pagos. Yo no veo los datos de tu tarjeta.")).toBeTruthy();
    expect(screen.getByTestId("pasarela-chat")).toBeTruthy();
    expect(screen.getByText("Este formulario es de la pasarela de pagos. El Asistente de Clover no ve ni guarda los datos de tu tarjeta.")).toBeTruthy();
    expect(screen.getByLabelText(/Tu reserva vence en/)).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: /Confirmar y pagar/ }));
    expect(await screen.findByText("Pago aprobado. Tu boleto 0426 ya está a tu nombre.")).toBeTruthy();
    expect(screen.getAllByText("Te uniste al canal de la rifa.").length).toBe(2);
    expect((await repo.boletos()).some((b) => b.boleto.numero === "0426")).toBe(true);
  });

  it("si la pasarela rechaza, la reserva sigue activa", async () => {
    await pintar({ pagoRechazado: true });
    await screen.findByText("Asistente de Clover · IA");
    await preguntar("¿Está libre el 0430?");
    await fireEvent.press(await screen.findByRole("button", { name: "Sí, reservar" }));
    await fireEvent.press(await screen.findByRole("button", { name: /Confirmar y pagar/ }));
    expect(await screen.findByText("La pasarela rechazó el pago. No se cobró nada. Tu reserva sigue activa.")).toBeTruthy();
    expect(screen.getByText("Usar otro medio")).toBeTruthy();
  });

  it("si el número no está libre, ofrece otros", async () => {
    await pintar();
    await screen.findByText("Asistente de Clover · IA");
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
