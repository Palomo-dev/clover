/**
 * Piezas para compartir de R14: historia (9:16), publicación (4:5), mensaje de texto y código QR. La historia y la
 * publicación se dibujan en SVG: lo que se ve es la misma imagen que se comparte. El nivel de garantías y la línea de
 * juego responsable son fijos.
 */
import { formatearFecha, formatearPesos } from "@clover/datos-rifadores";
import { familiaPara, Qr, TEXTO_NIVEL } from "@clover/ui-movil";
import { colorear, ilustraciones, type NodoIlustracion } from "@clover/tokens/categorias";
import { insigniaVerificado } from "@clover/tokens/insignia";
import { createElement, type ComponentType, type ReactNode, type RefObject } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, G, Image as ImagenSvg, Path, Rect, Text as TextoSvg } from "react-native-svg";
import { dibujoCategoria, Tarjeta, Texto } from "@/locales";
import { claro, color, espacio, esquina } from "@/tema";
import { urlDe } from "./logica";
import { sinCorte } from "./partes";

export type TipoPieza = "historia" | "publicacion" | "mensaje" | "qr";

export interface DatosPieza {
  premio: string;
  categoria: string;
  /** La portada del premio (`data:`), para que salga en la imagen. */
  foto?: string;
  precio: number;
  fechaSorteo: string;
  loteria: string;
  autorizacion?: string;
  enlace: string;
  mensaje: string;
}

export const PIEZAS: { tipo: TipoPieza; nombre: string; compartir: string }[] = [
  { tipo: "historia", nombre: "Historia", compartir: "Compartir la historia" },
  { tipo: "publicacion", nombre: "Publicación", compartir: "Compartir la publicación" },
  { tipo: "mensaje", nombre: "Mensaje", compartir: "Compartir el mensaje" },
  { tipo: "qr", nombre: "QR", compartir: "Compartir el código" },
];

/** Tamaño en pantalla y la imagen que sale: 1080 × 1920 y 1080 × 1350. */
const MEDIDAS = {
  historia: { ancho: 252, alto: 448, foto: 222, imagen: { width: 1080, height: 1920 } },
  publicacion: { ancho: 300, alto: 375, foto: 187, imagen: { width: 1080, height: 1350 } },
} as const;

const RESPONSABLE = "Juega con responsabilidad · +18 · Aplican condiciones";

/** Parte un texto en renglones de hasta `maximo` letras; lo que no cabe termina en «…». */
export function renglones(texto: string, maximo: number, cuantos = 2): string[] {
  const lineas: string[] = [];
  for (const palabra of texto.trim().split(/\s+/)) {
    const ultima = lineas[lineas.length - 1];
    if (ultima !== undefined && `${ultima} ${palabra}`.length <= maximo) lineas[lineas.length - 1] = `${ultima} ${palabra}`;
    else lineas.push(palabra);
  }
  if (lineas.length <= cuantos) return lineas;
  const visibles = lineas.slice(0, cuantos);
  visibles[cuantos - 1] = `${(visibles[cuantos - 1] ?? "").slice(0, maximo - 1)}…`;
  return visibles;
}

const COMPONENTES = { g: G, path: Path, circle: Circle, rect: Rect } as unknown as Record<NodoIlustracion["tipo"], ComponentType<Record<string, unknown>>>;
const COLORES = { tinta: color.estructura, acento: color.protagonista, fondo: color.lienzo };
const pintar = (nodos: readonly NodoIlustracion[]): ReactNode[] => nodos.map((n, i) => createElement(COMPONENTES[n.tipo], { key: i, ...colorear(n, COLORES) }, n.hijos ? pintar(n.hijos) : undefined));

/** La foto del premio (o su dibujo, si no tiene) arriba y datos en negro sobre Trébol. */
function PiezaVisual({ d, tipo, dibujo }: { d: DatosPieza; tipo: "historia" | "publicacion"; dibujo: RefObject<Svg | null> }) {
  const { ancho, alto, foto } = MEDIDAS[tipo];
  const categoria = dibujoCategoria(d.categoria);
  const largo = d.premio.length > 34;
  const titulo = renglones(d.premio, largo ? (tipo === "historia" ? 21 : 26) : tipo === "historia" ? 16 : 20);
  const alturaTitulo = largo ? 23 : 27;
  const yTitulo = foto + 34;
  const yPrecio = yTitulo + alturaTitulo * (titulo.length - 1) + 28;
  const legal = tipo === "historia" ? ["Juega con responsabilidad · +18 · Aplican", "condiciones"] : [RESPONSABLE];
  const yLegal = alto - 18 - (legal.length - 1) * 14;
  const lado = foto * 0.62;
  const inter = familiaPara(600);
  const marca = familiaPara(800, true);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${tipo === "historia" ? "Historia" : "Publicación"} de ${d.premio}: ${formatearPesos(d.precio)} el boleto, sortea el ${formatearFecha(d.fechaSorteo)} con ${d.loteria}. ${RESPONSABLE}`}
      // La imagen que se comparte va sin recortar; las esquinas redondas son solo de la vista.
      style={{ width: ancho, height: alto, overflow: "hidden", borderRadius: 24, borderTopRightRadius: 0 }}
    >
      <Svg ref={dibujo} width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`}>
        <G>
          <Rect x={0} y={0} width={ancho} height={alto} fill={color.protagonista} />
          <Rect x={0} y={0} width={ancho} height={foto} fill={color.energia} />
          {d.foto ? (
            <ImagenSvg x={0} y={0} width={ancho} height={foto} href={{ uri: d.foto }} preserveAspectRatio="xMidYMid slice" />
          ) : categoria ? <G transform={`translate(${(ancho - lado) / 2} ${(foto - lado) / 2}) scale(${lado / 48})`}>{pintar(ilustraciones[categoria])}</G> : null}
          {titulo.map((t, i) => (
            <TextoSvg key={i} x={16} y={yTitulo + alturaTitulo * i} fontFamily={marca} fontWeight="800" fontSize={largo ? 20 : 24} letterSpacing={-0.6} fill={color.sobreProtagonista}>
              {t}
            </TextoSvg>
          ))}
          <TextoSvg x={16} y={yPrecio} fontFamily={marca} fontWeight="800" fontSize={18} fill={color.sobreProtagonista}>
            {`${formatearPesos(d.precio)} el boleto`}
          </TextoSvg>
          <TextoSvg x={16} y={yPrecio + 21} fontFamily={inter} fontWeight="600" fontSize={13} fill={color.sobreProtagonista}>
            {`Sortea el ${formatearFecha(d.fechaSorteo)}`}
          </TextoSvg>
          <TextoSvg x={16} y={yPrecio + 39} fontFamily={inter} fontWeight="600" fontSize={13} fill={color.sobreProtagonista}>
            {d.enlace}
          </TextoSvg>
          <G transform={`translate(15 ${yLegal - 34}) scale(0.68)`}>
            <Path d={insigniaVerificado.silueta} fill={color.sobreProtagonista} />
            <Path d={insigniaVerificado.chulo} fill="none" stroke={color.protagonista} strokeWidth={insigniaVerificado.grosorChulo} strokeLinecap="round" strokeLinejoin="round" />
          </G>
          <TextoSvg x={36} y={yLegal - 21} fontFamily={inter} fontWeight="600" fontSize={12} fill={color.sobreProtagonista}>
            {d.autorizacion ? `${TEXTO_NIVEL.cinco} · ${d.autorizacion}` : TEXTO_NIVEL.verificada}
          </TextoSvg>
          {legal.map((t, i) => (
            <TextoSvg key={t} x={16} y={yLegal + i * 14} fontFamily={inter} fontWeight="600" fontSize={10.5} fill={color.sobreProtagonista}>
              {t}
            </TextoSvg>
          ))}
        </G>
      </Svg>
    </View>
  );
}

/** La imagen de la pieza en PNG (base64), con la medida de cada red. */
export function imagenDe(dibujo: RefObject<Svg | null>, tipo: Exclude<TipoPieza, "mensaje">): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const svg = dibujo.current;
    if (!svg) return rechazar(new Error("La pieza todavía no está dibujada"));
    const limite = setTimeout(() => rechazar(new Error("La imagen se demoró demasiado")), 8000);
    svg.toDataURL(
      (base64) => {
        clearTimeout(limite);
        resolver(base64);
      },
      tipo === "qr" ? { width: 1024, height: 1024 } : MEDIDAS[tipo].imagen,
    );
  });
}

/** La pieza elegida, centrada. */
export function Pieza({ tipo, d, dibujo }: { tipo: TipoPieza; d: DatosPieza; dibujo: RefObject<Svg | null> }) {
  if (tipo === "mensaje") {
    return (
      <Tarjeta style={{ padding: 18 }}>
        <Texto selectable>{sinCorte(d.mensaje)}</Texto>
      </Tarjeta>
    );
  }
  if (tipo === "qr") {
    return (
      <Tarjeta style={{ padding: 22, alignItems: "center", alignSelf: "center", gap: espacio[1] }}>
        <View style={estilos.marcoQr}>
          <Qr valor={urlDe(d.enlace)} tamano={190} etiqueta={`Código QR de ${d.premio}. Abre ${d.enlace}`} dibujo={dibujo} />
        </View>
        <Texto nivel="h3" accessibilityRole="text" centrado style={{ marginTop: espacio[3] }}>
          {d.premio}
        </Texto>
        <Texto nivel="pie" tono="secundario" centrado>
          {d.enlace}
        </Texto>
      </Tarjeta>
    );
  }
  return (
    <View style={{ alignItems: "center" }}>
      <PiezaVisual d={d} tipo={tipo} dibujo={dibujo} />
    </View>
  );
}

const estilos = StyleSheet.create({
  marcoQr: { ...esquina.tarjeta, borderTopRightRadius: 20, padding: espacio[3], borderWidth: 1, borderColor: claro.borde },
});
