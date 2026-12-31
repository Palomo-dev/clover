/** «Atrás» en el asistente va al paso anterior, aunque se haya abierto un borrador en un paso del medio. */
import { fireEvent, render, screen } from "@testing-library/react-native";
import { HOY_CREACION, crearRepositorioEjemplo } from "@clover/datos-rifadores";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ProveedorApp } from "@/estado/app";
import { ProveedorBorrador } from "@/estado/borrador";
import Sorteo from "../app/crear-rifa/sorteo";

jest.setTimeout(60_000);
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
const mockEn = { indice: 0 };
const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: () => true };
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({}),
  useNavigation: () => ({ getParent: () => null, getState: () => ({ index: mockEn.indice }), addListener: () => () => undefined }),
  useIsFocused: () => true,
  useFocusEffect: () => undefined,
  useSegments: () => [],
  get router() {
    return mockRouter;
  },
}));

it.each([
  [0, "sin otro paso debajo"],
  [1, "con el paso anterior debajo"],
])("índice %i: %s", async (indice) => {
  mockEn.indice = indice;
  jest.clearAllMocks();
  await render(
    <ProveedorRepositorio repositorio={crearRepositorioEjemplo({ latencia: 0 })}>
      <ProveedorApp altaInicial>
        <ProveedorBorrador hoy={HOY_CREACION}>
          <Sorteo />
        </ProveedorBorrador>
      </ProveedorApp>
    </ProveedorRepositorio>,
  );
  await fireEvent.press(await screen.findByRole("button", { name: /Paso anterior|Atrás|Volver/ }));
  if (indice) expect(mockRouter.back).toHaveBeenCalledTimes(1);
  else {
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenCalledWith("/crear-rifa/donde");
  }
});
