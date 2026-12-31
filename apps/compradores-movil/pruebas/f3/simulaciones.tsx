/**
 * Simulaciones del flujo 3: expo-router (navegación y parámetros), permisos y selector de fotos.
 * Se importa ANTES que las pantallas en cada prueba.
 */
import { configure } from "@testing-library/react-native";
import { type ReactNode } from "react";

export const mockParams: Record<string, string> = {};
export const mockRouter = {
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  navigate: jest.fn(),
  setParams: jest.fn(),
  canGoBack: jest.fn(() => true),
};
export const mockPermiso = { estado: "sin_preguntar", solicitar: jest.fn(async () => "concedido") };

jest.mock("expo-router", () => ({
  router: mockRouter,
  useSegments: () => [],
  useLocalSearchParams: () => mockParams,
  usePathname: () => "/",
  useCanGoBack: () => true,
  useIsFocused: () => true,
  useFocusEffect: (cb: () => void) => jest.requireActual("react").useEffect(cb, [cb]),
  Redirect: () => null,
  useNavigation: () => ({ addListener: () => () => undefined }),
}));

jest.mock("@/permisos/permisos", () => {
  const { Text, Pressable } = jest.requireActual("react-native");
  return {
    usePermiso: () => ({ estado: mockPermiso.estado, solicitar: mockPermiso.solicitar, refrescar: jest.fn(async () => undefined), abrirAjustes: jest.fn() }),
    abrirAjustesTelefono: jest.fn(),
    obtenerUbicacion: jest.fn(async () => null),
    PermisoPrevio: ({ titulo, onPermitir }: { titulo?: string; onPermitir: () => void }) => (
      <Pressable onPress={onPermitir} accessibilityRole="button">
        <Text>{titulo}</Text>
      </Pressable>
    ),
    PermisoNegado: ({ titulo }: { titulo?: string }): ReactNode => <Text>{titulo}</Text>,
  };
});

jest.mock("expo-image-picker", () => ({
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: "file:///foto.jpg", mimeType: "image/jpeg", fileSize: 1000 }] })),
}));

// La máquina de integración es lenta: cada prueba monta una pantalla completa.
jest.setTimeout(120000);
configure({ asyncUtilTimeout: 20000 });

/** Limpia parámetros y llamadas entre pruebas. */
export function reiniciar(params: Record<string, string> = {}) {
  Object.keys(mockParams).forEach((k) => Reflect.deleteProperty(mockParams, k));
  Object.assign(mockParams, params);
  mockRouter.push.mockClear();
  mockRouter.back.mockClear();
  mockRouter.replace.mockClear();
  mockRouter.setParams.mockClear();
  mockPermiso.estado = "sin_preguntar";
}
