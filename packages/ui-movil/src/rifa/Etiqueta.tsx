import { useContext, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { color, espacio, radio } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { ContextoSobreFoto } from "./marcoFoto";

export type TonoEtiqueta = "activa" | "ganador" | "exito" | "pendiente" | "neutra" | "alerta" | "dato";

export interface EtiquetaProps {
  /**
   * activa: En venta, En vivo (negra) · ganador: Ganador, Destacada (Verde Trébol con texto negro) ·
   * exito: Autorizada, Pagado (Menta) · pendiente: En revisión (hundida) · neutra: No ganador, Vencida (con borde) ·
   * alerta: Con observaciones, Rechazado (alerta suave, siempre con ícono) · dato: códigos y resoluciones.
   */
  tono: TonoEtiqueta;
  /** En `alerta`, si no lo pasas va el de alerta: el color solo no basta. */
  icono?: NombreIcono;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Etiqueta de estado: cápsula de 24 (equivale a cl-etiqueta--*). Dice el estado con palabra, en frase normal. */
export function Etiqueta({ tono, icono, children, style, testID }: EtiquetaProps) {
  const tema = useTema();
  const sobreFoto = useContext(ContextoSobreFoto);
  const [fondo, tinta, borde]: [string, string, string?] = (
    {
      activa: [tema.accion, tema.sobreAccion],
      ganador: [color.protagonista, color.sobreProtagonista],
      // Sobre la foto, blanca como el sello: la Menta se perdería.
      exito: [sobreFoto ? color.lienzo : color.energia, color.sobreEnergia],
      pendiente: [tema.superficieHundida, tema.texto],
      neutra: [tema.fondo, tema.textoTerciario, tema.borde],
      alerta: [tema.alertaSuave, tema.alertaTexto],
      dato: [tema.superficieHundida, tema.textoSecundario],
    } satisfies Record<TonoEtiqueta, [string, string, string?]>
  )[tono];
  const dibujo = icono ?? (tono === "alerta" ? "alerta" : undefined);
  return (
    <View testID={testID} style={[estilos.etiqueta, { backgroundColor: fondo, borderColor: borde ?? fondo }, style]}>
      {dibujo ? <Icono nombre={dibujo} tamano={16} color={tinta} /> : null}
      <Texto nivel="metadato" mono={tono === "dato"} numberOfLines={1} style={{ color: tinta }}>
        {children}
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  etiqueta: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: espacio[1],
    minHeight: 24,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderRadius: radio.pildora,
  },
});
