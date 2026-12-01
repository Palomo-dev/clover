"use client";
import { usePathname, useSearchParams } from "next/navigation";
import type { PestanaFinanzas } from "@/datos/tipos/dinero";
import { ErrorCarga } from "@/locales/bloques";
import { QUE_SE_CARGA } from "@/locales/dinero/a7/util";

/** A7 · Error de carga (ERR-503) con «Reintentar» a la misma URL. */
export default function ErrorFinanzas() {
  const ruta = usePathname();
  const sp = useSearchParams();
  const pestana = (sp.get("pestana") ?? "desembolsos") as PestanaFinanzas;
  const q = sp.toString();
  return (
    <div className="px-g2-pagina px-a7">
      <div className="cl-panel-cabecera px-g2-cabecera">
        <h1 className="cl-h2">Finanzas</h1>
      </div>
      <div className="px-a7-vacio">
        <ErrorCarga que={QUE_SE_CARGA[pestana] ?? "los desembolsos"} hrefReintentar={q ? `${ruta}?${q}` : ruta} />
      </div>
    </div>
  );
}
