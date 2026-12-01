import type { ReactNode } from "react";
import { MODULOS_QR_MARCADOR } from "./datosQr";

/** QR de marcador (no funcional), igual al del diseño. */
export function QrMarcador({ etiqueta = "Código QR de marcador" }: { etiqueta?: string }) {
  const modulos: ReactNode[] = [];
  MODULOS_QR_MARCADOR.forEach((fila, y) => {
    for (let x = 0; x < fila.length; x++) {
      if (fila[x] === "1") modulos.push(<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />);
    }
  });
  const posicion = (x: number, y: number) => (
    <g key={`p${x}-${y}`}>
      <rect x={x} y={y} width="7" height="7" />
      <rect x={x + 1} y={y + 1} width="5" height="5" fill="#fff" />
      <rect x={x + 2} y={y + 2} width="3" height="3" />
    </g>
  );
  return (
    <svg className="cl-boleto__qr" viewBox="-1 -1 27 27" role="img" aria-label={etiqueta} shapeRendering="crispEdges">
      <rect x="-1" y="-1" width="27" height="27" fill="#fff" />
      <g fill="#000">
        {posicion(0, 0)}
        {posicion(18, 0)}
        {posicion(0, 18)}
        {modulos}
      </g>
    </svg>
  );
}
