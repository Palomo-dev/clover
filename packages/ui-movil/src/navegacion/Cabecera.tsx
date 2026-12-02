import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { espacio, medida } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import type { NombreLogo } from "@clover/tokens/logos";
import { BotonIcono } from "../base/BotonIcono";
import { Logo } from "../base/Logo";
import { InsigniaVerificado } from "../base/InsigniaVerificado";
import { Texto } from "../base/Texto";
import { useNombreTema, useTema } from "../base/tema";

export type VarianteCabecera = "logo" | "titulo" | "grande";

export interface CabeceraProps {
  /** `logo` (firma a 112 px), `titulo` (atrás + título) o `grande` (título h2 debajo). */
  variante?: VarianteCabecera;
  titulo?: string;
  /** Añadido móvil: línea en mono bajo el título (cl-cabecera__titulo small). */
  subtitulo?: string;
  /** Insignia de rifador verificado junto al título (cabecera del chat con un rifador). */
  verificado?: boolean;
  /** Añadido móvil: rótulo sobre el título grande («Boletos»). */
  rotulo?: string;
  alVolver?: () => void;
  /** Añadido móvil: ícono del botón de volver (`cerrar` en pantallas modales). */
  iconoVolver?: Extract<NombreIcono, "atras" | "cerrar">;
  /** Nombre accesible del botón de volver; por defecto «Volver» o «Cerrar». */
  etiquetaVolver?: string;
  /** Entre volver y el título (p. ej. el avatar del chat). */
  inicio?: ReactNode;
  /** BotonIcono a la derecha. */
  acciones?: ReactNode;
  /** Logo de la variante `logo`; por defecto, la firma positiva (negativa dentro de <Negativo>). */
  logo?: NombreLogo;
  /** Añadido móvil: línea inferior (cl-cabecera--linea). */
  linea?: boolean;
  /** Añadido móvil: fondo transparente (sobre video). */
  transparente?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Cabecera de 56 px (equivale a cl-cabecera, --marca y cl-cabecera-grande). Sigue al tema: va en negativo dentro de <Negativo>. */
export function Cabecera({
  variante = "titulo",
  titulo,
  subtitulo,
  verificado,
  rotulo,
  alVolver,
  iconoVolver = "atras",
  etiquetaVolver,
  inicio,
  acciones,
  logo,
  linea = false,
  transparente = false,
  style,
  testID,
}: CabeceraProps) {
  const tema = useTema();
  const enNegativo = useNombreTema() === "negativo";
  const fondo = transparente ? "transparent" : tema.fondo;
  const barra = (
    <View
      style={[
        estilos.barra,
        { backgroundColor: fondo },
        linea && variante !== "grande" ? { borderBottomWidth: 1, borderBottomColor: tema.linea } : null,
      ]}
    >
      {variante === "logo" ? (
        <View style={estilos.logo}>
          <Logo variante={logo ?? (enNegativo ? "horizontal_negativo_sinfondo" : "horizontal_positivo_sinfondo")} alto={44} />
        </View>
      ) : alVolver ? (
        <BotonIcono
          icono={iconoVolver}
          etiqueta={etiquetaVolver ?? (iconoVolver === "cerrar" ? "Cerrar" : "Volver")}
          onPress={alVolver}
        />
      ) : null}
      {inicio}
      {variante === "titulo" && titulo ? (
        <View style={[estilos.titulo, inicio ? { paddingLeft: espacio[2] } : !alVolver ? { paddingLeft: espacio[3] } : null]}>
          <View style={estilos.tituloFila}>
            <Texto nivel="cuerpo-fuerte" numberOfLines={1} accessibilityRole="header" style={estilos.tituloTexto}>
              {titulo}
            </Texto>
            {verificado ? <InsigniaVerificado tamano={16} decorativo={/verificad/i.test(subtitulo ?? "")} /> : null}
          </View>
          {subtitulo ? (
            <Texto nivel="pie" mono tono="secundario" numberOfLines={1}>
              {subtitulo}
            </Texto>
          ) : null}
        </View>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      {acciones ? <View style={estilos.acciones}>{acciones}</View> : null}
    </View>
  );
  if (variante !== "grande") {
    return (
      <View testID={testID} style={style}>
        {barra}
      </View>
    );
  }
  return (
    <View
      testID={testID}
      style={[{ backgroundColor: fondo }, linea ? { borderBottomWidth: 1, borderBottomColor: tema.linea } : null, style]}
    >
      {barra}
      <View style={estilos.grande}>
        {rotulo ? <Texto nivel="rotulo">{rotulo}</Texto> : null}
        {titulo ? <Texto nivel="h2">{titulo}</Texto> : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[1],
    minHeight: medida.cabeceraAlto,
    paddingHorizontal: espacio[1],
  },
  // Firma horizontal: 112 px de ancho (el SVG trae su margen de protección).
  logo: { marginLeft: espacio[2] },
  titulo: { flex: 1, minWidth: 0 },
  tituloFila: { flexDirection: "row", alignItems: "center", gap: espacio[1], minWidth: 0 },
  tituloTexto: { flexShrink: 1 },
  acciones: { flexDirection: "row", alignItems: "center", marginLeft: "auto" },
  grande: {
    gap: espacio[1],
    paddingTop: espacio[2],
    paddingHorizontal: medida.margenMovil,
    paddingBottom: espacio[4],
  },
});
