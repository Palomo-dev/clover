import { createContext, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Dimensions, Keyboard, Platform, StatusBar, View, type KeyboardEvent, type StyleProp, type ViewStyle } from "react-native";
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

/** Cuánto de una vista queda debajo del teclado en Android (`teclado` es su borde de arriba, medido en la pantalla). */
export function tapadoPorTeclado(m: { y: number; alto: number; barra: number; subido: number; teclado: number }): number {
  return m.alto > 0 ? Math.max(0, Math.round(m.barra + m.y + m.alto + m.subido - m.teclado)) : 0;
}

/**
 * Encoge su contenido hasta el borde del teclado, así lo pegado abajo (el dock, la caja de escribir) sube con él.
 * `KeyboardAvoidingView` no sirve aquí: usa relleno, que los hijos absolutos ignoran, y se equivoca en las pantallas
 * que iOS presenta como tarjeta. Llega hasta el borde de abajo del teléfono. En Android el
 * sistema encoge la ventana de las pantallas, pero no la de las hojas: ahí se mide cuánto tapa de verdad.
 */
export function SobreTeclado({ children, libreAbajo = 0, style, pointerEvents }: SobreTecladoProps) {
  const capa = useCapa();
  const [alto, setAlto] = useState(0);
  const vista = useRef<ComponentRef<typeof View>>(null);
  /** Lo que ya se subió: al volver a medir, se descuenta. */
  const subido = useRef(0);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const poner = (margen: number) => {
      subido.current = margen;
      setAlto(margen > 0 ? margen + libreAbajo : 0);
    };
    const mostrar = (e: KeyboardEvent) => {
      if (!alFrente(capa)) return;
      const { screenY } = e.endCoordinates;
      // Al medir en una pantalla, Android descuenta la barra de estado; en una hoja, no.
      const barra = capa ? 0 : (StatusBar.currentHeight ?? 0);
      clearTimeout(reloj);
      // Un respiro para que el sistema termine de encoger la ventana, si es de las que encoge.
      reloj = setTimeout(
        () =>
          vista.current?.measureInWindow((_x, y, _ancho, h) =>
            poner(tapadoPorTeclado({ y, alto: h, barra, subido: subido.current, teclado: screenY })),
          ),
        60,
      );
    };
    const ocultar = () => {
      clearTimeout(reloj);
      poner(0);
    };
    const oyentes = [Keyboard.addListener("keyboardDidShow", mostrar), Keyboard.addListener("keyboardDidHide", ocultar)];
    return () => {
      clearTimeout(reloj);
      oyentes.forEach((o) => o.remove());
    };
  }, [capa, libreAbajo]);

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
    <View ref={vista} pointerEvents={pointerEvents} style={[{ flex: 1 }, style, { marginBottom: Math.max(0, alto - libreAbajo) }]}>
      <ContextoAbierto.Provider value={alto > 0}>{children}</ContextoAbierto.Provider>
    </View>
  );
}
