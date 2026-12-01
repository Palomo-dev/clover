import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { color, familiaMovil } from "@clover/tokens";
import { GraficaBarras, resumirBarras } from "./GraficaBarras";
import { GraficaLinea, resumirLinea } from "./GraficaLinea";
import { techoRedondo } from "./graficas";
import { formatoPesos } from "./_comun";

// La máquina de pruebas está cargada: margen para renders lentos.
jest.setTimeout(30_000);

const oculto = { includeHiddenElements: true } as const;
/** react-native-svg guarda el color como ARGB entero. */
const argb = (hex: string) => (0xff000000 | Number.parseInt(hex.slice(1), 16)) >>> 0;

const ventas = [
  { etiqueta: "lu", valor: 40 },
  { etiqueta: "ma", valor: 52 },
  { etiqueta: "mi", valor: 38 },
  { etiqueta: "ju", valor: 61 },
  { etiqueta: "vi", valor: 120 },
  { etiqueta: "sá", valor: 96 },
  { etiqueta: "do", valor: 38 },
];

describe("escala", () => {
  it("redondea el techo del eje", () => {
    expect(techoRedondo(120)).toBe(200);
    expect(techoRedondo(96)).toBe(100);
    expect(techoRedondo(0)).toBe(1);
    expect(techoRedondo(32_000_000)).toBe(50_000_000);
  });
});

describe("GraficaBarras", () => {
  it("la gráfica es una imagen con el resumen de los datos como nombre", async () => {
    await render(<GraficaBarras titulo="Boletos vendidos por día" datos={ventas} resaltada={4} />);
    const img = screen.getByRole("image");
    expect(img.props.accessibilityLabel).toBe(
      "Boletos vendidos por día. Gráfica de barras con 7 datos. Mayor: vi, 120. Menor: mi, 38. Resaltado: vi, 120.",
    );
  });

  it("solo la resaltada va en verde, con borde tinta; las demás en gris", async () => {
    await render(<GraficaBarras titulo="Ventas" datos={ventas} resaltada={4} />);
    const verde = screen.getByTestId("barra-resaltada", oculto);
    expect(verde.props.fill.payload).toBe(argb(color.verdeTrebol));
    expect(verde.props.stroke.payload).toBe(argb(color.tinta));
    for (const i of [0, 1, 2, 3, 5, 6]) {
      expect(screen.getByTestId(`barra-${i}`, oculto).props.fill.payload).not.toBe(argb(color.verdeTrebol));
    }
  });

  it("ejes y valores van en Geist Mono", async () => {
    await render(<GraficaBarras titulo="Ventas" datos={ventas} resaltada={4} />);
    const arbol = JSON.stringify(screen.toJSON());
    expect(arbol).toContain(familiaMovil.monoMedio);
  });

  it("cambia a la vista en lista y vuelve", async () => {
    await render(<GraficaBarras titulo="Ventas" datos={ventas} resaltada={4} formato={(v) => `${v} boletos`} />);
    await fireEvent.press(screen.getByRole("button", { name: "Ver Ventas como lista" }));
    expect(screen.queryByRole("image", { name: /Gráfica de barras/ })).toBeNull();
    const dato = screen.getByText("120 boletos");
    expect(StyleSheet.flatten(dato.props.style).fontFamily).toBe(familiaMovil.monoMedio);
    expect(screen.getByLabelText("vi: 120 boletos, resaltado")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Ver Ventas como gráfica" }));
    expect(screen.getByRole("image", { name: /Gráfica de barras/ })).toBeTruthy();
  });

  it("con tabla oculta no hay botón de lista; con visible se ven dibujo y lista", async () => {
    const { rerender } = await render(<GraficaBarras titulo="Ventas" datos={ventas} tabla="oculta" />);
    expect(screen.queryByRole("button")).toBeNull();
    await rerender(<GraficaBarras titulo="Ventas" datos={ventas} tabla="visible" nombreEje="Día" nombreValor="Boletos" />);
    expect(screen.getByRole("image")).toBeTruthy();
    expect(screen.getByLabelText("lu: 40")).toBeTruthy();
  });

  it("dice cuando no hay datos", () => {
    expect(resumirBarras("Ventas", [], String)).toBe("Ventas. Sin datos todavía.");
  });
});

describe("GraficaLinea", () => {
  const series = [
    {
      nombre: "Vendidos",
      resaltada: true,
      puntos: [
        { etiqueta: "01/12", valor: 120 },
        { etiqueta: "08/12", valor: 310 },
        { etiqueta: "15/12", valor: 640 },
      ],
    },
    {
      nombre: "Meta",
      puntos: [
        { etiqueta: "01/12", valor: 200 },
        { etiqueta: "08/12", valor: 400 },
        { etiqueta: "15/12", valor: 600 },
      ],
    },
  ];

  it("resume cada serie en palabras", () => {
    expect(resumirLinea("Avance", series, String)).toBe(
      "Avance. Gráfica de línea con 2 series. Vendidos: de 120 (01/12) a 640 (15/12); máximo 640 (15/12). Meta: de 200 (01/12) a 600 (15/12); máximo 600 (15/12).",
    );
  });

  it("la serie resaltada va en verde y la otra no", async () => {
    await render(<GraficaLinea titulo="Avance" series={series} />);
    expect(screen.getByRole("image").props.accessibilityLabel).toMatch(/^Avance\. Gráfica de línea/);
    expect(screen.getByTestId("linea-resaltada", oculto).props.stroke.payload).toBe(argb(color.verdeTrebol));
    const otra = screen.getByTestId("linea-1", oculto);
    expect(otra.props.stroke.payload).not.toBe(argb(color.verdeTrebol));
    expect(otra.props.strokeDasharray).toBeDefined();
  });

  it("la lista muestra los valores en pesos con punto de miles", async () => {
    await render(
      <GraficaLinea
        titulo="Recaudo"
        formato={formatoPesos}
        tabla="visible"
        series={[{ nombre: "Recaudo", puntos: [{ etiqueta: "15/12", valor: 51_200_000 }] }]}
      />,
    );
    expect(screen.getByText("$ 51.200.000")).toBeTruthy();
  });
});
