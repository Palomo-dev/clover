/**
 * Piezas comunes de GraficaBarras y GraficaLinea: escala, resumen accesible y el marco con título,
 * descripción y la vista en lista (la «tabla» equivalente de la web).
 */
import { useState, type ReactNode } from "react";
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import { Pressable, VistaConEtiqueta, Text } from "../base/nativo";
import { espacio, esquina, medida } from "@clover/tokens";
import { Icono, familiaPara, useTema } from "../base";
import { formatoNumero, sans, titular } from "./_comun";

export interface DatoGrafica {
  /** Etiqueta del eje X, ya escrita: «24/11», «lu», «Semana 3». */
  etiqueta: string;
  valor: number;
}

/**
 * Lista equivalente (la «tabla» de la web): `alternable` (botón «Ver como lista»), `visible` (siempre,
 * debajo del dibujo) u `oculta` (solo el resumen accesible del dibujo).
 */
export type ModoTabla = "alternable" | "visible" | "oculta";

/** Techo «redondo» del eje: 1, 2, 2,5, 5 o 10 por la potencia de diez. */
export const techoRedondo = (maximo: number): number => {
  if (!(maximo > 0)) return 1;
  const potencia = 10 ** Math.floor(Math.log10(maximo));
  const n = maximo / potencia;
  const paso = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return paso * potencia;
};

export const formatoPorDefecto = (v: number): string => formatoNumero(v);

/** Marcas del eje: 0, la mitad y el techo; la mitad se omite si escrita se confunde con otra («1» y «1»). */
export const marcasEje = (techo: number, formato: (v: number) => string): number[] => {
  const mitad = techo / 2;
  const repetida = formato(mitad) === formato(techo) || formato(mitad) === formato(0);
  return repetida ? [0, techo] : [0, mitad, techo];
};

/** Lo que se ve cuando todavía no hay datos. */
export function SinDatos() {
  const tema = useTema();
  return (
    <View style={{ minHeight: 96, alignItems: "center", justifyContent: "center", gap: espacio[2], ...esquina.chica, backgroundColor: tema.superficieHundida }}>
      <Icono nombre="tablero" tamano={24} color={tema.textoTerciario} />
      <Text style={[sans("cuerpo"), { color: tema.textoTerciario }]}>Sin datos todavía.</Text>
    </View>
  );
}

/** Valor sobre una barra: familia de marca 13/800. */
export const textoSvgValor = { fontFamily: familiaPara(800, true), fontSize: 13 } as const;

/** Ancho aproximado de un texto en la familia de marca 12 (0,6 em por carácter). */
export const anchoMono12 = (texto: string): number => Math.ceil(texto.length * 7.4);

/** Texto de los ejes: Inter 12 en seminegrita. */
export const textoSvgMono = { fontFamily: familiaPara(600), fontSize: 12 } as const;

/** Mayor y menor de una lista de datos. */
export const extremos = (datos: readonly DatoGrafica[]): { mayor?: DatoGrafica; menor?: DatoGrafica } => {
  const [primero] = datos;
  if (!primero) return {};
  let mayor = primero;
  let menor = primero;
  for (const d of datos) {
    if (d.valor > mayor.valor) mayor = d;
    if (d.valor < menor.valor) menor = d;
  }
  return { mayor, menor };
};

export interface MarcoGraficaProps {
  titulo: string;
  descripcion?: ReactNode;
  /** Resumen en palabras de los datos: es el nombre accesible del dibujo. */
  resumen: string;
  tabla: ModoTabla;
  dibujo: (ancho: number) => ReactNode;
  lista: ReactNode;
  leyenda?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Título, descripción, botón «Ver como lista / gráfica» y el área que mide su ancho para el SVG. */
export function MarcoGrafica({ titulo, descripcion, resumen, tabla, dibujo, lista, leyenda, style, testID }: MarcoGraficaProps) {
  const tema = useTema();
  const [comoLista, setComoLista] = useState(false);
  const [ancho, setAncho] = useState(320);
  const verLista = tabla === "visible" || (tabla === "alternable" && comoLista);
  const verDibujo = !(tabla === "alternable" && comoLista);
  const medir = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== ancho) setAncho(w);
  };
  return (
    <View testID={testID} style={[{ gap: espacio[3] }, style]}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[2] }}>
        <View style={{ flexShrink: 1, gap: 2 }}>
          <Text accessibilityRole="header" style={[titular(), { color: tema.texto }]}>
            {titulo}
          </Text>
          {typeof descripcion === "string" ? <Text style={[sans("pie", "regular"), { color: tema.textoTerciario }]}>{descripcion}</Text> : descripcion}
        </View>
        {tabla === "alternable" ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={comoLista ? `Ver ${titulo} como gráfica` : `Ver ${titulo} como lista`}
            onPress={() => setComoLista((v) => !v)}
            style={({ pressed }) => ({
              minHeight: medida.areaTactil,
              minWidth: medida.areaTactil,
              paddingHorizontal: espacio[3],
              flexDirection: "row",
              alignItems: "center",
              gap: espacio[1],
              borderRadius: 999,
              backgroundColor: pressed ? tema.superficieHundida : "transparent",
            })}
          >
            <Icono nombre={comoLista ? "tablero" : "menu"} tamano={20} />
            <Text style={[sans("cuerpo", "medio"), { color: tema.texto, textDecorationLine: "underline" }]}>
              {comoLista ? "Ver como gráfica" : "Ver como lista"}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {verDibujo ? (
        <>
          <VistaConEtiqueta onLayout={medir} accessible accessibilityRole="image" accessibilityLabel={resumen}>
            {dibujo(ancho)}
          </VistaConEtiqueta>
          {leyenda}
        </>
      ) : null}
      {verLista ? (
        <VistaConEtiqueta accessibilityRole="list" accessibilityLabel={titulo}>
          {lista}
        </VistaConEtiqueta>
      ) : null}
    </View>
  );
}

/** Encabezado de la lista: «Periodo · Valor» (los nombres de columna de la tabla web). */
export function EncabezadoLista({ eje, valores }: { eje: string; valores: string[] }) {
  const tema = useTema();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: "row", justifyContent: "space-between", gap: espacio[3], paddingBottom: espacio[1], borderBottomWidth: 1, borderBottomColor: tema.borde }}
    >
      <Text style={[sans("pie", "medio"), { color: tema.textoTerciario }]}>{eje}</Text>
      <Text style={[sans("pie", "medio"), { color: tema.textoTerciario }]}>{valores.join(" · ")}</Text>
    </View>
  );
}

/** Fila de la vista en lista: etiqueta a la izquierda, dato en mono a la derecha. */
export function FilaLista({
  etiqueta,
  children,
  nombre,
  resaltada = false,
  ultima = false,
}: {
  etiqueta: string;
  children: ReactNode;
  /** Lo que lee el lector de pantalla: «vi: 64, resaltado». */
  nombre: string;
  resaltada?: boolean;
  ultima?: boolean;
}) {
  const tema = useTema();
  return (
    <VistaConEtiqueta
      accessible
      accessibilityLabel={nombre}
      style={{
        minHeight: medida.areaTactil,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: espacio[3],
        paddingVertical: espacio[2],
        borderBottomWidth: ultima ? 0 : 1,
        borderBottomColor: tema.borde,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2], flexShrink: 1 }}>
        {resaltada ? <Icono nombre="ganador" tamano={16} color={tema.textoSecundario} /> : null}
        <Text style={[sans("cuerpo", resaltada ? "seminegrita" : "regular"), { color: tema.texto, flexShrink: 1 }]}>{etiqueta}</Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", columnGap: espacio[3] }}>{children}</View>
    </VistaConEtiqueta>
  );
}
