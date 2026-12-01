"use client";
import { useParams } from "next/navigation";
import { ErrorPantalla } from "@/locales/dinero/control/estados";

const QUE: Record<string, string> = {
  rifas: "las rifas",
  ventas: "las ventas",
  resultados: "los resultados",
  derechos: "los derechos",
  bitacora: "la bitácora",
};

export default function ErrorFiscalizacion() {
  const { pestana } = useParams<{ pestana: string }>();
  const p = pestana in QUE ? pestana : "rifas";
  return <ErrorPantalla titulo="Fiscalización" que={QUE[p] ?? "las rifas"} ruta={`/fiscalizacion/${p}`} />;
}
