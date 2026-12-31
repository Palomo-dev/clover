import { useContext } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
import { color, radio } from "@clover/tokens";
import { Icono } from "../base/Icono";
import { InsigniaVerificado } from "../base/InsigniaVerificado";
import { Texto } from "../base/Texto";
import { useNombreTema, useTema } from "../base/tema";
import { useTraduccion } from "../base/traduccion";
import { ContextoSobreFoto } from "./marcoFoto";

/**
 * Lo que una rifa puede decir de sí misma:
 * «verificada» — Clover revisó al rifador y el premio, y todavía no hay autorización de operador;
 * «cinco» — tiene las cinco garantías, con su número de autorización.
 */
export type NivelGarantias = "verificada" | "cinco";

export const TEXTO_NIVEL: Record<NivelGarantias, string> = { verificada: "Verificada por Clover", cinco: "5 garantías" };
/** Va siempre que una rifa «verificada» muestra sus garantías o se paga. */
export const FRASE_SIN_AUTORIZACION = "Esta rifa no tiene todavía autorización de operador.";

export interface SelloGarantiasProps {
  /** Por defecto «verificada», la que menos promete: «cinco» se pide de forma explícita. */
  nivel?: NivelGarantias;
  /** Número de la autorización, solo con las cinco: «5 garantías · Res. 1234 de 2026». */
  resolucion?: string;
  /** Añadido móvil: sin cápsula, para una fila que ya tiene su propio fondo. */
  transparente?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Sello compacto (equivale a cl-sello): cápsula Menta con texto Pino, igual sobre blanco, negro o video. */
export function SelloGarantias({ nivel = "verificada", resolucion, transparente = false, style, testID }: SelloGarantiasProps) {
  const tema = useTema();
  const enMenta = useNombreTema() === "menta";
  const sobreFoto = useContext(ContextoSobreFoto);
  // Sobre un bloque Menta la cápsula Menta no se vería, y sobre una foto no se leería: pasa a blanca.
  const fondo = transparente ? "transparent" : enMenta || sobreFoto ? color.lienzo : color.energia;
  const tinta = transparente ? tema.textoSecundario : color.sobreEnergia;
  const traducir = useTraduccion();
  const dicho = traducir ? traducir(TEXTO_NIVEL[nivel]) : TEXTO_NIVEL[nivel];
  const cinco = nivel === "cinco";
  const numero = cinco ? resolucion : undefined;
  return (
    <VistaConEtiqueta
      testID={testID}
      accessible
      accessibilityLabel={numero ? `${dicho}, ${numero}` : dicho}
      style={[estilos.sello, { backgroundColor: fondo }, transparente ? estilos.sinCapsula : null, style]}
    >
      <View style={estilos.icono}>
        {cinco ? (
          <Icono nombre="autorizacion" tamano={16} color={tinta} />
        ) : (
          <InsigniaVerificado tamano={16} tono={transparente ? "trebol" : "pino"} decorativo />
        )}
      </View>
      <Texto nivel="metadato" numberOfLines={1} style={{ color: tinta, flexShrink: 1 }}>
        {TEXTO_NIVEL[nivel]}
        {numero ? (
          <Texto nivel="metadato" mono style={{ color: tinta }}>
            {` · ${numero}`}
          </Texto>
        ) : null}
      </Texto>
    </VistaConEtiqueta>
  );
}

const estilos = StyleSheet.create({
  sello: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    maxWidth: "100%",
    gap: 6,
    minHeight: 24,
    paddingVertical: 4,
    paddingLeft: 8,
    paddingRight: 10,
    borderRadius: radio.pildora,
  },
  icono: { flexShrink: 0 },
  sinCapsula: { paddingLeft: 0, paddingRight: 0 },
});
