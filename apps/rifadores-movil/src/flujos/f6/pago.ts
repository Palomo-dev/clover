/** En qué va el desembolso (R17): la fase, los pasos y la cuenta de un combo. Todo sale de lo que devuelve el repositorio. */
import { formatearCantidad, formatearFecha, formatearPesos, formatearPorcentaje, totalEmitido, type EstadoDesembolso, type Liquidacion, type Porcentajes, type ReglasRifa, type Rifa } from "@clover/datos-rifadores";

export interface PasoPago {
  titulo: string;
  texto?: string;
  estado: "hecho" | "actual" | "pendiente" | "observacion";
}
export interface FilaDatoPago {
  concepto: string;
  valor: string;
  detalle?: string;
  fuerte?: boolean;
}

export type Fase = "espera" | "revision" | "aprobado" | "transferido" | "devuelto";
export type LiquidacionCombo = Liquidacion & { combo: NonNullable<Liquidacion["combo"]> };

export const esCombo = (l: Liquidacion): l is LiquidacionCombo => Boolean(l.combo);
/** En un combo la plata sale completa: mientras falte un premio, espera. */
export const esperaEntregas = (l: Liquidacion): l is LiquidacionCombo => Boolean(l.combo && l.combo.entregados < l.combo.total);

/** El paso marcado `actual` manda; sin él, el último paso con fecha. */
export function faseDe(l: Liquidacion): Fase {
  if (l.devuelto) return "devuelto";
  const paso = l.linea.find((x) => x.actual) ?? [...l.linea].reverse().find((x) => x.fecha);
  if (!paso || (paso.estado === "Entrega registrada" && paso.actual && !paso.fecha)) return "espera";
  if (paso.estado === "Transferido") return paso.fecha ? "transferido" : "aprobado";
  return paso.estado === "Aprobado" && paso.fecha ? "aprobado" : "revision";
}

const fechaDe = (l: Liquidacion, e: EstadoDesembolso) => {
  const f = l.linea.find((x) => x.estado === e)?.fecha;
  return f ? formatearFecha(f) : undefined;
};

export function pasosDelPago(l: Liquidacion, fase: Fase, reglas: Pick<ReglasRifa, "umbralDobleAprobacion" | "pagoDiasHabiles">): PasoPago[] {
  const nota = l.linea.find((x) => x.actual)?.nota;
  // Sin doble aprobación el servidor manda la regla general: decirla en un pago chico confunde.
  const doble = l.dobleAprobacion ? (l.textoDobleAprobacion ?? `La revisan dos personas, por ser más de ${formatearPesos(reglas.umbralDobleAprobacion)}`) : undefined;
  const aprobada = fase === "aprobado" || fase === "transferido" || fase === "devuelto";
  const llega = reglas.pagoDiasHabiles && reglas.pagoDiasHabiles > 1 ? `Llega en máximo ${reglas.pagoDiasHabiles} días hábiles` : "Llega en 1 día hábil";
  return [
    { titulo: "Entrega registrada", texto: fase === "espera" ? nota || "Haz el acta cuando entregues el premio" : fechaDe(l, "Entrega registrada"), estado: fase === "espera" ? "actual" : "hecho" },
    { titulo: "En revisión", texto: (aprobada && fechaDe(l, "En revisión")) || doble || (fase === "revision" && nota) || "La revisa una persona de Clover", estado: aprobada ? "hecho" : fase === "revision" ? "actual" : "pendiente" },
    { titulo: "Aprobado", texto: aprobada ? fechaDe(l, "Aprobado") : l.dobleAprobacion ? "Faltan las dos revisiones" : "Falta la revisión", estado: aprobada ? "hecho" : "pendiente" },
    ...(fase === "devuelto" ? [{ titulo: "El banco la devolvió", texto: l.devuelto?.motivo ?? `La cuenta terminada en ${l.cuentaTerminaEn} no la recibió.`, estado: "observacion" } satisfies PasoPago] : []),
    {
      titulo: "Transferido",
      texto: fase === "transferido" ? fechaDe(l, "Transferido") : fase === "devuelto" ? "Cuando corrijas la cuenta" : (fase === "aprobado" && nota) || llega,
      estado: fase === "transferido" ? "hecho" : fase === "aprobado" ? "actual" : "pendiente",
    },
  ];
}

/** Con todo el combo entregado: las aprobaciones y cuándo llega. */
export function pasosCombo(l: LiquidacionCombo, fase: Fase, umbral: number, pagoDiasHabiles?: number): PasoPago[] {
  const aprobada = fase === "aprobado" || fase === "transferido" || fase === "devuelto";
  // La primera aprobación solo se muestra hecha si la línea lo dice.
  const primera = l.linea.find((x) => x.estado === "En revisión")?.nota?.match(/^Primera aprobación:\s*(.+)$/)?.[1];
  const porQue = `Pasa de ${formatearPesos(umbral)}: lo miran dos personas`;
  const aprobaciones: PasoPago[] = !l.dobleAprobacion
    ? [{ titulo: "Aprobación", texto: aprobada ? fechaDe(l, "Aprobado") : "La hace una persona de Clover", estado: aprobada ? "hecho" : "actual" }]
    : aprobada
      ? [{ titulo: "Aprobado por dos personas", texto: fechaDe(l, "Aprobado"), estado: "hecho" }]
      : [
          { titulo: "Primera aprobación", texto: primera ?? porQue, estado: primera ? "hecho" : "actual" },
          { titulo: "Segunda aprobación", texto: primera ? porQue : undefined, estado: primera ? "actual" : "pendiente" },
        ];
  return [
    { titulo: `Entregaste los ${l.combo.total} premios`, texto: fechaDe(l, "Entrega registrada"), estado: "hecho" },
    ...aprobaciones,
    ...(fase === "devuelto" ? [{ titulo: "El banco la devolvió", texto: "Corrige tu cuenta y la enviamos otra vez", estado: "observacion" } satisfies PasoPago] : []),
    { titulo: "Llega a tu cuenta", texto: fase === "transferido" ? fechaDe(l, "Transferido") : pagoDiasHabiles && pagoDiasHabiles > 1 ? `En máximo ${pagoDiasHabiles} días hábiles` : "Al día hábil siguiente", estado: fase === "transferido" ? "hecho" : fase === "aprobado" ? "actual" : "pendiente" },
  ];
}

/** La cuenta de un combo en una sola lista. Si el servidor suma algo más, sale en su renglón: el total siempre cuadra a la vista. */
export function cuentaCombo(l: Liquidacion, rifa: Pick<Rifa, "precio" | "boletos">, p: Pick<Porcentajes, "pasarela" | "comision">): FilaDatoPago[] {
  const sinVender = totalEmitido(rifa.boletos, rifa.precio) - l.ventas;
  // Lo que se devuelve es una parte de lo que no se vendió: el porcentaje sale de las cifras del servidor.
  const deLoNoVendido = (v: number) => (sinVender > 0 ? `${formatearPorcentaje(Math.round((v / sinVender) * 1000) / 10)} de lo que no vendiste` : "De lo que no vendiste");
  const filas = [
    { concepto: "Ventas", cifra: l.ventas, detalle: `${formatearCantidad(Math.round(l.ventas / rifa.precio))} × ${formatearPesos(rifa.precio)}` },
    { concepto: "Pasarela de pagos", cifra: -l.pasarela, detalle: `${formatearPorcentaje(p.pasarela.valor)} de lo vendido` },
    ...(l.comisionDescontada === undefined ? [] : [{ concepto: "Comisión de Clover", cifra: -l.comisionDescontada, detalle: `${formatearPorcentaje(p.comision.valor)} de lo vendido` }]),
    { concepto: "Derechos que te devuelven", cifra: l.devolucionDerechos, detalle: deLoNoVendido(l.devolucionDerechos) },
    { concepto: "Comisión que te devolvemos", cifra: l.devolucionComision, detalle: deLoNoVendido(l.devolucionComision) },
  ];
  const resto = l.desembolso - filas.reduce((s, f) => s + f.cifra, 0);
  if (resto) filas.push({ concepto: resto > 0 ? "Otros cargos que te devuelven" : "Otros cargos", cifra: resto, detalle: "Gastos e impuestos de la autorización" });
  return [
    ...filas.filter((f) => f.cifra !== 0).map((f, i) => ({ concepto: f.concepto, detalle: f.detalle, valor: formatearPesos(f.cifra, i === 0 ? undefined : { signo: true }) })),
    { concepto: "Te enviamos", valor: formatearPesos(l.desembolso), fuerte: true },
  ];
}

/** «Te enviamos hoy», «Te enviamos mañana» o con su fecha: el pago que sale solo. */
export function cuandoSale(programado: string, ahora: number = Date.now()): string {
  const dia = (t: number) => new Date(t - 5 * 3600_000).toISOString().slice(0, 10);
  const d = dia(Date.parse(programado));
  if (d <= dia(ahora)) return "Te enviamos hoy";
  if (d === dia(ahora + 86_400_000)) return "Te enviamos mañana";
  return `Te enviamos el ${formatearFecha(d)}`;
}
