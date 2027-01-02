/** Cargando, vacío, error y conflicto de regalos, gustos, avisos, idioma y país, comunidad y solicitudes. */
import { ErrorDatos, type RepositorioCompradores } from "@clover/datos-compradores";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ComponentType } from "react";
import Avisos from "@/pantallas/cuenta/Avisos";
import Bienvenida from "@/pantallas/cuenta/Bienvenida";
import Comunidad from "@/pantallas/cuenta/Comunidad";
import GrupoEnlace from "@/pantallas/cuenta/GrupoEnlace";
import Gustos from "@/pantallas/cuenta/Gustos";
import Pais from "@/pantallas/cuenta/Pais";
import ParaTi from "@/pantallas/cuenta/ParaTi";
import PreguntasFrecuentes from "@/pantallas/cuenta/PreguntasFrecuentes";
import Regalo from "@/pantallas/cuenta/Regalo";
import RegaloDatos from "@/pantallas/cuenta/RegaloDatos";
import RegaloPrueba from "@/pantallas/cuenta/RegaloPrueba";
import { RegaloAviso } from "@/pantallas/cuenta/regalo-entradas";
import Regalos from "@/pantallas/cuenta/Regalos";
import Solicitudes from "@/pantallas/cuenta/Solicitudes";
import TuGente from "@/pantallas/cuenta/TuGente";
import { ProveedorDePrueba, crearRepoPrueba } from "../utilidades";

jest.mock("expo-router", () => (jest.requireActual("./simulado") as { fabrica: () => unknown }).fabrica());
const simulado = () => (jest.requireMock("expo-router") as { __estado: { router: Record<string, jest.Mock>; parametros: { actuales: Record<string, string> } } }).__estado;

const HOY = new Date("2026-11-30T10:50:00-05:00");
const SIN_RED = () => Promise.reject(new ErrorDatos("sin_conexion", "fetch failed"));
const falla = (codigo: string, mensaje: string) => () => Promise.reject(new ErrorDatos(codigo as ErrorDatos["codigo"], mensaje));

function abrir(Pantalla: ComponentType, cambios: Partial<Record<keyof RepositorioCompradores, unknown>> = {}, params: Record<string, string> = {}) {
  simulado().parametros.actuales = params;
  const base = crearRepoPrueba({ ahora: () => HOY });
  const repo = Object.assign(Object.create(Object.getPrototypeOf(base) as object) as RepositorioCompradores, base, cambios);
  return render(
    <ProveedorDePrueba repositorio={repo}>
      <Pantalla />
    </ProveedorDePrueba>,
  );
}

beforeEach(() => jest.clearAllMocks());

/* `params` lleva valor por defecto a propósito: sin él, en las filas que no lo traen jest cree que es `done` y espera para siempre. */
describe("si no carga, lo dice y deja reintentar", () => {
  it.each<[string, ComponentType, keyof RepositorioCompradores, string, Record<string, string>?]>([
    ["Regalos", Regalos, "regalos", "No pudimos cargar tus regalos"],
    ["Prueba del regalo", RegaloPrueba, "pruebaRegalo", "No pudimos cargar la prueba", { id: "RG-00142-02" }],
    ["Gustos", Gustos, "gustos", "No pudimos cargar tus gustos"],
    ["Avisos", Avisos, "avisos", "No pudimos cargar tus avisos"],
    ["Tu gente", TuGente, "amigos", "No cargó tu gente", { ver: "amigos" }],
    ["Comunidad", Comunidad, "comunidad", "No cargó tu gente"],
    ["Solicitudes", Solicitudes, "solicitudesMensajes", "No cargaron tus solicitudes"],
    ["Preguntas frecuentes", PreguntasFrecuentes, "preguntasFrecuentes", "No pudimos cargar las preguntas"],
    ["Enlace de grupo", GrupoEnlace, "grupoPorEnlace", "No cargó el grupo", { codigo: "M3D4L" }],
  ])("%s", async (_, Pantalla, metodo, titulo, params = {}) => {
    const pedir = jest.fn(SIN_RED);
    await abrir(Pantalla, { [metodo]: pedir }, params);
    expect(await screen.findByText(titulo)).toBeTruthy();
    const antes = pedir.mock.calls.length;
    await fireEvent.press(screen.getByRole("button", { name: "Intentar de nuevo" }));
    await waitFor(() => expect(pedir.mock.calls.length).toBeGreaterThan(antes));
  });
});

it("una pregunta frecuente se abre para leer la respuesta", async () => {
  await abrir(PreguntasFrecuentes);
  await fireEvent.press(await screen.findByRole("button", { name: "¿Cómo compro un boleto?" }));
  expect(screen.getByText(/Apartamos tus números/)).toBeTruthy();
});

describe("vacíos", () => {
  it.each<[string, ComponentType, Partial<Record<keyof RepositorioCompradores, unknown>>, string, Record<string, string>?]>([
    ["Regalos", Regalos, { regalos: async () => [] }, "Aquí van tus regalos"],
    ["Avisos", Avisos, { avisos: async () => ({ avisos: [], total: 0 }), avisosNoLeidos: async () => 0 }, "Estás al día"],
    ["Solicitudes", Solicitudes, { solicitudesMensajes: async () => [] }, "Nada por responder"],
    ["Amigos", TuGente, { amigos: async () => [], seguidos: async () => [], seguidores: async () => [] }, "Todavía no tienes amigos aquí", { ver: "amigos" }],
    ["Para ti", ParaTi, { descubrir: async () => [], rifas: async () => [] }, "Todavía no hay rifas para ti"],
  ])("%s", async (_, Pantalla, cambios, titulo, params = {}) => {
    await abrir(Pantalla, cambios, params);
    expect(await screen.findByText(titulo)).toBeTruthy();
  });
});

describe("Regalo", () => {
  it("confirma que llegó y lo dice", async () => {
    const real = crearRepoPrueba({ ahora: () => HOY });
    const confirmar = jest.fn((id: string, opciones?: { mensaje?: string; mostrar?: boolean }) => real.confirmarRegalo(id, opciones));
    await abrir(Regalo, { confirmarRegalo: confirmar }, { id: "RG-00142-02" });
    await fireEvent.press(await screen.findByRole("button", { name: "Sí, lo recibí" }));
    expect(confirmar).not.toHaveBeenCalled();
    await fireEvent.press(await screen.findByRole("button", { name: "Sí, lo recibí completo" }));
    await waitFor(() => expect(confirmar).toHaveBeenCalledWith("RG-00142-02", { mostrar: false }));
    expect(screen.queryByRole("button", { name: "No me ha llegado" })).toBeNull();
  });

  it("solo dice que avisa cuando el servidor lo guardó", async () => {
    const pedir = jest.fn(SIN_RED);
    await abrir(Regalo, { avisarmeRegalo: pedir }, { id: "RG-00142-04" });
    await fireEvent.press(await screen.findByRole("button", { name: "Avísame cuando elijan" }));
    await waitFor(() => expect(pedir).toHaveBeenCalledWith("RG-00142-04", true));
    expect(screen.getByRole("button", { name: "Avísame cuando elijan" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ya no me avises" })).toBeNull();
  });

  it("pide el aviso y deja quitarlo", async () => {
    await abrir(Regalo, {}, { id: "RG-00142-04" });
    await fireEvent.press(await screen.findByRole("button", { name: "Avísame cuando elijan" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Ya no me avises" }));
    expect(await screen.findByRole("button", { name: "Avísame cuando elijan" })).toBeTruthy();
  });

  it("no envía información vacía; con texto, queda en el caso", async () => {
    await abrir(Regalo, {}, { id: "RG-PERSONA" });
    await fireEvent.press(await screen.findByRole("button", { name: "Agregar información" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Enviar" }));
    expect(screen.queryByText("Lo que agregaste")).toBeNull();
    await fireEvent.changeText(screen.getByLabelText(/Cuéntanos/), "Tampoco está en el correo no deseado.");
    await fireEvent.press(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("Tampoco está en el correo no deseado.")).toBeTruthy();
  });

  it("el aviso sobre Boletos sale una sola vez por regalo", async () => {
    const g = await crearRepoPrueba({ ahora: () => HOY }).regalo("RG-GANASTE");
    const cambios = { regalos: async () => [g] };
    await abrir(RegaloAviso, cambios);
    expect(await screen.findByText("Te salió un regalo")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Cerrar aviso" }));
    expect(screen.queryByText("Te salió un regalo")).toBeNull();
    await screen.unmount();
    const otra = jest.fn(cambios.regalos);
    await abrir(RegaloAviso, { regalos: otra });
    await waitFor(() => expect(otra).toHaveBeenCalled());
    expect(screen.queryByText("Te salió un regalo")).toBeNull();
  });

  it("si otro teléfono ya respondió, muestra lo que dice el servidor", async () => {
    await abrir(RegaloDatos, { dejarDatosRegalo: falla("conflicto", "Ya dejaste tus datos.") }, { id: "RG-GANASTE" });
    await fireEvent.changeText(await screen.findByLabelText(/Correo/), "laura@ejemplo.com");
    await fireEvent.press(screen.getByRole("button", { name: "Revisar" }));
    await fireEvent.press(await screen.findByRole("checkbox"));
    await fireEvent.press(screen.getByRole("button", { name: /Enviar|Confirmar|Está bien/ }));
    expect(await screen.findByText("Ya dejaste tus datos.")).toBeTruthy();
  });

  it("no pide datos de un regalo que ya se cerró", async () => {
    await abrir(RegaloDatos, {}, { id: "RG-VENCIO" });
    expect(await screen.findByText("Tus datos ya no se pueden cambiar")).toBeTruthy();
  });
});

describe("Enlace de grupo", () => {
  it("vencido, manda a buscar otros", async () => {
    await abrir(GrupoEnlace, { grupoPorEnlace: falla("no_encontrado", "No existe") }, { codigo: "ZZZZZ" });
    expect(await screen.findByText("Este enlace ya no sirve")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Ver otros grupos" }));
    expect(simulado().router.replace).toHaveBeenCalledWith("/comunidad");
  });

  const GRUPO = { id: "g-1", nombre: "Moteros de Medellín", cantidadMiembros: 24, categoria: "Motos" };

  it("con entrada directa, un toque lleva al grupo", async () => {
    const unirse = jest.fn(async () => ({ estado: "miembro" }));
    await abrir(GrupoEnlace, { grupoPorEnlace: async () => ({ ...GRUPO, estado: "invitado" }), unirseAGrupo: unirse }, { codigo: "M3D4L" });
    await fireEvent.press(await screen.findByRole("button", { name: "Entrar al grupo" }));
    await waitFor(() => expect(simulado().router.replace).toHaveBeenCalledWith("/grupo/g-1"));
    expect(unirse).toHaveBeenCalledWith("g-1", "M3D4L");
  });

  it("con aprobación, queda la solicitud y se puede retirar", async () => {
    const retirarse = jest.fn(async () => undefined);
    await abrir(GrupoEnlace, { grupoPorEnlace: async () => ({ ...GRUPO, estado: "fuera" }), unirseAGrupo: async () => ({ estado: "solicitado" }), retirarseDeGrupo: retirarse }, { codigo: "M3D4L" });
    await fireEvent.press(await screen.findByRole("button", { name: "Pedir entrar" }));
    expect(await screen.findByText("Ya pediste entrar. Quien administra el grupo decide.")).toBeTruthy();
    expect(simulado().router.replace).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Retirar solicitud" }));
    expect(await screen.findByRole("button", { name: "Pedir entrar" })).toBeTruthy();
    expect(retirarse).toHaveBeenCalledWith("g-1");
  });
});

describe("Idioma y país", () => {
  it("la primera vez pide idioma y luego país", async () => {
    await abrir(Bienvenida);
    expect(await screen.findByText("¿En qué idioma te hablamos?")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
    expect(simulado().router.push).toHaveBeenCalledWith("/bienvenida?paso=pais");
    await screen.unmount();
    await abrir(Bienvenida, {}, { paso: "pais" });
    expect(await screen.findByText("¿En qué país vives?")).toBeTruthy();
  });

  it("solo promete avisar si quedó guardado", async () => {
    await abrir(Pais, { avisarmeDePais: falla("no_implementado", "No está") }, { pais: "MX" });
    await fireEvent.press(await screen.findByRole("button", { name: "Avísame cuando abran" }));
    expect(await screen.findByText("Todavía no podemos guardar este aviso. Vuelve a mirar más adelante.")).toBeTruthy();
    expect(screen.queryByText("Listo, te avisamos")).toBeNull();
  });

  it("si quedó guardado, lo dice", async () => {
    await abrir(Pais, { avisarmeDePais: async () => undefined }, { pais: "PE" });
    await fireEvent.press(await screen.findByRole("button", { name: "Avísame cuando abran" }));
    expect(await screen.findByText("Listo, te avisamos")).toBeTruthy();
  });

  it("el aviso se puede quitar", async () => {
    const real = crearRepoPrueba({ ahora: () => HOY });
    const quitar = jest.fn((pais: string) => real.quitarAvisoDePais(pais));
    await abrir(Pais, { avisarmeDePais: async () => undefined, quitarAvisoDePais: quitar }, { pais: "MX" });
    await fireEvent.press(await screen.findByRole("button", { name: "Avísame cuando abran" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Ya no me avisen" }));
    expect(await screen.findByRole("button", { name: "Avísame cuando abran" })).toBeTruthy();
    expect(quitar).toHaveBeenCalledWith("MX");
  });
});

describe("Lo que te gusta, al detalle", () => {
  it("muestra productos y marcas bajo su categoría y los tipos de video, y se quitan", async () => {
    await abrir(Gustos);
    expect(await screen.findByText("Moto deportiva")).toBeTruthy();
    expect(screen.getByText("Videos que más ves")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Quitar Yamaha" }));
    await waitFor(() => expect(screen.queryByText("Yamaha")).toBeNull());
    expect(screen.getByText("Moto deportiva")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Quitar Una persona explica" }));
    await waitFor(() => expect(screen.queryByText("Videos que más ves")).toBeNull());
  });

  it("«Para qué te gustan» dice de dónde sale y se quita de a uno", async () => {
    await abrir(Gustos);
    expect(await screen.findByText("Para qué te gustan")).toBeTruthy();
    expect(screen.getByText(/Por lo que se dice en los videos/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Quitar Para la casa" }));
    await waitFor(() => expect(screen.queryByText("Para la casa")).toBeNull());
    expect(screen.getByText("Para trabajar")).toBeTruthy();
  });

  it("si no se pudo quitar, lo dice y sigue ahí", async () => {
    await abrir(Gustos, { quitarDetalleGusto: SIN_RED });
    await fireEvent.press(await screen.findByRole("button", { name: "Quitar Yamaha" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Quitar Yamaha" })).toBeEnabled());
    expect(screen.queryByText("Quitamos Yamaha.")).toBeNull();
  });

  it("sin detalles no aparece nada nuevo", async () => {
    const g = await crearRepoPrueba({ ahora: () => HOY }).gustos();
    await abrir(Gustos, { gustos: async () => ({ ...g, categorias: g.categorias.map(({ detalles: _, ...c }) => c), contenidos: [], temas: [] }) });
    expect(await screen.findByText("Qué más te mostramos")).toBeTruthy();
    expect(screen.queryByText("Videos que más ves")).toBeNull();
    expect(screen.queryByText("Para qué te gustan")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Quitar / })).toBeNull();
  });
});
