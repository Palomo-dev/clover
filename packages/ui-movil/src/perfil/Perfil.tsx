import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { esquina, espacio } from "@clover/tokens";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { Verificado } from "../rifa/Verificado";
import { Avatar } from "./Avatar";

export interface CifraPerfil {
  /** Ya formateado, completo: "3.480". */
  valor: string;
  etiqueta: string;
}

export interface PerfilProps {
  nombre: string;
  /** "@motosdelvalle · Cali" o "laura.r", en mono. */
  usuario?: string;
  /** `true` muestra «Verificado»; un texto lo cambia («Rifador verificado»). */
  verificado?: boolean | string;
  detalle?: string;
  /** Avatar propio; por defecto, iniciales. */
  avatar?: ReactNode;
  cifras?: CifraPerfil[];
  /** Rifador o empresa: avatar con esquina ganadora. */
  rifador?: boolean;
  /** `tarjeta` o `fila` compacta para listas (cl-perfil--fila). */
  variante?: "tarjeta" | "fila";
  /** Botones (Seguir, Escribirle): al pie a partes iguales o, en fila, a la derecha. */
  acciones?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Tarjeta de perfil (equivale a cl-perfil). La insignia la pone el sistema. Cifras en mono, sin abreviar. */
export function Perfil({
  nombre,
  usuario,
  verificado,
  detalle,
  avatar,
  cifras,
  rifador = false,
  variante = "tarjeta",
  acciones,
  style,
  testID,
}: PerfilProps) {
  const tema = useTema();
  const insignia = verificado ? (
    <Verificado etiqueta={typeof verificado === "string" ? verificado : rifador && variante === "tarjeta" ? "Rifador verificado" : "Verificado"} />
  ) : null;
  if (variante === "fila") {
    return (
      <View testID={testID} style={[estilos.fila, style]}>
        {avatar ?? <Avatar nombre={nombre} rifador={rifador} decorativo />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto nivel="cuerpo-fuerte" numberOfLines={1}>
            {nombre}
          </Texto>
          {insignia}
          {usuario && !insignia ? (
            <Texto nivel="dato" tono="secundario">
              {usuario}
            </Texto>
          ) : null}
        </View>
        {acciones}
      </View>
    );
  }
  return (
    <View testID={testID} style={[estilos.tarjeta, esquina.m, { borderColor: tema.linea, backgroundColor: tema.fondo }, style]}>
      <View style={estilos.cabeza}>
        {avatar ?? <Avatar nombre={nombre} tamano={72} rifador={rifador} decorativo />}
        <View style={{ flex: 1, minWidth: 0, gap: espacio[1] }}>
          <Texto nivel="h3" accessibilityRole="header">
            {nombre}
          </Texto>
          {insignia}
          {usuario ? (
            <Texto nivel="dato" tono="secundario">
              {usuario}
            </Texto>
          ) : null}
        </View>
      </View>
      {detalle ? <Texto tono="secundario">{detalle}</Texto> : null}
      {cifras && cifras.length > 0 ? (
        <View style={[estilos.cifras, { borderColor: tema.linea }]}>
          {cifras.map((c, i) => (
            <View
              key={c.etiqueta}
              accessible
              accessibilityLabel={`${c.valor} ${c.etiqueta}`}
              style={[estilos.cifra, i > 0 ? { paddingLeft: espacio[3], borderLeftWidth: 1, borderLeftColor: tema.linea } : null]}
            >
              <Texto nivel="h3" mono numberOfLines={1}>
                {c.valor}
              </Texto>
              <Texto nivel="pie" tono="secundario">
                {c.etiqueta}
              </Texto>
            </View>
          ))}
        </View>
      ) : null}
      {acciones ? <View style={estilos.acciones}>{acciones}</View> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { gap: espacio[4], padding: espacio[4], borderWidth: 1 },
  cabeza: { flexDirection: "row", alignItems: "center", gap: espacio[3] },
  cifras: { flexDirection: "row", borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: espacio[3] },
  cifra: { flex: 1, gap: 2 },
  acciones: { flexDirection: "row", flexWrap: "wrap", gap: espacio[3] },
  fila: { flexDirection: "row", alignItems: "center", gap: espacio[3], paddingVertical: espacio[3] },
});
