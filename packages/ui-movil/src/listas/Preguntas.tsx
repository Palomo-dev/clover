import { useState } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable } from "../base/nativo";
import { espacio } from "@clover/tokens";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { estiloFoco, type EstadoPulsable } from "../base/interaccion";

export interface PreguntaRespuesta {
  clave: string;
  pregunta: string;
  respuesta: string;
}

export interface PreguntasProps {
  /** El texto se muestra como llega, sin traducir. */
  preguntas: readonly PreguntaRespuesta[];
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Preguntas que se abren para leer la respuesta (equivale a cl-preguntas). Puede haber varias abiertas. */
export function Preguntas({ preguntas, style, testID }: PreguntasProps) {
  const tema = useTema();
  const [abiertas, setAbiertas] = useState<readonly string[]>([]);
  return (
    <View testID={testID} style={style}>
      {preguntas.map((p, i) => {
        const abierta = abiertas.includes(p.clave);
        return (
          <View key={p.clave} style={i > 0 ? { borderTopWidth: 1, borderTopColor: tema.borde } : null}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={p.pregunta}
              accessibilityState={{ expanded: abierta }}
              onPress={() => setAbiertas((a) => (a.includes(p.clave) ? a.filter((c) => c !== p.clave) : [...a, p.clave]))}
              style={(e: EstadoPulsable) => [estilos.fila, e.pressed ? { opacity: 0.6 } : null, estiloFoco(e, tema, -2)]}
            >
              <Texto nivel="cuerpo-fuerte" style={estilos.pregunta}>
                {p.pregunta}
              </Texto>
              <Icono nombre={abierta ? "arriba" : "abajo"} tamano={20} color={tema.textoTerciario} />
            </Pressable>
            {abierta ? (
              <Texto tono="secundario" style={estilos.respuesta}>
                {p.respuesta}
              </Texto>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 56, paddingVertical: espacio[2] },
  pregunta: { flex: 1 },
  respuesta: { paddingBottom: espacio[4] },
});
