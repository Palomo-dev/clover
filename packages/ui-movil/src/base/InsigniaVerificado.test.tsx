import { processColor } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { insigniaVerificado, insigniaVerificado16 } from "@clover/tokens/insignia";
import { InsigniaVerificado } from "./InsigniaVerificado";
import { Negativo } from "./tema";
import { Verificado } from "../rifa/Verificado";
import { Garantias } from "../rifa/Garantias";
import { Cabecera } from "../navegacion/Cabecera";
import { ElementoLista } from "../listas/ElementoLista";

type Nodo = { props: Record<string, unknown> };
type Raiz = { queryAll: (f: (n: Nodo) => boolean) => Nodo[] };
/** Los trazados del SVG (nodos nativos con `d`), en orden. */
const caminos = (raiz: unknown): Nodo[] =>
  (raiz as Raiz).queryAll((n) => typeof n.props.d === "string" && n.props.d !== "");
/** react-native-svg entrega los colores procesados: { type: 0, payload: ARGB }. */
const pintura = (c: string) => ({ type: 0, payload: processColor(c) });

describe("InsigniaVerificado (móvil)", () => {
  it("sola se anuncia como «Rifador verificado»", async () => {
    await render(<InsigniaVerificado testID="i" />);
    expect(screen.getByLabelText("Rifador verificado")).toBeTruthy();
  });

  it("decorativa no se anuncia", async () => {
    await render(<InsigniaVerificado decorativo testID="i" />);
    expect(screen.queryByLabelText("Rifador verificado")).toBeNull();
    expect(screen.getByTestId("i", { includeHiddenElements: true }).props.accessible).toBe(false);
  });

  it("tiene colores fijos también en negativo y usa la variante afinada a 16", async () => {
    await render(
      <Negativo>
        <InsigniaVerificado tamano={16} testID="a" />
        <InsigniaVerificado tamano={40} testID="b" />
      </Negativo>,
    );
    const [silueta16, chulo16] = caminos(screen.getByTestId("a", { includeHiddenElements: true }));
    expect(silueta16?.props.d).toBe(insigniaVerificado16.silueta);
    expect(silueta16?.props.fill).toEqual(pintura("#00B86B"));
    expect(chulo16?.props.stroke).toEqual(pintura("#000000"));
    const [silueta40] = caminos(screen.getByTestId("b", { includeHiddenElements: true }));
    expect(silueta40?.props.d).toBe(insigniaVerificado.silueta);
    expect(screen.getByTestId("b", { includeHiddenElements: true }).props.width).toBe(40);
  });
});

describe("dónde aparece la insignia (móvil)", () => {
  it("Verificado solo se anuncia como «Rifador verificado»", async () => {
    await render(<Verificado etiqueta="" />);
    expect(screen.getByLabelText("Rifador verificado")).toBeTruthy();
  });

  it("en Garantías la fila del rifador lleva la insignia y el premio no", async () => {
    await render(
      <Garantias
        items={[
          { clave: "rifador", titulo: "Rifador verificado", detalle: "Identidad y RUT" },
          { clave: "premio", titulo: "Premio verificado", detalle: "Factura" },
        ]}
      />,
    );
    const siluetas = caminos(screen.root).filter(
      (n) => n.props.d === insigniaVerificado.silueta,
    );
    expect(siluetas).toHaveLength(1);
  });

  it("cabecera y lista la ponen junto al nombre", async () => {
    await render(
      <>
        <Cabecera titulo="Motos del Valle S.A.S." verificado />
        <ElementoLista titulo="Motos del Valle S.A.S." detalle="Hola" verificado onPress={() => {}} />
      </>,
    );
    expect(screen.getByLabelText("Rifador verificado")).toBeTruthy();
    expect(screen.getByLabelText("Motos del Valle S.A.S., rifador verificado, Hola")).toBeTruthy();
  });
});
