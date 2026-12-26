import { useContext, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { color, espacio, esquina, medida } from "@clover/tokens";
import { Texto } from "../base/Texto";
import { ProveedorTema, useNombreTema, useTema } from "../base/tema";
import { useReducirMovimiento } from "../base/movimiento";
import { estiloFoco, estiloPulsado, type EstadoPulsable } from "../base/interaccion";
import { ContextoOpcionTarjeta } from "./contextoOpciones";

export interface OpcionProps {
  seleccionada: boolean;
  alElegir: () => void;
  children: ReactNode;
  descripcion?: string;
  deshabilitado?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Botón de radio (equivale a cl-casilla con radio). Dentro de GrupoOpciones es una tarjeta chica:
 * la elegida va en Menta con borde Pino y su radio marcado; suelta, es una fila.
 */
export function Opcion({ seleccionada, alElegir, children, descripcion, deshabilitado = false, style, testID }: OpcionProps) {
  const tema = useTema();
  const nombre = useNombreTema();
  const reducir = useReducirMovimiento();
  const tarjeta = useContext(ContextoOpcionTarjeta);
  const enMenta = tarjeta && seleccionada;
  return (
    <Pressable
      testID={testID}
      role="radio"
      aria-checked={seleccionada}
      accessibilityState={{ checked: seleccionada, selected: seleccionada, disabled: deshabilitado }}
      accessibilityHint={descripcion}
      disabled={deshabilitado}
      onPress={alElegir}
      style={(e: EstadoPulsable) => [
        estilos.fila,
        tarjeta
          ? [
              estilos.tarjeta,
              esquina.chica,
              enMenta
                ? { backgroundColor: color.energia, borderColor: color.autoridad, borderWidth: 2, paddingHorizontal: espacio[4] - 1, paddingVertical: espacio[4] - 1 }
                : { backgroundColor: tema.superficieElevada, borderColor: tema.borde },
              deshabilitado ? null : estiloPulsado(e, reducir),
            ]
          : null,
        estiloFoco(e, tema),
        style,
      ]}
    >
      {/* Sobre Menta el texto y el control toman los papeles del bloque Menta. */}
      <ProveedorTema nombre={enMenta ? "menta" : nombre}>
        <Marca seleccionada={seleccionada} deshabilitado={deshabilitado} />
        <View style={estilos.texto}>
          {typeof children === "string" ? <Texto>{children}</Texto> : children}
          {descripcion ? (
            <Texto nivel="compacto" tono="secundario">
              {descripcion}
            </Texto>
          ) : null}
        </View>
      </ProveedorTema>
    </Pressable>
  );
}

/** Anillo grueso en la elegida: se distingue sin color. */
function Marca({ seleccionada, deshabilitado }: { seleccionada: boolean; deshabilitado: boolean }) {
  const tema = useTema();
  return (
    <View
      style={[
        estilos.circulo,
        {
          borderColor: seleccionada ? tema.accion : tema.bordeCampo,
          borderWidth: seleccionada ? 7 : 2,
          opacity: deshabilitado ? 0.5 : 1,
        },
      ]}
    />
  );
}

const estilos = StyleSheet.create({
  fila: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: espacio[3],
    minHeight: medida.areaTactil,
    paddingVertical: espacio[3],
  },
  tarjeta: { borderWidth: 1, padding: espacio[4], paddingVertical: espacio[4] },
  texto: { flex: 1, minWidth: 0 },
  circulo: { width: 24, height: 24, borderRadius: 12, backgroundColor: color.lienzo },
});
