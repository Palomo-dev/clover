/**
 * Firma con el dedo (hoja de firma de R16): área con línea base gris 300 y texto guía,
 * «Borrar» y «Guardar la firma». La firma guardada se muestra en miniatura en su fila.
 */
import { useState } from "react";
import { PanResponder, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Boton, Hoja, Texto } from "@/locales";
import { claro, color, esquina, espacio } from "@/tema";

export interface Firma {
  trazos: string[];
  ancho: number;
  alto: number;
}

const ALTO = 200;

/** Firma de ejemplo (para las variantes con el acta ya firmada). */
export const FIRMA_EJEMPLO: Firma = {
  ancho: 320,
  alto: ALTO,
  trazos: ["M40 140 C 60 90, 70 90, 80 140 S 100 90, 110 140 S 130 100, 140 140 C 150 150, 170 110, 190 130 S 220 140, 260 120"],
};

export function TrazoFirma({ firma, ancho = 96, alto = 32, colorTrazo = color.tinta }: { firma: Firma; ancho?: number; alto?: number; colorTrazo?: string }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Firma guardada">
      <Svg width={ancho} height={alto} viewBox={`0 0 ${firma.ancho} ${firma.alto}`} preserveAspectRatio="xMidYMid meet">
        {firma.trazos.map((d, i) => (
          <Path key={i} d={d} stroke={colorTrazo} strokeWidth={firma.ancho / ancho > 2 ? 6 : 3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </Svg>
    </View>
  );
}

export function HojaFirma({
  visible,
  titulo,
  linea,
  onCerrar,
  onGuardar,
}: {
  visible: boolean;
  titulo: string;
  linea: string;
  onCerrar: () => void;
  onGuardar: (f: Firma) => void;
}) {
  const [trazos, setTrazos] = useState<string[]>([]);
  const [ancho, setAncho] = useState(320);
  const [responder] = useState(() => {
    // Trazo en curso: vive en el cierre del responder, no en el render.
    let actual = "";
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        actual = `M${x.toFixed(1)} ${y.toFixed(1)}`;
        const d = actual;
        setTrazos((t) => [...t, d]);
      },
      onPanResponderMove: (e) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        actual += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
        const d = actual;
        setTrazos((t) => [...t.slice(0, -1), d]);
      },
    });
  });

  const cerrar = () => {
    setTrazos([]);
    onCerrar();
  };

  return (
    <Hoja
      visible={visible}
      onCerrar={cerrar}
      titulo={titulo}
      alta
      accion={
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Boton texto="Borrar" variante="texto" deshabilitado={trazos.length === 0} onPress={() => setTrazos([])} />
          <Boton
            texto="Guardar la firma"
            deshabilitado={trazos.length === 0}
            onPress={() => {
              onGuardar({ trazos, ancho, alto: ALTO });
              setTrazos([]);
            }}
          />
        </View>
      }
    >
      <Texto tono="secundario">{linea}</Texto>
      <View
        style={estilos.area}
        onLayout={(e) => setAncho(Math.round(e.nativeEvent.layout.width))}
        accessible
        accessibilityLabel={`Área de firma. ${trazos.length ? "Hay una firma." : "Firma aquí con el dedo."}`}
        {...responder.panHandlers}
      >
        <Svg width="100%" height={ALTO} pointerEvents="none">
          {trazos.map((d, i) => (
            <Path key={i} d={d} stroke={color.tinta} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          ))}
        </Svg>
        <View style={estilos.base} pointerEvents="none" />
        <Texto nivel="pie" tono="secundario" style={estilos.guia} pointerEvents="none">
          Firma aquí con el dedo
        </Texto>
      </View>
    </Hoja>
  );
}

const estilos = StyleSheet.create({
  area: { ...esquina.m, height: ALTO + 40, borderWidth: 1, borderStyle: "dashed", borderColor: claro.lineaControl, overflow: "hidden" },
  base: { position: "absolute", left: espacio[3], right: espacio[3], top: ALTO - 30, height: 1, backgroundColor: color.neutro[300] },
  guia: { position: "absolute", left: espacio[3], top: ALTO - 22 },
});
