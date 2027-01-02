import { CAMARA_ABRE } from "@clover/tokens/prueba-vida";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * La cámara que se recupera sola. Si no muestra imagen a tiempo se cierra y se abre otra vez; si tampoco así,
 * `muerta` avisa para que la persona decida.
 *
 * `llave` va en el `key` de `CameraView`: al cambiar, la cámara se cierra y se abre en el mismo sitio, sin mover la caja.
 */
export function useCamaraViva(activa = true) {
  const [vez, setVez] = useState(0);
  const [intento, setIntento] = useState(0);
  const [abierta, setAbierta] = useState(false);
  const alVolver = useRef<(() => void) | null>(null);
  const muerta = activa && !abierta && intento > CAMARA_ABRE.veces;

  useEffect(() => {
    if (!activa || abierta || intento > CAMARA_ABRE.veces) return;
    const reloj = setTimeout(() => {
      setIntento(intento + 1);
      if (intento < CAMARA_ABRE.veces) setVez((v) => v + 1);
    }, CAMARA_ABRE.ms);
    return () => clearTimeout(reloj);
  }, [activa, abierta, intento]);

  return {
    llave: vez,
    abierta,
    muerta,
    alAbrir: useCallback(() => {
      setAbierta(true);
      alVolver.current?.();
      alVolver.current = null;
    }, []),
    /** La cierra y la abre; termina cuando ya se ve. Quien la llama pone el tope. */
    reabrir: useCallback(
      () =>
        new Promise<void>((listo) => {
          alVolver.current = listo;
          setVez((v) => v + 1);
        }),
      [],
    ),
    /** Después de `muerta`, cuando la persona toca «Intentar otra vez». */
    otraVez: useCallback(() => {
      setIntento(0);
      setVez((v) => v + 1);
    }, []),
  };
}
