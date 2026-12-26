/**
 * Las garantías de una rifa (C2, C3 y el comprobante), en el orden fijo. Una rifa «Verificada por Clover» solo afirma
 * lo que Clover revisó; autorización, respaldo y derechos se dicen cuando existen.
 */
import { cuantosPremios, esCombo, nivelDe, palabraPremio, papelesDelCombo, parametrosNorma, pesos, porcentaje, type Comprobante, type PremioRifa, type Rifa, type Rifador } from "@clover/datos-compradores";
import type { NombreIcono } from "@/locales";

export const MARCADOR_FECHA = "DD/MM/AAAA";
export const MARCADOR_NIT = "000.000.000-0";
export const MARCADOR_NUMERO = "N.º 000000";
/** Derechos de explotación del ejemplo, sobre los boletos emitidos. Con la API, el comprobante trae los suyos. */
const DERECHOS_PB = parametrosNorma().derechosExplotacionPb ?? 0;

export type TipoGarantia = Comprobante["tipo"];

export const ORDEN_GARANTIAS: TipoGarantia[] = ["rifador", "premio", "autorizacion", "poliza", "derechos"];

export interface Garantia {
  tipo: TipoGarantia;
  icono: NombreIcono;
  titulo: string;
  /** Lo que se dice en la ficha, en pocas palabras. */
  corto: string;
  descripcion: string;
  /** Número del comprobante; vacío si todavía no existe. */
  dato: string;
  cumplida: boolean;
  /** Filas de la vista del comprobante. */
  filas: { rotulo: string; valor: string }[];
  /** Bloque «Verifícalo por tu cuenta». */
  verificar: string;
}

/** Total emitido: cantidad de boletos × precio. */
export const totalEmitido = (rifa: Rifa) => rifa.cantidadBoletos * rifa.precioBoleto;

/** Las cinco, en orden, con lo que de verdad se cumple en esa rifa. */
export const garantiasDe = (rifa: Rifa, rifador: Rifador, comprobantes: Comprobante[] = []): Garantia[] =>
  ORDEN_GARANTIAS.map((t) => conComprobante(garantia(t, rifa, rifador), comprobantes));

/** Con la API, los datos del comprobante son los del servidor: nada de marcadores. Con los de ejemplo, queda igual. */
export function conComprobante(g: Garantia, comprobantes: Comprobante[]): Garantia {
  const c = comprobantes.find((x) => x.tipo === g.tipo);
  if (!c || c.cumplida === undefined) return g;
  const nit = c.datos.find((d) => d.rotulo === "NIT")?.valor;
  return {
    ...g,
    titulo: c.titulo,
    cumplida: c.cumplida,
    descripcion: c.descripcion ?? g.descripcion,
    dato: c.dato ?? "",
    filas: c.datos,
    verificar: g.tipo === "premio" ? "" : nit ? g.verificar.replace(MARCADOR_NIT, nit) : g.verificar,
  };
}

export function garantia(tipo: TipoGarantia, rifa: Rifa, rifador: Rifador): Garantia {
  const g = rifa.garantias;
  const cinco = nivelDe(rifa) === "cinco";
  const numeroPoliza = g.poliza.replace(/^Póliza\s*/, "");
  const numeroDerechos = g.derechos.replace(/^Comprobante\s*/, "");
  const derechos = pesos(Math.round((totalEmitido(rifa) * DERECHOS_PB) / 10_000), rifa.moneda);
  const combo = esCombo(rifa) ? cuantosPremios(rifa) : 0;
  const pctPremio = porcentaje(rifa.valorPremio, totalEmitido(rifa));
  switch (tipo) {
    case "rifador":
      return {
        tipo,
        icono: "verificado",
        titulo: "Rifador verificado",
        corto: "Identidad y empresa revisadas",
        cumplida: g.rifadorVerificado,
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
        icono: "premio",
        titulo: combo ? `Los ${combo} premios verificados` : "Premio verificado",
        corto: !combo ? "Factura revisada" : rifa.premios?.every((p) => p.tipo === "articulo") ? "Una factura por cada uno" : "Uno por uno, con sus papeles",
        cumplida: g.premioVerificado,
        // El mínimo de ley es solo para la rifa autorizada: en las demás no se menciona.
        descripcion: combo
          ? papelesDelCombo(rifa.premios ?? [])
          : `Revisamos la factura y el serial. Es nuevo y está a nombre del rifador.${cinco ? ` Vale el ${pctPremio} % del total de boletos, por encima del mínimo de ley.` : ""}`,
        dato: combo ? `${rifa.premios?.filter((p) => p.revisado !== false).length ?? combo} de ${combo} revisados` : `Factura ${MARCADOR_NUMERO} · ${pesos(rifa.valorPremio, rifa.moneda)}`,
        filas: [
          { rotulo: "Factura", valor: MARCADOR_NUMERO },
          { rotulo: "A nombre de", valor: rifador.nombre },
          { rotulo: "Valor", valor: pesos(rifa.valorPremio, rifa.moneda) },
          { rotulo: "Serial", valor: "Marcador" },
        ],
        verificar: `Puedes confirmar la factura con quien la expidió usando el número ${MARCADOR_NUMERO}.`,
      };
    case "autorizacion":
      return {
        tipo,
        icono: "autorizacion",
        titulo: cinco ? "Autorizada" : "Autorización",
        corto: g.autorizacion,
        cumplida: cinco,
        descripcion: cinco ? "Permiso para operar esta rifa, expedido por la autoridad." : "Todavía no. Aquí saldrá el número cuando exista.",
        dato: cinco ? g.autorizacion : "",
        filas: [
          { rotulo: "Resolución", valor: g.autorizacion },
          { rotulo: "Expedida el", valor: MARCADOR_FECHA },
          { rotulo: "Rifa", valor: rifa.nombre },
        ],
        verificar: `Puedes confirmar esta autorización con la autoridad que la expidió usando la ${g.autorizacion}.`,
      };
    case "poliza":
      // El respaldo de Clover no es una póliza ni un seguro: aquí no se menciona a una aseguradora.
      if (g.respaldo)
        return {
          tipo,
          icono: "poliza",
          titulo: "Entrega respaldada por Clover",
          corto: combo ? "Si falta alguno, respondemos" : "Si no te entregan, respondemos",
          cumplida: true,
          descripcion: combo
            ? "Si falta uno, Clover S.A.S. responde por ese premio. No es un seguro ni una póliza."
            : "Clover S.A.S. responde ante quien gane si el rifador no entrega el premio. No es un seguro ni una póliza.",
          dato: `Respaldo ${g.respaldo} · ${pesos(rifa.valorPremio, rifa.moneda)}`,
          filas: [
            { rotulo: "Número", valor: g.respaldo },
            { rotulo: "Valor del premio", valor: pesos(rifa.valorPremio, rifa.moneda) },
          ],
          verificar: `Puedes consultar este respaldo en Clover con el número ${g.respaldo}.`,
        };
      return {
        tipo,
        icono: "poliza",
        titulo: "Entrega respaldada",
        corto: `Póliza por ${pesos(rifa.valorPremio, rifa.moneda)}`,
        cumplida: cinco,
        descripcion: cinco ? (combo ? "Si falta uno, una aseguradora responde por ese premio." : "Si el rifador no entrega, una aseguradora responde por el valor total del premio.") : "Todavía no. Aquí saldrá quién responde por la entrega.",
        dato: cinco ? `${g.poliza} · ${pesos(rifa.valorPremio, rifa.moneda)}` : "",
        filas: [
          { rotulo: "Número", valor: g.poliza },
          { rotulo: "Aseguradora", valor: "Aseguradora aliada" },
          { rotulo: "Valor asegurado", valor: pesos(rifa.valorPremio, rifa.moneda) },
          { rotulo: "Vigencia", valor: `${MARCADOR_FECHA} a ${MARCADOR_FECHA}` },
          { rotulo: "Revisado por Clover", valor: MARCADOR_FECHA },
        ],
        verificar: `Puedes confirmar esta póliza directamente con la aseguradora usando el número ${numeroPoliza}.`,
      };
    case "derechos":
      return {
        tipo,
        icono: "derechos-pagados",
        titulo: "Derechos pagados",
        corto: "Pagados por adelantado",
        cumplida: cinco,
        descripcion: cinco ? "El rifador pagó por adelantado los derechos de explotación." : "Todavía no. Se pagan al autorizar la rifa.",
        dato: cinco ? `${g.derechos} · ${derechos}` : "",
        filas: [
          { rotulo: "Comprobante", valor: numeroDerechos },
          { rotulo: "Valor", valor: derechos },
          { rotulo: "Base", valor: `${DERECHOS_PB / 100} % de ${pesos(totalEmitido(rifa), rifa.moneda)}` },
          { rotulo: "Pagado el", valor: MARCADOR_FECHA },
        ],
        verificar: `Puedes confirmar este pago con la autoridad que recibió los derechos usando el comprobante ${numeroDerechos}.`,
      };
  }
}

/**
 * El comprobante de un premio del combo: sus papeles y sus datos. Con la API no hay número de factura ni archivo por
 * premio: se dice lo que el servidor da.
 */
export function garantiaDePremio(g: Garantia, premio: PremioRifa): Garantia {
  const papeles = premio.papeles ?? [];
  return {
    ...g,
    titulo: premio.nombre,
    dato: papeles[0] ?? "",
    filas: [
      { rotulo: "Premio", valor: palabraPremio(premio) },
      { rotulo: "Valor", valor: pesos(premio.valor, premio.moneda) },
      ...(premio.datos ?? []),
      ...(papeles.length > 0 ? [{ rotulo: "Revisamos", valor: papeles.join(" · ") }] : []),
    ],
    verificar: "",
  };
}

/** Etiqueta de estado del comprobante. */
export function estadoGarantia(tipo: TipoGarantia): string {
  return tipo === "poliza" ? "Vigente" : tipo === "derechos" ? "Pagados" : tipo === "autorizacion" ? "Autorizada" : "Verificado";
}
