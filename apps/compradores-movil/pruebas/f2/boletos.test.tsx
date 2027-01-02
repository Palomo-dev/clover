import { modulosQr } from "@clover/datos-compradores";
import { fireEvent, render, screen } from "@testing-library/react-native";
import C9Boletos from "@/pantallas/f2/C9Boletos";
import C10DetalleBoleto from "@/pantallas/f2/C10DetalleBoleto";
import C11Resultado from "@/pantallas/f2/C11Resultado";
import { ProveedorDePrueba } from "../utilidades";
import { parametros, relojDeLaHistoria, repoCon, routerMock } from "./ayuda";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("./ayuda").routerSimulado());

beforeEach(() => {
  relojDeLaHistoria();
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

describe("C9 · Boletos", () => {
  it("agrupa por rifa con estado y cuenta regresiva, y «Reclamar mi premio» abre C12", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C9Boletos />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("4 rifas · 4 boletos")).toBeTruthy();
    expect(screen.getByText("Reclama antes del 26/11/2027")).toBeTruthy();
    expect(screen.getByText("Próximos sorteos")).toBeTruthy();
    expect(screen.getByText("Ya se jugaron")).toBeTruthy();
    expect(screen.getByText("Faltan 46 días · Medellín")).toBeTruthy();
    expect(screen.getByText("Faltan 2 días · Manizales")).toBeTruthy();
    expect(screen.getByText("Ganó el 0076 · Boyacá")).toBeTruthy();
    await fireEvent.press(screen.getByText("Reclamar mi premio"));
    expect(routerMock().push).toHaveBeenCalledWith("/premio/b-0058");
  });

  it("un combo de nevera sin foto sale con los dibujos de sus premios, no con la lavadora de la categoría", async () => {
    const [primero] = await repoCon().boletos();
    const premios = ["Nevera Mabe 420 L", "Televisor Samsung 55"].map((nombre, i) => ({ id: `p${i}`, orden: i + 1, nombre, valor: 1_000_000 }));
    const rifa = { ...primero!.rifa, nombre: "Combo de cocina", categoria: "Electrodomésticos" as const, portada: undefined, esCombo: true, premios };
    await render(
      <ProveedorDePrueba repositorio={repoCon({ boletos: async () => [{ ...primero!, rifa }] })}>
        <C9Boletos />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByTestId(`foto-${rifa.id}`)).toBeTruthy();
  });

  it("cada rifa sale con la foto de su premio; sin foto, con el dibujo", async () => {
    const [primero, ...resto] = await repoCon().boletos();
    const boletos = [{ ...primero!, rifa: { ...primero!.rifa, portada: "https://fotos.ejemplo/premio.webp" } }, ...resto];
    await render(
      <ProveedorDePrueba repositorio={repoCon({ boletos: async () => boletos })}>
        <C9Boletos />
      </ProveedorDePrueba>,
    );
    expect(await screen.findAllByLabelText(`Foto de ${primero!.rifa.nombre}`)).toHaveLength(1);
  });

  it("filtra «Por sortear» sin recargar", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C9Boletos />
      </ProveedorDePrueba>,
    );
    await screen.findByText("4 rifas · 4 boletos");
    await fireEvent.press(screen.getByText("Por sortear"));
    expect(screen.queryByText("Reclamar mi premio")).toBeNull();
    expect(screen.getByText("iPhone 17 Pro")).toBeTruthy();
    expect(screen.queryByText("Televisor 55 pulgadas 4K")).toBeNull();
  });

  it("vacío con la línea de juego responsable, y error con reintento", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon({ boletos: async () => [] })}>
        <C9Boletos />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Aún no tienes boletos")).toBeTruthy();
    expect(screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones")).toBeTruthy();
  });

  it("error con «Intentar de nuevo»", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon({ boletos: async () => Promise.reject(new Error("red")) })}>
        <C9Boletos />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("No pudimos cargar tus boletos")).toBeTruthy();
    expect(screen.getByText("Intentar de nuevo")).toBeTruthy();
  });
});

describe("C10 · Detalle de boleto", () => {
  it("el QR del boleto se puede escanear: abre la dirección de ese boleto", async () => {
    parametros({ id: "b-0427" });
    const { boleto } = await repoCon().boleto("b-0427");
    const trazo = (texto: string) => modulosQr(texto)!.flatMap((f, y) => f.flatMap((negro, x) => (negro ? [`M${x} ${y}h1v1h-1z`] : []))).join("");
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C10DetalleBoleto />
      </ProveedorDePrueba>,
    );
    await fireEvent.press(await screen.findByLabelText(/Toca para ampliarlo$/));
    const esperado = trazo(`https://goclover.app/v/${boleto.codigoCorto ?? boleto.codigo}`);
    /* En el boleto y en grande. */
    expect(JSON.stringify(screen.toJSON()).split(esperado)).toHaveLength(3);
  });

  it("muestra el boleto, cómo se elige y «Verificar» abre C15 con el código", async () => {
    parametros({ id: "b-0427" });
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C10DetalleBoleto />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("CLV-0427-7KQ2")).toBeTruthy();
    expect(screen.getAllByText("0427").length).toBeGreaterThan(0);
    expect(screen.getByText("Cómo va la rifa")).toBeTruthy();
    expect(screen.getByText("Laura Restrepo")).toBeTruthy();
    expect(screen.getByText("C.C. *4821")).toBeTruthy();
    await fireEvent.press(screen.getByText("Verificar"));
    expect(routerMock().push).toHaveBeenCalledWith("/verificar/CLV-0427-7KQ2");
  });

  it("variante ganador: «Reclamar mi premio» y el resultado en la línea de tiempo", async () => {
    parametros({ id: "b-0058" });
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C10DetalleBoleto />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Premio mayor 4058, serie 117. Ganó el 0058.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Reclamar mi premio"));
    expect(routerMock().push).toHaveBeenCalledWith("/premio/b-0058");
  });
});

describe("C10 · El sorteo pasó a otro día", () => {
  it("dice el día nuevo, el motivo y tacha la fecha de antes", async () => {
    const base = repoCon();
    const uno = (await base.boletos()).find((b) => b.boleto.estado === "en_venta");
    if (!uno) throw new Error("El ejemplo ya no trae un boleto por sortear.");
    const rifa = {
      ...uno.rifa,
      fechaSorteo: "2027-01-02T23:00:00-05:00",
      cambioFecha: { antes: "2027-01-01T23:00:00-05:00", motivo: "El viernes 1 es festivo y la Lotería de Medellín juega el sábado" },
    };
    parametros({ boleto: uno.boleto.id, id: uno.boleto.id });
    await render(
      <ProveedorDePrueba repositorio={repoCon({ boleto: async () => ({ ...uno, rifa }), boletos: async () => [{ ...uno, rifa }] })}>
        <C10DetalleBoleto />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Tu sorteo pasa al sábado 2 de enero")).toBeTruthy();
    expect(screen.getByText("El viernes 1 es festivo y la Lotería de Medellín juega el sábado. Tu boleto sigue valiendo.")).toBeTruthy();
    expect(screen.getAllByText("01/01/2027", { includeHiddenElements: true }).length).toBeGreaterThan(0);
  });
});

describe("C9, C10 y C11 · Un premio entregado o un boleto que perdió", () => {
  const entregado = () => {
    const base = repoCon();
    const original = base.reclamo.bind(base);
    return repoCon({
      reclamo: async (id: string) => {
        const r = await original(id);
        return { ...r, pasos: { ...r.pasos, identidad: "hecho" }, entrega: { ...r.entrega, actaFirmada: true, recibido: true } } as Awaited<ReturnType<typeof original>>;
      },
    });
  };
  const pintar = async (ui: React.ReactElement, repo = entregado()) => {
    await render(<ProveedorDePrueba repositorio={repo}>{ui}</ProveedorDePrueba>);
  };

  it("«Tu boleto» dice cómo va la entrega, también en la línea de tiempo", async () => {
    const base = repoCon();
    const original = base.reclamo.bind(base);
    const cita = { fecha: "2027-01-20T09:00:00-05:00", franja: "Entre 09:00 y 12:00", acordada: true, actaFirmada: false, recibido: false };
    parametros({ id: "b-0058" });
    await pintar(
      <C10DetalleBoleto />,
      repoCon({
        reclamo: async (id: string) => {
          const r = await original(id);
          return { ...r, pasos: { identidad: "hecho", entrega: "hecho", declaracion: "pendiente" }, entrega: { ...r.entrega, ...cita } } as Awaited<ReturnType<typeof original>>;
        },
      }),
    );
    expect((await screen.findAllByText("Entrega el 20/01/2027, entre 09:00 y 12:00.")).length).toBe(2);
    expect(screen.queryByText(/Reclama tu premio antes/)).toBeNull();
  });

  it("la lista no pide reclamarlo otra vez", async () => {
    await pintar(<C9Boletos />);
    expect(await screen.findByText(/^Ganaste · /)).toBeTruthy();
    expect(screen.queryByText(/Reclama/)).toBeNull();
  });

  it("el resultado dice que ya lo entregaron", async () => {
    parametros({ id: "nevera-samsung-400" });
    await pintar(<C11Resultado />);
    expect(await screen.findByText("Ver mi premio")).toBeTruthy();
    expect(screen.getByText("Ya te lo entregaron. Guardamos el acta de la entrega.")).toBeTruthy();
    expect(screen.queryByText("Reclamar mi premio")).toBeNull();
  });

  it("un boleto que perdió no sigue «confirmando», aunque no venga el número que ganó", async () => {
    const base = repoCon();
    const uno = await base.boleto("b-0427");
    const { resultado: _, ...rifa } = uno.rifa;
    const perdido = { ...uno, rifa: { ...rifa, estado: "sorteada" as const, fechaSorteo: "2026-11-20T23:00:00-05:00" }, boleto: { ...uno.boleto, estado: "no_ganador" as const } };
    const repo = repoCon({ boletos: async () => [perdido] as never, boleto: async () => perdido as never });
    await pintar(<C9Boletos />, repo);
    expect(await screen.findByText(/^Esta vez no ganaste · /)).toBeTruthy();
    expect(screen.queryByText(/Confirmando/)).toBeNull();
    await screen.unmount();
    parametros({ id: "b-0427" });
    await pintar(<C10DetalleBoleto />, repo);
    expect(await screen.findByText("Esta vez no ganaste")).toBeTruthy();
    expect(screen.queryByText("Confirmando el resultado")).toBeNull();
  });
});

describe("C9 y C10 · Varios boletos en la misma rifa", () => {
  const conVarios = async (n: number) => {
    const base = repoCon();
    const uno = await base.boleto("b-0427");
    const lista = Array.from({ length: n }, (_, i) => ({ ...uno, boleto: { ...uno.boleto, id: `v-${i}`, numero: String(100 + i).padStart(4, "0"), codigo: `CLV-${100 + i}` } }));
    return repoCon({ boletos: async () => lista, boleto: async (id: string) => lista.find((b) => b.boleto.id === id) ?? uno });
  };

  it("la lista abre los que no caben con «+4 más»", async () => {
    await render(
      <ProveedorDePrueba repositorio={await conVarios(10)}>
        <C9Boletos />
      </ProveedorDePrueba>,
    );
    await fireEvent.press(await screen.findByText("+4 más"));
    await fireEvent.press(screen.getByLabelText("Abrir el boleto 0109"));
    expect(routerMock().push).toHaveBeenCalledWith("/boleto/v-9");
  });

  it("el detalle muestra todos los números y cambia de boleto al tocar uno o deslizar", async () => {
    parametros({ id: "v-0" });
    await render(
      <ProveedorDePrueba repositorio={await conVarios(10)}>
        <C10DetalleBoleto />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Boleto 1 de 10")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Ver el boleto 0107"));
    expect(screen.getByText("Boleto 8 de 10")).toBeTruthy();
    await fireEvent.press(screen.getByText("Verificar"));
    expect(routerMock().push).toHaveBeenCalledWith("/verificar/CLV-107");
    await fireEvent(screen.getByTestId("mis-boletos"), "momentumScrollEnd", { nativeEvent: { contentOffset: { x: 750 * 2, y: 0 } } });
    expect(screen.getByText("Boleto 3 de 10")).toBeTruthy();
  });

  it("con muchos boletos, el resto de los números se abre con «Ver los 30»", async () => {
    parametros({ id: "v-0" });
    await render(
      <ProveedorDePrueba repositorio={await conVarios(30)}>
        <C10DetalleBoleto />
      </ProveedorDePrueba>,
    );
    await fireEvent.press(await screen.findByText("Ver los 30"));
    expect(screen.getByLabelText("Ver el boleto 0129")).toBeTruthy();
  });
});

describe("C11 · Resultado del sorteo", () => {
  it("Laura gana con el 0058 y puede reclamar", async () => {
    parametros({ id: "nevera-samsung-400" });
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C11Resultado />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("¡Ganaste!")).toBeTruthy();
    expect(screen.getByText("Número ganador")).toBeTruthy();
    expect(screen.getByText("Tienes hasta el 26/11/2027 para empezar. Reclamar no tiene costo.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Reclamar mi premio"));
    expect(routerMock().push).toHaveBeenCalledWith("/premio/b-0058");
  });

  it("no ganador: sin invitar a comprar otra vez, con la evidencia a la vista", async () => {
    parametros({ id: "televisor-55-4k" });
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C11Resultado />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Esta vez no ganaste")).toBeTruthy();
    expect(screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones")).toBeTruthy();
    expect(screen.queryByText(/[Cc]omprar/)).toBeNull();
    await fireEvent.press(screen.getAllByText("Ver la evidencia")[0]!);
    expect(await screen.findByText("Resultado oficial")).toBeTruthy();
  });

  it.each([
    ["sin nueva fecha", undefined, /Se fija una nueva fecha y te avisamos\./, "Avisarme la nueva fecha"],
    ["con nueva fecha", "2026-12-09T23:00:00-05:00", /Se sortea de nuevo el 09\/12\/2026\./, /./],
  ])("si el número no se vendió, nadie ganó y el boleto sigue: %s", async (_, nuevaFecha, frase, boton) => {
    parametros({ id: "televisor-55-4k" });
    const base = repoCon();
    const original = base.resultado.bind(base);
    const resultado = async (id: string) => ({ ...(await original(id)), sinVender: nuevaFecha ? { nuevaFecha } : {} });
    await render(
      <ProveedorDePrueba repositorio={Object.assign(base, { resultado })}>
        <C11Resultado />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("No hubo ganador en este intento")).toBeTruthy();
    expect(screen.getByText(frase)).toBeTruthy();
    expect(screen.getByText("Número sorteado")).toBeTruthy();
    expect(screen.getByRole("button", { name: boton === "Avisarme la nueva fecha" ? boton : /Avisarme|Recordarme/ })).toBeTruthy();
    expect(screen.queryByText("Esta vez no ganaste")).toBeNull();
    expect(screen.queryByText(/coordina la entrega/)).toBeNull();
  });

  it("sin resultado: estamos confirmando", async () => {
    parametros({ id: "iphone-17-pro" });
    jest.setSystemTime(new Date("2026-12-02T23:40:00-05:00"));
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C11Resultado />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Estamos confirmando el resultado")).toBeTruthy();
  });
});
