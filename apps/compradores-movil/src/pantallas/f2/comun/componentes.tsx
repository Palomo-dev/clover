/**
 * Piezas propias de boletos, premios y verificación, armadas con las compartidas: lista de datos, ficha de
 * número, pasos para reclamar y el visor de cámara.
 */
import type { AvisoVida } from "@clover/tokens/prueba-vida";
import { Fragment, type ReactNode } from "react";
import { Platform, Pressable, Share, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { BotonIcono, CajaIcono, FotoPremio, Grupo, Icono, Progreso, Texto, TituloGrande, useTema, Verificado, type NombreIcono } from "@/locales";
import { color, esquina, espacio, margen, mono, negativo } from "@/tema";
import { type Parte } from "./texto";

/* ---------- Texto con cifras en mono ---------- */

export function TextoPartes({ partes, nivel = "cuerpo", tono }: { partes: Parte[]; nivel?: "cuerpo" | "pie"; tono?: "1" | "2" }) {
  return (
    <Texto nivel={nivel} tono={tono}>
      {partes.map((p, i) =>
        typeof p === "string" ? (
          <Fragment key={i}>{p}</Fragment>
        ) : (
          <Texto key={i} nivel={nivel} tono={tono} style={{ ...mono }}>
            {p.mono}
          </Texto>
        ),
      )}
    </Texto>
  );
}

/* ---------- Lista de datos ---------- */

export interface FilaDato {
  rotulo: string;
  valor: string;
  /** Algo debajo del valor (insignia, etiqueta). */
  extra?: ReactNode;
  /** En lugar del valor de texto. */
  nodo?: ReactNode;
}

/** Pares de dato y valor en una tarjeta blanca. No navega. */
export function ListaDatos({ filas, style }: { filas: FilaDato[]; style?: StyleProp<ViewStyle> }) {
  const tema = useTema();
  return (
    <Grupo style={style}>
      {filas.map((f, i) => (
        <View
          key={f.rotulo}
          accessible
          accessibilityLabel={`${f.rotulo}: ${f.valor}`}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: espacio[4],
            paddingVertical: espacio[3],
            minHeight: 48,
            borderBottomWidth: i === filas.length - 1 ? 0 : 1,
            borderBottomColor: tema.borde,
          }}
        >
          <Texto nivel="pie" tono="2" style={{ flexShrink: 1 }}>
            {f.rotulo}
          </Texto>
          <View style={{ flexShrink: 1, alignItems: "flex-end", gap: 4 }}>
            {f.nodo ?? (
              <Texto nivel="cuerpoFuerte" alineacion="right">
                {f.valor}
              </Texto>
            )}
            {f.extra}
          </View>
        </View>
      ))}
    </Grupo>
  );
}

/** Insignia de verificado, si aplica. */
export const verificadoExtra = (verificado: boolean) => (verificado ? <Verificado /> : null);

/* ---------- Número de un boleto en una ficha ---------- */

/** Ficha chica con el número: Pino si juega, Trébol si ganó, gris si ya no. */
export function FichaNumero({ numero, tono = "normal", onPress, etiqueta, elegido }: { numero: string; tono?: "normal" | "ganador" | "apagado" | "claro"; elegido?: boolean; onPress?: () => void; etiqueta?: string }) {
  const tema = useTema();
  const [fondo, tinta] =
    tono === "ganador" ? [color.protagonista, color.sobreProtagonista] : tono === "claro" ? [tema.superficie, tema.texto] : tono === "apagado" ? [tema.superficieHundida, tema.textoTerciario] : [color.autoridad, color.energia];
  const contenido = (
    <View style={[{ height: 32, paddingHorizontal: 10, justifyContent: "center", backgroundColor: fondo }, tono === "claro" && { borderWidth: 1, borderColor: tema.borde }, esquina.celda]}>
      <Texto nivel="dato" style={{ color: tinta, fontSize: 15, lineHeight: 20 }}>
        {numero}
      </Texto>
    </View>
  );
  if (!onPress) return <View style={{ alignSelf: "flex-start" }}>{contenido}</View>;
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={etiqueta ?? `Boleto ${numero}`} accessibilityState={elegido === undefined ? undefined : { selected: elegido }} style={({ pressed }) => ({ alignSelf: "flex-start", opacity: pressed ? 0.7 : 1 })}>
      {contenido}
    </Pressable>
  );
}

/** Recuadro para la imagen de una publicación oficial. */
export function MarcadorPremio({ alto, icono = "premio", nota, etiqueta }: { alto: number; icono?: NombreIcono; nota?: string; etiqueta?: string }) {
  return (
    <View accessible={Boolean(etiqueta)} accessibilityRole={etiqueta ? "image" : undefined} accessibilityLabel={etiqueta} style={[{ height: alto, overflow: "hidden" }, esquina.tarjeta]}>
      <FotoPremio categoria={icono} etiqueta={nota} style={{ width: "100%", height: "100%" }} />
    </View>
  );
}

/* ---------- Mensaje de un paso ---------- */

/** Lo que pasó con un paso (enviado, aprobado, por corregir): ícono, título grande, una frase y sus botones. */
export function MensajePaso({ icono, tono = "verde", titulo, texto, children }: { icono: NombreIcono; tono?: "verde" | "tinta" | "gris"; titulo: string; texto: string; children?: ReactNode }) {
  return (
    <View style={{ gap: espacio[5], paddingTop: espacio[6] }} accessibilityLiveRegion="polite">
      <CajaIcono icono={icono} grande tono={tono} />
      <TituloGrande detalle={texto}>{titulo}</TituloGrande>
      {children ? <View style={{ gap: 10 }}>{children}</View> : null}
    </View>
  );
}

/* ---------- Pasos con avance ---------- */

export interface PasoAvance {
  titulo: string;
  texto?: string;
  estado: string;
  /** disponible = contenedor negro; bloqueado = gris; hecho = check; error = borde rojo de formulario no aplica aquí. */
  forma: "disponible" | "bloqueado" | "hecho";
  /** El estado va en píldora negra («Por hacer»). */
  destacado?: boolean;
}

/** Los pasos para reclamar: número en negro el que toca, chulo Trébol el hecho y gris el que espera. */
export function PasosAvance({ pasos, hechos, onPress }: { pasos: PasoAvance[]; hechos: number; onPress?: () => void }) {
  const tema = useTema();
  const total = pasos.length;
  return (
    <View style={{ gap: espacio[3] }}>
      <Progreso valor={(hechos / total) * 100} fina etiqueta={`${hechos} de ${total} pasos`} />
      <Grupo>
        {pasos.map((p, i) => {
          const abre = p.forma === "disponible" && p.destacado && onPress;
          return (
            <Pressable
              key={p.titulo}
              disabled={!abre}
              onPress={onPress}
              accessible
              accessibilityRole={abre ? "button" : "text"}
              accessibilityLabel={`Paso ${i + 1}, ${p.titulo}, ${p.estado}${p.texto ? `. ${p.texto}` : ""}`}
              style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, borderBottomWidth: i === total - 1 ? 0 : 1, borderBottomColor: tema.borde }}
            >
              <View
                style={[
                  { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
                  { backgroundColor: p.forma === "hecho" ? color.protagonista : p.forma === "disponible" ? tema.accion : tema.superficieHundida },
                  esquina.celda,
                ]}
              >
                {p.forma === "hecho" ? (
                  <Icono nombre="check" tamano={20} color={color.sobreProtagonista} />
                ) : (
                  <Texto nivel="h3" style={{ color: p.forma === "disponible" ? tema.sobreAccion : tema.textoTerciario }}>
                    {String(i + 1)}
                  </Texto>
                )}
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <Texto nivel="cuerpoFuerte">{p.titulo}</Texto>
                {p.texto ? (
                  <Texto nivel="pie" tono="2">
                    {p.texto}
                  </Texto>
                ) : null}
                {p.forma === "hecho" ? null : (
                  <Texto nivel="rotulo" tono={p.destacado ? "1" : "3"}>
                    {p.estado}
                  </Texto>
                )}
              </View>
              {abre ? <Icono nombre="adelante" tamano={20} /> : null}
            </Pressable>
          );
        })}
      </Grupo>
    </View>
  );
}

/* ---------- Linterna ---------- */

/** Ícono de linterna (no está entre los 88 de la base): mismo trazo de 2 px en retícula 24. */
export function IconoLinterna({ encendida, tamano = 24 }: { encendida?: boolean; tamano?: number }) {
  const c = color.lienzo;
  return (
    <Svg width={tamano} height={tamano} viewBox="0 0 24 24" fill="none">
      <Path d="M7 3h10v3l-2 4v10a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V10L7 6V3Z" stroke={c} strokeWidth={2} strokeLinejoin="round" fill={encendida ? c : "none"} />
      <Path d="M7 6h10M12 13v2" stroke={encendida ? color.estructura : c} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

/* ---------- Visor de cámara (nuevo) ---------- */

/** Velo negro al 60 % fuera del marco. */
export const VELO = `${color.estructura}99`;

export function EncabezadoCamara({ titulo, subtitulo, onCerrar, derecha }: { titulo: string; subtitulo?: string; onCerrar: () => void; derecha?: ReactNode }) {
  return (
    <View style={{ minHeight: 60, flexDirection: "row", alignItems: "center", paddingHorizontal: espacio[4] }}>
      <BotonIcono icono="cerrar" etiqueta="Cerrar" onPress={onCerrar} variante="sobre-video" />
      <View style={{ flex: 1, alignItems: "center" }}>
        <Texto nivel="h3" accessibilityRole="header">
          {titulo}
        </Texto>
        {subtitulo ? <Texto nivel="datoPie" tono="2">{subtitulo}</Texto> : null}
      </View>
      <View style={{ width: 48, alignItems: "center" }}>{derecha}</View>
    </View>
  );
}

/**
 * Marco del visor con velo alrededor: el hijo (la imagen de la cámara) va detrás, a pantalla completa.
 * `borde` dibuja el marco blanco de 2 px con esquina ganadora.
 */
export function MarcoVisor({ ancho, alto, children, abajo, borde = true }: { ancho: number; alto: number; children?: ReactNode; abajo?: ReactNode; borde?: boolean }) {
  return (
    <View style={{ flex: 1 }} pointerEvents="box-none">
      <View style={{ flex: 1, backgroundColor: VELO }} />
      <View style={{ flexDirection: "row", height: alto }} pointerEvents="box-none">
        <View style={{ flex: 1, backgroundColor: VELO }} />
        <View style={{ width: ancho, height: alto }}>
          {children}
          {borde ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 2, borderColor: color.lienzo, ...esquina.bloque }]} /> : null}
        </View>
        <View style={{ flex: 1, backgroundColor: VELO }} />
      </View>
      <View style={{ flex: 1.4, backgroundColor: VELO, paddingHorizontal: margen, paddingTop: espacio[4], alignItems: "center" }}>{abajo}</View>
    </View>
  );
}

const ICONO_HACIA = { izquierda: "atras", derecha: "adelante", cerca: "mas" } as const;

/** Sobre la cara, en la prueba de vida: hacia dónde moverse, la cuenta 3, 2, 1 y el visto bueno de cada foto. */
export function GuiaSelfie({ aviso }: { aviso: AvisoVida }) {
  const icono = aviso.tono === "bien" ? "check" : aviso.hacia ? ICONO_HACIA[aviso.hacia] : null;
  const lado = aviso.tono === "bien" || aviso.hacia === "cerca" ? "center" : aviso.hacia === "izquierda" ? "flex-start" : "flex-end";
  return (
    <View testID="guia-selfie" style={[StyleSheet.absoluteFill, { justifyContent: "center", alignItems: aviso.cuenta ? "center" : lado, padding: espacio[3] }]} importantForAccessibility="no-hide-descendants" aria-hidden>
      {aviso.cuenta ? (
        <Texto nivel="display" style={{ fontSize: 132, lineHeight: 148, color: color.lienzo, textShadowColor: "rgba(0,0,0,.55)", textShadowRadius: 18 }}>
          {aviso.cuenta}
        </Texto>
      ) : icono ? (
        <View style={{ width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", backgroundColor: color.protagonista }}>
          <Icono nombre={icono} tamano={32} color={color.sobreProtagonista} />
        </View>
      ) : null}
    </View>
  );
}

/** Anillo de avance de la prueba de vida: segmentos alrededor del marco, los hechos en verde. */
export function AnilloAvance({ ancho, alto, hechos, total = 4 }: { ancho: number; alto: number; hechos: number; total?: number }) {
  const m = 10;
  const w = ancho + m * 2 - 8;
  const h = alto + m * 2 - 8;
  const r = 20;
  const perimetro = 2 * (w + h) - 8 * r + 2 * Math.PI * r;
  const segmentos = 24;
  const tramo = perimetro / segmentos;
  const lleno = tramo * 0.7;
  const hueco = tramo * 0.3;
  const verdes = Math.round((Math.min(hechos, total) / total) * segmentos);
  const dash = `${lleno} ${hueco}`;
  const verde = verdes > 0 ? `${Array.from({ length: verdes }, () => dash).join(" ")} 0 ${perimetro}` : `0 ${perimetro}`;
  return (
    <Svg width={ancho + m * 2} height={alto + m * 2} style={{ position: "absolute", left: -m, top: -m }} pointerEvents="none">
      <Rect x={4} y={4} width={w} height={h} rx={r} stroke={negativo.bordeControl} strokeWidth={4} strokeDasharray={dash} fill="none" />
      <Rect x={4} y={4} width={w} height={h} rx={r} stroke={color.protagonista} strokeWidth={4} strokeDasharray={verde} fill="none" />
    </Svg>
  );
}

/** Botón de captura: círculo blanco de 72 px con anillo. En Trébol cuando ya es momento de tomar la foto. */
export function BotonCaptura({ onPress, deshabilitado, listo }: { onPress: () => void; deshabilitado?: boolean; listo?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={deshabilitado}
      accessibilityRole="button"
      accessibilityLabel="Tomar la foto"
      accessibilityState={{ disabled: Boolean(deshabilitado) }}
      style={{ width: 80, height: 80, borderRadius: 40, borderWidth: 4, borderColor: color.lienzo, alignItems: "center", justifyContent: "center", opacity: deshabilitado ? 0.5 : 1 }}
    >
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: listo ? color.protagonista : color.lienzo }} />
    </Pressable>
  );
}

/* ---------- Acciones del sistema ---------- */

/**
 * Copia un texto. En web usa el portapapeles del navegador; en el celular, mientras la base no tenga
 * `expo-clipboard`, abre la hoja de compartir con el texto (ver informe). Devuelve true si se copió.
 */
export async function copiarTexto(texto: string): Promise<boolean> {
  const nav = (globalThis as { navigator?: { clipboard?: { writeText?: (t: string) => Promise<void> } } }).navigator;
  if (Platform.OS === "web" && nav?.clipboard?.writeText) {
    try {
      await nav.clipboard.writeText(texto);
      return true;
    } catch {
      return false;
    }
  }
  try {
    await Share.share({ message: texto });
  } catch {
    /* La persona cerró la hoja. */
  }
  return false;
}
