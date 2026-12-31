import { AVISO_TARJETA, type Mensaje } from "@clover/datos-compradores";
import { mockPermiso, mockRouter, reiniciar } from "./simulaciones";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { construirFilas } from "@/pantallas/f3/comun/mensajes";
import C24Mensajes from "@/pantallas/f3/C24Mensajes";
import C25Conversacion from "@/pantallas/f3/C25Conversacion";
import C26Grupo from "@/pantallas/f3/C26Grupo";
import C26Miembros from "@/pantallas/f3/C26Miembros";
import C26Rifas from "@/pantallas/f3/C26Rifas";
import C27CrearGrupo from "@/pantallas/f3/C27CrearGrupo";
import C28Canal from "@/pantallas/f3/C28Canal";
import C29Reportar from "@/pantallas/f3/C29Reportar";
import { cambiarEstadoF3 } from "@/pantallas/f3/comun/estadoLocal";
import { ProveedorDePrueba, crearRepoPrueba } from "../utilidades";

const RESPONSABLE = "Juega con responsabilidad · +18 · Aplican condiciones";

describe("C24 · Mensajes", () => {
  beforeEach(() => reiniciar());

  it("fija el asistente arriba, lista las conversaciones y muestra el permiso previo", async () => {
    await render(
      <ProveedorDePrueba>
        <C24Mensajes />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Motos del Valle")).toBeTruthy();
    expect(screen.getByText("Asistente de Clover")).toBeTruthy();
    expect(screen.getByText("Inteligencia artificial")).toBeTruthy();
    expect(screen.getByText("Moteros de Medellín")).toBeTruthy();
    expect(screen.getByText("Entérate cuando te respondan")).toBeTruthy();
    await fireEvent.press(screen.getAllByText("Ahora no")[0]!);
    expect(screen.queryByText("Entérate cuando te respondan")).toBeNull();
    await fireEvent.press(screen.getByText("Canales"));
    expect(screen.queryByText("andres.m")).toBeNull();
    await fireEvent.press(screen.getByText("Asistente de Clover"));
    expect(mockRouter.push).toHaveBeenCalledWith("/asistente");
  });

  it("un grupo recién aceptado sale sin cerrar la app, y un canal sin publicaciones no deja un punto suelto", async () => {
    const repo = Object.assign(crearRepoPrueba(), { modo: "api" as const });
    const lista = await repo.conversaciones();
    const canal = { ...lista.find((c) => c.tipo === "canal")!, vistaPrevia: "" };
    let llega = [canal];
    jest.spyOn(repo, "conversaciones").mockImplementation(async () => llega);
    jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
    try {
      await render(
        <ProveedorDePrueba repositorio={repo}>
          <C24Mensajes />
        </ProveedorDePrueba>,
      );
      await act(async () => jest.advanceTimersByTimeAsync(1000));
      expect(screen.getByText("Canal")).toBeTruthy();
      expect(screen.queryByText("Rifadores pro")).toBeNull();
      llega = [{ ...lista.find((c) => c.tipo === "grupo")!, id: "CV-9", nombre: "Rifadores pro" }, canal];
      await act(async () => jest.advanceTimersByTimeAsync(13_000));
      expect(screen.getByText("Rifadores pro")).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it("con notificaciones negadas ofrece abrir los ajustes", async () => {
    mockPermiso.estado = "negado";
    await render(
      <ProveedorDePrueba>
        <C24Mensajes />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Las notificaciones están apagadas")).toBeTruthy();
    expect(screen.getByText("Abrir ajustes del teléfono")).toBeTruthy();
  });
});

describe("C25 · Conversación", () => {
  beforeEach(() => reiniciar({ id: "c-motos-del-valle" }));

  it("muestra la rifa arriba, los datos ocultos y sus avisos", async () => {
    await render(
      <ProveedorDePrueba>
        <C25Conversacion />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Tu boleto 0427")).toBeTruthy();
    expect(screen.getAllByText(/teléfono oculto/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/enlace de pago oculto/).length).toBeGreaterThan(0);
    expect(screen.getByText("Ocultamos un dato de contacto.")).toBeTruthy();
    expect(screen.getByText("Ocultamos un enlace de pago.")).toBeTruthy();
    expect(screen.getByText(/Visto$/)).toBeTruthy();
    expect(screen.queryByText(RESPONSABLE)).toBeNull();
  });

  it("envía con eco local, oculta el teléfono y no envía números de tarjeta", async () => {
    await render(
      <ProveedorDePrueba>
        <C25Conversacion />
      </ProveedorDePrueba>,
    );
    const campo = await screen.findByLabelText("Mensaje");
    await fireEvent.changeText(campo, "Mi número es 300 123 4567");
    expect(screen.getByText("Parece un número de teléfono. Lo ocultaremos al enviar.")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Enviar"));
    expect(await screen.findByText("Ocultamos un dato de contacto.")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Mensaje"), "4111 1111 1111 1111");
    await fireEvent.press(screen.getByLabelText("Enviar"));
    expect(await screen.findByText(AVISO_TARJETA)).toBeTruthy();
    expect(screen.getByLabelText("Mensaje").props.value).toBe("4111 1111 1111 1111");
  });

  it("la caja queda libre al tocar Enviar, sin esperar al servidor", async () => {
    const repo = crearRepoPrueba();
    let contestar: (m: Mensaje) => void = () => undefined;
    const enviar = jest.spyOn(repo, "enviarMensaje").mockImplementation(() => new Promise((ok) => (contestar = ok)));
    await render(
      <ProveedorDePrueba repositorio={repo}>
        <C25Conversacion />
      </ProveedorDePrueba>,
    );
    await fireEvent.changeText(await screen.findByLabelText("Mensaje"), "¿Hacen envíos?");
    await fireEvent.press(screen.getByLabelText("Enviar"));
    expect(screen.getByLabelText("Mensaje").props.value).toBe("");
    expect(screen.getAllByText("¿Hacen envíos?")).toHaveLength(1);
    await act(async () => contestar({ id: "m-9", conversacionId: "c-motos-del-valle", autor: "yo", fecha: "2026-11-30T10:50:00-05:00", tipo: "texto", texto: "¿Hacen envíos?", estado: "enviado" }));
    expect(screen.getAllByText("¿Hacen envíos?")).toHaveLength(1);
    expect(enviar).toHaveBeenCalledTimes(1);
  });

  it("la burbuja es la misma desde que sale hasta que el servidor la devuelve", () => {
    const base = { conversacionId: "CV-1", autor: "yo", tipo: "texto", texto: "Hola" } as const;
    const suya: Mensaje = { ...base, id: "m-1", autor: "otro", fecha: "2026-11-30T10:05:00-05:00" };
    // El reloj del teléfono va atrasado: lo que sale queda de último igual.
    const sale: Mensaje = { ...base, id: "local-1", fecha: "2026-11-30T10:00:00-05:00", estado: "enviando" };
    const guardado: Mensaje = { ...base, id: "m-2", idCliente: "local-1", fecha: "2026-11-30T10:06:00-05:00", estado: "enviado" };
    const claves = (ms: Mensaje[]) => construirFilas(ms).flatMap((f) => (f.tipo === "mensaje" ? [f.clave] : []));
    expect(claves([suya, sale])).toEqual(["m-1", "local-1"]);
    expect(claves([suya, guardado, sale])).toEqual(["m-1", "local-1"]);
    expect(claves([suya, guardado, { ...sale, id: "m-2", idCliente: "local-1", estado: "enviado" }])).toEqual(["m-1", "local-1"]);
  });
});

describe("Con la API · lo que antes era solo local", () => {
  /** El ejemplo, contestando como la API: el chat nuevo nace con el primer mensaje. */
  const comoApi = () => {
    const repo = crearRepoPrueba();
    return Object.assign(repo, { modo: "api" as const });
  };

  it("el primer mensaje a una persona crea la conversación y abre su chat", async () => {
    reiniciar({ id: "nuevo", con: "caro-g" });
    const repo = comoApi();
    const enviar = jest.spyOn(repo, "enviarMensaje").mockResolvedValue({ id: "m1", conversacionId: "CV-1", autor: "yo", fecha: "2026-11-30T10:00:00-05:00", tipo: "texto", texto: "Hola", estado: "enviado" });
    await render(
      <ProveedorDePrueba repositorio={repo}>
        <C25Conversacion />
      </ProveedorDePrueba>,
    );
    await fireEvent.changeText(await screen.findByLabelText("Mensaje"), "Hola");
    await fireEvent.press(screen.getByLabelText("Enviar"));
    // Cambia la dirección del mismo chat: abrir otro encima lo volvía a cargar entero.
    await waitFor(() => expect(mockRouter.setParams).toHaveBeenCalledWith({ id: "CV-1", con: undefined }));
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(enviar).toHaveBeenCalledWith("nueva-caro-g", "Hola", { idCliente: expect.stringMatching(/^local-/) });
  });

  it("silenciar y salir de un grupo se guardan en el repositorio", async () => {
    reiniciar({ id: "g-moteros-medellin" });
    const repo = crearRepoPrueba();
    const ajustar = jest.spyOn(repo, "ajustarConversacion");
    const salir = jest.spyOn(repo, "salirDeGrupo");
    await render(
      <ProveedorDePrueba repositorio={repo}>
        <C26Grupo />
      </ProveedorDePrueba>,
    );
    await screen.findByText("24 miembros");
    await fireEvent.press(screen.getByLabelText("Más opciones"));
    await fireEvent.press(await screen.findByRole("switch", { name: /^Silenciar/ }));
    await waitFor(() => expect(ajustar).toHaveBeenCalledWith("g-moteros-medellin", { silenciada: true }));
    await fireEvent.press(screen.getByLabelText("Más opciones"));
    await fireEvent.press((await screen.findAllByText("Salir del grupo"))[0]!);
    await fireEvent.press((await screen.findAllByText("Salir del grupo")).at(-1)!);
    await waitFor(() => expect(salir).toHaveBeenCalledWith("g-moteros-medellin"));
    expect(await screen.findByText("Ya no eres parte de este grupo.")).toBeTruthy();
    cambiarEstadoF3((e) => ({ ...e, ajustes: {}, gruposSalidos: [] }));
  });
});

describe("C26 · Grupo", () => {
  beforeEach(() => reiniciar({ id: "g-moteros-medellin" }));

  it("chat con reglas y tarjeta compartida; la cabecera abre miembros y rifas", async () => {
    await render(
      <ProveedorDePrueba>
        <C26Grupo />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("¿Alguien más compró en la de la MT-03?")).toBeTruthy();
    expect(screen.getByText("Nada de ventas por fuera de Clover, teléfonos ni enlaces de pago.")).toBeTruthy();
    expect(screen.getByText("andres.m agregó a caro.g.")).toBeTruthy();
    expect(screen.getByText("24 miembros")).toBeTruthy();
    expect(screen.queryByText(RESPONSABLE)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Moteros de Medellín. 24 miembros. Ver miembros y rifas" }));
    expect(mockRouter.push).toHaveBeenCalledWith("/grupo/g-moteros-medellin/miembros");
  });

  it("una foto que nadie ha revisado dice que está en revisión, sin mostrarla", async () => {
    const repo = crearRepoPrueba();
    const mensajes = repo.mensajes.bind(repo);
    repo.mensajes = async (id) => {
      const l = await mensajes(id);
      return [...l, { ...l.at(-1)!, id: "m-foto", texto: "", imagen: undefined, fotosEnRevision: 1 }];
    };
    await render(
      <ProveedorDePrueba repositorio={repo}>
        <C26Grupo />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Foto en revisión")).toBeTruthy();
  });

  it("Miembros con el administrador", async () => {
    await render(
      <ProveedorDePrueba>
        <C26Miembros />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("laura.r (tú)")).toBeTruthy();
    expect(screen.getAllByText("Administra el grupo").length).toBeGreaterThan(0);
  });

  it("Rifas compartidas con quién las compartió", async () => {
    await render(
      <ProveedorDePrueba>
        <C26Rifas />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText(/La compartió andres\.m$/)).toBeTruthy();
    expect(screen.getByText(/02\/12\/2026/)).toBeTruthy();
    expect(screen.getByText(RESPONSABLE)).toBeTruthy();
  });
});

describe("C27 · Crear grupo", () => {
  beforeEach(() => reiniciar());

  it("valida el nombre y crea el grupo", async () => {
    const repo = crearRepoPrueba();
    await render(
      <ProveedorDePrueba repositorio={repo}>
        <C27CrearGrupo />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("caro.g")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Crear grupo" })).toBeDisabled();
    const nombre = screen.getByLabelText("Nombre del grupo");
    await fireEvent.changeText(nombre, "Motos 3001234567");
    expect(screen.getByText("El nombre no puede tener teléfonos, correos ni enlaces.")).toBeTruthy();
    await fireEvent.changeText(nombre, "Rifas del barrio");
    expect(screen.getByText("16/40")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Crear grupo" }));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalled());
    const destino = mockRouter.replace.mock.calls[0]?.[0] as { params: { id: string; nuevo: string; enlace: string } };
    expect(destino.params.nuevo).toBe("1");
    expect(destino.params.enlace).toBe("1");
    expect((await repo.grupo(destino.params.id)).nombre).toBe("Rifas del barrio");
  });

  it("pregunta antes de descartar lo escrito", async () => {
    await render(
      <ProveedorDePrueba>
        <C27CrearGrupo />
      </ProveedorDePrueba>,
    );
    await fireEvent.changeText(await screen.findByLabelText("Nombre del grupo"), "Algo");
    await fireEvent.press(screen.getByLabelText("Cerrar"));
    expect(screen.getByText("¿Descartar el grupo?")).toBeTruthy();
  });
});

describe("C28 · Canal de la rifa", () => {
  beforeEach(() => reiniciar({ id: "canal-moto-yamaha-mt03" }));

  it("publicaciones de solo lectura con dato de Clover, sin hablar de póliza en una rifa que no la tiene", async () => {
    await render(
      <ProveedorDePrueba>
        <C28Canal />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Premio revisado")).toBeTruthy();
    expect(screen.getAllByText("Dato de Clover").length).toBeGreaterThan(0);
    expect(screen.getByText("Tu boleto 0427")).toBeTruthy();
    expect(screen.getByText("Canal de solo lectura")).toBeTruthy();
    expect(screen.queryByText(/[Pp]óliza/)).toBeNull();
    await fireEvent.press(screen.getByText("Ver mi boleto"));
    expect(mockRouter.push).toHaveBeenCalledWith("/boleto/b-0427");
  });
});

describe("C29 · Reportar", () => {
  beforeEach(() => reiniciar({ tipo: "mensaje", id: "m-mv-5", conv: "c-motos-del-valle" }));

  it("cita el mensaje, exige motivo y confirma el envío", async () => {
    await render(
      <ProveedorDePrueba>
        <C29Reportar />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText(/^Mensaje de Motos del Valle S\.A\.S\./)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Enviar reporte" })).toBeDisabled();
    await fireEvent.press(screen.getByRole("radio", { name: "Acoso o insultos" }));
    expect(screen.getByText("Si alguien corre peligro, llama a la línea 123.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Bloquear también a Motos del Valle S.A.S."));
    await fireEvent.press(screen.getByRole("button", { name: "Enviar reporte" }));
    expect(await screen.findByText("Gracias por avisar")).toBeTruthy();
    expect(screen.getByText(/Tu reporte es el REP-000123\./)).toBeTruthy();
    expect(screen.getByText("También bloqueaste a Motos del Valle S.A.S.")).toBeTruthy();
  });

  it("dice qué video es aunque no esté entre los primeros de Descubrir", async () => {
    const repo = crearRepoPrueba();
    const e = (await repo.descubrirPagina()).items[0]!;
    repo.descubrir = async () => [];
    repo.videoDescubrir = jest.fn(async () => e);
    reiniciar({ tipo: "video", id: "v-lejos" });
    await render(
      <ProveedorDePrueba repositorio={repo}>
        <C29Reportar />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText(`Video “${e.video.titulo}” · ${e.rifador.nombre}`)).toBeTruthy();
    expect(repo.videoDescubrir).toHaveBeenCalledWith("v-lejos");
  });
});
