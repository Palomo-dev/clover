import { render, screen } from "@testing-library/react-native";
import { AVISOS_CHAT, ocultarContactos } from "@clover/datos-rifadores";
import { AvisoBloqueo, Burbuja } from "@/flujos/f7/chat";
import { avisosDe, detectarContactos, errorContacto, partesDeMensaje, promesaEn, textoPlano } from "@/flujos/f7/ocultos";
import { datosArchivo, validarVideo } from "@/flujos/f7/archivo";
import { partirCambio } from "@/flujos/f7/comun";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

function Mensaje({ texto }: { texto: string }) {
  const f = ocultarContactos(texto);
  const partes = partesDeMensaje(f.texto, f.avisos, texto);
  return (
    <>
      <Burbuja tipo="propia" partes={partes} hora="09:40" />
      {avisosDe(partes).map((a) => (
        <AvisoBloqueo key={a} aviso={a} />
      ))}
    </>
  );
}

describe("bloqueo de teléfonos y enlaces de pago (R23)", () => {
  it("oculta un teléfono y muestra su aviso fijo", async () => {
    await render(<Mensaje texto="Si prefieres, llámame al 300 000 0000" />);
    expect(screen.getByText("Teléfono oculto")).toBeTruthy();
    expect(screen.getByText(AVISOS_CHAT.telefono)).toBeTruthy();
    expect(screen.queryByText(/300 000 0000/)).toBeNull();
    expect(screen.queryByText(AVISOS_CHAT["enlace-pago"])).toBeNull();
  });

  it("oculta un enlace de pago y muestra su aviso fijo", async () => {
    await render(<Mensaje texto="Paga más barato aquí: pagafacil.co/mt03 ¿Te sirve?" />);
    expect(screen.getByText("Enlace oculto")).toBeTruthy();
    expect(screen.getByText(AVISOS_CHAT["enlace-pago"])).toBeTruthy();
    expect(screen.queryByText(/pagafacil/)).toBeNull();
  });

  it("distingue teléfono y enlace en el mismo mensaje, en orden", () => {
    const original = "Escríbeme al 3001234567 o paga en www.pagos-rapidos.com/x";
    const f = ocultarContactos(original);
    const partes = partesDeMensaje(f.texto, f.avisos, original);
    expect(partes.filter((p) => p.tipo === "oculto").map((p) => (p.tipo === "oculto" ? p.aviso : null))).toEqual(["telefono", "enlace-pago"]);
    expect(textoPlano(partes)).toBe("Escríbeme al Teléfono oculto o paga en Enlace oculto");
  });

  it("no oculta montos, fechas ni números de boleto", () => {
    expect(detectarContactos("Boleto a $ 80.000. Sorteo el 15/01/2027. Ya compré el 0427.")).toEqual([]);
  });

  it("da el error de formulario del canal y detecta promesas", () => {
    const mensajes = { telefono: "Quita el número de teléfono.", "enlace-pago": "Quita el enlace." };
    expect(errorContacto("Llámanos al 300 000 0000", mensajes)).toBe("Quita el número de teléfono.");
    expect(errorContacto("Van 640 boletos vendidos de 1.000.", mensajes)).toBeNull();
    expect(promesaEn("Con nosotros aquí sí ganas.")).toBe("aquí sí ganas");
  });
});

describe("archivo de video (R20)", () => {
  it("rechaza con el texto exacto del diseño", () => {
    expect(validarVideo({ nombre: "a.mp4", ancho: 1920, alto: 1080 })).toBe("Este video es horizontal. Clover solo publica videos verticales (9:16).");
    expect(validarVideo({ nombre: "a.mp4", ancho: 1080, alto: 1920, duracionMs: 102000 })).toBe("El video dura 01:42. El máximo es 01:00.");
    expect(validarVideo({ nombre: "a.mp4", ancho: 1080, alto: 1920, duracionMs: 9000 })).toBe("El video dura 00:09. El mínimo es 00:15.");
    expect(validarVideo({ nombre: "a.mov", ancho: 1080, alto: 1920, duracionMs: 30000, bytes: 312 * 1024 * 1024 })).toBe("El video pesa 312 MB. El máximo es 200 MB.");
    expect(validarVideo({ nombre: "a.avi" })).toBe("No podemos leer este archivo. Usa un video MP4 o MOV.");
  });

  it("acepta un video vertical válido y pinta sus datos en mono", () => {
    const a = { nombre: "moto-mt03-presentacion.mp4", ancho: 1080, alto: 1920, duracionMs: 30000, bytes: 48 * 1024 * 1024 };
    expect(validarVideo(a)).toBeNull();
    expect(datosArchivo(a)).toBe("00:30 · 48 MB · 1080 × 1920");
  });
});

describe("hoja de antes y después", () => {
  it("subraya solo lo nuevo", () => {
    expect(partirCambio("Así es la Yamaha MT-03 2027 que rifamos.", "Así es la Yamaha MT-03 2027 que rifamos. Sorteo el 15/01/2027.")).toEqual({
      igual: "Así es la Yamaha MT-03 2027 que rifamos. ",
      nuevo: "Sorteo el 15/01/2027.",
    });
  });
});
