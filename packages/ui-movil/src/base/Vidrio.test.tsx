import type * as ReactNative from "react-native";
import { Platform, StyleSheet, Text } from "react-native";
import { render, screen, waitFor } from "@testing-library/react-native";
import { componer, contraste, vidrio } from "@clover/tokens";
import { ContextoAjustes } from "./ajustes";
import { BotonIcono } from "./BotonIcono";
import { VELO_ANDROID, Vidrio, materialVidrio } from "./Vidrio";
import { useTema } from "./tema";

// jest-expo simula un iPhone con iOS 26; cada prueba decide si hay vidrio nativo.
let mockHayNativo = false;
jest.mock("expo-glass-effect", () => {
  const { View } = jest.requireActual<typeof ReactNative>("react-native");
  return { GlassView: View, isLiquidGlassAvailable: () => mockHayNativo, isGlassEffectAPIAvailable: () => mockHayNativo };
});

const enPlataforma = (os: typeof Platform.OS) => jest.replaceProperty(Platform, "OS", os);
afterEach(() => {
  jest.restoreAllMocks();
  mockHayNativo = false;
});

function Tinta() {
  return <Text>{useTema().textoTerciario}</Text>;
}

describe("Vidrio", () => {
  it("con «reducir transparencia» pasa a sólido con borde", async () => {
    await render(
      <ContextoAjustes.Provider value={{ transparenciaReducida: true }}>
        <Vidrio modo="oscuro" testID="v" />
      </ContextoAjustes.Provider>,
    );
    const s = StyleSheet.flatten(screen.getByTestId("v").props.style);
    expect(s.backgroundColor).toBe(vidrio.oscuro.solido);
    expect(s.borderWidth).toBe(1);
  });

  it("con iOS 26 usa el vidrio del sistema, salvo que se pida menos transparencia", () => {
    enPlataforma("ios");
    mockHayNativo = true;
    expect(materialVidrio(false, "claro")).toBe("nativo");
    expect(materialVidrio(true, "claro")).toBe("solido");
  });

  it("sin iOS 26 usa desenfoque, y en Android velo o sólido", () => {
    enPlataforma("ios");
    expect(materialVidrio(false, "claro")).toBe("desenfoque");
    jest.restoreAllMocks();
    enPlataforma("android");
    expect(materialVidrio(false, "oscuro")).toBe("translucido");
    expect(materialVidrio(false, "claro")).toBe("solido");
  });

  it("el velo de Android deja el blanco en AA sobre una foto blanca", () => {
    expect(contraste("#FFFFFF", componer([VELO_ANDROID], "#FFFFFF"))).toBeGreaterThanOrEqual(4.5);
  });

  it("sobre vidrio oscuro todo el texto es blanco", async () => {
    await render(<Vidrio modo="oscuro"><Tinta /></Vidrio>);
    await waitFor(() => expect(screen.getByText("#FFFFFF")).toBeTruthy());
  });

  it("el botón sobre video conserva su nombre y su área de 48", async () => {
    await render(<BotonIcono icono="compartir" etiqueta="Compartir" variante="sobre-video" />);
    const s = StyleSheet.flatten(screen.getByRole("button", { name: "Compartir" }).props.style);
    expect([s.width, s.height]).toEqual([48, 48]);
  });
});
