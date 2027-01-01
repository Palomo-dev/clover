/** El acta contra el servidor: código errado, lo que falta y el borrador guardado en el celular. */
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ErrorRepositorio, crearRepositorioEjemplo } from "@clover/datos-rifadores";
import { useState } from "react";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ActaPasos, loQueFaltaEnActa, type TextosActa } from "@/flujos/f6/ActaPasos";
import { ACTA_VACIA, borrarActas, leerActa, useActa, type BorradorActa } from "@/flujos/f6/borradorActa";
import { TEXTO_FALTA } from "@/flujos/f6/logica";
import { Texto } from "@/locales";

// eslint-disable-next-line @typescript-eslint/no-require-imports -- mock oficial de la librería
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-router", () => ({ router: { back: jest.fn(), canGoBack: () => false }, useFocusEffect: () => undefined, useIsFocused: () => true, useSegments: () => ["rifa"] }));
const mockDisco = new Map<string, string>();
jest.mock("expo-file-system", () => {
  const ruta = (p: unknown[]) => p.join("/");
  return {
    Paths: { cache: "cache", document: "doc" },
    File: class {
      uri: string;
      constructor(...p: unknown[]) {
        this.uri = ruta(p);
      }
      get exists() {
        return mockDisco.has(this.uri);
      }
      create() {
        mockDisco.set(this.uri, "");
      }
      writeSync(t: string) {
        mockDisco.set(this.uri, t);
      }
      textSync() {
        return mockDisco.get(this.uri) ?? "";
      }
      delete() {
        mockDisco.delete(this.uri);
      }
    },
    Directory: class {
      uri: string;
      constructor(...p: unknown[]) {
        this.uri = ruta(p);
      }
      get exists() {
        return [...mockDisco.keys()].some((k) => k.startsWith(this.uri));
      }
      create() {}
      delete() {
        for (const k of [...mockDisco.keys()]) if (k.startsWith(this.uri)) mockDisco.delete(k);
      }
    },
  };
});

const T: TextosActa = {
  corto: "Paola", ganador: "Paola Vélez", entrega: "Marcela Ruiz", empresa: "Marcela Ruiz", nit: "", premioCorto: "el premio", premio: "Portátil", vehiculo: false,
  rifaId: "RF-00208", nivel: "Verificada por Clover", fecha: "31/01/2027", ciudad: "Medellín", plazo: "hasta 5 días hábiles",
};
const foto = { nombre: "a.jpg", hora: "10:00", estado: "lista" as const, referencia: "ARC-1" };
const firma = { firma: { trazos: ["M0 0 L90 90"], ancho: 100, alto: 100 }, hora: "10:00" } as unknown as NonNullable<BorradorActa["firmas"]["entrega"]>;
const COMPLETA: BorradorActa = { ...ACTA_VACIA, permisoFotos: true, fotos: { premio: foto, tarjeta: foto }, firmas: { entrega: firma, recibe: firma }, declaro: true, cedulaVista: true };

function Acta({ onRegistrar }: { onRegistrar: () => Promise<void> }) {
  const [b, setB] = useState(COMPLETA);
  return (
    <ProveedorRepositorio repositorio={crearRepositorioEjemplo()}>
      <ActaPasos t={T} b={b} cambiar={(c) => setB((x) => ({ ...x, ...(typeof c === "function" ? c(x) : c) }))} servidor={{ pideCodigo: true, exigePapel: true, declaracionLista: true }} pasoInicial={3} onSalir={() => undefined} onRegistrar={onRegistrar} />
    </ProveedorRepositorio>
  );
}
const registrarYConfirmar = async () => {
  await fireEvent.press(screen.getByRole("button", { name: "Registrar la entrega" }));
  await screen.findByText("¿Registrar la entrega?");
  await fireEvent.press(screen.getAllByText("Registrar la entrega")[0] as never);
};

describe("el código de quien ganó", () => {
  it("sin código no se registra y el campo lo dice", async () => {
    const registrar = jest.fn(() => Promise.resolve());
    await render(<Acta onRegistrar={registrar} />);
    await fireEvent.press(screen.getByRole("button", { name: "Registrar la entrega" }));
    expect(screen.queryByText("¿Registrar la entrega?")).toBeNull();
    expect(registrar).not.toHaveBeenCalled();
    expect(screen.getByText(TEXTO_FALTA.codigo)).toBeTruthy();
  });

  it("errado: el mensaje del servidor queda en el campo hasta que se corrige", async () => {
    const mensaje = "El código no coincide. Te quedan 4 intentos.";
    const registrar = jest.fn(() => Promise.reject(new ErrorRepositorio("invalido", mensaje, "CODIGO_INVALIDO")));
    await render(<Acta onRegistrar={registrar} />);
    await fireEvent.changeText(screen.getByLabelText("Código de Paola"), "aaaa 1111");
    await registrarYConfirmar();
    expect(await screen.findByText(mensaje)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText(/^Código de Paola/), "BBBB-2222");
    expect(screen.queryByText(mensaje)).toBeNull();
  });

  it("solo hace falta si el servidor lo pide, igual que el papel del premio", () => {
    const sinPapel = { ...COMPLETA, fotos: { premio: foto } };
    expect(loQueFaltaEnActa(sinPapel, { pideCodigo: true, exigePapel: true })).toEqual(["tarjeta", "codigo"]);
    expect(loQueFaltaEnActa(sinPapel, { pideCodigo: false, exigePapel: false })).toEqual([]);
  });
});

describe("el borrador del acta", () => {
  function Guardar({ clave, cambio }: { clave: string; cambio: Partial<BorradorActa> }) {
    const { b, cambiar } = useActa(clave);
    return <Texto onPress={() => cambiar(cambio)}>{b.guardado ? "guardado" : "vacío"}</Texto>;
  }
  it("queda en el celular sin el código, y al cerrar sesión se borra", async () => {
    await render(<Guardar clave="RF-1" cambio={{ codigo: "SECRETO-1", declaro: true }} />);
    await fireEvent.press(screen.getByText("vacío"));
    expect(screen.getByText("guardado")).toBeTruthy();
    const escrito = [...mockDisco.values()].join();
    expect(escrito).toContain('"declaro":true');
    expect(escrito).not.toContain("SECRETO-1");
    borrarActas();
    expect(mockDisco.size).toBe(0);
    expect(leerActa("RF-1")).toBeNull();
  });
});
