/**
 * A12 · «Descargar PDF» de un comprobante (visor 6.b). GET con `rifa` y `tipo`.
 * El repositorio de ejemplo no entrega el PDF original (pedido en el informe):
 * mientras tanto se arma un PDF mínimo con los datos del comprobante y la marca de
 * agua de quién lo bajó. La consulta queda en la bitácora (lo hace `comprobanteFiscal`).
 */
import type { NextRequest } from "next/server";
import { obtenerRepositorio } from "@/datos";
import type { IdRifa } from "@/datos/tipos/comun";
import { TEXTO_COMPROBANTE, type TipoComprobante } from "@/datos/tipos/dinero";
import { fechaHora } from "@/locales/formato";
import { leerToken } from "@/locales/sesion";
import { aDia } from "@/locales/dinero/control/filtros";
import { pdfMinimo, respuestaArchivo, respuestaError } from "@/locales/dinero/control/respuesta";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const token = await leerToken();
  if (!token) return respuestaError("Tu sesión terminó. Vuelve a ingresar para descargar.", "sin_permiso");
  const repo = obtenerRepositorio();
  const sesion = await repo.sesion(token);
  if (!sesion) return respuestaError("Tu sesión terminó. Vuelve a ingresar para descargar.", "sin_permiso");
  const sp = req.nextUrl.searchParams;
  const rifa = (sp.get("rifa") ?? "") as IdRifa;
  const tipo = sp.get("tipo") as TipoComprobante;
  if (!(tipo in TEXTO_COMPROBANTE)) return respuestaError("Ese comprobante no existe.", "no_encontrado");
  const r = await repo.comprobanteFiscal(token, rifa, tipo);
  if (!r.ok) return respuestaError(r.mensaje, r.error);
  const c = r.valor;
  if (!c.disponible) return respuestaError("Este comprobante todavía no existe. Aparece cuando se complete el paso.", "no_encontrado");
  const quien = sesion.persona.clave === "fiscal.01" ? "fiscal.01 (la autoridad)" : `${sesion.persona.nombre} (${sesion.persona.clave})`;
  const contenido = pdfMinimo([
    `Clover - ${TEXTO_COMPROBANTE[tipo]} - ${rifa}`,
    `Descargado el ${fechaHora(sesion.ahora)} por ${quien}`,
    "",
    ...(c.fecha ? [`Fecha del comprobante: ${aDia(c.fecha)}`] : []),
    ...(c.paginas ? [`Paginas: ${c.paginas}`] : []),
    ...(c.descripcion ? [c.descripcion] : []),
    ...(c.fuentes ? [c.fuentes] : []),
  ]);
  return respuestaArchivo({
    nombre: `${tipo}_${rifa}.pdf`,
    tipoContenido: "application/pdf",
    contenido,
    huella: "",
  });
}
