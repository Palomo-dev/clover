import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Texto } from "../base/Texto";
import { estilosEstado } from "./EstadoVacio";
import { IlustracionEstado } from "./IlustracionEstado";

export interface EstadoErrorProps {
  /** Por defecto, «alerta». */
  icono?: NombreIcono;
  titulo: string;
  detalle?: string;
  /** Un Boton para reintentar. */
  accion?: ReactNode;
  /** Añadido móvil: código técnico corto para soporte. */
  codigo?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Error de pantalla (equivale a cl-estado con alerta): caja blanca con ícono negro y palabras. Nunca rojo. */
export function EstadoError({ icono = "alerta", titulo, detalle, accion, codigo, style, testID }: EstadoErrorProps) {
  return (
    <View testID={testID} role="alert" accessibilityLiveRegion="assertive" style={[estilosEstado.estado, style]}>
      <IlustracionEstado icono={icono} tono="gris" />
      <Texto nivel="h2" centrado balanceado>
        {titulo}
      </Texto>
      {detalle ? (
        <Texto tono="secundario" centrado style={estilosEstado.detalle}>
          {detalle}
        </Texto>
      ) : null}
      {accion ? <View style={estilosEstado.accion}>{accion}</View> : null}
      {codigo ? (
        <Texto nivel="metadato" mono tono="secundario">
          {codigo}
        </Texto>
      ) : null}
    </View>
  );
}
