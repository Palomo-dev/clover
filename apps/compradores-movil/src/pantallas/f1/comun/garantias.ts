/**
 * Las cinco garantías de una rifa (C2, C3 y la vista del comprobante), en el orden fijo:
 * Rifador verificado, Premio verificado, Autorizada, Póliza vigente, Derechos pagados.
 * Los textos son los de f1.md; los números que no están en los datos de ejemplo quedan como marcador.
 */
import { pesos, porcentaje, type Comprobante, type Rifa, type Rifador } from "@clover/datos-compradores";
import type { NombreIcono } from "@/locales";

export const MARCADOR_FECHA = "DD/MM/AAAA";
export const MARCADOR_NIT = "000.000.000-0";
export const MARCADOR_NUMERO = "N.º 000000";
/** Derechos de explotación: 14 % de los boletos emitidos. */
export const TASA_DERECHOS = 0.14;

export type TipoGarantia = Comprobante["tipo"];

export const ORDEN_GARANTIAS: TipoGarantia[] = ["rifador", "premio", "autorizacion", "poliza", "derechos"];

export interface Garantia {
  tipo: TipoGarantia;
  icono: NombreIcono;
  titulo: string;
  descripcion: string;
  dato: string;
  /** Filas de la vista del comprobante. */
  filas: { rotulo: string; valor: string }[];
  /** Bloque «Verifícalo por tu cuenta». */
  verificar: string;
}

/** Total emitido: cantidad de boletos × precio. */
export const totalEmitido = (rifa: Rifa) => rifa.cantidadBoletos * rifa.precioBoleto;

export function garantia(tipo: TipoGarantia, rifa: Rifa, rifador: Rifador): Garantia {
  const g = rifa.garantias;
  const numeroPoliza = g.poliza.replace(/^Póliza\s*/, "");
  const numeroDerechos = g.derechos.replace(/^Comprobante\s*/, "");
  const derechos = pesos(Math.round(totalEmitido(rifa) * TASA_DERECHOS));
  const pctPremio = porcentaje(rifa.valorPremio, totalEmitido(rifa));
  switch (tipo) {
    case "rifador":
      return {
        tipo,
        icono: "verificado",
        titulo: "Rifador verificado",
        descripcion: "Revisamos la identidad del representante y los documentos de la empresa.",
        dato: `NIT ${MARCADOR_NIT} · Verificado en ${rifador.enCloverDesde}`,
        filas: [
          { rotulo: "NIT", valor: MARCADOR_NIT },
          { rotulo: "Razón social", valor: rifador.nombre },
          { rotulo: "Ciudad", valor: rifador.ciudad },
          { rotulo: "Verificado", valor: rifador.enCloverDesde },
        ],
        verificar: `Puedes confirmar el registro de la empresa en la cámara de comercio con el NIT ${MARCADOR_NIT}.`,
      };
    case "premio":
      return {
        tipo,
        icono: "verificado",
        titulo: "Premio verificado",
        descripcion:
          pctPremio <= 40
            ? `Revisamos la factura y el serial. El premio es nuevo y está a nombre del rifador. Vale el ${pctPremio} % del total de boletos, el mínimo exigido.`
            : `Revisamos la factura y el serial. El premio es nuevo y está a nombre del rifador. Vale el ${pctPremio} % del total de boletos; el mínimo exigido es el 40 %.`,
        dato: `Factura ${MARCADOR_NUMERO} · ${pesos(rifa.valorPremio)}`,
        filas: [
          { rotulo: "Factura", valor: MARCADOR_NUMERO },
          { rotulo: "A nombre de", valor: rifador.nombre },
          { rotulo: "Valor", valor: pesos(rifa.valorPremio) },
          { rotulo: "Serial", valor: "Marcador" },
        ],
        verificar: `Puedes confirmar la factura con quien la expidió usando el número ${MARCADOR_NUMERO}.`,
      };
    case "autorizacion":
      return {
        tipo,
        icono: "verificado",
        titulo: `Autorizada · ${g.autorizacion}`,
        descripcion: "Autorización para operar esta rifa, expedida por la autoridad de juegos de suerte y azar.",
        dato: g.autorizacion,
        filas: [
          { rotulo: "Resolución", valor: g.autorizacion },
          { rotulo: "Expedida el", valor: MARCADOR_FECHA },
          { rotulo: "Rifa", valor: rifa.nombre },
        ],
        verificar: `Puedes confirmar esta autorización con la autoridad de juegos de suerte y azar usando la ${g.autorizacion}.`,
      };
    case "poliza":
      return {
        tipo,
        icono: "verificado",
        titulo: "Póliza vigente",
        descripcion: "Respalda la entrega del premio por su valor total.",
        dato: `${g.poliza} · Aseguradora aliada · ${pesos(rifa.valorPremio)}`,
        filas: [
          { rotulo: "Número", valor: g.poliza },
          { rotulo: "Aseguradora", valor: "Aseguradora aliada" },
          { rotulo: "Valor asegurado", valor: pesos(rifa.valorPremio) },
          { rotulo: "Vigencia", valor: `${MARCADOR_FECHA} a ${MARCADOR_FECHA}` },
          { rotulo: "Revisado por Clover", valor: MARCADOR_FECHA },
        ],
        verificar: `Puedes confirmar esta póliza directamente con la aseguradora usando el número ${numeroPoliza}.`,
      };
    case "derechos":
      return {
        tipo,
        icono: "verificado",
        titulo: "Derechos pagados",
        descripcion: "El rifador pagó por adelantado los derechos: el 14 % del total de boletos emitidos.",
        dato: `${g.derechos} · ${derechos}`,
        filas: [
          { rotulo: "Comprobante", valor: numeroDerechos },
          { rotulo: "Valor", valor: derechos },
          { rotulo: "Base", valor: `14 % de ${pesos(totalEmitido(rifa))}` },
          { rotulo: "Pagado el", valor: MARCADOR_FECHA },
        ],
        verificar: `Puedes confirmar este pago con la autoridad de juegos de suerte y azar usando el comprobante ${numeroDerechos}.`,
      };
  }
}

/** Etiqueta de estado del comprobante. */
export function estadoGarantia(tipo: TipoGarantia): string {
  return tipo === "poliza" ? "Vigente" : tipo === "derechos" ? "Pagados" : tipo === "autorizacion" ? "Autorizada" : "Verificado";
}
