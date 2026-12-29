/** Barra fina de avance, sin texto: el porcentaje se dice al lado o en `etiqueta`. */
export function Barrita({ valor, etiqueta }: { valor: number; etiqueta: string }) {
  return (
    <span className="rw-barrita" role="progressbar" aria-label={etiqueta} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(valor)}>
      <i style={{ width: `${Math.max(0, Math.min(100, valor))}%` }} />
    </span>
  );
}
