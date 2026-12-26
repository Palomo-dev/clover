import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { color, espacio, esquina, sombra } from "@clover/tokens";
import { Bloque } from "../base/Bloque";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { estiloFamilia } from "../base/tipografia";
import { FotoPremio } from "./FotoPremio";

export interface PremioCombo {
  clave: string;
  nombre: string;
  /** «Modelo 2026, 0 km», «Revisado el 12/12/2026». */
  detalle?: string;
  /** Valor ya formateado: «$ 32.000.000». */
  valor?: string;
  imagen?: string;
  /** Texto alternativo de la foto. */
  alt?: string;
  /** Etiqueta de estado de ese premio: se revisa y se entrega cada uno por aparte. */
  estado?: ReactNode;
}

export interface ListaPremiosProps {
  premios: readonly PremioCombo[];
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Los premios de una rifa con varios (equivale a cl-premios), uno por fila. */
export function ListaPremios({ premios, style, testID }: ListaPremiosProps) {
  const tema = useTema();
  return (
    <View testID={testID} role="list" style={[estilos.lista, esquina.tarjeta, sombra.tarjeta, { backgroundColor: tema.superficieElevada }, style]}>
      {premios.map((p, i) => (
        <View key={p.clave} role="listitem" style={[estilos.premio, i > 0 ? { borderTopWidth: 1, borderTopColor: tema.borde } : null]}>
          <FotoPremio imagen={p.imagen} alt={p.alt} style={[estilos.foto, esquina.chica]} />
          <View style={estilos.texto}>
            <Texto nivel="cuerpo-fuerte">{p.nombre}</Texto>
            {p.detalle ? (
              <Texto nivel="compacto" tono="secundario">
                {p.detalle}
              </Texto>
            ) : null}
            {p.estado}
          </View>
          {p.valor ? (
            <Texto nivel="dato" style={estiloFamilia(800, "marca")}>
              {p.valor}
            </Texto>
          ) : null}
        </View>
      ))}
    </View>
  );
}

export interface BloqueComboProps {
  cantidad: number;
  /** Otro dibujo en lugar del ícono de ganador, como la corona de los tableros. */
  icono?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** «Una persona gana los 3»: el bloque que evita creer que los premios se reparten. */
export function BloqueCombo({ cantidad, icono, style, testID }: BloqueComboProps) {
  return (
    <Bloque tono="trebol" testID={testID} style={[estilos.combo, style]}>
      <View style={[estilos.icono, esquina.celda]}>
        {icono ?? <Icono nombre="ganador" color={color.protagonista} />}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto nivel="cuerpo" accessibilityRole="header" style={[estiloFamilia(800, "marca"), estilos.titulo]}>
          {`Una persona gana los ${cantidad}`}
        </Texto>
        <Texto nivel="compacto">Con un solo boleto. No se reparten.</Texto>
      </View>
    </Bloque>
  );
}

const estilos = StyleSheet.create({
  lista: { paddingHorizontal: espacio[4] },
  premio: { flexDirection: "row", alignItems: "center", gap: espacio[3], paddingVertical: espacio[3] },
  foto: { width: 64 },
  texto: { flex: 1, minWidth: 0, gap: 2 },
  combo: { flexDirection: "row", alignItems: "center", gap: 14, padding: espacio[4] },
  icono: { width: 52, height: 52, alignItems: "center", justifyContent: "center", backgroundColor: color.estructura },
  titulo: { fontSize: 18, lineHeight: 24, letterSpacing: -0.36 },
});
