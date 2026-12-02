import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { insigniaVerificado, insigniaVerificado16, tamanosInsignia } from "@clover/tokens/insignia";
import { InsigniaVerificado } from "./InsigniaVerificado";
import { Verificado } from "../rifa/Verificado";
import { Garantias } from "../rifa/Garantias";
import { Cabecera } from "../navegacion/Cabecera";
import { ElementoLista } from "../listas/ElementoLista";
import { Negativo } from "./Negativo";

const caminos = (el: Element) => [...el.querySelectorAll("path")];

describe("InsigniaVerificado", () => {
  it("sola se anuncia como «Rifador verificado»", () => {
    render(<InsigniaVerificado />);
    expect(screen.getByRole("img", { name: "Rifador verificado" })).toHaveClass("cl-insignia-verificado");
  });

  it("es decorativa cuando el texto ya lo dice", () => {
    const { container } = render(<InsigniaVerificado decorativo />);
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("tiene colores fijos: sello Verde Trébol y chulo tinta, nunca currentColor ni blanco", () => {
    const { container } = render(
      <Negativo>
        <InsigniaVerificado tamano={24} />
      </Negativo>,
    );
    const [silueta, chulo] = caminos(container);
    expect(silueta).toHaveAttribute("fill", "#00B86B");
    expect(chulo).toHaveAttribute("stroke", "#000000");
    expect(chulo).toHaveAttribute("fill", "none");
    expect(container.innerHTML).not.toMatch(/currentColor|#fff/i);
  });

  it.each(tamanosInsignia)("mide %i px", (tamano) => {
    const { container } = render(<InsigniaVerificado tamano={tamano} />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("width", String(tamano));
    expect(svg).toHaveAttribute("height", String(tamano));
  });

  it("a 16 usa la variante afinada y desde 18 el dibujo base", () => {
    const a16 = render(<InsigniaVerificado tamano={16} />).container;
    expect(caminos(a16)[0]).toHaveAttribute("d", insigniaVerificado16.silueta);
    const a18 = render(<InsigniaVerificado tamano={18} />).container;
    expect(caminos(a18)[0]).toHaveAttribute("d", insigniaVerificado.silueta);
  });
});

describe("dónde aparece la insignia", () => {
  it("Verificado con texto la lleva decorativa; solo, se anuncia", () => {
    const { container } = render(<Verificado etiqueta="Rifador verificado" />);
    expect(container.querySelector(".cl-insignia-verificado")).toHaveAttribute("aria-hidden", "true");
    render(<Verificado soloIcono />);
    expect(screen.getByRole("img", { name: "Rifador verificado" })).toBeInTheDocument();
  });

  it("en Garantías, solo la fila del rifador cambia; las demás conservan su ícono de línea", () => {
    const { container } = render(
      <Garantias
        items={[
          { clave: "rifador", titulo: "Rifador verificado", detalle: "Identidad y RUT", icono: "verificado" },
          { clave: "premio", titulo: "Premio verificado", detalle: "Factura", icono: "premio" },
        ]}
      />,
    );
    const cajas = container.querySelectorAll(".cl-icono-caja");
    expect(cajas[0]?.querySelector(".cl-insignia-verificado")).not.toBeNull();
    expect(cajas[1]?.querySelector(".cl-insignia-verificado")).toBeNull();
    expect(cajas[1]?.querySelector(".cl-icono")).not.toBeNull();
  });

  it("la cabecera del chat la pone junto al nombre, decorativa si el subtítulo ya lo dice", () => {
    render(<Cabecera titulo="Motos del Valle S.A.S." subtitulo="Rifador verificado" verificado alVolver={() => {}} />);
    const titulo = screen.getByRole("heading", { name: /Motos del Valle/ });
    expect(titulo.querySelector(".cl-insignia-verificado")).toHaveAttribute("aria-hidden", "true");
  });

  it("la fila de la lista la anuncia junto al nombre", () => {
    render(<ElementoLista titulo="Motos del Valle S.A.S." detalle="¿El precio incluye matrícula?" verificado href="#c" />);
    const fila = screen.getByRole("link");
    expect(within(fila).getByRole("img", { name: "Rifador verificado" })).toBeInTheDocument();
  });
});
