/**
 * Resultado oficial (número del premio mayor con las cifras que cuentan subrayadas y las demás
 * en gris; con la serie si la regla la usa) y tarjeta negra del ganador con el símbolo de
 * Clover que gira 12° una sola vez (sin giro con «Reducir movimiento»).
 */
import { movimiento } from "@clover/tokens";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from "react-native";
import { Logo, Texto } from "@/locales";
import { color, esquina, espacio, mono } from "@/tema";
import { ChipEstado } from "./componentes";
import type { CifrasResultado } from "./logica";

const grande = { ...mono, fontSize: 40, lineHeight: 43, letterSpacing: 3 };

function Cifras({ gris, cuentan, etiqueta }: { gris: string; cuentan: string; etiqueta: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start" }} accessible accessibilityLabel={etiqueta}>
      {gris ? <Texto style={[grande, { color: color.neutro[400] }]}>{gris}</Texto> : null}
      <View style={estilos.subrayado}>
        <Texto style={grande}>{cuentan}</Texto>
      </View>
    </View>
  );
}

export function PremioMayor({ numero, serie, partes, explicacion }: { numero: string; serie?: string; partes: CifrasResultado; explicacion: string }) {
  const deletrear = (s: string) => s.split("").join(", ");
  return (
    <View style={{ gap: espacio[2] }}>
      <View style={{ flexDirection: "row", gap: espacio[5], flexWrap: "wrap" }}>
        <View style={{ gap: 2 }}>
          <Texto nivel="pie" tono="secundario">
            Premio mayor
          </Texto>
          <Cifras gris={partes.gris} cuentan={partes.cuentan} etiqueta={`Premio mayor ${numero}. Cuentan: ${deletrear(partes.cuentan)}.`} />
        </View>
        {partes.serie && serie ? (
          <View style={{ gap: 2 }}>
            <Texto nivel="pie" tono="secundario">
              Serie
            </Texto>
            <Cifras gris={partes.serie.gris} cuentan={partes.serie.cuentan} etiqueta={`Serie ${serie}. Cuenta: ${deletrear(partes.serie.cuentan)}.`} />
          </View>
        ) : null}
      </View>
      <Texto>{explicacion}</Texto>
    </View>
  );
}

export function TarjetaGanador({ boleto, nombre, detalle }: { boleto: string; nombre: string; detalle?: string }) {
  const opacidad = useState(() => new Animated.Value(0))[0];
  const giro = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    let vivo = true;
    const nativo = Platform.OS !== "web";
    Animated.timing(opacidad, { toValue: 1, duration: 200, useNativeDriver: nativo }).start();
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reducir) => {
        if (!vivo || reducir) return;
        Animated.timing(giro, {
          toValue: 1,
          duration: movimiento.giro.duracionMs,
          easing: Easing.bezier(...movimiento.giro.curva),
          useNativeDriver: nativo,
        }).start();
      });
    return () => {
      vivo = false;
    };
  }, [opacidad, giro]);
  const rotar = giro.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${movimiento.giro.anguloGrados}deg`] });
  return (
    <Animated.View
      style={[estilos.tarjeta, { opacity: opacidad }]}
      accessible
      accessibilityLabel={`Ganador. Boleto ganador ${boleto}. ${nombre}${detalle ? `, ${detalle}` : ""}`}
    >
      <View style={{ marginBottom: espacio[2] }}>
        <ChipEstado texto="Ganador" tipo="verde" icono="ganador" />
      </View>
      <Texto nivel="pie" style={{ color: color.neutro[300] }}>
        Boleto ganador
      </Texto>
      <Texto style={[grande, { color: color.papel }]}>{boleto}</Texto>
      <Texto nivel={detalle ? "cuerpoFuerte" : "cuerpo"} tono="sobreTinta">
        {nombre}
      </Texto>
      {detalle ? (
        <Texto nivel="pie" tono="sobreTinta2">
          {detalle}
        </Texto>
      ) : null}
      <Animated.View style={[estilos.simbolo, { transform: [{ rotate: rotar }] }]}>
        <Logo variante="simbolo" negativo ancho={40} />
      </Animated.View>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  subrayado: { borderBottomWidth: 2, borderBottomColor: color.tinta, paddingBottom: 2 },
  tarjeta: { ...esquina.m, backgroundColor: color.tinta, minHeight: 200, paddingHorizontal: espacio[4], paddingTop: espacio[5], paddingBottom: espacio[4], gap: espacio[2] },
  simbolo: { position: "absolute", right: 16, bottom: 16 },
});
