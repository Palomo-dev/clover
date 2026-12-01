import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { SvgXml } from "react-native-svg";
import { color, espacio, radio } from "@clover/tokens";
import { Icono } from "../base/Icono";
import { LineaPunteada } from "../base/LineaPunteada";
import { Logo } from "../base/Logo";
import { Texto } from "../base/Texto";
import { Negativo, ProveedorTema, useTema } from "../base/tema";
import { Etiqueta } from "./Etiqueta";
import { QR_MARCADOR } from "./datosQr";

export type EstadoBoleto = "vigente" | "ganador" | "no-ganador";

export interface BoletoProps {
  /** Vertical en el celular; horizontal para compartir (versión principal del manual). */
  orientacion?: "vertical" | "horizontal";
  /** Cuatro cifras siempre: "0427". */
  numero: string;
  rifa: string;
  /** "15/01/2027 23:00". */
  sorteo: string;
  /** "$ 80.000". */
  valor: string;
  titular: string;
  /** "Medellín". */
  loteria: string;
  /** "CLV-7F3K-0427". */
  codigo?: string;
  /** QR real; por defecto, un QR de marcador (no funcional). */
  qr?: ReactNode;
  estado?: EstadoBoleto;
  /** Línea legal del cuerpo; por defecto la de juego responsable. */
  legal?: string;
  /** Añadido móvil: color del fondo detrás del boleto, para la muesca (cl-boleto-muesca). */
  colorMuesca?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const MUESCA = 32;

function Dato({ nombre, valor, horizontal }: { nombre: string; valor: string; horizontal: boolean }) {
  return (
    <View style={horizontal ? null : estilos.dato}>
      <Texto nivel="rotulo">{nombre}</Texto>
      <Texto nivel="dato" numberOfLines={1} style={{ marginTop: 2 }}>
        {valor}
      </Texto>
    </View>
  );
}

/**
 * Boleto digital (equivale a cl-boleto, página 23 del manual): cuerpo negro con la firma en negativo,
 * la rifa en Título 2 y los datos en mono; talón blanco con número, QR y código de verificación.
 * Flota: lleva sombra.
 */
export function Boleto({
  orientacion = "vertical",
  numero,
  rifa,
  sorteo,
  valor,
  titular,
  loteria,
  codigo,
  qr,
  estado = "vigente",
  legal = "Juega con responsabilidad · +18 · Aplican condiciones",
  colorMuesca,
  style,
  testID,
}: BoletoProps) {
  const tema = useTema();
  const h = orientacion === "horizontal";
  const muesca = colorMuesca ?? tema.fondo;
  const nombre = `Boleto N.º ${numero}. ${rifa}. Sorteo ${sorteo}. Valor ${valor}. Titular ${titular}. Lotería de ${loteria}.${
    estado === "ganador" ? " Ganador." : estado === "no-ganador" ? " No ganador." : ""
  }${codigo ? ` Código de verificación ${codigo}.` : ""}`;

  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={nombre}
      style={[h ? estilos.horizontal : estilos.vertical, estilos.sombra, style]}
    >
      <Negativo style={[estilos.cuerpo, h ? estilos.cuerpoH : estilos.cuerpoV]}>
        <View style={estilos.cabeza}>
          <View style={{ marginVertical: -8, marginLeft: -8 }}>
            <Logo variante="horizontal_negativo_sinfondo" alto={44} etiqueta={null} />
          </View>
          <Texto nivel="rotulo">Boleto digital</Texto>
        </View>
        <Texto nivel="h2">{rifa}</Texto>
        <View style={h ? estilos.datosH : estilos.datosV}>
          <Dato nombre="Sorteo" valor={sorteo} horizontal={h} />
          <Dato nombre="Valor" valor={valor} horizontal={h} />
          <Dato nombre="Titular" valor={titular} horizontal={h} />
          <Dato nombre="Lotería" valor={loteria} horizontal={h} />
        </View>
        <Texto nivel="pie" mono tono="secundario">
          {legal}
        </Texto>
      </Negativo>

      <ProveedorTema nombre="claro">
        <View style={[estilos.talon, h ? estilos.talonH : estilos.talonV]}>
          <LineaPunteada
            orientacion={h ? "vertical" : "horizontal"}
            color={color.neutro[300]}
            style={h ? estilos.perforacionH : estilos.perforacionV}
          />
          <View style={[estilos.muesca, h ? estilos.muescaH : estilos.muescaV, { backgroundColor: muesca }]} />
          {estado !== "vigente" ? (
            <Etiqueta tono={estado === "ganador" ? "ganador" : "neutra"} icono={estado === "ganador" ? "ganador" : undefined}>
              {estado === "ganador" ? "Ganador" : "No ganador"}
            </Etiqueta>
          ) : null}
          <Texto nivel="rotulo">Número</Texto>
          <Texto nivel="h1" mono>
            {numero}
          </Texto>
          <View style={{ width: h ? 96 : 120, height: h ? 96 : 120 }}>
            {qr ?? <SvgXml xml={QR_MARCADOR} width="100%" height="100%" />}
          </View>
          <View style={estilos.verificacion}>
            <Icono nombre="verificado" tamano={16} color={color.tinta} />
            <Texto nivel="rotulo" style={{ color: color.textoVerde }}>
              {h ? "Verificación" : "Código de verificación"}
            </Texto>
          </View>
          {codigo && !h ? (
            <Texto nivel="dato" style={{ letterSpacing: 0.84 }}>
              {codigo}
            </Texto>
          ) : null}
        </View>
      </ProveedorTema>
    </View>
  );
}

const estilos = StyleSheet.create({
  vertical: { width: "100%", maxWidth: 358, alignSelf: "center" },
  horizontal: { flexDirection: "row", width: 680, maxWidth: 680 },
  sombra: {
    shadowColor: "#000000",
    shadowOpacity: 0.14,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
    borderTopLeftRadius: radio.m,
    borderBottomLeftRadius: radio.m,
    borderBottomRightRadius: radio.m,
  },
  cuerpo: { gap: espacio[5], padding: espacio[5] },
  cuerpoV: { borderTopLeftRadius: radio.m },
  cuerpoH: { flex: 1, borderTopLeftRadius: radio.m, borderBottomLeftRadius: radio.m },
  cabeza: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3] },
  datosV: { flexDirection: "row", flexWrap: "wrap", rowGap: espacio[3], columnGap: espacio[4] },
  datosH: { flexDirection: "row", flexWrap: "wrap", rowGap: espacio[3], columnGap: espacio[6], width: 300 },
  dato: { minWidth: "44%", flexGrow: 1 },
  talon: { alignItems: "center", gap: espacio[3], padding: espacio[5], backgroundColor: color.papel },
  talonV: { borderBottomLeftRadius: radio.m, borderBottomRightRadius: radio.m },
  talonH: { width: 196, justifyContent: "center", borderBottomRightRadius: radio.m },
  perforacionV: { position: "absolute", top: 0, left: 0, right: 0 },
  perforacionH: { position: "absolute", top: 0, bottom: 0, left: 0 },
  muesca: { position: "absolute", width: MUESCA, height: MUESCA, borderRadius: MUESCA / 2 },
  muescaV: { top: -17, left: "50%", marginLeft: -MUESCA / 2 },
  muescaH: { left: -17, top: "50%", marginTop: -MUESCA / 2 },
  verificacion: { flexDirection: "row", alignItems: "center", gap: 6 },
});
