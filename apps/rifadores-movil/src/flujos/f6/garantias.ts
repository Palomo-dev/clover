/** Las garantías que muestra el panel. Cada una sale solo si los datos de la rifa la sostienen. */
import { calcularAdelanto, formatearFecha, formatearPesos, type ReglasRifa, type Rifa, type Rifador } from "@clover/datos-rifadores";
import type { NombreIcono } from "@/locales";

export interface FilaGarantia {
  nombre: string;
  icono: NombreIcono;
  detalle: string;
  /** El servidor tiene un comprobante para bajar. */
  comprobante?: boolean;
}

type RifaGarantias = Pick<Rifa, "autorizacion" | "linea" | "evidencias" | "combo" | "nivelGarantias" | "poliza" | "comprobanteDerechos" | "derechosPagados" | "boletos" | "precio" | "premio" | "estado">;

export function garantiasDe(rifa: RifaGarantias, rifador: Pick<Rifador, "nombre" | "nit" | "verificado">, reglas: Pick<ReglasRifa, "porcentajes">): FilaGarantia[] {
  const paso = (...estados: string[]) => [...rifa.linea].reverse().find((h) => estados.includes(h.estado));
  // Clover aprueba después de revisar cada prueba: con la aprobación, el premio ya está verificado aunque el servidor
  // no diga el estado de cada archivo.
  const aprobada = paso("Aprobada", "Autorizada");
  const pruebas = rifa.evidencias.filter((e) => e.id !== "propiedad");
  const premioVerificado = Boolean(rifa.autorizacion || aprobada) || (pruebas.length > 0 && pruebas.every((e) => e.estado === "Aprobada"));
  const filas: FilaGarantia[] = [];
  if (rifador.verificado) filas.push({ nombre: "Rifador verificado", icono: "perfil", detalle: `${rifador.nombre}${rifador.nit ? ` · NIT ${rifador.nit}` : ""}` });
  if (premioVerificado) {
    const cuando = aprobada ? ` · ${formatearFecha(aprobada.fecha)}` : "";
    filas.push(
      rifa.combo
        ? { nombre: `Los ${rifa.combo.premios.length} premios verificados`, icono: "premio", detalle: `Uno por uno${cuando}` }
        : { nombre: "Premio verificado", icono: "premio", detalle: `Clover revisó sus documentos${cuando}` },
    );
  }
  if (rifa.autorizacion) {
    const autorizada = paso("Autorizada");
    filas.push({ nombre: `Autorización ${rifa.autorizacion}`, icono: "autorizacion", detalle: autorizada ? `Autorizada el ${formatearFecha(autorizada.fecha)}` : "Autorizada" });
  }
  // Sin la firma del respaldo no se puede publicar: una verificada que salió a la venta lo tiene activo.
  if (rifa.nivelGarantias === "verificada" && paso("En venta")) {
    filas.push({ nombre: "Entrega respaldada por Clover", icono: "poliza", detalle: rifa.estado === "Liquidada" ? "Cerrado" : "Respondemos si no se entrega" });
  }
  if (rifa.poliza?.vigente) filas.push({ nombre: "Póliza vigente", icono: "poliza", detalle: [rifa.poliza.numero, rifa.poliza.modo === "aliada" ? "Aseguradora aliada" : "Póliza propia"].filter(Boolean).join(" · ") });
  if (rifa.autorizacion && rifa.comprobanteDerechos) {
    const derechos = rifa.derechosPagados ?? calcularAdelanto({ boletos: rifa.boletos, precio: rifa.precio, valorPremio: rifa.premio.valor, porcentajes: reglas.porcentajes, polizaPropia: rifa.poliza?.modo === "propia" }).derechos;
    filas.push({ nombre: "Derechos pagados", icono: "derechos-pagados", detalle: `${formatearPesos(derechos)} · N.º ${rifa.comprobanteDerechos.replace(/^(Comprobante\s*)?N\.º\s*/, "")}`, comprobante: true });
  }
  return filas;
}
