/**
 * Firma con el dedo (R16): pantalla completa con el papel, la línea, «Borrar» y «Usar esta firma». La firma guardada
 * se muestra en su tarjeta.
 */
import { useState } from "react";
import { PanResponder, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Boton, Enlace, Pantalla, Texto } from "@/locales";
import { claro, color, espacio, esquina, sombra } from "@/tema";
import { firmaSirve } from "./firmaPng";

export interface Firma {
  trazos: string[];
  ancho: number;
  alto: number;
}

const ALTO = 380;

/** Firma de ejemplo (para las variantes con el acta ya firmada). */
export const FIRMA_EJEMPLO: Firma = {
  ancho: 300,
  alto: 200,
  trazos: ["M40 140 C 60 90, 70 90, 80 140 S 100 90, 110 140 S 130 100, 140 140 C 150 150, 170 110, 190 130 S 220 140, 260 120"],
};

/** El recuadro que ocupa la firma, con aire alrededor, para que se vea grande en su tarjeta. */
function recuadro(trazos: string[]): string {
  const n = trazos.flatMap((d) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number));
  const xs = n.filter((_, i) => i % 2 === 0);
  const ys = n.filter((_, i) => i % 2 === 1);
  if (xs.length === 0) return "0 0 1 1";
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return `${x - 6} ${y - 6} ${Math.max(...xs) - x + 12} ${Math.max(...ys) - y + 12}`;
}

export function TrazoFirma({ firma, ancho = 96, alto = 32, colorTrazo = color.estructura }: { firma: Firma; ancho?: number; alto?: number; colorTrazo?: string }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Firma guardada">
      <Svg width={ancho} height={alto} viewBox={recuadro(firma.trazos)} preserveAspectRatio="xMinYMid meet">
        {firma.trazos.map((d, i) => (
          <Path key={i} d={d} stroke={colorTrazo} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </Svg>
    </View>
  );
}

/** Pantalla completa para firmar: el papel grande, la línea y «Usar esta firma». */
export function PantallaFirma({ nombre, papel, onCerrar, onGuardar }: { nombre: string; papel: string; onCerrar: () => void; onGuardar: (f: Firma) => void }) {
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

  const vacia = trazos.length === 0;
  // Un toque no es una firma.
  const sirve = firmaSirve(trazos);

  return (
    <Pantalla
      cabecera={{
        titulo: `Firma de ${nombre}`,
        cerrar: onCerrar,
        acciones: vacia ? undefined : <Enlace onPress={() => setTrazos([])}>Borrar</Enlace>,
      }}
      scrollProps={{ scrollEnabled: false }}
      accion={<Boton texto="Usar esta firma" variante="compra" bloque deshabilitado={!sirve} onPress={() => onGuardar({ trazos, ancho, alto: ALTO })} />}
    >
      <View style={[esquina.tarjeta, sombra.tarjeta, estilos.papel]}>
        <View
          style={{ height: ALTO }}
          onLayout={(e) => setAncho(Math.round(e.nativeEvent.layout.width))}
          accessible
          accessibilityLabel={`Área de firma. ${vacia ? "Firma aquí con el dedo." : "Hay una firma."}`}
          {...responder.panHandlers}
        >
          <Svg width="100%" height={ALTO} pointerEvents="none">
            {trazos.map((d, i) => (
              <Path key={i} d={d} stroke={color.estructura} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            ))}
          </Svg>
          <View style={estilos.linea} pointerEvents="none" />
        </View>
        <View style={{ padding: espacio[5], paddingTop: espacio[3], gap: 2 }}>
          <Texto nivel="pie" tono="secundario">
            Firma con el dedo sobre la línea.
          </Texto>
          <Texto nivel="pieFuerte">{papel}</Texto>
        </View>
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  papel: { backgroundColor: claro.superficieElevada, overflow: "hidden" },
  linea: { position: "absolute", left: espacio[5], right: espacio[5], bottom: 0, height: 2, backgroundColor: color.estructura },
});
