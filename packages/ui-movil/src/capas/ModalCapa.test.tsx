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

  it("un aviso y la hoja de abajo se cierran juntos: primero el aviso, después la hoja", async () => {
    const Hoja = ({ abierta }: { abierta: boolean }) => (
      <ModalCapa testID="hoja" visible={abierta}>
        <ModalCapa testID="aviso" visible={abierta}>
          <Text>Aviso</Text>
        </ModalCapa>
      </ModalCapa>
    );
    await render(<Hoja abierta />);
    await mostrada("hoja");
    await mostrada("aviso");
    await screen.rerender(<Hoja abierta={false} />);
    expect(mockModales.aviso!.visible).toBe(false);
    expect(mockModales.hoja!.visible).toBe(true);
    await seFue("aviso");
    expect(mockModales.hoja!.visible).toBe(false);
  });

  it("otra hoja espera a que se vayan el aviso y la hoja de abajo", async () => {
    const Tres = ({ cual }: { cual: "a" | "b" }) => (
      <>
        <ModalCapa testID="hoja" visible={cual === "a"}>
          <ModalCapa testID="aviso" visible={cual === "a"} />
        </ModalCapa>
        <ModalCapa testID="otra" visible={cual === "b"} />
      </>
    );
    await render(<Tres cual="a" />);
    await mostrada("hoja");
    await mostrada("aviso");
    await screen.rerender(<Tres cual="b" />);
    expect(mockModales.otra!.visible).toBe(false);
    await seFue("aviso");
    expect(mockModales.hoja!.visible).toBe(false);
    expect(mockModales.otra!.visible).toBe(false);
    await seFue("hoja");
    expect(mockModales.otra!.visible).toBe(true);
  });

  it("si solo se cierra la hoja, el aviso que tiene encima se va primero", async () => {
    const Hoja = ({ abierta }: { abierta: boolean }) => (
      <ModalCapa testID="hoja" visible={abierta}>
        <ModalCapa testID="aviso" visible>
          <Text>Aviso</Text>
        </ModalCapa>
      </ModalCapa>
    );
    await render(<Hoja abierta />);
    await mostrada("hoja");
    await mostrada("aviso");
    await screen.rerender(<Hoja abierta={false} />);
    expect(mockModales.hoja!.visible).toBe(true);
    // Aunque iOS no avise que el aviso se fue.
    await esperar(900);
    expect(mockModales.hoja!.visible).toBe(false);
    await seFue("hoja");
    await screen.rerender(<Hoja abierta />);
    expect(screen.getByText("Aviso")).toBeTruthy();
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
