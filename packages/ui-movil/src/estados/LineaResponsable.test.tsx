import { render, screen } from "@testing-library/react-native";
import { temas, tipo } from "@clover/tokens";
import { LineaResponsable, TEXTO_RESPONSABLE } from "./LineaResponsable";
import { estilo } from "../utiles-prueba";

describe("LineaResponsable", () => {
  it("dice la línea obligatoria en el nivel legal", async () => {
    await render(<LineaResponsable />);
    const l = screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones");
    expect(estilo(l).fontSize).toBe(tipo.legal.tamano);
    expect(estilo(l).color).toBe(temas.claro.textoTerciario);
  });

  it("ninguna línea puede empezar con «·»: lleva espacio duro antes", () => {
    expect(TEXTO_RESPONSABLE.match(/\u00A0·/g)).toHaveLength(2);
    expect(TEXTO_RESPONSABLE).not.toContain(" ·");
  });
});
