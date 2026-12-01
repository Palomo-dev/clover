import { mockPermiso, mockRouter, reiniciar } from "./simulaciones";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import C24Mensajes from "@/pantallas/f3/C24Mensajes";
import C25Conversacion from "@/pantallas/f3/C25Conversacion";
import C26Grupo from "@/pantallas/f3/C26Grupo";
import C26Miembros from "@/pantallas/f3/C26Miembros";
import C26Rifas from "@/pantallas/f3/C26Rifas";
import C27CrearGrupo from "@/pantallas/f3/C27CrearGrupo";
import C28Canal from "@/pantallas/f3/C28Canal";
import C29Reportar from "@/pantallas/f3/C29Reportar";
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
    expect(await screen.findByText("Motos del Valle S.A.S.")).toBeTruthy();
    expect(screen.getByText("Asistente de Clover")).toBeTruthy();
    expect(screen.getByText("Inteligencia artificial")).toBeTruthy();
    expect(screen.getByText("Moteros de Medellín")).toBeTruthy();
    expect(screen.getByText("Entérate cuando te respondan")).toBeTruthy();
    await fireEvent.press(screen.getAllByText("Ahora no")[0]!);
    expect(screen.queryByText("Entérate cuando te respondan")).toBeNull();
    await fireEvent.press(screen.getByText("Canales"));
    expect(screen.getByText("Te unimos al canal de cada rifa en la que compras.")).toBeTruthy();
    expect(screen.queryByText("andres.m")).toBeNull();
    await fireEvent.press(screen.getByText("Asistente de Clover"));
    expect(mockRouter.push).toHaveBeenCalledWith("/asistente");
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
    expect(await screen.findByText("Tu boleto: 0427")).toBeTruthy();
    expect(screen.getAllByText(/teléfono oculto/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/enlace de pago oculto/).length).toBeGreaterThan(0);
    expect(screen.getByText("Ocultamos un número de teléfono.")).toBeTruthy();
    expect(screen.getByText("Ocultamos un enlace de pago.")).toBeTruthy();
    expect(screen.getByText("Visto")).toBeTruthy();
    expect(screen.queryByText(RESPONSABLE)).toBeNull();
  });

  it("envía con eco local, oculta el teléfono y no envía números de tarjeta", async () => {
    await render(
      <ProveedorDePrueba>
        <C25Conversacion />
      </ProveedorDePrueba>,
    );
    const campo = await screen.findByLabelText("Escribe un mensaje");
    await fireEvent.changeText(campo, "Mi número es 300 123 4567");
    expect(screen.getByText("Parece un número de teléfono. Lo ocultaremos al enviar.")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Enviar"));
    expect(await screen.findByText("No enviamos el teléfono.")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Escribe un mensaje"), "4111 1111 1111 1111");
    await fireEvent.press(screen.getByLabelText("Enviar"));
    expect(await screen.findByText("No enviamos ese mensaje porque parece un número de tarjeta.")).toBeTruthy();
  });
});

describe("C26 · Grupo", () => {
  beforeEach(() => reiniciar({ id: "g-moteros-medellin" }));

  it("chat con reglas y tarjeta compartida; las pestañas navegan", async () => {
    await render(
      <ProveedorDePrueba>
        <C26Grupo />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("¿Alguien más compró en la de la MT-03?")).toBeTruthy();
    expect(screen.getByText("Reglas del grupo: nada de ventas por fuera de Clover, teléfonos ni enlaces de pago.")).toBeTruthy();
    expect(screen.getByText("andres.m agregó a caro.g.")).toBeTruthy();
    expect(screen.getByText("24")).toBeTruthy();
    expect(screen.queryByText(RESPONSABLE)).toBeNull();
    await fireEvent.press(screen.getByRole("tab", { name: "Miembros" }));
    expect(mockRouter.replace).toHaveBeenCalledWith("/grupo/g-moteros-medellin/miembros");
  });

  it("Miembros con el administrador", async () => {
    await render(
      <ProveedorDePrueba>
        <C26Miembros />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("laura.r (tú)")).toBeTruthy();
    expect(screen.getByText("Administrador")).toBeTruthy();
  });

  it("Rifas compartidas con quién las compartió", async () => {
    await render(
      <ProveedorDePrueba>
        <C26Rifas />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Compartida por andres.m")).toBeTruthy();
    expect(screen.getByText("Ventas cerradas · Sorteo 02/12/2026")).toBeTruthy();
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
    expect(screen.getByRole("button", { name: "Crear" })).toBeDisabled();
    const nombre = screen.getByLabelText("Nombre del grupo");
    await fireEvent.changeText(nombre, "Motos 3001234567");
    expect(screen.getByText("El nombre no puede tener teléfonos, correos ni enlaces.")).toBeTruthy();
    await fireEvent.changeText(nombre, "Rifas del barrio");
    expect(screen.getByText("16/40")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Crear" }));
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

  it("publicaciones de solo lectura con dato de Clover y línea responsable", async () => {
    await render(
      <ProveedorDePrueba>
        <C28Canal />
      </ProveedorDePrueba>,
    );
    expect(await screen.findByText("Póliza al día")).toBeTruthy();
    expect(screen.getByText("Dato de Clover")).toBeTruthy();
    expect(screen.getByText("Tu boleto: 0427")).toBeTruthy();
    expect(screen.getByText("Canal de solo lectura.")).toBeTruthy();
    expect(screen.getByText(RESPONSABLE)).toBeTruthy();
    await fireEvent.press(screen.getByText("Ver la rifa"));
    expect(mockRouter.push).toHaveBeenCalledWith("/rifa/moto-yamaha-mt03");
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
    expect(await screen.findByText("Mensaje de Motos del Valle S.A.S. · 30/11/2026 · 10:45")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Enviar el reporte" })).toBeDisabled();
    await fireEvent.press(screen.getByRole("radio", { name: "Insultos, acoso o amenazas" }));
    expect(screen.getByText("Si alguien está en peligro, llama a la línea de emergencias 123.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Bloquear también a Motos del Valle S.A.S."));
    await fireEvent.press(screen.getByRole("button", { name: "Enviar el reporte" }));
    expect(await screen.findByText("Recibimos tu reporte")).toBeTruthy();
    expect(screen.getByText("Código del reporte: REP-000123")).toBeTruthy();
    expect(screen.getByText("También bloqueaste a Motos del Valle S.A.S.")).toBeTruthy();
  });
});
