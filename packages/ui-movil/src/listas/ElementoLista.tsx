import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable } from "../base/nativo";
import { espacio, medida } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { CajaIcono } from "../base/CajaIcono";
import { Icono } from "../base/Icono";
import { InsigniaVerificado } from "../base/InsigniaVerificado";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { useReducirMovimiento } from "../base/movimiento";
import { estiloFoco, type EstadoPulsable } from "../base/interaccion";

export interface ElementoListaProps {
  titulo: string;
  detalle?: string;
  /** Insignia de rifador verificado junto al título (lista de mensajes, rifadores). */
  verificado?: boolean;
  /** Cifra a la derecha, completa ("$ 160.000"). Si no cabe al lado del título, baja de línea. */
  dato?: string;
  icono?: NombreIcono;
  /** Lo que va al final (Interruptor, Etiqueta…). Si hay onPress y no hay final, va la flecha. */
  final?: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Fila de lista de al menos 60 (equivale a cl-lista__fila). Sin caja: el separador empieza donde empieza el texto. */
export function ElementoLista({ titulo, detalle, verificado = false, dato, icono, final, onPress, style, testID }: ElementoListaProps) {
  const tema = useTema();
  const reducir = useReducirMovimiento();
  const contenido = (
    <>
      {icono ? <CajaIcono icono={icono} /> : null}
      <View style={[estilos.contenido, { borderBottomColor: tema.borde }]}>
        <View style={estilos.cuerpo}>
          <View style={estilos.texto}>
            <View style={estilos.tituloFila}>
              <Texto nivel="cuerpo-fuerte" style={estilos.tituloTexto}>{titulo}</Texto>
              {verificado ? <InsigniaVerificado tamano={16} decorativo={onPress !== undefined} /> : null}
            </View>
            {detalle ? (
              <Texto nivel="compacto" tono="secundario">
                {detalle}
              </Texto>
            ) : null}
          </View>
          {dato ? <Texto nivel="dato">{dato}</Texto> : null}
        </View>
        {final ?? (onPress ? <Icono nombre="adelante" tamano={20} color={tema.textoTerciario} /> : null)}
      </View>
    </>
  );
  return onPress ? (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={[titulo, verificado ? "rifador verificado" : null, detalle, dato].filter(Boolean).join(", ")}
      onPress={onPress}
      android_ripple={reducir ? undefined : { color: tema.superficieHundida }}
      style={(e: EstadoPulsable) => [estilos.fila, e.pressed || e.hovered ? { backgroundColor: e.pressed ? tema.superficieHundida : tema.superficie } : null, estiloFoco(e, tema, -2), style]}
    >
      {contenido}
    </Pressable>
  ) : (
    <View testID={testID} role="listitem" style={[estilos.fila, style]}>
      {contenido}
    </View>
  );
}

/** 48 táctiles más 12 de aire. */
const ALTO_FILA = medida.areaTactil + espacio[3];

const estilos = StyleSheet.create({
  tituloFila: { flexDirection: "row", alignItems: "center", gap: espacio[1], minWidth: 0 },
  tituloTexto: { flexShrink: 1 },
  fila: { flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: ALTO_FILA },
  contenido: {
    flex: 1,
    minWidth: 0,
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[3],
    paddingVertical: espacio[2],
    borderBottomWidth: 1,
  },
  // Con letra grande el dato baja debajo del título en vez de partirlo letra por letra.
  cuerpo: { flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: espacio[3] },
  texto: { flexGrow: 1, flexShrink: 1, flexBasis: 140, minWidth: 0 },
});
