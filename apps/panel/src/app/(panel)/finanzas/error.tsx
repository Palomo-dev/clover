"use client";
import { usePathname, useSearchParams } from "next/navigation";
import type { PestanaFinanzas } from "@/datos/tipos/dinero";
import { ErrorCola } from "@/locales/estados";
import { QUE_SE_CARGA } from "@/locales/dinero/a7/util";

/** Reintenta en la misma URL: conserva la pestaña y los filtros. */
export default function ErrorFinanzas() {
  const ruta = usePathname();
  const sp = useSearchParams();
  const pestana = (sp.get("pestana") ?? "desembolsos") as PestanaFinanzas;
  const q = sp.toString();
  return <ErrorCola titulo="Finanzas" que={QUE_SE_CARGA[pestana] ?? "los desembolsos"} ruta={q ? `${ruta}?${q}` : ruta} />;
}
