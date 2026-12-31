import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import type { ReactNode } from "react";
import { crearRepositorioEjemplo, ErrorRepositorio, REGLAS, type RepositorioRifadores } from "@clover/datos-rifadores";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ProveedorApp } from "@/estado/app";
import { detalleArchivo, textoTamano } from "@/flujos/f4/archivos";
import { leerAlta, reiniciarAlta } from "@/flujos/f4/estado";
import { fechaSaludo, plazoCorto, textoCupo } from "@/flujos/f4/inicio";
import { RECORRIDO_F4 } from "@/flujos/f4/recorrido";
import { armarReglas, calcularEjemplo } from "@/flujos/f4/reglas";
import { digitoVerificacion, erroresDelPaso, formatearCuenta, validarCuentaAlta, validarNitAlta, validarRegistro, type FormularioRegistro } from "@/flujos/f4/validar";
import Inicio from "../app/(pestanas)/inicio";
import Bienvenida from "../app/alta/bienvenida";
import Codigo from "../app/alta/codigo";
import Estado from "../app/alta/estado";
import Ingresar from "../app/alta/ingresar";
import Registro from "../app/alta/registro";
import Biometria from "../app/alta/verificacion/biometria";
import Verificacion from "../app/alta/verificacion/index";
import DatosBancarios from "../app/cuenta/datos-bancarios";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);

// La máquina de revisión va cargada: el primer render arma todo el árbol de módulos.
jest.setTimeout(60_000);

jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("@/datos/subir", () => ({ ...jest.requireActual("@/datos/subir"), contenidoParaSubir: jest.fn(), subirAlServidor: jest.fn(() => Promise.resolve("ARC-PRUEBA00001")) }));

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
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => mockParams.current,
  useSegments: () => ["alta"],
  usePathname: () => "/inicio",
  useFocusEffect: () => undefined,
  useNavigation: () => ({ addListener: () => () => undefined, dispatch: jest.fn(), isFocused: () => true }),
}));

function Envoltura({ children, cambios }: { children: ReactNode; cambios?: Partial<RepositorioRifadores> }) {
  return (
    <ProveedorRepositorio repositorio={{ ...crearRepositorioEjemplo({ latencia: 0 }), ...cambios }}>
      <ProveedorApp>{children}</ProveedorApp>
    </ProveedorRepositorio>
  );
}

async function pintar(ui: ReactNode, params: Record<string, string> = {}, cambios?: Partial<RepositorioRifadores>) {
  mockParams.current = params;
  await render(<Envoltura cambios={cambios}>{ui}</Envoltura>);
}

beforeEach(() => {
  reiniciarAlta();
  jest.clearAllMocks();
});

describe("R1 · Bienvenida", () => {
  it("dice las cuatro reglas, con el 30 % y sin prometer autorizaciones", async () => {
    await pintar(<Bienvenida />);
    expect(await screen.findByText("4 reglas para cada rifa")).toBeTruthy();
    expect(screen.getByText("Tu premio vale al menos el 30 % del total")).toBeTruthy();
    expect(screen.getByText("Hasta 2 rifas por mes")).toBeTruthy();
    expect(screen.getByText("El sorteo, a más de 30 días")).toBeTruthy();
    expect(screen.getByText(/no tienen todavía autorización de operador/)).toBeTruthy();
    expect(screen.queryByText(/legal/i)).toBeNull();
    expect(screen.getByText("Ten a mano")).toBeTruthy();
    expect(screen.getByText("Crear cuenta")).toBeTruthy();
  });

  it("calcula el ejemplo de la moto con el 30 %", async () => {
    await pintar(<Bienvenida />);
    expect(await screen.findByText("$ 80.000.000")).toBeTruthy();
    expect(screen.getByText("$ 24.000.000")).toBeTruthy();
    expect(calcularEjemplo(REGLAS)).toEqual({ total: 80_000_000, premioMinimo: 24_000_000 });
  });

  it("en modo lectura no muestra «Ten a mano» ni el dock", async () => {
    await pintar(<Bienvenida />, { modo: "lectura" });
    expect(await screen.findByText("Reglas de una rifa")).toBeTruthy();
    expect(screen.queryByText("Ten a mano")).toBeNull();
    expect(screen.queryByText("Crear cuenta")).toBeNull();
  });

  it("las reglas cambian si cambia el cupo del repositorio (nunca fijas)", () => {
    expect(armarReglas(REGLAS).map((r) => r.titulo)).toContain("Hasta 2 rifas por mes");
    expect(armarReglas({ ...REGLAS, rifasPorMes: 3 }).map((r) => r.titulo)).toContain("Hasta 3 rifas por mes");
  });
});

describe("Ingresar", () => {
  it("pide el código y sigue con lo que escribió", async () => {
    await pintar(<Ingresar />);
    expect(screen.getByLabelText("Celular")).toBeTruthy(); // va de primero
    await fireEvent.press(screen.getByRole("tab", { name: "Correo" }));
    await fireEvent.changeText(screen.getByLabelText("Correo"), "ventas@ejemplo.com");
    await fireEvent.press(screen.getByRole("button", { name: "Enviar código" }));
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith(expect.stringMatching(/^\/alta\/codigo\?modo=ingreso/)));
    expect(leerAlta().ingreso).toEqual({ medio: "correo", contacto: "ventas@ejemplo.com" });
  });
});

describe("R2 · Registro", () => {
  it("no pasa de la primera pantalla sin contacto ni a nombre de quién", async () => {
    await pintar(<Registro />);
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Elige a nombre de quién vas a rifar.")).toBeTruthy();
    expect(screen.getByText("1 de 3")).toBeTruthy();
  });

  it("recorre las tres pantallas y envía todo junto", async () => {
    const registrar = jest.fn().mockResolvedValue({ codigoEnviadoA: "a", segundosParaReenviar: 45 });
    await pintar(<Registro />, {}, { registrar });
    await fireEvent.press(screen.getByRole("tab", { name: "Correo" }));
    await fireEvent.changeText(screen.getByLabelText("Correo"), "andres@ejemplo.com");
    await fireEvent.press(screen.getByRole("radio", { name: /A mi nombre/ }));
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    await fireEvent.changeText(await screen.findByLabelText("Nombre completo"), "Andrés Gómez");
    await fireEvent.changeText(screen.getByLabelText("Número de cédula"), "1000004821");
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Revisa y acepta")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Confirma que tienes más de 18 años para seguir.")).toBeTruthy();
    expect(registrar).not.toHaveBeenCalled();
    for (const casilla of screen.getAllByRole("checkbox")) await fireEvent.press(casilla);
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/alta/codigo?reenviar=45"));
    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({ tipoPersona: "natural", contacto: "andres@ejemplo.com", persona: expect.objectContaining({ mayorDeEdad: true, aceptaTerminos: true, autorizaDatos: true, nombre: "Andrés Gómez" }) }),
    );
  });

  it("un rechazo del servidor se dice tal cual, sin afirmar que el correo tiene cuenta", async () => {
    await pintar(<Registro />, { variante: "error-red" }, { registrar: () => Promise.reject(new ErrorRepositorio("invalido", "Ya existe")) });
    await fireEvent.press(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Ya existe")).toBeTruthy();
    expect(screen.queryByText(/ya tiene una cuenta/)).toBeNull();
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
    expect(e.tipo).toBe("Elige a nombre de quién vas a rifar.");
    expect(e.mayor).toBe("Confirma que tienes más de 18 años para seguir.");
    const j = validarRegistro({ ...base, tipo: "juridica" });
    expect(j.certificado).toBe("Sube el certificado de Cámara de Comercio.");
    expect(j.nit).toBe("Escribe el NIT.");
  });

  it("revisa el dígito de verificación del NIT (salvo el marcador del diseño)", () => {
    expect(digitoVerificacion("800197268")).toBe(4);
    expect(validarNitAlta("800.197.268-4")).toBeNull();
    expect(validarNitAlta("800.197.268-1")).toBe("El dígito de verificación no coincide.");
    expect(validarNitAlta("900.000.000-0")).toBeNull();
    expect(validarNitAlta("9000")).toMatch(/^Revisa el NIT/);
  });

  it("cada pantalla revisa solo lo suyo", () => {
    expect(Object.keys(erroresDelPaso(base, 1)).sort()).toEqual(["contacto", "tipo"]);
    expect(Object.keys(erroresDelPaso({ ...base, tipo: "natural" }, 2)).sort()).toEqual(["cedula", "nombreCompleto"]);
    expect(Object.keys(erroresDelPaso({ ...base, tipo: "natural" }, 3)).sort()).toEqual(["datos", "mayor", "terminos"]);
  });

  it("describe el archivo con su tamaño y su fecha", () => {
    expect(textoTamano(430_080)).toBe("420 KB");
    expect(textoTamano(1_258_291)).toBe("1,2 MB");
    expect(detalleArchivo({ nombre: "a.pdf", expedido: "25/02/2025", tamano: 327_680 }, "expedida")).toBe("PDF · 320 KB · expedida el 25/02/2025");
  });

  it("revisa la cuenta bancaria", () => {
    const e = validarCuentaAlta({ banco: "", tipo: "Ahorros", numero: "4000", confirmacion: "", certificacion: false });
    expect(e).toEqual({ banco: "Elige tu banco.", numero: "El número tiene entre 9 y 16 cifras.", certificacion: "Sube la certificación bancaria." });
    expect(validarCuentaAlta({ banco: "Banco Ejemplo", tipo: "Ahorros", numero: "400000004321", confirmacion: "400000004312", certificacion: true })).toEqual({
      confirmacion: "No es igual al de arriba. Revísalo.",
    });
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

  it("sin red no gasta un intento y deja reintentar", async () => {
    await pintar(<Codigo />, {}, { verificarCodigo: () => Promise.reject(new Error("red")) });
    await fireEvent.changeText(screen.getByLabelText("Código de verificación"), "481027");
    expect(await screen.findByText(/No pudimos verificar el código\./)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
    expect(screen.queryByText(/Te quedan/)).toBeNull();
  });

  it("quien ingresa sigue a Inicio; quien se registra, a su identidad", async () => {
    await pintar(<Codigo />, { modo: "ingreso" });
    await fireEvent.changeText(screen.getByLabelText("Código de verificación"), "481027");
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/inicio"), { timeout: 3000 });
  });
});

describe("R3.0 · Verificación", () => {
  it("no deja enviar hasta tener los cuatro pasos", async () => {
    await pintar(<Verificacion />);
    expect(await screen.findByText("Completa los cuatro pasos para enviar")).toBeTruthy();
    expect(screen.getByText("0 de 4 listos")).toBeTruthy();
    expect(screen.getByLabelText("Selfie en vivo: Primero da la autorización")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Enviar" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Tomar el frente" }));
    expect(mockRouter.push).toHaveBeenCalledWith("/alta/verificacion/cedula?cara=frente");
  });

  it("con los cuatro listos envía y sigue al estado", async () => {
    await pintar(<Verificacion />, { variante: "listo" });
    await fireEvent.press(await screen.findByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/alta/estado"));
  });

  it("la autorización biométrica se marca a mano y no es obligatoria", async () => {
    await pintar(<Biometria />);
    await fireEvent.press(screen.getByRole("button", { name: "Autorizar y seguir" }));
    expect(await screen.findByText("Marca la casilla para autorizar.")).toBeTruthy();
    expect(leerAlta().pasos.biometria).toBe("pendiente");
    await fireEvent.press(screen.getByRole("button", { name: "Prefiero no autorizarlo" }));
    expect(mockRouter.push).toHaveBeenCalledWith(expect.stringContaining("/alta/verificacion/videollamada"));
  });
});

describe("R4 · Estado de la verificación", () => {
  it("Aprobada, con la línea de tiempo del alta", async () => {
    await pintar(<Estado />, { variante: "aprobada" });
    expect(await screen.findByText("Identidad\nverificada")).toBeTruthy();
    expect(screen.getByText(/Andrés Gómez, por Motos del Valle S\.A\.S\./)).toBeTruthy();
    expect(screen.getAllByText("03/03/2025 · 10:42")).toHaveLength(2);
  });

  it("En revisión manual por videollamada", async () => {
    await pintar(<Estado />, { variante: "videollamada" });
    expect(await screen.findByText("3 días hábiles")).toBeTruthy();
    expect(screen.getByText(/Te escribimos a \S+@\S+ para acordar la hora\./)).toBeTruthy();
  });

  it("Rechazada: motivo y botón de cada caso del catálogo", async () => {
    await pintar(<Estado />, { variante: "rechazada", motivo: "selfie" });
    expect(await screen.findByText("La selfie no coincide")).toBeTruthy();
    expect(screen.getByText("Repetir la selfie")).toBeTruthy();
  });
});

describe("R5 · Datos bancarios", () => {
  it("no deja guardar si la cuenta no es del titular verificado", async () => {
    await pintar(<DatosBancarios />, { desde: "alta", variante: "titular" });
    expect(await screen.findByText("Está a nombre de Andrés Gómez, no de Motos del Valle S.A.S.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Guardar" })).toBeNull();
    expect(screen.getByRole("button", { name: "Subir otra certificación" })).toBeTruthy();
  });

  it("muestra el titular con su NIT", async () => {
    await pintar(<DatosBancarios />, { desde: "alta" });
    expect(await screen.findByText("Titular · NIT 900.000.000-0")).toBeTruthy();
    expect(screen.getByText(/Tu banco/)).toBeTruthy();
  });

  it("si falla la red, conserva lo escrito y deja reintentar", async () => {
    await pintar(<DatosBancarios />, { desde: "alta", variante: "normal" }, { guardarCuentaBancaria: () => Promise.reject(new Error("red")) });
    await fireEvent.press(await screen.findByRole("button", { name: "Guardar" }));
    expect(await screen.findByText(/No pudimos guardar tu cuenta\./)).toBeTruthy();
    expect(screen.getAllByDisplayValue("0000 0000 4321")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  });

  const elegirPdf = async (cambios: Partial<RepositorioRifadores>, abrir?: () => Promise<never>) => {
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({ canceled: false, assets: [{ name: "certificacion.pdf", uri: "file:///c.pdf", size: 9000, mimeType: "application/pdf" }] });
    if (abrir) (DocumentPicker.getDocumentAsync as jest.Mock).mockImplementation(abrir);
    // Quien se está registrando todavía no tiene cuenta: si la tuviera, se vería esa.
    const { cuentaBancaria: _cuenta, ...sinCuenta } = await crearRepositorioEjemplo({ latencia: 0 }).obtenerRifador();
    await pintar(<DatosBancarios />, { desde: "alta" }, { origen: "api", obtenerRifador: async () => sinCuenta, ...cambios });
    await fireEvent.press(await screen.findByText("Subir la certificación"));
    // La hoja espera a que se vaya el selector de la prueba anterior.
    await fireEvent.press(await screen.findByText("Elegir un archivo", {}, { timeout: 5000 }));
  };

  it("lo que se lee de la certificación llena el formulario; la confirmación la escribe la persona", async () => {
    const leerCertificacion = jest.fn(() => Promise.resolve({ leida: true, banco: "Banco Ejemplo", tipo: "Corriente" as const, numero: "001122334455", expedida: "20/12/2026" }));
    await elegirPdf({ leerCertificacion });
    expect(await screen.findByDisplayValue("0011 2233 4455", {}, { timeout: 5000 })).toBeTruthy();
    expect(leerCertificacion).toHaveBeenCalledWith("ARC-PRUEBA00001");
    expect(screen.getAllByDisplayValue("0011 2233 4455")).toHaveLength(1);
    expect(screen.getByText("Banco Ejemplo")).toBeTruthy();
    expect(screen.getByText(/20\/12\/2026/)).toBeTruthy();
  });

  it("si la certificación es de otra persona, lo dice al subirla", async () => {
    await elegirPdf({ leerCertificacion: () => Promise.reject(new ErrorRepositorio("invalido", "La certificación está a nombre de otra persona.", "TITULAR_NO_COINCIDE")) });
    // El selector espera a que la hoja se vaya (y a que se vaya el de la prueba anterior).
    expect(await screen.findByText("La certificación está a nombre de otra persona.", {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Subir otra certificación" })).toBeTruthy();
  });

  it("si el celular no deja abrir los archivos, lo dice", async () => {
    await elegirPdf({}, () => Promise.reject(new Error("Could not find the current ViewController")));
    expect(await screen.findByText("No pudimos abrir tus archivos", {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText("Cierra la app e inténtalo de nuevo.")).toBeTruthy();
    // El archivo no tiene la culpa: nadie alcanzó a elegirlo.
    expect(screen.queryByText("Ese archivo no sirve")).toBeNull();
  });

  it("desde Perfil muestra la cuenta registrada y deja cambiarla", async () => {
    await pintar(<DatosBancarios />);
    expect(await screen.findByText("•••• 4321")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Cambiar cuenta" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Registrar otra cuenta" }));
    expect(await screen.findByText("Subir la certificación")).toBeTruthy();
  });
});

describe("Con el servidor, la cuenta ya registrada", () => {
  it("no sale como tarea pendiente, aunque la verificación siga en revisión", async () => {
    const base = crearRepositorioEjemplo({ latencia: 0 });
    const rifador = await base.obtenerRifador();
    const { cuentaBancaria, ...sinCuenta } = { ...rifador, verificado: false, rifasRealizadas: 0 };
    const resumen = await base.obtenerInicio();
    const comunes: Partial<RepositorioRifadores> = { origen: "api", obtenerInicio: async () => ({ ...resumen, rifasActivas: [] }), listarRifas: async () => [], obtenerBorrador: async () => null, obtenerVerificacion: async () => ({ estado: "En revisión manual", enviada: "2026-12-30T10:00:00-05:00" }) };
    await pintar(<Inicio />, {}, { ...comunes, obtenerRifador: async () => sinCuenta });
    expect(await screen.findByText("Registra tu cuenta bancaria")).toBeTruthy();
    await screen.unmount();
    await pintar(<Inicio />, {}, { ...comunes, obtenerRifador: async () => ({ ...sinCuenta, cuentaBancaria }) });
    await waitFor(() => expect(screen.queryByText(/^Hola/)).toBeTruthy());
    expect(screen.queryByText("Registra tu cuenta bancaria")).toBeNull();
  });

  it("al abrirla desde Inicio se ve la cuenta, no el formulario vacío", async () => {
    await pintar(<DatosBancarios />, { desde: "inicio" }, { origen: "api" });
    expect(await screen.findByRole("button", { name: "Cambiar cuenta" })).toBeTruthy();
  });
});

describe("R6 · Inicio", () => {
  it("pinta ventas, cupo, la rifa activa y los pendientes desde los datos", async () => {
    await pintar(<Inicio />, { variante: "hoy" });
    expect(await screen.findByText("Hola, Motos del Valle")).toBeTruthy();
    expect(screen.getByText("Lunes 30/11/2026")).toBeTruthy();
    expect(screen.getByText("38 boletos en todas tus rifas en venta")).toBeTruthy();
    expect(screen.getByText("$ 3.040.000")).toBeTruthy();
    expect(screen.getByText("Te queda 1 rifa en noviembre")).toBeTruthy();
    expect(screen.getByText("640 de 1.000 vendidos")).toBeTruthy();
    expect(screen.getByText("64 %")).toBeTruthy();
    expect(screen.getByText("$ 51.200.000")).toBeTruthy();
    expect(screen.getByText("342 disponibles")).toBeTruthy();
    expect(screen.getByLabelText(/faltan 46 días/)).toBeTruthy();
    expect(screen.getByText("Responde 4 preguntas")).toBeTruthy();
    expect(screen.getByText("Las hicieron sobre tu moto")).toBeTruthy();
    expect(screen.getByText("8 mensajes sin leer")).toBeTruthy();
    expect(screen.getByText("Tu video está en revisión")).toBeTruthy();
    expect(screen.getByText(/«Prueba de manejo en Cali»/)).toBeTruthy();
  });

  it("sin cupo ofrece preparar un borrador", async () => {
    await pintar(<Inicio />, { variante: "sin-cupo" });
    expect(await screen.findByText("Ya creaste 2 rifas en noviembre")).toBeTruthy();
    expect(screen.getByText("Podrás crear otra desde el 01/12/2026.")).toBeTruthy();
    expect(screen.getByText("Preparar borrador")).toBeTruthy();
    expect(screen.getByText("Moto Honda XR190L 2027")).toBeTruthy();
  });

  it("vacío para el rifador nuevo", async () => {
    await pintar(<Inicio />, { variante: "vacio" });
    expect(await screen.findByText("Crear mi primera rifa")).toBeTruthy();
    expect(screen.getByText("Lunes 03/03/2025")).toBeTruthy();
    expect(screen.getByText("Puedes crear 2 rifas en marzo")).toBeTruthy();
    expect(screen.queryByText("Hoy vendiste")).toBeNull();
  });

  it("si solo falla el resumen del día, las rifas se siguen viendo", async () => {
    await pintar(<Inicio />, {}, { obtenerInicio: () => Promise.reject(new Error("red")) });
    expect(await screen.findByText("No pudimos cargar tus ventas de hoy")).toBeTruthy();
    expect(screen.getByText("Moto Yamaha MT-03 2027")).toBeTruthy();
  });

  it("si falla todo, deja reintentar", async () => {
    await pintar(<Inicio />, {}, { obtenerRifador: () => Promise.reject(new Error("red")) });
    expect(await screen.findByText("No pudimos cargar tu inicio")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  });

  it("textos del cupo", () => {
    expect(fechaSaludo("2026-11-30")).toBe("Lunes 30/11/2026");
    expect(textoCupo(2, 2, "noviembre", "2026-12-01")).toEqual({ titulo: "Ya creaste 2 rifas en noviembre", detalle: "Podrás crear otra desde el 01/12/2026." });
    expect(plazoCorto("2025-03-05T18:00:00-05:00")).toBe("5 mar, 18:00");
  });
});

describe("Recorrido", () => {
  it("cubre R1 a R6", () => {
    const codigos = new Set(RECORRIDO_F4.map((r) => r.codigo));
    ["R1", "R2", "R2.1", "R3.0", "R3.P", "R3.1", "R3.2", "R3.3", "R3.4", "R4", "R5", "R6"].forEach((c) => expect(codigos.has(c)).toBe(true));
  });
});
