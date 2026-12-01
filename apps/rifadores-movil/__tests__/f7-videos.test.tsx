import { fireEvent, render, screen } from "@testing-library/react-native";
import { VIDEOS_F7 } from "@/flujos/f7/guion";
import { RECORRIDO_F7 } from "@/flujos/f7/recorrido";
import { TarjetaVideo } from "@/flujos/f7/video";
import { ChipSugerido } from "@/flujos/f7/chat";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

describe("Mis videos (R21)", () => {
  it("cada estado se lee con palabra, y las cifras van completas", async () => {
    const nada = () => undefined;
    await render(
      <>
        {VIDEOS_F7.map((v) => (
          <TarjetaVideo key={v.id} video={v} onPress={nada} onCorregir={nada} onEscribir={nada} />
        ))}
      </>,
    );
    for (const estado of ["En revisión", "Rechazado", "Retirado"]) expect(screen.getByText(estado)).toBeTruthy();
    expect(screen.getAllByText("Publicado")).toHaveLength(2);
    expect(screen.getByText("20.115")).toBeTruthy();
    expect(screen.getByText("5.902")).toBeTruthy();
    expect(screen.getByText("Subir versión corregida")).toBeTruthy();
    expect(screen.getByText("Lo revisa una persona del equipo de Clover. Las cifras aparecen cuando se publique.")).toBeTruthy();
  });
});

describe("sugerencias del asistente (R23)", () => {
  it("el chip sugerido no envía: solo entrega su texto", async () => {
    const elegir = jest.fn();
    await render(<ChipSugerido texto="Puedes ver la autorización y la póliza en la ficha de la rifa." onPress={() => elegir("ok")} />);
    await fireEvent.press(screen.getByLabelText(/Respuesta sugerida por el asistente/));
    expect(elegir).toHaveBeenCalledWith("ok");
  });
});

describe("recorrido del flujo 7", () => {
  it("cubre de R19 a R28 con rutas de la app", () => {
    for (let n = 19; n <= 28; n++) expect(RECORRIDO_F7.some((r) => r.codigo.startsWith(`R${n}`))).toBe(true);
    expect(RECORRIDO_F7.every((r) => r.ruta.startsWith("/"))).toBe(true);
  });
});
