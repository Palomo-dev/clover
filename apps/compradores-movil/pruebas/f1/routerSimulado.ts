/**
 * `expo-router` simulado para las pruebas del flujo 1. Sin imports: se carga dentro de `jest.mock`.
 * Uso: jest.mock("expo-router", () => (jest.requireActual("./routerSimulado") as { fabricaRouter: () => unknown }).fabricaRouter());
 */
export function fabricaRouter() {
  const r = {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    navigate: jest.fn(),
    dismissAll: jest.fn(),
    canGoBack: jest.fn(() => true),
    canDismiss: jest.fn(() => true),
  };
  return {
    router: r,
    useRouter: () => r,
    useLocalSearchParams: jest.fn(() => ({})),
    useNavigation: () => ({ addListener: jest.fn(() => () => undefined), dispatch: jest.fn() }),
    useScrollToTop: jest.fn(),
    usePreventRemove: jest.fn(),
    useIsFocused: () => true,
    Redirect: () => null,
  };
}
