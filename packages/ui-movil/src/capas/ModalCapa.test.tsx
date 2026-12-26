import { act, render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Text } from "react-native";
import { conSelector, ModalCapa } from "./ModalCapa";

type Avisos = { visible?: boolean; onShow?: (e: unknown) => void; onDismiss?: () => void; children?: ReactNode; testID?: string };
/** Lo que recibe cada `Modal`: aquí se avisa a mano lo que iOS avisaría (se mostró, se fue). */
const mockModales: Record<string, Avisos> = {};
jest.mock("react-native/Libraries/Modal/Modal", () => ({
  __esModule: true,
  default: (props: Avisos) => {
    mockModales[props.testID ?? ""] = props;
    return props.visible ? props.children : null;
  },
}));
const mostrada = (id: string) => act(async () => mockModales[id]!.onShow?.({}));
const seFue = (id: string) => act(async () => mockModales[id]!.onDismiss?.());
const esperar = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

function Dos({ cual }: { cual: "a" | "b" | null }) {
  return (
    <>
      <ModalCapa testID="a" visible={cual === "a"}>
        <Text>Hoja A</Text>
      </ModalCapa>
      <ModalCapa testID="b" visible={cual === "b"}>
        <Text>Hoja B</Text>
      </ModalCapa>
    </>
  );
}

describe("ModalCapa en iOS", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it("la segunda hoja espera a que la primera termine de irse", async () => {
    await render(<Dos cual="a" />);
    expect(screen.getByText("Hoja A")).toBeTruthy();
    await mostrada("a");
    await screen.rerender(<Dos cual="b" />);
    expect(screen.queryByText("Hoja A")).toBeNull();
    expect(screen.queryByText("Hoja B")).toBeNull();
    await seFue("a");
    expect(screen.getByText("Hoja B")).toBeTruthy();
  });

  it("si iOS no avisa que se fue, la siguiente abre igual", async () => {
    await render(<Dos cual="a" />);
    await mostrada("a");
    await screen.rerender(<Dos cual="b" />);
    await esperar(900);
    expect(screen.getByText("Hoja B")).toBeTruthy();
  });

  it("la cámara no se abre mientras una hoja se cierra", async () => {
    await render(<Dos cual="a" />);
    await mostrada("a");
    const abrir = jest.fn(() => Promise.resolve("foto"));
    await screen.rerender(<Dos cual={null} />);
    const pedida = conSelector(abrir);
    await esperar(200);
    expect(abrir).not.toHaveBeenCalled();
    await seFue("a");
    await esperar(700);
    expect(abrir).toHaveBeenCalledTimes(1);
    await expect(pedida).resolves.toBe("foto");
  });
});
