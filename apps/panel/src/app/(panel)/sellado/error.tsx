"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { ErrorCola } from "@/locales/estados";

/** Reintenta en la misma URL: conserva la pestaña y los filtros. */
export default function ErrorSellado() {
  const ruta = usePathname();
  const q = useSearchParams().toString();
  return <ErrorCola titulo="Sellado de boletos" que="los lotes de sellado" ruta={q ? `${ruta}?${q}` : ruta} />;
}
