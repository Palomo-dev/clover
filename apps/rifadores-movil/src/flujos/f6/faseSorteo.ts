/** En qué va el sorteo con lotería y qué se puede decir en cada momento, según lo que trae el servidor. */
import { formatearCantidad, formatearFecha, formatearHora, sumarDias, type ReglasRifa, type ResultadoSorteo, type Rifa, type SelloBoletos } from "@clover/datos-rifadores";
import { textoPlazoReclamo } from "./logica";
import type { Paso } from "./partes";

export type FaseSorteo = "abiertas" | "cerradas" | "esperando" | "resultado" | "verificando" | "verificado" | "rechazada" | "sin-vender";

export const fechaYHora = (i: string) => `${formatearFecha(i)} · ${formatearHora(i)}`;

export function faseSorteo(rifa: Pick<Rifa, "estado" | "fechaSorteo" | "horaSorteo">, resultado: ResultadoSorteo | null, ahora: number): FaseSorteo {
  if (resultado) {
    if (!resultado.vendido) return "sin-vender";
    const ge = resultado.ganadorEntrega;
    if (!ge) return resultado.ganador?.verificado ? "verificado" : "resultado";
    if (ge.verificacionIdentidad === "verificada") return "verificado";
    if (ge.verificacionIdentidad === "rechazada") return "rechazada";
    return resultado.lineaGanador?.some((p) => p.paso === "verificando_identidad" && p.estado !== "pendiente") ? "verificando" : "resultado";
  }
  if (!["Ventas cerradas", "Sorteada", "Ganador no vendido"].includes(rifa.estado)) return "abiertas";
  return ahora >= Date.parse(`${rifa.fechaSorteo}T${rifa.horaSorteo}:00-05:00`) ? "esperando" : "cerradas";
}

/** La lista de boletos, desde que cerraron las ventas. Solo dice «sellada» si lo está. */
export function pasosReporte(d: { cierre?: string; vendidos: number; sinVender: number; sello: Pick<SelloBoletos, "sellados" | "vendidos"> | null; ejemplo: boolean; codigo?: string }): Paso[] {
  const sellada = d.ejemplo || (d.sello !== null && d.sello.vendidos > 0 && d.sello.sellados >= d.sello.vendidos);
  return [
    { titulo: "Se cerraron las ventas", ...(d.cierre ? { fecha: fechaYHora(d.cierre) } : {}), estado: "hecho" },
    { titulo: "Se guardó la lista de boletos", texto: `${formatearCantidad(d.vendidos)} vendidos, ${formatearCantidad(d.sinVender)} sin vender`, estado: "hecho" },
    sellada
      ? { titulo: "Se selló la lista", texto: "Nadie la puede cambiar", estado: "hecho" }
      : { titulo: "Estamos sellando la lista", texto: d.sello ? `${formatearCantidad(d.sello.sellados)} de ${formatearCantidad(d.sello.vendidos)} boletos` : "Para que nadie la pueda cambiar", estado: "actual" },
    { titulo: "Lista publicada", ...(d.codigo ? { texto: `Código ${d.codigo}` } : {}), estado: sellada ? "hecho" : "pendiente" },
  ];
}

/** Lo que pasa con quien ganó. Que confirme su boleto solo se sabe en el ejemplo: el servidor no trae ese paso. */
export function pasosGanador(rifa: Pick<Rifa, "fechaSorteo">, r: ResultadoSorteo, fase: FaseSorteo, ejemplo: boolean): Paso[] {
  const ge = r.ganadorEntrega;
  const linea = r.lineaGanador?.find((p) => p.paso === "ganador_notificado");
  const conDatos = Boolean(ge || r.lineaGanador?.length);
  const escena = ejemplo && !conDatos;
  const aviso = linea?.fecha ?? ge?.notificado;
  const avisado = conDatos ? Boolean(aviso) || linea?.estado === "hecho" : true;
  const verificado = fase === "verificado";
  const fecha = ge?.identidadVerificada ?? r.ganador?.verificado;
  const pasos: Paso[] = [{ titulo: avisado ? "Le avisamos" : "Le vamos a avisar", ...(aviso ? { fecha: fechaYHora(aviso) } : escena ? { fecha: `${formatearFecha(rifa.fechaSorteo)} · 23:20` } : {}), estado: avisado ? "hecho" : "actual" }];
  if (escena) pasos.push(fase === "resultado" ? { titulo: "Confirma que es su boleto", texto: "Esperamos su respuesta", estado: "actual" } : { titulo: "Confirma que es su boleto", fecha: `${formatearFecha(sumarDias(rifa.fechaSorteo, 1))} · 08:12`, estado: "hecho" });
  pasos.push(
    fase === "rechazada"
      ? { titulo: "El documento no coincide", texto: ge?.verificacionTexto || "Clover pidió uno nuevo", estado: "observacion" }
      : { titulo: "Revisamos su documento", texto: "Clover compara la cédula y su cara", estado: verificado ? "hecho" : fase === "verificando" ? "actual" : "pendiente" },
    { titulo: "Listo para la entrega", ...(verificado && conDatos && fecha ? { fecha: formatearFecha(fecha) } : {}), estado: verificado ? "hecho" : "pendiente" },
  );
  return pasos;
}

/** «Tiene hasta el 15/01/2028 para reclamar el premio.» Sale de las reglas. */
export function plazoParaReclamar(rifa: Pick<Rifa, "fechaSorteo">, reglas: Pick<ReglasRifa, "plazoReclamoPremio">): string | null {
  const p = reglas.plazoReclamoPremio;
  if (p?.meses !== undefined && p.meses % 12 === 0) {
    const resto = rifa.fechaSorteo.slice(4);
    return `Tiene hasta el ${formatearFecha(`${Number(rifa.fechaSorteo.slice(0, 4)) + p.meses / 12}${resto === "-02-29" ? "-02-28" : resto}`)} para reclamar el premio.`;
  }
  if (p?.dias !== undefined) return `Tiene hasta el ${formatearFecha(sumarDias(rifa.fechaSorteo, p.dias))} para reclamar el premio.`;
  const texto = textoPlazoReclamo(p);
  return texto ? `Tiene ${texto.texto} desde el sorteo para reclamar el premio.` : null;
}
