import { Children, isValidElement, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { color, espacio } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { estiloFamilia } from "../base/tipografia";
import { ProveedorTema, useNombreTema, useTema } from "../base/tema";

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
 * Burbuja de chat (equivale a cl-burbuja--*). La propia va en Trébol con texto negro; las demás, blancas sobre la
 * página. La esquina recta queda abajo, del lado de quien habla.
 * El asistente siempre se identifica como IA.
 */
export function Burbuja({ tipo, hora, children, autor, style, testID }: BurbujaProps) {
  const tema = useTema();
  const nombreTema = useNombreTema();
  const propia = tipo === "propia";
  const fondo = propia ? color.protagonista : tipo === "automatica" ? color.energia : tema.superficieElevada;
  const tinta = propia ? color.sobreProtagonista : tipo === "automatica" ? "#000000" : tema.texto;
  const marca = AUTOR[tipo];
  const nombreAutor = autor ?? marca?.texto;
  const asistente = tipo === "asistente";
  const tintaAutor = asistente || tipo === "automatica" ? color.sobreEnergia : propia ? tinta : tema.textoTerciario;
  // Un dato oculto se nota sobre el Trébol con un velo negro; en las demás, con la superficie hundida.
  const adentro = propia ? { ...tema, superficieHundida: "rgba(0,0,0,.14)", textoSecundario: tinta, textoTerciario: tinta } : tema;
  return (
    <View
      testID={testID}
      style={[
        estilos.burbuja,
        propia ? estilos.propia : estilos.otra,
        { backgroundColor: fondo, maxWidth: asistente ? "88%" : "78%" },
        style,
      ]}
    >
      {nombreAutor ? (
        <View style={[estilos.autor, asistente ? estilos.autorAsistente : null]}>
          {marca ? <Icono nombre={marca.icono} tamano={16} color={tintaAutor} /> : null}
          <Texto nivel="metadato" style={{ color: tintaAutor, flexShrink: 1 }}>
            {nombreAutor}
          </Texto>
          {asistente ? (
            <Texto nivel="metadato" accessibilityLabel="Inteligencia artificial" style={{ color: tintaAutor, marginLeft: "auto" }}>
              IA
            </Texto>
          ) : null}
        </View>
      ) : null}
      {agrupar(children).map((g, i) =>
        g.length > 0 && esEnLinea(g[0]) ? (
          <ProveedorTema key={i} nombre={nombreTema} ajuste={adentro}>
            <Texto style={[estiloFamilia(500), estilos.mensaje, { color: tinta }]}>{g}</Texto>
          </ProveedorTema>
        ) : (
          <View key={i} style={{ marginTop: espacio[2] }}>
            {g}
          </View>
        ),
      )}
      {hora ? (
        <Texto
          nivel="metadato"
          mono
          style={[estilos.hora, { color: propia ? tinta : tema.textoTerciario }]}
          accessibilityLabel={`Enviado a las ${hora}`}
        >
          {hora}
        </Texto>
      ) : null}
    </View>
  );
}

const RELLENO = { arriba: 12, abajo: 10, lado: 16 };
const RADIO = 20;

const estilos = StyleSheet.create({
  burbuja: { paddingTop: RELLENO.arriba, paddingBottom: RELLENO.abajo, paddingHorizontal: RELLENO.lado, borderRadius: RADIO },
  propia: { alignSelf: "flex-end", borderBottomRightRadius: 0 },
  otra: { alignSelf: "flex-start", borderBottomLeftRadius: 0 },
  mensaje: { fontSize: 15, lineHeight: 21, letterSpacing: 0 },
  autor: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 },
  // Cabecera Menta de borde a borde de la burbuja.
  autorAsistente: {
    marginTop: -RELLENO.arriba,
    marginHorizontal: -RELLENO.lado,
    marginBottom: 10,
    paddingVertical: espacio[2],
    paddingHorizontal: RELLENO.lado,
    borderTopLeftRadius: RADIO,
    borderTopRightRadius: RADIO,
    backgroundColor: color.energia,
  },
  hora: { marginTop: 2, textAlign: "right" },
});
