import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { espacio } from "@clover/tokens";
import { CajaIcono } from "../base/CajaIcono";
import { Texto } from "../base/Texto";
import { estilosEstado } from "./EstadoVacio";

export interface EstadoErrorProps {
  titulo: string;
  detalle?: string;
  /** Un Boton para reintentar. */
  accion?: ReactNode;
  /** Añadido móvil: código técnico en mono para soporte. */
  codigo?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Error de pantalla (equivale a cl-estado con alerta): negro, ícono y palabra. Nunca rojo. */
export function EstadoError({ titulo, detalle, accion, codigo, style, testID }: EstadoErrorProps) {
  return (
    <View testID={testID} role="alert" accessibilityLiveRegion="assertive" style={[estilosEstado.estado, style]}>
      <CajaIcono icono="alerta" tamano="l" style={{ marginBottom: espacio[2] }} />
      <Texto nivel="h3" centrado balanceado>
        {titulo}
      </Texto>
      {detalle ? (
        <Texto tono="secundario" centrado style={estilosEstado.detalle}>
          {detalle}
        </Texto>
      ) : null}
      {accion ? <View style={estilosEstado.accion}>{accion}</View> : null}
      {codigo ? (
        <Texto nivel="pie" mono tono="secundario">
          {codigo}
        </Texto>
      ) : null}
    </View>
  );
}
