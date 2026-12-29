/**
 * Esqueletos: la forma de lo que viene, sin letras. Siempre dentro de `Cargando`, que lo anuncia.
 *
 *   <Cargando etiqueta="Cargando tus rifas"><EsqueletoEncabezado /><EsqueletoLista filas={4} /></Cargando>
 */
import { Esqueleto } from './cargando';

const veces = (n: number) => Array.from({ length: n }, (_, i) => i);

export function EsqueletoEncabezado() {
  return (
    <div className="rw-encabezado">
      <div className="rw-encabezado__texto rw-esq-pila">
        <Esqueleto forma="bloque" ancho={260} alto={40} />
        <Esqueleto forma="bloque" ancho={160} alto={16} />
      </div>
    </div>
  );
}

/** Filas con ícono dentro de una tarjeta. */
export function EsqueletoLista({ filas = 4 }: { filas?: number }) {
  return (
    <div className="rw-tarjeta">
      {veces(filas).map((i) => (
        <div className="rw-esq-fila" key={i}>
          <span className="cl-esqueleto rw-esq-fila__icono" />
          <div className="rw-esq-pila">
            <Esqueleto forma="bloque" ancho="45%" alto={16} />
            <Esqueleto forma="bloque" ancho="65%" alto={12} />
          </div>
        </div>
      ))}
    </div>
  );
}
