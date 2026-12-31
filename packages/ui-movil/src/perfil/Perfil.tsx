import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
import { espacio } from "@clover/tokens";
import { Texto } from "../base/Texto";
import { estiloFamilia } from "../base/tipografia";
import { Verificado } from "../rifa/Verificado";
import { Avatar } from "./Avatar";

export interface CifraPerfil {
  /** Ya formateado, completo: "3.480". */
  valor: string;
  etiqueta: string;
}

export interface PerfilProps {
  nombre: string;
  /** "@motosdelvalle · Cali" o "laura.r". */
  usuario?: string;
  /** `true` muestra «Verificado»; un texto lo cambia («Rifador verificado»). */
  verificado?: boolean | string;
  detalle?: string;
  /** Avatar propio; por defecto, iniciales. */
  avatar?: ReactNode;
  cifras?: CifraPerfil[];
  /** Rifador o empresa: la insignia dice «Rifador verificado». */
  rifador?: boolean;
  /** `tarjeta` o `fila` compacta para listas (cl-perfil--fila). */
  variante?: "tarjeta" | "fila";
  /** Botones (Seguir, Escribirle): al pie a partes iguales o, en fila, a la derecha. */
  acciones?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Perfil (equivale a cl-perfil): sin caja, cifras grandes separadas por aire y sin abreviar. La insignia la pone el sistema. */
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
    <View testID={testID} style={[estilos.tarjeta, style]}>
      <View style={estilos.cabeza}>
        {avatar ?? <Avatar nombre={nombre} tamano={72} rifador={rifador} decorativo />}
        <View style={{ flex: 1, minWidth: 0, gap: espacio[1] }}>
          <Texto nivel="h2" style={estiloFamilia(800, "marca")}>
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
        <View style={estilos.cifras}>
          {cifras.map((c) => (
            <VistaConEtiqueta
              key={c.etiqueta}
              accessible
              accessibilityLabel={`${c.valor} ${c.etiqueta}`}
            >
              <Texto nivel="precio" numberOfLines={1} style={estiloFamilia(800, "marca")}>
                {c.valor}
              </Texto>
              <Texto nivel="metadato" tono="secundario">
                {c.etiqueta}
              </Texto>
            </VistaConEtiqueta>
          ))}
        </View>
      ) : null}
      {acciones ? <View style={estilos.acciones}>{acciones}</View> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { gap: espacio[5] },
  cabeza: { flexDirection: "row", alignItems: "center", gap: espacio[3] },
  cifras: { flexDirection: "row", flexWrap: "wrap", columnGap: espacio[6], rowGap: espacio[3] },
  acciones: { flexDirection: "row", flexWrap: "wrap", gap: espacio[3] },
  fila: { flexDirection: "row", alignItems: "center", gap: espacio[3], paddingVertical: espacio[3] },
});
