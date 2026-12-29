import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { espacio } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Texto } from "../base/Texto";
import { IlustracionEstado } from "./IlustracionEstado";

export interface EstadoVacioProps {
  icono?: NombreIcono;
  titulo: string;
  detalle?: string;
  /** Un Boton que dice qué hacer («Ver rifas»). */
  accion?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Estado vacío (equivale a cl-estado): ícono en caja Menta sobre el Patrón Giro, título, detalle y una acción. */
export function EstadoVacio({ icono = "boleto", titulo, detalle, accion, style, testID }: EstadoVacioProps) {
  return (
    <View testID={testID} style={[estilosEstado.estado, style]}>
      <IlustracionEstado icono={icono} tono="verde" />
      <Texto nivel="h2" centrado balanceado>
        {titulo}
      </Texto>
      {detalle ? (
        <Texto tono="secundario" centrado style={estilosEstado.detalle}>
          {detalle}
        </Texto>
      ) : null}
      {accion ? <View style={estilosEstado.accion}>{accion}</View> : null}
    </View>
  );
}

export const estilosEstado = StyleSheet.create({
  estado: {
    alignItems: "center",
    gap: espacio[3],
    paddingVertical: espacio[7],
    paddingHorizontal: espacio[5],
  },
  detalle: { maxWidth: 320 },
  accion: { marginTop: espacio[3], flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: espacio[3] },
});
