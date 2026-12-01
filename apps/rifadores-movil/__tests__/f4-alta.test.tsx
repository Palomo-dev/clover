import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { crearRepositorioEjemplo, REGLAS } from "@clover/datos-rifadores";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ProveedorApp } from "@/estado/app";
import { reiniciarAlta } from "@/flujos/f4/estado";
import { fechaSaludo, textoCupo } from "@/flujos/f4/inicio";
import { RECORRIDO_F4 } from "@/flujos/f4/recorrido";
import { armarReglas, calcularEjemplo } from "@/flujos/f4/reglas";
import { digitoVerificacion, formatearCuenta, validarNitAlta, validarRegistro, type FormularioRegistro } from "@/flujos/f4/validar";
import Inicio from "../app/(pestanas)/inicio";
import Bienvenida from "../app/alta/bienvenida";
import Codigo from "../app/alta/codigo";
import Estado from "../app/alta/estado";
import Verificacion from "../app/alta/verificacion/index";
import DatosBancarios from "../app/cuenta/datos-bancarios";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);

// La máquina de revisión va cargada: el primer render arma todo el árbol de módulos.
jest.setTimeout(60_000);

const mockParams: { current: Record<string, string> } = { current: {} };
const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  navigate: jest.fn(),
  canGoBack: () => true,
  canDismiss: () => false,
  dismissAll: jest.fn(),
  dismissTo: jest.fn(),
};
jest.mock("expo-router", () => ({
  router: mockRouter,
  useLocalSearchParams: () => mockParams.current,
  useNavigation: () => ({ addListener: () => () => undefined, dispatch: jest.fn(), isFocused: () => true }),
}));

function Envoltura({ children }: { children: ReactNode }) {
  return (
    <ProveedorRepositorio repositorio={crearRepositorioEjemplo({ latencia: 0 })}>
      <ProveedorApp>{children}</ProveedorApp>
    </ProveedorRepositorio>
  );
}

async function pintar(ui: ReactNode, params: Record<string, string> = {}) {
  mockParams.current = params;
  await render(<Envoltura>{ui}</Envoltura>);
}

beforeEach(() => {
  reiniciarAlta();
  jest.clearAllMocks();
});

describe("R1 · Bienvenida", () => {
  it("dice las seis reglas con las cifras del repositorio", async () => {
    await pintar(<Bienvenida />);
    expect(await screen.findByText("Seis reglas para cada rifa")).toBeTruthy();
    expect(screen.getByText(/Pagas por adelantado el 14 % del total de boletos que emites\./)).toBeTruthy();
    expect(screen.getByText(/El premio vale al menos el 40 % de ese total\./)).toBeTruthy();
    expect(screen.getByText(/Puedes enviar a revisión máximo 2 rifas al mes\./)).toBeTruthy();
    expect(screen.getByText(/El sorteo es a más de 30 días desde que creas la rifa\./)).toBeTruthy();
    expect(screen.getByText("Ten a mano")).toBeTruthy();
    expect(screen.getByText("Crear cuenta")).toBeTruthy();
  });

  it("calcula el ejemplo de la moto como en el diseño", async () => {
    await pintar(<Bienvenida />);
    expect(await screen.findByText("$ 80.000.000")).toBeTruthy();
    expect(screen.getByText("$ 11.200.000")).toBeTruthy();
    expect(screen.getByText("$ 32.000.000")).toBeTruthy();
    expect(screen.getByText(/te devolvemos \$ 1\.120\.000\./)).toBeTruthy();
  });

  it("en modo lectura no muestra «Ten a mano» ni la franja", async () => {
    await pintar(<Bienvenida />, { modo: "lectura" });
    expect(await screen.findByText("Reglas de una rifa")).toBeTruthy();
    expect(screen.queryByText("Ten a mano")).toBeNull();
    expect(screen.queryByText("Crear cuenta")).toBeNull();
  });

  it("las reglas cambian si cambian los porcentajes (nunca fijos)", () => {
    const otras = { ...REGLAS, porcentajes: { ...REGLAS.porcentajes, derechos: { valor: 12.5, origen: "ley" as const } } };
    const r = armarReglas(otras)[0]!;
    expect(r.partes).toContainEqual({ cifra: "12,5 %" });
    expect(calcularEjemplo(otras).derechos).toBe(10_000_000);
  });
});

describe("R2 · validaciones", () => {
  const base: FormularioRegistro = {
    medio: "correo",
    correo: "andres.gomez@ejemplo",
    celular: "",
    tipo: null,
    razonSocial: "",
    nit: "",
    representante: "",
    cedulaRepresentante: "",
    nombreCompleto: "",
    cedula: "",
    certificado: false,
    mayor: false,
    terminos: false,
    datos: false,
  };

  it("da los mensajes exactos del diseño", () => {
    const e = validarRegistro(base);
    expect(e.contacto).toBe("Revisa el correo. Debe verse así: nombre@empresa.com");
    expect(e.tipo).toBe("Elige si rifas como persona natural o jurídica.");
    expect(e.mayor).toBe("Confirma que eres mayor de 18 años para seguir.");
    const j = validarRegistro({ ...base, tipo: "juridica" });
    expect(j.certificado).toBe("Sube el certificado de Cámara de Comercio.");
    expect(j.nit).toBe("Escribe el NIT.");
  });

  it("revisa el dígito de verificación del NIT (salvo el marcador del diseño)", () => {
    expect(digitoVerificacion("800197268")).toBe(4);
    expect(validarNitAlta("800.197.268-4")).toBeNull();
    expect(validarNitAlta("800.197.268-1")).toBe("El dígito de verificación no corresponde a este NIT. Revísalo.");
    expect(validarNitAlta("900.000.000-0")).toBeNull();
    expect(validarNitAlta("9000")).toMatch(/^Revisa el NIT/);
  });

  it("agrupa el número de cuenta de a cuatro", () => {
    expect(formatearCuenta("000000004321")).toBe("0000 0000 4321");
  });
});

describe("R2.1 · Código", () => {
  it("avisa los intentos que quedan si el código no coincide", async () => {
    await pintar(<Codigo />);
    await fireEvent.changeText(screen.getByLabelText("Código de verificación"), "000000");
    expect(await screen.findByText(/El código no coincide\. Te quedan 2 intentos\./)).toBeTruthy();
  });
});

describe("R3.0 · Verificación", () => {
  it("no deja enviar hasta tener los cuatro pasos", async () => {
    await pintar(<Verificacion />);
    expect(await screen.findByText("Completa los cuatro pasos para enviar.")).toBeTruthy();
    expect(screen.getByLabelText("Selfie con prueba de vida: Primero da la autorización")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Enviar" }).props.accessibilityState.disabled).toBe(true);
  });
});

describe("R4 · Estado de la verificación", () => {
  it("Aprobada, con la línea de tiempo del alta", async () => {
    await pintar(<Estado />, { variante: "aprobada" });
    expect(await screen.findByText("Identidad verificada")).toBeTruthy();
    expect(screen.getByText("Andrés Gómez quedó verificado como representante legal de Motos del Valle S.A.S.")).toBeTruthy();
    expect(screen.getAllByText("03/03/2025 · 10:42")).toHaveLength(2);
  });

  it("En revisión manual por videollamada", async () => {
    await pintar(<Estado />, { variante: "videollamada" });
    expect(await screen.findByText("06/03/2025 · 18:00")).toBeTruthy();
    expect(screen.getByText(/Te escribimos a andres\.gomez@ejemplo\.com para agendarla\./)).toBeTruthy();
  });

  it("Rechazada: motivo y botón de cada caso del catálogo", async () => {
    await pintar(<Estado />, { variante: "rechazada", motivo: "selfie" });
    expect(await screen.findByText("La selfie no coincide con la foto de tu cédula.")).toBeTruthy();
    expect(screen.getByText("Repetir la selfie")).toBeTruthy();
  });
});

describe("R5 · Datos bancarios", () => {
  it("bloquea «Guardar» si la cuenta no es del titular verificado", async () => {
    await pintar(<DatosBancarios />, { desde: "alta", variante: "titular" });
    expect(await screen.findByText("La cuenta no está a nombre de Motos del Valle S.A.S.")).toBeTruthy();
    expect(screen.getByText(/La certificación dice que el titular es Andrés Gómez\./)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar" }).props.accessibilityState.disabled).toBe(true);
  });

  it("muestra el titular con su NIT", async () => {
    await pintar(<DatosBancarios />, { desde: "alta" });
    expect(await screen.findByText("NIT 900.000.000-0")).toBeTruthy();
    expect(screen.getByText(/Tu cuenta bancaria/)).toBeTruthy();
  });
});

describe("R6 · Inicio", () => {
  it("pinta ventas, cupo, la rifa activa y los pendientes desde los datos", async () => {
    await pintar(<Inicio />, { variante: "hoy" });
    expect(await screen.findByText("Hola, Motos del Valle")).toBeTruthy();
    expect(screen.getByText("Lunes 30/11/2026")).toBeTruthy();
    expect(screen.getByText("38 boletos")).toBeTruthy();
    expect(screen.getByText("$ 3.040.000")).toBeTruthy();
    expect(screen.getByText(/Te queda 1 rifa en noviembre/)).toBeTruthy();
    expect(screen.getByText("640 de 1.000 boletos · 64 %")).toBeTruthy();
    expect(screen.getByText("$ 51.200.000")).toBeTruthy();
    expect(screen.getByText("342")).toBeTruthy();
    expect(screen.getByText(/Faltan 46 días/)).toBeTruthy();
    expect(screen.getByText(/Responde 4 preguntas sobre la moto/)).toBeTruthy();
    expect(screen.getByText(/Tienes 8 mensajes sin leer/)).toBeTruthy();
    expect(screen.getByText("Tu video «Prueba de manejo en Cali» está en revisión")).toBeTruthy();
  });

  it("sin cupo ofrece preparar un borrador", async () => {
    await pintar(<Inicio />, { variante: "sin-cupo" });
    expect(await screen.findByText(/Ya creaste 2 rifas en noviembre\. Podrás crear otra desde el 01\/12\/2026\./)).toBeTruthy();
    expect(screen.getByText("Preparar un borrador")).toBeTruthy();
    expect(screen.getByText("Moto Honda XR190L 2027")).toBeTruthy();
  });

  it("vacío para el rifador nuevo", async () => {
    await pintar(<Inicio />, { variante: "vacio" });
    expect(await screen.findByText("Aún no tienes rifas")).toBeTruthy();
    expect(screen.getByText("Lunes 03/03/2025")).toBeTruthy();
    expect(screen.getByText(/Te quedan 2 rifas en marzo/)).toBeTruthy();
    expect(screen.queryByText("VENTAS DE HOY")).toBeNull();
  });

  it("textos del cupo", () => {
    expect(fechaSaludo("2026-11-30")).toBe("Lunes 30/11/2026");
    expect(textoCupo(2, 2, "noviembre", "2026-12-01")).toBe("Ya creaste 2 rifas en noviembre. Podrás crear otra desde el 01/12/2026.");
  });
});

describe("Recorrido", () => {
  it("cubre R1 a R6", () => {
    const codigos = new Set(RECORRIDO_F4.map((r) => r.codigo));
    ["R1", "R2", "R2.1", "R3.0", "R3.P", "R3.1", "R3.2", "R3.3", "R3.4", "R4", "R5", "R6"].forEach((c) => expect(codigos.has(c)).toBe(true));
  });
});
