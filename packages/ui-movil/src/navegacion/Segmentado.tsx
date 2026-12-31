import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
import { espacio, medida, radio } from "@clover/tokens";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { estiloFamilia } from "../base/tipografia";
import { haptica } from "../base/haptica";
import { useReducirMovimiento } from "../base/movimiento";
import { estiloFoco, estiloPulsado, type EstadoPulsable } from "../base/interaccion";

export interface OpcionSegmentado<C extends string = string> {
  clave: C;
  etiqueta: string;
}

export interface SegmentadoProps<C extends string = string> {
  opciones: OpcionSegmentado<C>[];
  activa: C;
  alCambiar: (clave: C) => void;
  /** Nombre accesible del grupo (role=tablist). */
  etiqueta: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Control segmentado en píldora (equivale a cl-segmentado): riel gris de 48 y la activa en una píldora negra. */
export function Segmentado<C extends string = string>({
  opciones,
  activa,
  alCambiar,
  etiqueta,
  style,
  testID,
}: SegmentadoProps<C>) {
  const tema = useTema();
  const reducir = useReducirMovimiento();
  return (
    <VistaConEtiqueta
      testID={testID}
      role="tablist"
      accessibilityRole="tablist"
      accessibilityLabel={etiqueta}
      style={[estilos.grupo, { backgroundColor: tema.borde }, style]}
    >
      {opciones.map((o) => {
        const sel = o.clave === activa;
        return (
          <Pressable
            key={o.clave}
            role="tab"
            accessibilityRole="tab"
            accessibilityState={{ selected: sel }}
            aria-selected={sel}
            onPress={() => {
              if (!sel) haptica.seleccion();
              alCambiar(o.clave);
            }}
            hitSlop={{ top: espacio[1], bottom: espacio[1] }}
            style={(e: EstadoPulsable) => [
              estilos.opcion,
              sel ? { backgroundColor: tema.accion } : null,
              estiloPulsado(e, reducir),
              estiloFoco(e, tema),
            ]}
          >
            <Texto
              nivel="compacto"
              centrado
              style={[estiloFamilia(600), sel ? { color: tema.sobreAccion } : null]}
            >
              {o.etiqueta}
            </Texto>
          </Pressable>
        );
      })}
    </VistaConEtiqueta>
  );
}

const estilos = StyleSheet.create({
  grupo: { flexDirection: "row", padding: espacio[1], gap: espacio[1], borderRadius: radio.pildora },
  opcion: {
    flex: 1,
    // Mínimo, no fijo: con el texto del sistema grande la etiqueta pasa a dos líneas.
    minHeight: medida.chipAlto,
    paddingHorizontal: espacio[2],
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radio.pildora,
  },
});
