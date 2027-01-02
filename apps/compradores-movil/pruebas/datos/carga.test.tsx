import { act, renderHook, waitFor } from "@testing-library/react-native";
import { useCarga } from "@/datos/repositorio";
import { crearRepoPrueba, ProveedorDePrueba } from "../utilidades";

jest.mock("expo-router", () => (jest.requireActual("../f1/routerSimulado") as { fabricaRouter: () => unknown }).fabricaRouter());

/** Cada pedido queda esperando hasta que la prueba lo conteste. */
async function conPedidos() {
  const pedidos: { que: string; responde: (v: string) => void }[] = [];
  const repositorio = crearRepoPrueba();
  const { result, rerender } = await renderHook(({ que }: { que: string }) => useCarga(() => new Promise<string>((responde) => pedidos.push({ que, responde })), [que]), {
    initialProps: { que: "todas" },
    wrapper: ({ children }) => <ProveedorDePrueba repositorio={repositorio}>{children}</ProveedorDePrueba>,
  });
  await waitFor(() => expect(pedidos).toHaveLength(1));
  return { pedidos, result, rerender };
}

describe("useCarga · el orden en que llegan las respuestas", () => {
  it("la que se pidió antes y llega después no tapa la nueva", async () => {
    const { pedidos, result } = await conPedidos();
    await act(async () => void result.current.refrescar());
    await act(async () => pedidos[1]!.responde("996 disponibles"));
    expect(result.current.datos).toBe("996 disponibles");
    await act(async () => pedidos[0]!.responde("1.000 disponibles"));
    expect(result.current.datos).toBe("996 disponibles");
  });

  it("si cambia el filtro mientras se refresca, manda lo del filtro nuevo", async () => {
    const { pedidos, result, rerender } = await conPedidos();
    await act(async () => pedidos[0]!.responde("todas"));
    await act(async () => void result.current.refrescar());
    await rerender({ que: "combos" });
    await waitFor(() => expect(pedidos.map((p) => p.que)).toEqual(["todas", "todas", "combos"]));
    await act(async () => pedidos[2]!.responde("combos"));
    await act(async () => pedidos[1]!.responde("todas otra vez"));
    expect(result.current.datos).toBe("combos");
  });
});
