import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
import { color, espacio } from "@clover/tokens";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";

/** `observacion` es un añadido móvil (cl-paso.is-observacion): un paso devuelto con comentarios. */
export type EstadoPaso = "hecho" | "actual" | "pendiente" | "observacion";

export interface Paso {
  titulo: string;
  detalle?: string;
  /** Fecha y hora ya formateadas. */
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
            ? { borderColor: color.energia, backgroundColor: color.energia }
            : p.estado === "actual"
              ? { borderColor: tema.accion, backgroundColor: tema.accion }
              : p.estado === "observacion"
                ? { borderColor: tema.alertaSuave, backgroundColor: tema.alertaSuave }
                : { borderColor: tema.bordeControl, backgroundColor: "transparent" };
        const tintaMarca =
          p.estado === "hecho"
            ? color.sobreEnergia
            : p.estado === "actual"
              ? tema.sobreAccion
              : p.estado === "observacion"
                ? tema.alertaTexto
                : tema.textoTerciario;
        return (
          <VistaConEtiqueta
            key={`${i}-${p.titulo}`}
            role="listitem"
            accessible
            accessibilityLabel={`Paso ${i + 1}: ${p.titulo}, ${NOMBRE_ESTADO[p.estado]}${p.fecha ? `, ${p.fecha}` : ""}${p.detalle ? `. ${p.detalle}` : ""}`}
            style={[estilos.paso, !ultimo ? { paddingBottom: espacio[5] } : null]}
          >
            {!ultimo ? (
              <View style={[estilos.raya, { backgroundColor: p.estado === "hecho" ? color.energiaHundida : tema.borde }]} />
            ) : null}
            <View style={[estilos.marca, marca]}>
              {p.estado === "hecho" ? (
                <Icono nombre="check" tamano={16} color={tintaMarca} />
              ) : p.estado === "observacion" ? (
                <Icono nombre="alerta" tamano={16} color={tintaMarca} />
              ) : (
                <Texto nivel="metadato" mono maxFontSizeMultiplier={1.4} style={{ color: tintaMarca, letterSpacing: 0 }}>
                  {String(i + 1)}
                </Texto>
              )}
            </View>
            <View style={estilos.texto}>
              <Texto
                nivel={p.estado === "pendiente" ? "cuerpo" : "cuerpo-fuerte"}
                tono={p.estado === "pendiente" ? "secundario" : "normal"}
              >
                {p.titulo}
              </Texto>
              {p.fecha ? (
                <Texto nivel="dato" tono="secundario" style={estilos.fecha}>
                  {p.fecha}
                </Texto>
              ) : null}
              {p.detalle ? (
                <Texto nivel="compacto" tono="secundario">
                  {p.detalle}
                </Texto>
              ) : null}
            </View>
          </VistaConEtiqueta>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  paso: { flexDirection: "row", columnGap: espacio[3] },
  raya: { position: "absolute", left: 13, top: 32, bottom: 4, width: 2, borderRadius: 1 },
  marca: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  texto: { flex: 1, minWidth: 0, paddingTop: 2 },
  fecha: { flexShrink: 1 },
});
