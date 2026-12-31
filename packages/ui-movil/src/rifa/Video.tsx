import { useId, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { Pressable } from "../base/nativo";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { color, espacio, medida, radio, temas, type Tema } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono, type TamanoIcono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { ProveedorTema } from "../base/tema";
import { Vidrio } from "../base/Vidrio";
import { estiloFamilia } from "../base/tipografia";
import { estiloFoco, estiloPulsado, type EstadoPulsable } from "../base/interaccion";
import { Avatar } from "../perfil/Avatar";
import { formatoMiles } from "../base/formato";
import { useReducirMovimiento } from "../base/movimiento";
import { TEXTO_NIVEL, type NivelGarantias } from "./SelloGarantias";
import { Verificado } from "./Verificado";

export interface VideoProps {
  /** Premio: «Moto Yamaha MT-03 2027». */
  titulo: string;
  rifador: string;
  /** Insignia de verificado junto al rifador (por defecto sí). */
  rifadorVerificado?: boolean;
  /** Precio por boleto: «$ 80.000». */
  precio: string;
  /** Día del sorteo: «26 feb» o «15/01/2027 23:00». */
  fechaSorteo: string;
  vendidos: number;
  total: number;
  /** Qué se puede decir de la rifa. Por defecto «verificada», lo que menos promete. */
  nivel?: NivelGarantias;
  /** Cápsulas bajo el título: compra mínima («Mínimo 5») o los premios de un combo. */
  fichas?: readonly string[];
  /** El medio (expo-video o una imagen). Sin él, fondo negro con el ícono de video. */
  children?: ReactNode;
  /** Barra de arriba (logo, sonido, buscar). */
  arriba?: ReactNode;
  seguido?: boolean;
  /** Las acciones laterales solo aparecen si hay manejador. */
  alSeguir?: () => void;
  guardado?: boolean;
  alGuardar?: () => void;
  alCompartir?: () => void;
  alPreguntar?: () => void;
  /** Conteos completos, sin abreviar: los dice el lector de pantalla. */
  guardados?: number;
  compartidos?: number;
  preguntas?: number;
  /** Acción de compra propia. Por defecto, una barra Trébol con «Elegir números» y el precio. */
  accion?: ReactNode;
  /** Texto de la barra de compra: «Elegir 5 números». */
  textoCompra?: string;
  alElegir?: () => void;
  /** Añadido móvil: lo que tapan la barra de pestañas y el margen seguro. */
  margenInferior?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Opacidad mínima detrás del texto: el blanco pasa 4,5:1 incluso sobre un video blanco. */
const VELO_TEXTO = 0.62;
/** Alto del desvanecido que une el video limpio con la zona de texto. */
const DESVANECIDO = 72;

/** Degradado vertical de negro. Solo va detrás del texto: el resto del video queda limpio. */
export function VeloVideo({ de, a, style }: { de: number; a: number; style: ViewStyle }) {
  const id = `velo-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View pointerEvents="none" style={[{ position: "absolute", left: 0, right: 0 }, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000" stopOpacity={de} />
            <Stop offset="1" stopColor="#000" stopOpacity={a} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** Sobre video todo el texto va en blanco. */
const SOBRE_VIDEO: Partial<Tema> = { textoSecundario: color.lienzo, textoTerciario: color.lienzo };

/**
 * Video vertical a pantalla completa ligado a una rifa (equivale a cl-video). El video manda: abajo quedan solo el
 * rifador, el premio, cuándo se sortea, una acción de compra con su precio y la línea legal; a la derecha, seguir,
 * guardar, compartir y preguntar. El resto vive en la ficha.
 */
export function Video({
  titulo,
  rifador,
  rifadorVerificado = true,
  precio,
  fechaSorteo,
  vendidos,
  total,
  nivel = "verificada",
  fichas = [],
  children,
  arriba,
  seguido = false,
  alSeguir,
  guardado = false,
  alGuardar,
  alCompartir,
  alPreguntar,
  guardados,
  compartidos,
  preguntas,
  accion,
  textoCompra = "Elegir números",
  alElegir,
  margenInferior = 0,
  style,
  testID,
}: VideoProps) {
  const acciones: AccionLateral[] = [];
  if (alGuardar) acciones.push({ icono: "guardar", texto: guardado ? "Guardado" : "Guardar", cuenta: guardados, activo: guardado, onPress: alGuardar });
  if (alCompartir) acciones.push({ icono: "compartir", texto: "Compartir", cuenta: compartidos, onPress: alCompartir });
  if (alPreguntar) acciones.push({ icono: "preguntar", texto: "Preguntar", cuenta: preguntas, onPress: alPreguntar });
  const disponibles = Math.max(0, total - vendidos);
  return (
    <ProveedorTema nombre="negativo" ajuste={SOBRE_VIDEO}>
      <View testID={testID} style={[estilos.video, style]}>
        <View style={estilos.medio}>
          {children ?? <Icono nombre="video" tamano={48} color={temas.negativo.textoTerciario} />}
        </View>
        {arriba ? (
          <View style={estilos.arriba}>
            <VeloVideo de={VELO_TEXTO} a={VELO_TEXTO} style={{ top: 0, bottom: 0 }} />
            <VeloVideo de={VELO_TEXTO} a={0} style={{ top: "100%", height: DESVANECIDO / 2 }} />
            {arriba}
          </View>
        ) : null}

        <View style={[estilos.info, { paddingBottom: espacio[4] + margenInferior }]}>
          <VeloVideo de={0} a={VELO_TEXTO} style={{ bottom: "100%", height: DESVANECIDO }} />
          <VeloVideo de={VELO_TEXTO} a={0.88} style={{ top: 0, bottom: 0 }} />
          <View style={estilos.datos}>
            <View style={estilos.rifador}>
              <Texto nivel="cuerpo-fuerte" numberOfLines={1} style={estilos.nombre}>
                {rifador}
              </Texto>
              {rifadorVerificado ? <Verificado soloIcono /> : null}
            </View>
            <Texto nivel="h2" balanceado style={[estiloFamilia(800, "marca"), estilos.premio]}>
              {titulo}
            </Texto>
            <Texto nivel="compacto" style={[estiloFamilia(500), { marginTop: espacio[1] }]}>
              {`Sortea el ${fechaSorteo} · ${formatoMiles(disponibles)} ${disponibles === 1 ? "disponible" : "disponibles"}`}
            </Texto>
          </View>
          {fichas.length > 0 ? (
            <View role="list" style={estilos.fichas}>
              {fichas.map((f) => (
                <View key={f} role="listitem">
                  <Vidrio modo="oscuro" forma="pildora" style={estilos.ficha}>
                    <Texto nivel="compacto" numberOfLines={1} style={estiloFamilia(700)}>
                      {f}
                    </Texto>
                  </Vidrio>
                </View>
              ))}
            </View>
          ) : null}
          {accion ??
            (alElegir ? (
              <CompraVideo texto={textoCompra} precio={precio} onPress={alElegir} />
            ) : null)}
          <Texto nivel="metadato" style={estiloFamilia(500)}>
            {`${TEXTO_NIVEL[nivel]} · +18 · Juega con responsabilidad`}
          </Texto>
        </View>

        <View pointerEvents="box-none" style={[estilos.lateral, { bottom: ALTO_COMPRA + margenInferior }]}>
          {alSeguir ? (
            <SeguirVideo rifador={rifador} seguido={seguido} onPress={alSeguir} />
          ) : null}
          {acciones.map((a) => (
            <AccionVideo key={a.icono} {...a} />
          ))}
        </View>
      </View>
    </ProveedorTema>
  );
}

/** Barra Trébol de compra sobre el video: el verbo y el precio. Sin `precio` es la píldora corta. */
export function CompraVideo({ texto, precio, etiqueta, onPress, testID }: { texto: string; precio?: string; /** Lo que dice el lector de pantalla, si el precio no es por boleto. */ etiqueta?: string; onPress: () => void; testID?: string }) {
  const reducir = useReducirMovimiento();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={etiqueta ?? (precio ? `${texto}, ${precio} por boleto` : texto)}
      style={(e: EstadoPulsable) => [estilos.compra, precio ? null : estilos.compraCorta, estiloPulsado(e, reducir), estiloFoco(e, temas.negativo)]}
    >
      <Texto nivel="cuerpo" numberOfLines={1} style={[letraCompra, { flexShrink: 1 }, precio ? null : { fontSize: 15, lineHeight: 20 }]}>
        {texto}
      </Texto>
      {precio ? (
        <Texto nivel="cuerpo" numberOfLines={1} style={letraCompra}>
          {precio}
        </Texto>
      ) : null}
    </Pressable>
  );
}

/** El avatar del rifador con su «+» (o su visto bueno si ya lo sigue). */
export function SeguirVideo({ rifador, foto, seguido, onPress }: { rifador: string; foto?: string; seguido: boolean; onPress: () => void }) {
  const reducir = useReducirMovimiento();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={seguido ? `Dejar de seguir a ${rifador}` : `Seguir a ${rifador}`}
      accessibilityState={{ selected: seguido }}
      style={(e: EstadoPulsable) => [estilos.seguir, estiloPulsado(e, reducir), estiloFoco(e, temas.negativo)]}
    >
      <Avatar nombre={rifador} imagen={foto} tamano={48} rifador decorativo style={estilos.avatar} />
      <View style={estilos.mas}>
        <Icono nombre={seguido ? "check" : "mas"} tamano={16} color={color.sobreProtagonista} />
      </View>
    </Pressable>
  );
}

export interface AccionLateral {
  icono: NombreIcono;
  texto: string;
  /** Lo que dice el lector de pantalla, si el rótulo no basta. */
  etiqueta?: string;
  cuenta?: number;
  activo?: boolean;
  onPress: () => void;
}

/** Ícono de 28 sin círculo, con su palabra. La sombra del texto lo separa de cualquier video. */
export function AccionVideo({ icono, texto, etiqueta, cuenta, activo, onPress }: AccionLateral) {
  const reducir = useReducirMovimiento();
  const tinta = activo ? color.protagonista : color.lienzo;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={etiqueta ?? (cuenta === undefined ? texto : `${texto} (${formatoMiles(cuenta)})`)}
      accessibilityState={{ selected: activo }}
      style={(e: EstadoPulsable) => [estilos.accion, estiloPulsado(e, reducir), estiloFoco(e, temas.negativo)]}
    >
      <Icono nombre={icono} tamano={LATERAL} color={tinta} />
      <Texto nivel="metadato" maxFontSizeMultiplier={1.2} numberOfLines={1} style={[SOMBRA_TEXTO, { color: tinta }]}>
        {texto}
      </Texto>
    </Pressable>
  );
}

const LATERAL = 28 as TamanoIcono;
/** Desde el borde hasta donde empieza la columna de acciones: por encima de la barra de compra. */
const ALTO_COMPRA = 124;
const letraCompra: TextStyle = {
  ...estiloFamilia(800, "marca"),
  fontSize: 17,
  lineHeight: 22,
  letterSpacing: -0.34,
  color: color.sobreProtagonista,
};
export const SOMBRA_TEXTO: TextStyle = { textShadowColor: "rgba(0,0,0,.8)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 };

const estilos = StyleSheet.create({
  video: { flex: 1, minHeight: 640, overflow: "hidden", backgroundColor: color.estructura },
  medio: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" },
  arriba: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 2 },
  info: { position: "absolute", left: 0, right: 0, bottom: 0, gap: 14, paddingHorizontal: medida.margenMovil },
  datos: { paddingRight: 68 },
  rifador: { flexDirection: "row", alignItems: "center", gap: 6 },
  nombre: { flexShrink: 1, fontSize: 15, lineHeight: 22 },
  premio: { marginTop: espacio[1], fontSize: 22, lineHeight: 28, letterSpacing: -0.77 },
  fichas: { flexDirection: "row", flexWrap: "wrap", gap: espacio[2] },
  ficha: { minHeight: 36, justifyContent: "center", paddingHorizontal: 14 },
  compra: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: espacio[3],
    minHeight: 54,
    paddingLeft: 24,
    paddingRight: 20,
    borderRadius: radio.pildora,
    backgroundColor: color.protagonista,
  },
  compraCorta: { minHeight: 48, paddingLeft: 20, alignSelf: "flex-end" },
  lateral: { position: "absolute", right: espacio[3], zIndex: 3, alignItems: "center", gap: 20 },
  seguir: { alignItems: "center", marginBottom: espacio[2] },
  avatar: { boxShadow: "0 0 0 2px #FFFFFF" },
  mas: {
    position: "absolute",
    bottom: -10,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.protagonista,
  },
  accion: { width: 64, minHeight: medida.areaTactil, alignItems: "center", gap: espacio[1] },
});
