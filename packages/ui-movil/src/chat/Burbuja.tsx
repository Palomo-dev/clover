import { Children, isValidElement, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { color, espacio, radio } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { familiaPara } from "../base/tipografia";

export type TipoBurbuja = "propia" | "ajena" | "asistente" | "automatica";

export interface BurbujaProps {
  tipo: TipoBurbuja;
  /** "10:41". */
  hora?: string;
  /** Texto del mensaje. Puede mezclar texto con DatoOculto y bloques (TarjetaRifa). */
  children: ReactNode;
  /** Añadido móvil: autor visible; por defecto «Asistente de Clover» o «Respuesta automática». */
  autor?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const AUTOR: Partial<Record<TipoBurbuja, { texto: string; icono: NombreIcono }>> = {
  asistente: { texto: "Asistente de Clover", icono: "asistente" },
  automatica: { texto: "Respuesta automática", icono: "automatica" },
};

const esEnLinea = (n: ReactNode): boolean =>
  typeof n === "string" ||
  typeof n === "number" ||
  (isValidElement(n) && Boolean((n.type as { enLinea?: boolean }).enLinea));

/** Junta lo que va en línea (texto, DatoOculto) en un solo párrafo y deja los bloques aparte. */
function agrupar(children: ReactNode): ReactNode[][] {
  const grupos: ReactNode[][] = [];
  let actual: ReactNode[] | null = null;
  for (const n of Children.toArray(children)) {
    if (esEnLinea(n)) {
      if (!actual) grupos.push((actual = []));
      actual.push(n);
    } else {
      actual = null;
      grupos.push([n]);
    }
  }
  return grupos;
}

/**
 * Burbuja de chat (equivale a cl-burbuja--*). Propia en negro con la esquina superior derecha recta;
 * las demás con la superior izquierda recta. El asistente siempre se identifica como IA.
 */
export function Burbuja({ tipo, hora, children, autor, style, testID }: BurbujaProps) {
  const tema = useTema();
  const propia = tipo === "propia";
  const fondo = propia
    ? tema.accion
    : tipo === "ajena"
      ? tema.superficie2
      : tipo === "asistente"
        ? tema.fondo
        : tema.superficie;
  const tinta = propia ? tema.sobreAccion : tema.texto;
  const marca = AUTOR[tipo];
  const nombreAutor = autor ?? marca?.texto;
  return (
    <View
      testID={testID}
      style={[
        estilos.burbuja,
        propia ? estilos.propia : estilos.otra,
        {
          backgroundColor: fondo,
          maxWidth: tipo === "asistente" ? "88%" : "78%",
          borderWidth: tipo === "asistente" || tipo === "automatica" ? 1 : 0,
          borderStyle: tipo === "automatica" ? "dashed" : "solid",
          borderColor: tipo === "automatica" ? color.neutro[400] : tema.linea,
        },
        style,
      ]}
    >
      {nombreAutor ? (
        <View style={estilos.autor}>
          {marca ? <Icono nombre={marca.icono} tamano={16} color={tipo === "automatica" ? tema.texto2 : tinta} /> : null}
          <Texto nivel="pie" tono={tipo === "automatica" ? "secundario" : "normal"} style={estilos.autorTexto}>
            {nombreAutor}
          </Texto>
          {tipo === "asistente" ? (
            <Texto nivel="rotulo" accessibilityLabel="Inteligencia artificial" style={{ marginLeft: "auto" }}>
              IA
            </Texto>
          ) : null}
        </View>
      ) : null}
      {agrupar(children).map((g, i) =>
        g.length > 0 && esEnLinea(g[0]) ? (
          <Texto key={i} style={{ color: tinta }}>
            {g}
          </Texto>
        ) : (
          <View key={i} style={{ marginTop: espacio[2] }}>
            {g}
          </View>
        ),
      )}
      {hora ? (
        <Texto nivel="pie" mono style={[estilos.hora, { color: tinta }]} accessibilityLabel={`Enviado a las ${hora}`}>
          {hora}
        </Texto>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  burbuja: { paddingVertical: 10, paddingHorizontal: 14 },
  propia: {
    alignSelf: "flex-end",
    borderTopLeftRadius: radio.m,
    borderTopRightRadius: 0,
    borderBottomRightRadius: radio.m,
    borderBottomLeftRadius: radio.m,
  },
  otra: {
    alignSelf: "flex-start",
    borderTopLeftRadius: 0,
    borderTopRightRadius: radio.m,
    borderBottomRightRadius: radio.m,
    borderBottomLeftRadius: radio.m,
  },
  autor: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 },
  autorTexto: { fontFamily: familiaPara(600) },
  hora: { marginTop: 2, opacity: 0.72, textAlign: "right" },
});
