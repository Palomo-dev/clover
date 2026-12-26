// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { DatosComprador, FilaEntrega, PlazoDeclaracion } from "@/datos/tipos/dinero";
import {
  AvisoDeclaracionVencida, DatosJugador, documentoCorto, documentoSeguro, filasEstadoPremio, NotaCodigo, textoPlazoDeclaracion,
} from "./coljuegos";
import { lineaEstado } from "./util";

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
    render(<NotaCodigo codigo={{ visible: "••••-Q9TD", completo: false, generado: "2026-11-29T09:40:00-05:00", vigenteHasta: "2027-11-29", vencido: false }} />);
    expect(screen.getByText("Solo lo ve completo quien cierra entregas.")).toBeTruthy();
    expect(screen.getByText(/Vigente hasta/).textContent).toBe("Vigente hasta 29/11/2027");
  });

  it("completo: sin la ayuda; vencido y usado al subir el acta", () => {
    render(
      <NotaCodigo
        codigo={{ visible: "7K2M-Q9TD", completo: true, generado: "2026-11-29T09:40:00-05:00", vigenteHasta: "2026-11-30", vencido: true, usado: "2026-12-03T18:22:00-05:00" }}
      />,
    );
    expect(screen.queryByText("Solo lo ve completo quien cierra entregas.")).toBeNull();
    expect(screen.getByText("Vencido")).toBeTruthy();
    expect(screen.getByText(/Usado el/).textContent).toBe("Usado el 03/12/2026 18:22 al subir el acta");
  });
});

describe("A-19 · declaración jurada", () => {
  it("el plazo sale de textoPlazo y del vencimiento", () => {
    expect(textoPlazoDeclaracion(PLAZO)).toBe("Plazo para la declaración jurada: 5 días hábiles desde el acta · vence 10/12/2026");
    expect(textoPlazoDeclaracion({ ...PLAZO, subida: "2026-12-03T18:24:00-05:00" })).toContain(" · subida el 03/12/2026 18:24");
  });

  it("vigente no muestra aviso; vencida avisa que la rifa queda marcada", () => {
    const { container } = render(<AvisoDeclaracionVencida plazo={PLAZO} />);
    expect(container.textContent).toBe("");
    render(<AvisoDeclaracionVencida plazo={{ ...PLAZO, vencida: true, rifaMarcada: true }} />);
    expect(screen.getByRole("note").textContent).toBe(
      "Venció el plazo de la declaración jurada. La rifa queda marcada: el rifador no podrá tramitar rifas nuevas.",
    );
  });

  it("en la cola, la declaración vencida va antes que el premio prescrito, y los dos antes que el estado", () => {
    const f = { estado: "acta_por_revisar", pausada: false } as FilaEntrega;
    const linea = (x: Partial<FilaEntrega>) => lineaEstado({ ...f, ...x }, "2026-12-04");
    expect(linea({})).toBe("Acta por revisar");
    expect(linea({ estadoPremio: "pendiente_por_reclamar" })).toBe("Acta por revisar");
    expect(linea({ estadoPremio: "prescrito" })).toBe("Premio prescrito");
    expect(linea({ estadoPremio: "prescrito", declaracionVencida: true })).toBe("Declaración vencida");
  });

  it("los demás estados de la cola", () => {
    const linea = (x: Partial<FilaEntrega>) => lineaEstado({ pausada: false, ...x } as FilaEntrega, "2026-12-04");
    expect(linea({ estado: "vencida" })).toBe("Vencida");
    expect(linea({ estado: "falta_declaracion" })).toBe("Falta declaración");
    expect(linea({ estado: "agendada", agendada: "2026-12-05T10:00:00-05:00" })).toBe("Agendada mañana");
    expect(linea({ estado: "agendada", agendada: "2026-12-09T10:00:00-05:00" })).toBe("Agendada 09/12");
    expect(linea({ estado: "por_agendar", pausada: true, alerta: "CS-0423" })).toBe("En pausa");
    expect(linea({ estado: "por_agendar", alerta: "CS-0423" })).toBe("Alerta CS-0423");
    expect(linea({ estado: "por_agendar" })).toBe("Por agendar");
    expect(linea({ estado: "correccion_pedida" })).toBe("Corrección pedida");
    expect(linea({ estado: "esperando_resultado" })).toBe("Falta el resultado");
    expect(linea({ estado: "prescrito" })).toBe("Premio prescrito");
    expect(linea({ estado: "cerrada" })).toBe("Cerrada");
  });
});

describe("A-17 · estado del premio", () => {
  it("pendiente dice cuándo prescribe; prescrito, cuándo prescribió; entregado, solo el estado", () => {
    expect(filasEstadoPremio("pendiente_por_reclamar", "2027-11-19")).toEqual([{ etiqueta: "Estado", valor: "Pendiente por reclamar" }, { etiqueta: "Prescribe", valor: "19/11/2027" }]);
    expect(filasEstadoPremio("prescrito", "2026-11-28")[1]).toEqual({ etiqueta: "Prescribió", valor: "28/11/2026" });
    expect(filasEstadoPremio("entregado", "2027-11-19")).toHaveLength(1);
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
    expect(documentoCorto({ ...DATOS, documento: "1052381187" })).toBe("C.C. •••• 1187");
  });
});
