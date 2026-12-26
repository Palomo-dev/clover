import { crearQr } from "../utilidades/qr";

export interface QrProps {
  /** Lo que se lee al escanearlo: un enlace corto (hasta 106 bytes). */
  valor: string;
  etiqueta?: string;
  className?: string;
}

/** Código QR que sí se puede escanear, negro sobre blanco y con su margen. */
export function Qr({ valor, etiqueta = "Código QR", className }: QrProps) {
  const m = crearQr(valor);
  const n = m.length;
  const d = m.map((f, y) => f.map((o, x) => (o ? `M${x} ${y}h1v1h-1z` : "")).join("")).join("");
  return (
    <svg className={className} viewBox={`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label={etiqueta} shapeRendering="crispEdges">
      <rect x="-2" y="-2" width={n + 4} height={n + 4} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}
