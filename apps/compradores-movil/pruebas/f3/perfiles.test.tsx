import { mockRouter, reiniciar } from "./simulaciones";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import C19Rifador from "@/pantallas/f3/C19Rifador";
import C20Preguntas from "@/pantallas/f3/C20Preguntas";
import C21Editar, { validarAlias } from "@/pantallas/f3/C21Editar";
import C21MiPerfil from "@/pantallas/f3/C21MiPerfil";
import C22OtroComprador from "@/pantallas/f3/C22OtroComprador";
import C23Privacidad from "@/pantallas/f3/C23Privacidad";
import { ProveedorDePrueba, crearRepoPrueba } from "../utilidades";

/* El lector de archivos del teléfono no existe en las pruebas. */
jest.mock("@/datos/documentos", () => ({
  ...jest.requireActual<object>("@/datos/documentos"),
  aDataUrl: jest.fn(async (b: Blob) => `data:${b.type};base64,Zm90bw==`),
}));

const RESPONSABLE = "Juega con responsabilidad · +18 · Aplican condiciones";

describe("C19 · Perfil del rifador", () => {
  beforeEach(() => reiniciar({ id: "motos-del-valle" }));

  it("muestra al rifador, sus cifras, la rifa activa con la línea responsable y abre el chat", async () => {
    await render(
      <ProveedorDePrueba>
        <C19Rifador />
      </ProveedorDePrueba>,
    );
    expect(await screen.findAllByText("Motos del Valle S.A.S.")).not.toHaveLength(0);
    expect(screen.getByText("3.400")).toBeTruthy();
    expect(screen.getByText("Moto Yamaha MT-03 2027")).toBeTruthy();
    expect(screen.getByText(RESPONSABLE)).toBeTruthy();
    expect(screen.getByText("Ganó el 0318 · 30/10/2026")).toBeTruthy();
    await fireEvent.press(screen.getByText("Escribirle"));
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/chat/c-motos-del-valle"));
  });

  it("pide confirmación para dejar de seguir y muestra las entregas", async () => {
    await render(
      <ProveedorDePrueba>
        <C19Rifador />
      </ProveedorDePrueba>,
    );
    await fireEvent.press(await screen.findByText("Siguiendo"));
    expect(screen.getByText("¿Dejar de seguir a Motos del Valle S.A.S.?")).toBeTruthy();
    await fireEvent.press(screen.getByText("Dejar de seguir"));
    expect(await screen.findByText("Seguir")).toBeTruthy();
    expect(screen.getByText("3.399")).toBeTruthy();
    await fireEvent.press(screen.getByText("Entregas"));
    expect(screen.getByText(/12\/11\/2026/)).toBeTruthy();
    expect(screen.getByText("Mostramos el número ganador, no el nombre de quien ganó.")).toBeTruthy();
  });
});

describe("C20 · Preguntas", () => {
  beforeEach(() => reiniciar({ id: "moto-yamaha-mt03" }));

  it("lista las preguntas con la respuesta del rifador y la automática", async () => {
    await render(
      <ProveedorDePrueba>
        <C20Preguntas />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("¿Qué día es el sorteo y con qué lotería?")).toBeTruthy();
    expect(screen.getByText("18 preguntas")).toBeTruthy();
    expect(screen.getAllByText("Automática").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Motos del Valle S.A.S.").length).toBeGreaterThan(0);
    expect(screen.getByText("Sin respuesta todavía")).toBeTruthy();
    expect(screen.getByText("Ocultamos esta pregunta porque incumplía las reglas.")).toBeTruthy();
    expect(screen.queryByText(RESPONSABLE)).toBeNull();
  });

  it("no deja publicar con un teléfono y publica una pregunta válida", async () => {
    await render(
      <ProveedorDePrueba>
        <C20Preguntas />
      </ProveedorDePrueba>,
    );
    await screen.findByText("18 preguntas");
    await fireEvent.press(screen.getByText("Hacer una pregunta"));
    const campo = screen.getByLabelText("Tu pregunta");
    await fireEvent.changeText(campo, "Llámame al 300 123 4567 por favor");
    expect(screen.getByText("Quita el teléfono, correo o enlace para publicar. Aquí no se comparten datos de contacto ni de pago.")).toBeTruthy();
    await fireEvent.changeText(campo, "¿La moto trae garantía de fábrica?");
    expect(screen.queryByText(/^Quita el teléfono/)).toBeNull();
    expect(screen.getByText("34/280")).toBeTruthy();
    const botones = screen.getAllByText("Preguntar");
    await fireEvent.press(botones[botones.length - 1]!);
    expect(await screen.findByText("¿La moto trae garantía de fábrica?")).toBeTruthy();
    expect(await screen.findByText("Publicamos tu pregunta. Te avisamos cuando el rifador responda.")).toBeTruthy();
  });
});

/** Las direcciones de las imágenes que están pintadas. */
interface Nodo {
  props: { source?: { uri?: string } | { uri?: string }[] };
  children: (Nodo | string)[] | null;
}
const imagenes = (n: unknown): string[] => {
  if (Array.isArray(n)) return n.flatMap(imagenes);
  if (!n || typeof n === "string") return [];
  const { props, children } = n as Nodo;
  const propias = [props.source ?? []].flat().flatMap((s) => (s.uri ? [s.uri] : []));
  return [...propias, ...imagenes(children)];
};

describe("C21 · Mi perfil", () => {
  beforeEach(() => reiniciar());

  it("muestra lo que otros ven y abre Editar", async () => {
    await render(
      <ProveedorDePrueba>
        <C21MiPerfil />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("laura.r")).toBeTruthy();
    expect(screen.getByText("Tu nombre y tus datos de contacto no se muestran en tu perfil.")).toBeTruthy();
    expect(screen.getByText("Motos")).toBeTruthy();
    expect(screen.getByText("Nevera Samsung 400 L")).toBeTruthy();
    expect(screen.getByText("Boleto 0058 · Visible en tu perfil")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Editar" }));
    expect(mockRouter.push).toHaveBeenCalledWith("/perfil/editar");
    await fireEvent.press(screen.getByText("Ver cómo te ven"));
    expect(screen.getByText("Así te ven otros compradores")).toBeTruthy();
  });

  it("ve su propia foto aunque «Mostrar mi foto» esté apagado: se baja con su sesión", async () => {
    const repo = crearRepoPrueba();
    const publico = repo.perfilComprador.bind(repo);
    repo.perfilComprador = async (id) => ({ ...(await publico(id)), foto: "/perfiles/US-1/foto?v=1" });
    await repo.guardarPrivacidad({ ...(await repo.privacidad()), mostrarFoto: false });
    const bajar = jest.spyOn(repo, "descargar").mockResolvedValue({ nombre: "foto.webp", contenido: { type: "image/webp" } } as never);
    await render(
      <ProveedorDePrueba repositorio={repo}>
        <C21MiPerfil />
      </ProveedorDePrueba>,
    );
    await waitFor(() => expect(imagenes(screen.toJSON())).toContainEqual(expect.stringMatching(/^data:image\/webp/)));
    expect(bajar.mock.calls[0]?.[0]).toMatch(/^\/perfiles\/US-1\/foto/);
    await fireEvent.press(screen.getByText("Ver cómo te ven"));
    expect(imagenes(screen.toJSON())).toEqual([]);
  });

  it.each([
    ["sale", true],
    ["no sale", false],
  ])("la ciudad %s en la vista pública según la privacidad", async (_, mostrar) => {
    const repo = crearRepoPrueba();
    await repo.guardarPrivacidad({ ...(await repo.privacidad()), mostrarCiudad: mostrar });
    await render(
      <ProveedorDePrueba repositorio={repo}>
        <C21MiPerfil />
      </ProveedorDePrueba>,
    );
    await fireEvent.press(await screen.findByText("Ver cómo te ven"));
    expect(screen.getByText("Así te ven otros compradores")).toBeTruthy();
    expect(screen.queryAllByText("Medellín")).toHaveLength(mostrar ? 1 : 0);
  });

  it("Editar valida el alias y pide confirmar antes de descartar", async () => {
    await render(
      <ProveedorDePrueba>
        <C21Editar />
      </ProveedorDePrueba>,
    );
    const alias = await screen.findByLabelText("Alias");
    await fireEvent.changeText(alias, "andres.m");
    await fireEvent.press(screen.getByText("Guardar"));
    expect(await screen.findByText("Ese alias ya existe. Prueba con otro.")).toBeTruthy();
    await fireEvent.changeText(alias, "l!");
    await fireEvent.press(screen.getByText("Guardar"));
    expect(await screen.findByText("Usa entre 3 y 20 caracteres: letras, números, espacios, punto o guion.")).toBeTruthy();
    expect(validarAlias("Valeria Peñalosa", "")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Cerrar"));
    expect(screen.getByText("¿Descartar los cambios?")).toBeTruthy();
  });
});

describe("C22 · Perfil de otro comprador", () => {
  beforeEach(() => reiniciar({ id: "andres-m" }));

  it("muestra solo lo que eligió mostrar y bloquea con confirmación", async () => {
    const repo = crearRepoPrueba();
    await render(
      <ProveedorDePrueba repositorio={repo}>
        <C22OtroComprador />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText(/^andres\.m eligió mostrar solo su alias, .*sus intereses/)).toBeTruthy();
    expect(screen.getByText("Viajes")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Más opciones"));
    await fireEvent.press(screen.getByText("Bloquear"));
    expect(screen.getByText("¿Bloquear a andres.m?")).toBeTruthy();
    const botones = screen.getAllByText("Bloquear");
    await fireEvent.press(botones[botones.length - 1]!);
    expect(await screen.findByText("Bloqueaste a andres.m. No puede escribirte ni ver tu perfil.")).toBeTruthy();
    expect((await repo.privacidad()).bloqueados.some((b) => b.id === "andres-m")).toBe(true);
  });
});

describe("C23 · Privacidad", () => {
  beforeEach(() => reiniciar());

  it("activa Guardar solo con cambios y desbloquea al instante", async () => {
    await render(
      <ProveedorDePrueba>
        <C23Privacidad />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Bloqueados · 2")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
    await fireEvent.press(screen.getByRole("radio", { name: "Nadie" }));
    expect(screen.getByRole("button", { name: "Guardar" })).toBeEnabled();
    await fireEvent.press(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("Guardamos tus cambios.")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Desbloquear a pablo.c"));
    expect(screen.getByText("¿Desbloquear a pablo.c?")).toBeTruthy();
    const botones = screen.getAllByText("Desbloquear");
    await fireEvent.press(botones[botones.length - 1]!);
    expect(await screen.findByText("Bloqueados · 1")).toBeTruthy();
  });
});
