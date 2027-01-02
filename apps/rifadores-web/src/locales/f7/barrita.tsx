/** Barra fina de avance, sin texto: el porcentaje se dice al lado o en `etiqueta`. */
export function Barrita({ valor, etiqueta }: { valor: number; etiqueta: string }) {
  return (
    <span className="rw-barrita" role="progressbar" aria-label={etiqueta} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(valor)}>
      <i style={{ width: `${valor > 0 ? Math.max(2, Math.min(100, valor)) : 0}%` }} />
    </span>
  );
}
