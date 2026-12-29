/** `expo-router` simulado para cuenta y comunidad. Uso: `jest.mock("expo-router", () => jest.requireActual("./simulado").fabrica());` */
import { configure } from "@testing-library/react-native";
import { useEffect } from "react";

configure({ asyncUtilTimeout: 20000 });
jest.setTimeout(120000);

const router = { push: jest.fn(), replace: jest.fn(), navigate: jest.fn(), back: jest.fn(), dismissAll: jest.fn(), canGoBack: jest.fn(() => true), setParams: jest.fn() };
const parametros: { actuales: Record<string, string> } = { actuales: {} };

export const fabrica = () => ({
  __estado: { router, parametros },
  router,
  useRouter: () => router,
  useSegments: () => [],
  usePathname: () => "/",
  useCanGoBack: () => true,
  useLocalSearchParams: () => parametros.actuales,
  useFocusEffect: (cb: () => void) => useEffect(cb, [cb]),
  useNavigation: () => ({ addListener: () => () => undefined, dispatch: jest.fn() }),
  useScrollToTop: jest.fn(),
  usePreventRemove: jest.fn(),
  useIsFocused: () => true,
  Redirect: () => null,
  Stack: { Screen: () => null },
});
