import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { color, espacio } from "@clover/tokens";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";

/** `observacion` es un añadido móvil (cl-paso.is-observacion): un paso devuelto con comentarios. */
export type EstadoPaso = "hecho" | "actual" | "pendiente" | "observacion";

export interface Paso {
  titulo: string;
  detalle?: string;
  /** Fecha y hora ya formateadas, en mono. */
  fecha?: string;
  estado: EstadoPaso;
}

export interface PasosProps {
  pasos: Paso[];
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const NOMBRE_ESTADO: Record<EstadoPaso, string> = {
  hecho: "hecho",
  actual: "en curso",
  pendiente: "pendiente",
  observacion: "con observaciones",
};

/** Línea de tiempo vertical (equivale a cl-pasos): revisión de una rifa, vida de un boleto, entrega. */
export function Pasos({ pasos, style, testID }: PasosProps) {
  const tema = useTema();
  return (
    <View testID={testID} role="list" style={style}>
      {pasos.map((p, i) => {
        const ultimo = i === pasos.length - 1;
        const marca =
          p.estado === "hecho"
            ? { borderColor: color.tinta, backgroundColor: color.verdeTrebol }
            : p.estado === "actual"
              ? { borderColor: tema.accion, backgroundColor: tema.accion }
              : p.estado === "observacion"
                ? { borderColor: tema.texto, backgroundColor: tema.fondo }
                : { borderColor: color.neutro[400], backgroundColor: tema.fondo };
        const tintaMarca =
          p.estado === "hecho" ? color.sobreVerde : p.estado === "actual" ? tema.sobreAccion : p.estado === "observacion" ? tema.texto : tema.texto2;
        return (
          <View
            key={`${i}-${p.titulo}`}
            role="listitem"
            accessible
            accessibilityLabel={`Paso ${i + 1}: ${p.titulo}, ${NOMBRE_ESTADO[p.estado]}${p.fecha ? `, ${p.fecha}` : ""}${p.detalle ? `. ${p.detalle}` : ""}`}
            style={[estilos.paso, !ultimo ? { paddingBottom: espacio[5] } : null]}
          >
            {!ultimo ? (
              <View
                style={[estilos.raya, { backgroundColor: p.estado === "hecho" ? color.tinta : tema.linea }]}
              />
            ) : null}
            <View style={[estilos.marca, marca]}>
              {p.estado === "hecho" ? (
                <Icono nombre="check" tamano={16} color={tintaMarca} />
              ) : p.estado === "observacion" ? (
                <Icono nombre="alerta" tamano={16} color={tintaMarca} />
              ) : (
                <Texto nivel="pie" mono style={{ color: tintaMarca, lineHeight: 14 }}>
                  {String(i + 1)}
                </Texto>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Texto
                nivel={p.estado === "pendiente" ? "cuerpo" : "cuerpo-fuerte"}
                tono={p.estado === "pendiente" ? "secundario" : "normal"}
              >
                {p.titulo}
              </Texto>
              {p.fecha ? (
                <Texto nivel="pie" mono tono="secundario">
                  {p.fecha}
                </Texto>
              ) : null}
              {p.detalle ? (
                <Texto nivel="pie" tono="secundario" style={{ marginTop: 2 }}>
                  {p.detalle}
                </Texto>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  paso: { flexDirection: "row", columnGap: espacio[3] },
  raya: { position: "absolute", left: 11, top: 28, bottom: 4, width: 2 },
  marca: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: "center", justifyContent: "center" },
});
