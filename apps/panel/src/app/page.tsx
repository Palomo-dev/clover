import { redirect } from "next/navigation";
import { sesionActual } from "@/locales/sesion";

export default async function Inicio() {
  const actual = await sesionActual();
  if (!actual) redirect("/ingreso");
  redirect(actual.sesion.persona.rol === "fiscalizacion" ? "/fiscalizacion/rifas" : "/tablero");
}
