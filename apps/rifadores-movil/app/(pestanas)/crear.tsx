import { Redirect } from "expo-router";

/** La pestaña Crear no tiene pantalla: abre la hoja «¿Qué quieres crear?» (ver _layout). */
export default function Crear() {
  return <Redirect href="/inicio" />;
}
