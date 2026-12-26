import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Dimensions, Keyboard, Platform, View, type KeyboardEvent, type StyleProp, type ViewStyle } from "react-native";
import { alFrente, useCapa } from "../capas/ModalCapa";

const ContextoAbierto = createContext(false);
/** Con el teclado abierto, lo de abajo ya no toca el borde del teléfono: sobra la zona segura. */
export const useTecladoAbierto = (): boolean => useContext(ContextoAbierto);

export interface SobreTecladoProps {
  children: ReactNode;
  /** Lo que ya queda libre debajo (la zona segura de la pantalla). */
  libreAbajo?: number;
  style?: StyleProp<ViewStyle>;
  pointerEvents?: "auto" | "box-none";
}

/**
 * Encoge su contenido hasta el borde del teclado, así lo pegado abajo (el dock, la caja de escribir) sube con él.
 * `KeyboardAvoidingView` no sirve aquí: usa relleno, que los hijos absolutos ignoran, y se equivoca en las pantallas
 * que iOS presenta como tarjeta. Llega hasta el borde de abajo del teléfono. En Android el sistema ya encoge la ventana.
 */
export function SobreTeclado({ children, libreAbajo = 0, style, pointerEvents }: SobreTecladoProps) {
  const capa = useCapa();
  const [alto, setAlto] = useState(0);

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    const mover = (e: KeyboardEvent) => {
      // Lo que se escribe en una hoja no mueve la pantalla de atrás.
      if (!alFrente(capa)) return;
      const { screenY } = e.endCoordinates;
      Keyboard.scheduleLayoutAnimation(e);
      setAlto(screenY > 0 ? Math.max(0, Dimensions.get("screen").height - screenY) : 0);
    };
    const bajar = (e: KeyboardEvent) => {
      Keyboard.scheduleLayoutAnimation(e);
      setAlto(0);
    };
    const oyentes = [Keyboard.addListener("keyboardWillChangeFrame", mover), Keyboard.addListener("keyboardWillHide", bajar)];
    return () => oyentes.forEach((o) => o.remove());
  }, [capa]);

  return (
    <View pointerEvents={pointerEvents} style={[{ flex: 1 }, style, { marginBottom: Math.max(0, alto - libreAbajo) }]}>
      <ContextoAbierto.Provider value={alto > 0}>{children}</ContextoAbierto.Provider>
    </View>
  );
}
