import { fireEvent, render, screen } from "@testing-library/react-native";
import { crearRepositorioEjemplo } from "@clover/datos-rifadores";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ARCHIVOS_CON_ERROR, avanceSubida, errorDeVideo, resumenArchivo, validarVideo } from "@/flujos/f7/archivo";
import { VIDEOS_F7 } from "@/flujos/f7/guion";
import { RECORRIDO_F7 } from "@/flujos/f7/recorrido";
import { TarjetaVideo } from "@/flujos/f7/video";
import { ChipSugerido } from "@/flujos/f7/chat";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

describe("Mis videos (R21)", () => {
  it("cada estado se lee con palabra, y las cifras van completas", async () => {
    const nada = () => undefined;
    await render(
      <ProveedorRepositorio repositorio={crearRepositorioEjemplo()}>
        {VIDEOS_F7.map((v) => (
          <TarjetaVideo key={v.id} video={v} onPress={nada} onCorregir={nada} />
        ))}
      </ProveedorRepositorio>,
    );
    for (const estado of ["En revisión", "Rechazado", "Retirado"]) expect(screen.getByText(estado)).toBeTruthy();
    expect(screen.getAllByText("Publicado")).toHaveLength(2);
    expect(screen.getByText("20.115")).toBeTruthy();
    expect(screen.getByText("5.902")).toBeTruthy();
    expect(screen.getByText("Subir versión corregida")).toBeTruthy();
  });
});

describe("reglas del archivo de video (R20)", () => {
  const bueno = { nombre: "moto.mp4", ancho: 1080, alto: 1920, duracionMs: 30000, bytes: 48 * 1024 * 1024 };

  it("un video que cumple no tiene error y dice cuánto dura y pesa", () => {
    expect(validarVideo(bueno)).toBeNull();
    expect(errorDeVideo(bueno)).toBeNull();
    expect(resumenArchivo(bueno)).toBe("30 s · 48 MB");
    expect(avanceSubida(bueno, 42)).toBe("20 de 48 MB");
    expect(avanceSubida({ nombre: "moto.mp4" }, 42)).toBeNull();
  });

  it.each([
    ["error-horizontal", "Ese video está acostado"],
    ["error-largo", "Ese video dura 1:42"],
    ["error-corto", "Ese video dura 9 segundos"],
    ["error-pesado", "Ese video pesa 312 MB"],
    ["error-formato", "No pudimos leer ese video"],
  ])("%s: dice qué pasó", (caso, titulo) => {
    const archivo = ARCHIVOS_CON_ERROR[caso]!;
    expect(validarVideo(archivo)).not.toBeNull();
    expect(errorDeVideo(archivo)?.titulo).toBe(titulo);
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
