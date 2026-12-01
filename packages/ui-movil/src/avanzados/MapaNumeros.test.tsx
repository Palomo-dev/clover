import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { familiaMovil } from "@clover/tokens";
import { MapaNumeros, contarMapa, resumenMapa, type EstadoMapa } from "./MapaNumeros";

// La máquina de pruebas está cargada: margen para renders lentos.
jest.setTimeout(30_000);

const oculto = { includeHiddenElements: true } as const;

/** 1.000 números: 640 vendidos, 12 reservados y 348 libres. */
const estadosEjemplo = (): Record<string, EstadoMapa> => {
  const e: Record<string, EstadoMapa> = {};
  for (let i = 0; i < 640; i++) e[String((i * 389) % 1000).padStart(4, "0")] = "vendido";
  let r = 0;
  for (let n = 0; r < 12; n++) {
    const k = String(n).padStart(4, "0");
    if (!e[k]) {
      e[k] = "reservado";
      r++;
    }
  }
  return e;
};

describe("MapaNumeros", () => {
  it("el resumen textual se lee como en el diseño", () => {
    expect(resumenMapa(contarMapa(1000, estadosEjemplo()).general)).toBe("640 vendidos, 12 reservados, 348 libres");
    expect(resumenMapa({ vendido: 1, reservado: 0, ganador: 1, libre: 98 })).toBe("1 vendido, 0 reservados, 1 ganador, 98 libres");
  });

  it("muestra el resumen en mono y lo lee con el nombre del mapa", async () => {
    await render(<MapaNumeros total={1000} etiqueta="Mapa de números" estados={estadosEjemplo()} />);
    const resumen = screen.getByTestId("mapa-resumen");
    expect(resumen.props.accessibilityLabel).toBe("Mapa de números: 640 vendidos, 12 reservados, 348 libres");
    expect(StyleSheet.flatten(resumen.props.style).fontFamily).toBe(familiaMovil.monoMedio);
  });

  it("no es táctil celda por celda: sin alElegirBloque no hay botones", async () => {
    await render(<MapaNumeros total={1000} etiqueta="Mapa de números" estados={{ "0001": "vendido", "0002": "reservado" }} />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.getByLabelText("Números 0000 a 0099: 1 vendido, 1 reservado, 98 libres")).toBeTruthy();
  });

  it("con alElegirBloque cada bloque de 100 es un botón", async () => {
    const alElegirBloque = jest.fn();
    await render(<MapaNumeros total={1000} etiqueta="Mapa" estados={{ "0427": "ganador" }} alElegirBloque={alElegirBloque} />);
    expect(screen.getAllByRole("button")).toHaveLength(10);
    await fireEvent.press(screen.getByRole("button", { name: "Números 0400 a 0499: 0 vendidos, 0 reservados, 1 ganador, 99 libres" }));
    expect(alElegirBloque).toHaveBeenCalledWith("0400", "0499");
  });

  it("dibuja 1.000 celdas con pocos trayectos (nunca 1.000 vistas)", async () => {
    await render(<MapaNumeros total={1000} etiqueta="Mapa de números" estados={estadosEjemplo()} />);
    const ids = ["mapa-libre", "mapa-reservado", "mapa-vendido", "mapa-ganador"];
    const trayectos = ids.flatMap((id) => screen.queryAllByTestId(id, oculto));
    expect(trayectos.length).toBeLessThanOrEqual(40);
    const celdas = trayectos.reduce((s, t) => s + (String(t.props.d).match(/M/g)?.length ?? 0), 0);
    expect(celdas).toBe(1000);
  });

  it("ignora números fuera de rango", () => {
    expect(contarMapa(100, { "150": "vendido", "-1": "vendido", "05": "vendido" }).general.vendido).toBe(1);
  });
});
