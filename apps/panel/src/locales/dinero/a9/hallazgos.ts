/**
 * A9 · «Lo que encontramos» de un caso de soporte. El repositorio manda pares etiqueta y valor;
 * los que dicen algo del pago, la reserva o el boleto se leen como reglas (qué pasó y si está
 * bien); lo que no se reconoce queda como dato, sin interpretarlo.
 */
import type { DatoEtiquetado, DetalleCasoSoporte } from "@/datos/tipos/dinero";
import { boleto, fechaHora, hora } from "@/locales/formato";
import { pesosJuntos } from "../piezas";

export interface ReglaHallazgo {
  clave: string;
  texto: string;
  detalle?: string;
  estado: "cumple" | "no-cumple" | "falta";
  dice: string;
}

type Caso = Pick<DetalleCasoSoporte, "hallazgos" | "pago" | "boleto" | "rifa">;

const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
const CUANTOS = ["", "un minuto", "dos minutos", "tres minutos", "cuatro minutos", "cinco minutos"];

export function leerHallazgos(d: Caso): { reglas: ReglaHallazgo[]; datos: DatoEtiquetado[]; enlace?: { texto: string; ruta: string } } {
  const usados = new Set<DatoEtiquetado>();
  const buscar = (prueba: (h: DatoEtiquetado) => boolean) => d.hallazgos.find(prueba);
  const usar = (h?: DatoEtiquetado) => {
    if (h) usados.add(h);
    return h;
  };
  const reglas: ReglaHallazgo[] = [];

  if (d.pago) {
    const { movimiento, valor, aprobado } = d.pago;
    usar(buscar((h) => h.etiqueta === "Pago" && h.valor === movimiento));
    usar(buscar((h) => h.etiqueta === "Valor"));
    usar(buscar((h) => h.etiqueta === "Aprobado por la pasarela"));
    reglas.push({ clave: "pago", texto: "El pago llegó", detalle: `${pesosJuntos(valor)} · ${fechaHora(aprobado)} · ${movimiento}`, estado: "cumple", dice: "Aprobado" });

    const reserva = buscar((h) => h.etiqueta === "Reserva");
    const horas = /de (\d\d:\d\d) a (\d\d:\d\d)/.exec(reserva?.valor ?? "");
    const tarde = horas?.[2] ? minutos(hora(aprobado)) - minutos(horas[2]) : 0;
    if (reserva && horas && tarde > 0) {
      usar(reserva);
      reglas.push({
        clave: "reserva",
        texto: `La reserva venció ${CUANTOS[tarde] ?? `${tarde} minutos`} antes`,
        detalle: `De ${horas[1]} a ${horas[2]}`,
        estado: "no-cumple",
        dice: "Vencida",
      });
    }
  }

  if (d.boleto) {
    const n = boleto(d.boleto.numero, d.rifa?.boletos);
    usar(buscar((h) => h.etiqueta.startsWith("Boleto") && h.etiqueta.includes(n)));
    const rifa = usar(buscar((h) => h.etiqueta === "Rifa"));
    reglas.push({
      clave: "boleto",
      texto: d.boleto.libre ? `El boleto ${n} sigue libre` : `El boleto ${n} ya no está libre`,
      ...(rifa ? { detalle: rifa.valor } : {}),
      estado: d.boleto.libre ? "cumple" : "no-cumple",
      dice: d.boleto.libre ? "Libre" : "Vendido",
    });
  }

  const enlace = d.hallazgos.find((h) => h.enlace)?.enlace;
  return { reglas, datos: d.hallazgos.filter((h) => !usados.has(h)), ...(enlace ? { enlace } : {}) };
}
