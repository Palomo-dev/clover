import { createContext, useCallback, useContext, useEffect, useImperativeHandle, useRef, type ComponentRef, type ReactNode, type Ref } from "react";
import { Platform, ScrollView, TextInput, type ScrollViewProps } from "react-native";

const ContextoEnfoque = createContext<(conFoco: boolean) => void>(() => undefined);
/** Un campo de texto avisa que tomó o soltó el foco y su lista lo deja a la vista. */
export const useAlEnfocar = () => useContext(ContextoEnfoque);

export interface DesplazableTecladoProps extends ScrollViewProps {
  children?: ReactNode;
  ref?: Ref<ComponentRef<typeof ScrollView>>;
  /** Alto de lo que flota sobre el final de la lista (el dock). */
  tapado?: number;
}

/** Sitio para la etiqueta, arriba, y para la ayuda o el error, abajo. */
const AIRE = 48;

/** `ScrollView` para formularios: el campo donde se escribe queda siempre a la vista, con su etiqueta y su ayuda. */
export function DesplazableTeclado({ ref, tapado = 0, children, onScroll, onLayout, ...resto }: DesplazableTecladoProps) {
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);
  const conFoco = useRef(false);
  const medidas = useRef({ y: 0, alto: 0 });
  const reloj = useRef<ReturnType<typeof setTimeout>>(undefined);
  useImperativeHandle(ref, () => lista.current as ComponentRef<typeof ScrollView>);

  const asomar = useCallback(() => {
    clearTimeout(reloj.current);
    if (Platform.OS === "web" || !conFoco.current) return;
    // Después de que la lista se encoja con el teclado.
    reloj.current = setTimeout(() => {
      const contenido = lista.current?.getInnerViewRef?.();
      const campo = TextInput.State.currentlyFocusedInput();
      if (!contenido || !campo || !conFoco.current) return;
      campo.measureLayout(
        contenido,
        (_x, y, _ancho, alto) => {
          const visible = medidas.current.alto - tapado;
          if (visible <= 0) return;
          const arriba = Math.max(0, y - AIRE);
          const abajo = y + alto + AIRE;
          const actual = medidas.current.y;
          // Si no cabe entero, manda el comienzo del campo.
          const destino = arriba < actual || abajo - arriba > visible ? arriba : abajo > actual + visible ? abajo - visible : actual;
          if (Math.abs(destino - actual) > 1) lista.current?.scrollTo({ y: destino, animated: true });
        },
        () => undefined,
      );
    }, 80);
  }, [tapado]);

  useEffect(() => {
    asomar();
    return () => clearTimeout(reloj.current);
  }, [asomar]);

  const alEnfocar = useCallback(
    (enfocado: boolean) => {
      conFoco.current = enfocado;
      asomar();
    },
    [asomar],
  );

  return (
    <ContextoEnfoque.Provider value={alEnfocar}>
      <ScrollView
        ref={lista}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "none"}
        scrollEventThrottle={16}
        onScroll={(e) => {
          medidas.current.y = e.nativeEvent.contentOffset.y;
          onScroll?.(e);
        }}
        onLayout={(e) => {
          medidas.current.alto = e.nativeEvent.layout.height;
          onLayout?.(e);
          asomar();
        }}
        {...resto}
      >
        {children}
      </ScrollView>
    </ContextoEnfoque.Provider>
  );
}
