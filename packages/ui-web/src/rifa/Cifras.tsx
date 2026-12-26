export interface CifraRifa {
  rotulo: string;
  valor: string;
  /** El dato que manda: va en `precio` y se queda a la izquierda. */
  dominante?: boolean;
}

export interface CifrasProps {
  items: readonly CifraRifa[];
  /** Dentro de un <button> solo vale contenido en línea: se pinta con <span>. */
  enLinea?: boolean;
}

/** Fila de datos de una rifa (cl-rifa__cifras): precio dominante a la izquierda; sorteo y boletos, a la derecha. */
export function Cifras({ items, enLinea }: CifrasProps) {
  const Lista = enLinea ? "span" : "dl";
  const Grupo = enLinea ? "span" : "div";
  const Rotulo = enLinea ? "span" : "dt";
  const Valor = enLinea ? "span" : "dd";
  return (
    <Lista className="cl-rifa__cifras">
      {items.map((i) => (
        <Grupo key={i.rotulo} className={i.dominante ? "cl-rifa__cifra cl-rifa__cifra--precio" : "cl-rifa__cifra"}>
          <Rotulo className="cl-rifa__rotulo">{i.rotulo}</Rotulo>
          <Valor className="cl-rifa__valor">{i.valor}</Valor>
        </Grupo>
      ))}
    </Lista>
  );
}
