import { Stack } from "expo-router";
import { HOY_CREACION } from "@clover/datos-rifadores";
import { useRepositorio } from "@/datos/repositorio";
import { ProveedorBorrador } from "@/estado/borrador";
import { claro } from "@/tema";

/** Fecha de hoy en Bogotá, `AAAA-MM-DD`. */
function hoyEnBogota(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/**
 * Asistente de crear rifa (R7 a R12): pila sin pestañas con el borrador compartido.
 * Con datos de ejemplo, «hoy» es el del recorrido del diseño (10/11/2026); con la API, la fecha real,
 * porque el backend valida el cupo del mes y los 30 días del sorteo contra su reloj.
 */
export default function LayoutCrearRifa() {
  const repo = useRepositorio();
  const hoy = repo.origen === "api" ? hoyEnBogota() : HOY_CREACION;
  return (
    <ProveedorBorrador hoy={hoy}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: claro.pagina } }} />
    </ProveedorBorrador>
  );
}
