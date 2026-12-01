import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";

export interface DatoOcultoProps {
  /** Lo que se muestra en lugar del dato bloqueado; por defecto «dato oculto». */
  children?: string;
  testID?: string;
}

/**
 * Teléfono o enlace de pago bloqueado en el chat (equivale a cl-dato-oculto).
 * Es texto en línea: va dentro de una Burbuja junto al resto de la frase.
 */
export function DatoOculto({ children = "dato oculto", testID }: DatoOcultoProps) {
  const tema = useTema();
  return (
    <Texto
      testID={testID}
      nivel="dato"
      tono="secundario"
      accessibilityLabel={`${children}, bloqueado por seguridad`}
      style={{ backgroundColor: tema.fondo, lineHeight: 20 }}
    >
      {/* Espacios duros: el dato oculto no se parte entre líneas. */}
      {`\u00A0${children.replace(/ /g, "\u00A0")}\u00A0`}
    </Texto>
  );
}

/** Marca para Burbuja: este componente va en línea con el texto. */
DatoOculto.enLinea = true;
