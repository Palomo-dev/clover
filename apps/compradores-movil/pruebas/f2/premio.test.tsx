import { ErrorDatos, type Reclamo } from "@clover/datos-compradores";
import { reclamos } from "@clover/datos-compradores/ejemplo";
import * as DocumentPicker from "expo-document-picker";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import C12Ganaste from "@/pantallas/f2/C12Ganaste";
import C13Verificacion from "@/pantallas/f2/C13Verificacion";
import C14Entrega from "@/pantallas/f2/C14Entrega";
import { autorizar, borrarCapturas, guardarCaptura } from "@/pantallas/f2/comun/estado";
import { ProveedorDePrueba } from "../utilidades";
import { parametros, relojDeLaHistoria, repoCon, routerMock } from "./ayuda";

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock("expo-router", () => require("./ayuda").routerSimulado());
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));

const base = reclamos[0]!;
const inicial: Reclamo = {
  ...base,
  pasos: { identidad: "pendiente", entrega: "pendiente", declaracion: "pendiente" },
  entrega: undefined,
};

beforeEach(() => {
  relojDeLaHistoria();
  jest.clearAllMocks();
  parametros({ boletoId: "b-0058" });
});
afterEach(() => jest.useRealTimers());

describe("C12 · Ganaste", () => {
  it("con la historia (identidad y entrega hechas): 2 de 3 y «Ver la entrega»", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C12Ganaste />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Es tuyo. Ahora reclámalo")).toBeTruthy();
    expect(screen.getByLabelText(/2 de 3/)).toBeTruthy();
    expect(screen.getByText("Entrega el 05/12/2026, entre 09:00 y 12:00.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Ver la entrega"));
    expect(routerMock().push).toHaveBeenCalledWith("/premio/b-0058/entrega");
  });

  it("inicial: plazo, aviso antifraude y «Verificar mi identidad» abre C13", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon({ reclamo: async () => inicial })}>
        <C12Ganaste />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Son tres pasos. Hazlo antes del 26/11/2027.")).toBeTruthy();
    expect(screen.getByText(/Te quedan 361 días/)).toBeTruthy();
    expect(screen.getByLabelText(/0 de 3/)).toBeTruthy();
    expect(screen.getByText(/Nadie de Clover ni del rifador/)).toBeTruthy();
    await fireEvent.press(screen.getByText("Verificar mi identidad"));
    expect(routerMock().push).toHaveBeenCalledWith("/verificacion/b-0058");
  });
});

describe("C13 · Verificación del ganador", () => {
  afterEach(() => borrarCapturas("b-0058"));

  it("«Enviar» inactivo dice lo que falta; con fotos y autorización envía y queda en revisión", async () => {
    let enviado = false;
    const repo = repoCon({
      reclamo: async () => inicial,
      enviarVerificacion: async (_id, archivos) => {
        expect(archivos).toEqual({ cedula: ["ARC-F", "ARC-R"], selfie: "ARC-S" });
        enviado = true;
        return { ...inicial, pasos: { ...inicial.pasos, identidad: "en_revision" } };
      },
    });
    await render(
      <ProveedorDePrueba repositorio={repo}>
        <C13Verificacion />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Faltan: frente de la cédula, respaldo de la cédula, selfie y autorización.")).toBeTruthy();
    await act(async () => {
      guardarCaptura("b-0058", "frente", { uri: "file://frente.jpg", ref: "ARC-F" });
      guardarCaptura("b-0058", "reverso", { uri: "file://reverso.jpg", ref: "ARC-R" });
      guardarCaptura("b-0058", "selfie", { uri: "file://selfie.jpg", ref: "ARC-S" });
    });
    expect(screen.getByText("Falta: autorización.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("autorizo"));
    await fireEvent.press(screen.getByTestId("enviar"));
    expect(await screen.findByText("Recibimos tus fotos")).toBeTruthy();
    expect(enviado).toBe(true);
  });

  it("«Tomar foto» abre el visor de la cédula", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon({ reclamo: async () => inicial })}>
        <C13Verificacion />
      </ProveedorDePrueba>,
    );
    await fireEvent.press((await screen.findAllByText("Tomar foto"))[0]!);
    expect(routerMock().push).toHaveBeenCalledWith({ pathname: "/verificacion/[boletoId]/camara", params: { boletoId: "b-0058", lado: "frente" } });
  });

  it("la selfie pide la autorización antes de abrir la cámara", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon({ reclamo: async () => inicial })}>
        <C13Verificacion />
      </ProveedorDePrueba>,
    );
    await fireEvent.press(await screen.findByText("Empezar"));
    expect(routerMock().push).not.toHaveBeenCalled();
    await fireEvent.press(await screen.findByText("Autorizar y seguir"));
    expect(routerMock().push).toHaveBeenCalledWith("/verificacion/b-0058/selfie");
  });

  it("tras un rechazo se repite solo lo que falló y se manda solo eso", async () => {
    const enviarVerificacion = jest.fn(async () => ({ ...inicial, pasos: { ...inicial.pasos, identidad: "hecho" } }) as Reclamo);
    const rechazado: Reclamo = {
      ...inicial,
      pasos: { ...inicial.pasos, identidad: "rechazado" },
      rechazo: { motivo: "La cédula no coincide con la titular del boleto.", fotosARepetir: ["cedula_frente", "cedula_reverso"], intento: 1, contactoPersona: false },
    };
    await render(
      <ProveedorDePrueba repositorio={repoCon({ reclamo: async () => rechazado, enviarVerificacion: enviarVerificacion as never })}>
        <C13Verificacion />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText(/Repite solo el frente y el respaldo; lo demás quedó guardado\./)).toBeTruthy();
    await fireEvent.press(screen.getByText("Repetir las fotos"));
    expect(screen.getAllByText("Tómala de nuevo")).toHaveLength(2);
    await act(async () => {
      guardarCaptura("b-0058", "frente", { uri: "file://frente.jpg", ref: "ARC-F2" });
      guardarCaptura("b-0058", "reverso", { uri: "file://reverso.jpg", ref: "ARC-R2" });
    });
    await fireEvent.press(screen.getByTestId("autorizo"));
    await fireEvent.press(screen.getByTestId("enviar"));
    expect(await screen.findByText("Sí, eres tú")).toBeTruthy();
    expect(enviarVerificacion).toHaveBeenCalledWith("b-0058", { cedula: ["ARC-F2", "ARC-R2"], selfie: undefined });
  });

  it("si lo que se manda no sirve, dice por qué con las palabras del servidor", async () => {
    const enviarVerificacion = async () => {
      throw new ErrorDatos("documento_ilegible", "La cédula está vencida. Usa una vigente.", { codigoApi: "DOCUMENTO_NO_SIRVE", detalles: { motivo: "vencida", titulo: "La cédula está vencida" } });
    };
    await act(async () => {
      for (const l of ["frente", "reverso", "selfie"] as const) guardarCaptura("b-0058", l, { uri: "file://x.jpg", ref: "ARC-X" });
      autorizar("b-0058", true);
    });
    await render(
      <ProveedorDePrueba repositorio={repoCon({ reclamo: async () => inicial, enviarVerificacion })}>
        <C13Verificacion />
      </ProveedorDePrueba>,
    );
    await fireEvent.press(await screen.findByTestId("enviar"));
    expect(await screen.findByText("La cédula está vencida. Usa una vigente.")).toBeTruthy();
  });

  it("en persona: lo registra en el servidor, sin fotos", async () => {
    const enviarVerificacion = jest.fn(async () => ({ ...inicial, pasos: { ...inicial.pasos, identidad: "hecho" }, modalidadIdentidad: "en_persona" }) as Reclamo);
    await render(
      <ProveedorDePrueba repositorio={repoCon({ reclamo: async () => inicial, enviarVerificacion: enviarVerificacion as never })}>
        <C13Verificacion />
      </ProveedorDePrueba>,
    );
    await fireEvent.press(await screen.findByText("Prefiero verificarme en persona"));
    await fireEvent.press(await screen.findByText("Verificarme en persona"));
    expect(await screen.findByText("Te verificas en persona")).toBeTruthy();
    expect(enviarVerificacion).toHaveBeenCalledWith("b-0058", { cedula: [] }, { biometriaAutorizada: false });
  });

  it("si cambió de «en persona» a la app, abre las fotos de una vez y al terminar vuelve a la entrega", async () => {
    const enPersona: Reclamo = { ...base, modalidadIdentidad: "en_persona", identidadVista: false, enLaApp: "disponible" };
    const enviarVerificacion = jest.fn(async () => ({ ...base, modalidadIdentidad: "proveedor", identidadVista: true }) as Reclamo);
    parametros({ boletoId: "b-0058", cambiar: "1" });
    await render(
      <ProveedorDePrueba repositorio={repoCon({ reclamo: async () => enPersona, enviarVerificacion: enviarVerificacion as never })}>
        <C13Verificacion />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Dos fotos de tu cédula y una selfie")).toBeTruthy();
    await act(async () => {
      for (const l of ["frente", "reverso", "selfie"] as const) guardarCaptura("b-0058", l, { uri: "file://x.jpg", ref: "ARC-X" });
      autorizar("b-0058", true);
    });
    await fireEvent.press(screen.getByTestId("enviar"));
    expect(await screen.findByText("Sí, eres tú")).toBeTruthy();
    await fireEvent.press(screen.getByText("Volver a la entrega"));
    expect(routerMock().back).toHaveBeenCalledTimes(1);
    expect(routerMock().push).not.toHaveBeenCalled();
  });

  it("en persona y con las fotos en revisión: lo dice, sin volver a pedirlas", async () => {
    const enRevision: Reclamo = { ...base, modalidadIdentidad: "en_persona", identidadVista: false, enLaApp: "en_revision" };
    parametros({ boletoId: "b-0058", cambiar: "1" });
    await render(
      <ProveedorDePrueba repositorio={repoCon({ reclamo: async () => enRevision })}>
        <C13Verificacion />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Recibimos tus fotos")).toBeTruthy();
  });

  it("identidad ya verificada: «Coordinar la entrega»", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C13Verificacion />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Sí, eres tú")).toBeTruthy();
    await fireEvent.press(screen.getByText("Coordinar la entrega"));
    // Cierra la verificación y sigue: con `replace`, atrás llevaba a Descubrir.
    expect(routerMock().back).toHaveBeenCalledTimes(1);
    expect(routerMock().push).toHaveBeenCalledWith("/premio/b-0058/entrega");
  });
});

describe("C14 · Entrega del premio", () => {
  it("acordada: lo acordado y «Ya lo recibí» inactivo hasta el día", async () => {
    await render(
      <ProveedorDePrueba repositorio={repoCon()}>
        <C14Entrega />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Nos vemos el 5 de diciembre")).toBeTruthy();
    expect(screen.getByText("Tu dirección en Medellín: Calle 00 # 00-00, apto. 000")).toBeTruthy();
    expect(screen.getByText("Se activa el 05/12/2026, cuando subas la declaración jurada.")).toBeTruthy();
    expect(screen.getByText("Fírmala y sube la foto o el PDF")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ya la recibí" })).toBeDisabled();
  });

  it("propuesta del rifador: aceptar la propuesta", async () => {
    const propuesta: Reclamo = { ...base, pasos: { identidad: "hecho", entrega: "pendiente", declaracion: "pendiente" }, entrega: { ...base.entrega!, acordada: false } };
    let aceptada = "";
    const repo = repoCon({
      reclamo: async () => propuesta,
      aceptarEntrega: async (_id, direccion) => {
        aceptada = direccion;
        return { ...propuesta, pasos: { ...propuesta.pasos, entrega: "hecho" }, entrega: { ...propuesta.entrega!, acordada: true } };
      },
    });
    await render(
      <ProveedorDePrueba repositorio={repo}>
        <C14Entrega />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("¿Te sirve esta fecha?")).toBeTruthy();
    expect(screen.getByText("Disponibles cuando acuerden la entrega.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Sí, me sirve"));
    expect(await screen.findByText("Nos vemos el 5 de diciembre")).toBeTruthy();
    expect(aceptada).toBe("Calle 00 # 00-00, apto. 000");
  });

  it("sin propuesta, quien ganó propone primero: día, hora y dirección", async () => {
    const proponerEntrega = jest.fn(async () => ({ ...inicial, pasos: { ...inicial.pasos, identidad: "hecho", entrega: "en_revision" }, entrega: { ...base.entrega!, acordada: false } }) as Reclamo);
    const listo: Reclamo = { ...inicial, pasos: { ...inicial.pasos, identidad: "hecho" } };
    await render(
      <ProveedorDePrueba repositorio={repoCon({ reclamo: async () => listo, proponerEntrega: proponerEntrega as never })}>
        <C14Entrega />
      </ProveedorDePrueba>,
    );
    await fireEvent.press(await screen.findByRole("button", { name: "Proponer una fecha" }));
    expect(await screen.findByText("Propón la fecha")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Enviar propuesta" })).toBeDisabled();
    /* Hoy es lunes 30/11: de mañana al sábado; el domingo no sale. */
    expect(screen.getAllByRole("radio").map((r) => r.props.accessibilityLabel as string)).toEqual(["Mar 1 de diciembre", "Mié 2 de diciembre", "Jue 3 de diciembre", "Vie 4 de diciembre", "Sáb 5 de diciembre"]);
    await fireEvent.press(screen.getByRole("radio", { name: "Jue 3 de diciembre" }));
    await fireEvent.press(await screen.findByText("09:00 a 12:00"));
    await fireEvent.changeText(screen.getByLabelText("Dirección de entrega"), "Calle 00 # 00-00, Medellín");
    await fireEvent.press(screen.getByRole("button", { name: "Enviar propuesta" }));
    expect(await screen.findByRole("button", { name: "Cambiar la propuesta" })).toBeTruthy();
    expect(proponerEntrega).toHaveBeenCalledWith("b-0058", "2026-12-03T09:00:00-05:00", expect.stringMatching(/09:00/), undefined, { direccion: "Calle 00 # 00-00, Medellín" });
  });

  it("si no puede proponer, dice por qué y no ofrece la fecha", async () => {
    const pausada: Reclamo = { ...inicial, pasos: { ...inicial.pasos, identidad: "hecho" }, puedeProponer: false, pausada: true };
    await render(
      <ProveedorDePrueba repositorio={repoCon({ reclamo: async () => pausada })}>
        <C14Entrega />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("La entrega está en pausa")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Proponer una fecha" })).toBeNull();
  });

  it.each([
    ["sin acta ya deja ver el formato: hay que firmarlo antes de recibir", ""],
    ["con el acta deja ver el formato", "N.º 000000"],
  ])("%s", async (_, acta) => {
    const acordada: Reclamo = { ...base, entrega: { ...base.entrega!, acordada: true, acta } };
    await render(
      <ProveedorDePrueba repositorio={repoCon({ reclamo: async () => acordada })}>
        <C14Entrega />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Ver el formato de la declaración")).toBeTruthy();
  });

  it("si no se puede aceptar o subir la declaración, dice la razón del servidor", async () => {
    const propuesta: Reclamo = { ...base, pasos: { ...base.pasos, entrega: "pendiente" }, entrega: { ...base.entrega!, acordada: false } };
    const falla = (texto: string) => async () => Promise.reject(new ErrorDatos("desconocido", texto));
    const vista = await render(
      <ProveedorDePrueba repositorio={repoCon({ reclamo: async () => propuesta, aceptarEntrega: falla("Escribe la dirección completa.") })}>
        <C14Entrega />
      </ProveedorDePrueba>,
    );
    await fireEvent.press(await screen.findByText("Sí, me sirve"));
    expect(await screen.findByText("Escribe la dirección completa.")).toBeTruthy();
    await vista.unmount();

    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({ canceled: false, assets: [{ uri: "file:///firma.png", name: "firma.png", size: 90_000, mimeType: "image/png" }] });
    const subirDeclaracion = jest.fn(falla("No pudimos leer la foto. Toma otra con buena luz."));
    await render(
      <ProveedorDePrueba repositorio={repoCon({ subirDeclaracion: subirDeclaracion as never })}>
        <C14Entrega />
      </ProveedorDePrueba>,
    );
    await fireEvent.press(await screen.findByText(/^Subir/));
    await fireEvent.press(await screen.findByText("Elegir un archivo"));
    expect(await screen.findByText("No pudimos leer la foto. Toma otra con buena luz.")).toBeTruthy();
    expect(subirDeclaracion).toHaveBeenCalledWith("b-0058", expect.objectContaining({ nombre: "firma.png", contenido: expect.objectContaining({ uri: "file:///firma.png", tipo: "image/png" }) }), undefined);
  });
});

describe("C14 · quien escogió verificarse en persona", () => {
  const enPersona: Reclamo = { ...base, modalidadIdentidad: "en_persona", identidadVista: false, enLaApp: "disponible" };
  const abrir = (reclamo: Reclamo) =>
    render(
      <ProveedorDePrueba repositorio={repoCon({ reclamo: async () => reclamo })}>
        <C14Entrega />
      </ProveedorDePrueba>,
    );

  it("no dice que ya está verificada y deja hacerlo aquí mismo", async () => {
    await abrir(enPersona);
    expect(await screen.findByText("Muestras tu cédula al recibir")).toBeTruthy();
    expect(screen.queryByText("Identidad verificada")).toBeNull();
    expect(screen.getByLabelText("1 de 3 pasos")).toBeTruthy();
    await fireEvent.press(screen.getByText("Verificarme aquí mismo"));
    expect(routerMock().push).toHaveBeenCalledWith({ pathname: "/verificacion/[boletoId]", params: { boletoId: "b-0058", cambiar: "1" } });
  });

  it("dice en qué van las fotos que mandó", async () => {
    await abrir({ ...enPersona, enLaApp: "en_revision" });
    expect(await screen.findByText("Estamos revisando tus fotos")).toBeTruthy();
    expect(screen.queryByText("Verificarme aquí mismo")).toBeNull();
  });
});
