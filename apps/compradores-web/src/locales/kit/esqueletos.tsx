/**
 * Esqueletos: la forma de lo que viene, sin letras. Siempre dentro de `Cargando`, que lo anuncia.
 *
 *   <Cargando etiqueta="Cargando tus boletos"><EsqueletoEncabezado /><EsqueletoLista filas={4} /></Cargando>
 */
import { Esqueleto } from '../estados';

const veces = (n: number) => Array.from({ length: n }, (_, i) => i);

export function EsqueletoEncabezado() {
  return (
    <div className="cw-encabezado">
      <div className="cw-encabezado__texto cw-esq-pila">
        <Esqueleto ancho={220} alto={40} />
        <Esqueleto ancho={160} alto={16} />
      </div>
    </div>
  );
}

/** Tarjetas del catálogo. */
export function EsqueletoTarjetas({ cuantas = 6, className }: { cuantas?: number; className?: string }) {
  return (
    <div className={className ?? 'cw-rejilla'}>
      {veces(cuantas).map((i) => (
        <div className="cw-esq-tarjeta" key={i}>
          <span className="cl-esqueleto cw-esq-tarjeta__foto" />
          <div className="cw-esq-pila">
            <Esqueleto ancho="70%" alto={20} />
            <Esqueleto ancho="50%" alto={12} />
            <Esqueleto ancho="40%" alto={28} />
            <Esqueleto alto={6} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Filas con ícono dentro de una tarjeta. */
export function EsqueletoLista({ filas = 4 }: { filas?: number }) {
  return (
    <div className="cw-tarjeta">
      {veces(filas).map((i) => (
        <div className="cw-esq-fila" key={i}>
          <span className="cl-esqueleto cw-esq-fila__icono" />
          <div className="cw-esq-pila">
            <Esqueleto ancho="45%" alto={16} />
            <Esqueleto ancho="65%" alto={12} />
          </div>
        </div>
      ))}
    </div>
  );
}
