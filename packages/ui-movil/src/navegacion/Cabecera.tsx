import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { espacio, medida } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import type { NombreLogo } from "@clover/tokens/logos";
import { BotonIcono } from "../base/BotonIcono";
import { Logo } from "../base/Logo";
import { InsigniaVerificado } from "../base/InsigniaVerificado";
import { Texto } from "../base/Texto";
import { estiloFamilia } from "../base/tipografia";
import { useTema, useTemaOscuro } from "../base/tema";
import { Vidrio } from "../base/Vidrio";

export type VarianteCabecera = "logo" | "titulo" | "grande";

export interface CabeceraProps {
  /** `logo` (firma a 112 px), `titulo` (atrás + título) o `grande` (título H1 debajo). */
  variante?: VarianteCabecera;
  titulo?: string;
  /** Añadido móvil: línea bajo el título, con cifras tabulares (cl-cabecera__titulo small). */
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
  /** Añadido móvil: hay contenido pasando por debajo (cabecera fija al desplazar): fondo de vidrio. */
  vidrio?: boolean;
  /** Añadido móvil: sin fondo aunque se pida `vidrio` (sobre video, donde el vidrio va en cada botón). */
  transparente?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Cabecera de 56 (equivale a cl-cabecera, --marca y cl-cabecera-grande). Es transparente: descansa sobre el fondo de
 * la pantalla. Si el contenido pasa por debajo, `vidrio`. Sigue al tema: va en negativo dentro de <Negativo>.
 */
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
  vidrio = false,
  transparente = false,
  style,
  testID,
}: CabeceraProps) {
  const tema = useTema();
  const enNegativo = useTemaOscuro();
  const conVidrio = vidrio && !transparente;
  const borde = linea && !conVidrio ? { borderBottomWidth: 1, borderBottomColor: tema.borde } : null;
  const barra = (
    <View style={[estilos.barra, variante !== "grande" ? borde : null]}>
      {variante === "logo" ? (
        <View style={estilos.logo}>
          <Logo variante={logo ?? (enNegativo ? "horizontal_negativo_sinfondo" : "horizontal_positivo_sinfondo")} alto={44} />
        </View>
      ) : alVolver ? (
        <BotonIcono
          icono={iconoVolver}
          variante={enNegativo || transparente ? "sobre-video" : "relleno"}
          etiqueta={etiquetaVolver ?? (iconoVolver === "cerrar" ? "Cerrar" : "Volver")}
          onPress={alVolver}
        />
      ) : null}
      {inicio}
      {variante === "titulo" && titulo ? (
        <View style={estilos.titulo}>
          <View style={estilos.tituloFila}>
            <Texto nivel="cuerpo-fuerte" numberOfLines={2} accessibilityRole="header" style={[estiloFamilia(700, "marca"), estilos.tituloTexto]}>
              {titulo}
            </Texto>
            {verificado ? <InsigniaVerificado tamano={16} decorativo={/verificad/i.test(subtitulo ?? "")} /> : null}
          </View>
          {subtitulo ? (
            <Texto nivel="metadato" tono="secundario" numberOfLines={2} style={estilos.subtitulo}>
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
  const contenido =
    variante === "grande" ? (
      <>
        {barra}
        <View style={estilos.grande}>
          {rotulo ? <Texto nivel="rotulo">{rotulo}</Texto> : null}
          {titulo ? <Texto nivel="h1">{titulo}</Texto> : null}
        </View>
      </>
    ) : (
      barra
    );
  return conVidrio ? (
    <Vidrio testID={testID} modo={enNegativo ? "oscuro" : "claro"} forma="barra" style={style}>
      {contenido}
    </Vidrio>
  ) : (
    <View testID={testID} style={[variante === "grande" ? borde : null, style]}>
      {contenido}
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[3],
    minHeight: medida.cabeceraAlto,
    paddingHorizontal: medida.margenMovil,
    paddingVertical: espacio[1],
  },
  // Firma horizontal: 112 px de ancho (el SVG trae su margen de protección).
  logo: { marginLeft: -espacio[2] },
  titulo: { flex: 1, minWidth: 0 },
  tituloFila: { flexDirection: "row", alignItems: "center", gap: espacio[1], minWidth: 0 },
  tituloTexto: { flexShrink: 1, fontSize: 17, lineHeight: 22, letterSpacing: -0.17 },
  subtitulo: { flexShrink: 1, letterSpacing: 0 },
  acciones: { flexDirection: "row", alignItems: "center", gap: espacio[2], marginLeft: "auto" },
  grande: {
    gap: espacio[1],
    paddingTop: espacio[2],
    paddingHorizontal: medida.margenMovil,
    paddingBottom: espacio[4],
  },
});
