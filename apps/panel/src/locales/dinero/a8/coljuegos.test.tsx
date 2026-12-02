// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { DatosComprador, FilaEntrega, PlazoDeclaracion } from "@/datos/tipos/dinero";
import { lineaEstado } from "./ColaEntregas";
import {
  AvisoDeclaracionVencida, CodigoVerificacion, DatosJugador, documentoSeguro, EstadoPremioDato, IngresoBloqueado, PlazoDeclaracionLinea, textoPlazoDeclaracion,
} from "./coljuegos";

afterEach(cleanup);

const PLAZO: PlazoDeclaracion = {
  dias: 5, textoPlazo: "5 días hábiles", desde: "2026-12-03T18:22:00-05:00", vence: "2026-12-10", vencida: false, rifaMarcada: false,
};

const DATOS: DatosComprador = {
  primerNombre: "Paola", segundoNombre: "Andrea", primerApellido: "Vargas", segundoApellido: "Rincón",
  genero: "femenino", fechaNacimiento: "1994-03-12", lugarNacimiento: "Tunja", tipoDocumento: "cc", documento: "•••• 1187",
  fechaExpedicion: "2012-04-02", lugarExpedicion: "Tunja", municipio: "Duitama", departamento: "Boyacá", direccionRegistrada: true,
};

describe("A-18 · código de verificación del ganador", () => {
  it("enmascarado: lleva la ayuda de quién lo ve completo y su vigencia", () => {
    render(<CodigoVerificacion codigo={{ visible: "••••-Q9TD", completo: false, generado: "2026-11-29T09:40:00-05:00", vigenteHasta: "2027-11-29", vencido: false }} />);
    expect(screen.getByText("••••-Q9TD")).toBeTruthy();
    expect(screen.getByText("Solo lo ve completo quien cierra entregas.")).toBeTruthy();
    expect(screen.getByText(/Vigente hasta/).textContent).toBe("Vigente hasta 29/11/2027");
  });

  it("completo: sin la ayuda; vencido y usado al subir el acta", () => {
    render(
      <CodigoVerificacion
        codigo={{ visible: "7K2M-Q9TD", completo: true, generado: "2026-11-29T09:40:00-05:00", vigenteHasta: "2026-11-30", vencido: true, usado: "2026-12-03T18:22:00-05:00" }}
      />,
    );
    expect(screen.getByText("7K2M-Q9TD")).toBeTruthy();
    expect(screen.queryByText("Solo lo ve completo quien cierra entregas.")).toBeNull();
    expect(screen.getByText("Vencido")).toBeTruthy();
    expect(screen.getByText(/Usado el/).textContent).toBe("Usado el 03/12/2026 18:22 al subir el acta");
  });
});

describe("A-19 · declaración jurada", () => {
  it("el plazo sale de textoPlazo y del vencimiento", () => {
    expect(textoPlazoDeclaracion(PLAZO)).toBe("Plazo para la declaración jurada: 5 días hábiles desde el acta · vence 10/12/2026");
    render(<PlazoDeclaracionLinea plazo={PLAZO} />);
    expect(screen.getByText(/Plazo para la declaración jurada/)).toBeTruthy();
  });

  it("vigente no muestra aviso; vencida avisa que la rifa queda marcada", () => {
    const { container } = render(<AvisoDeclaracionVencida plazo={PLAZO} />);
    expect(container.textContent).toBe("");
    render(<AvisoDeclaracionVencida plazo={{ ...PLAZO, vencida: true, rifaMarcada: true }} />);
    expect(screen.getByRole("note").textContent).toBe(
      "Venció el plazo de la declaración jurada. La rifa queda marcada: el rifador no podrá tramitar rifas nuevas.",
    );
  });

  it("en la cola, la declaración vencida va en la línea 2 del estado, antes que el premio prescrito", () => {
    const f = { estado: "acta_por_revisar", pausada: false } as FilaEntrega;
    expect(lineaEstado(f)).toBeUndefined();
    expect(lineaEstado({ ...f, estadoPremio: "pendiente_por_reclamar" })).toBeUndefined();
    expect(lineaEstado({ ...f, estadoPremio: "prescrito" })).toBe("Premio prescrito");
    expect(lineaEstado({ ...f, estadoPremio: "prescrito", declaracionVencida: true })).toBe("Declaración vencida");
  });
});

describe("A-17 · estado del premio", () => {
  it("pendiente dice cuándo prescribe; prescrito, cuándo prescribió", () => {
    render(<EstadoPremioDato estado="pendiente_por_reclamar" prescribe="2027-11-19" />);
    expect(screen.getByText("Pendiente por reclamar")).toBeTruthy();
    expect(screen.getByText(/Prescribe el/).textContent).toBe("Prescribe el 19/11/2027");
    cleanup();
    render(<EstadoPremioDato estado="prescrito" prescribe="2026-11-28" />);
    expect(screen.getByText(/Prescribió el/).textContent).toBe("Prescribió el 28/11/2026");
  });
});

describe("A-05 · datos del jugador", () => {
  it("nombres y apellidos por separado, documento con 4 dígitos y la dirección solo «Registrada»", () => {
    render(<DatosJugador datos={DATOS} />);
    const dato = (dt: string) => screen.getByText(dt).nextElementSibling?.textContent;
    expect(dato("Nombres")).toBe("Paola Andrea");
    expect(dato("Apellidos")).toBe("Vargas Rincón");
    expect(dato("Tipo de documento")).toBe("Cédula de ciudadanía");
    expect(dato("Documento")).toBe("•••• 1187");
    expect(dato("Género")).toBe("Femenino");
    expect(dato("Residencia")).toBe("Duitama, Boyacá");
    expect(dato("Dirección")).toBe("Registrada");
  });

  it("si el documento llega completo por error, solo deja ver los 4 últimos dígitos", () => {
    expect(documentoSeguro("1052381187")).toBe("•••• 1187");
    expect(documentoSeguro("•••• 1187")).toBe("•••• 1187");
  });
});

describe("A-07 · ingreso bloqueado", () => {
  it("el bloque dice canal, motivo, intentos y hora", () => {
    render(<IngresoBloqueado ingreso={{ canal: "app", motivo: "Códigos de ingreso fallidos", intentos: 3, cuando: "2026-12-02T23:47:00-05:00" }} />);
    const s = screen.getByRole("region", { name: "Ingreso bloqueado" });
    const dato = (dt: string) => screen.getByText(dt).nextElementSibling?.textContent;
    expect(s).toBeTruthy();
    expect(dato("Canal")).toBe("App");
    expect(dato("Motivo")).toBe("Códigos de ingreso fallidos");
    expect(dato("Intentos")).toBe("3");
    expect(dato("Hora")).toBe("02/12/2026 23:47");
  });
});
