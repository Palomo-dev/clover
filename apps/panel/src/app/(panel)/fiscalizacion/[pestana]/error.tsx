"use client";
import { useParams } from "next/navigation";
import { ErrorCola } from "@/locales/estados";

const QUE: Record<string, string> = {
  rifas: "las rifas",
  ventas: "las ventas",
  resultados: "los resultados",
  derechos: "los derechos",
  bitacora: "la bitácora",
  sorteos: "los sorteos",
  sellos: "los boletos sellados",
  transmisiones: "las transmisiones",
};

export default function ErrorFiscalizacion() {
  const { pestana } = useParams<{ pestana: string }>();
  const p = pestana in QUE ? pestana : "rifas";
  return <ErrorCola titulo="Fiscalización" que={QUE[p] ?? "las rifas"} ruta={`/fiscalizacion/${p}`} conTablero={false} />;
}
