"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { ErrorCarga } from "@/locales/bloques";

/** TA3 · Error de carga (ERR-503) con «Reintentar» a la misma URL. */
export default function ErrorSellado() {
  const ruta = usePathname();
  const q = useSearchParams().toString();
  return (
    <div className="px-ta3-vacio">
      <h1 className="cl-oculto">Sellado de boletos</h1>
      <ErrorCarga que="los lotes de sellado" hrefReintentar={q ? `${ruta}?${q}` : ruta} />
    </div>
  );
}
