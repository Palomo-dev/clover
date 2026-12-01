import { useId, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { color, espacio, medida, temas } from "@clover/tokens";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono } from "../base/Icono";
import { LineaResponsable } from "../estados/LineaResponsable";
import { Texto } from "../base/Texto";
import { ProveedorTema } from "../base/tema";
import { estiloFoco, type EstadoPulsable } from "../base/interaccion";
import { Avatar } from "../perfil/Avatar";
import { Boton } from "../base/Boton";
import { formatoMiles } from "../base/formato";
import { Progreso } from "./Progreso";
import { SelloGarantias } from "./SelloGarantias";
import { Verificado } from "./Verificado";

export interface VideoProps {
  /** Premio («Moto Yamaha MT-03 2027»). */
  titulo: string;
  rifador: string;
  /** Insignia de verificado junto al rifador (por defecto sí). */
  rifadorVerificado?: boolean;
  precio: string;
  fechaSorteo: string;
  vendidos: number;
  total: number;
  seguido?: boolean;
  alSeguir?: () => void;
  /** El medio (expo-video o una imagen). Sin él, un marcador gris. */
  children?: ReactNode;
  /** Lotería, bajo la barra. */
  loteria?: string;
  /** Resolución de autorización, siempre visible. */
  resolucion?: string;
  /** Acciones laterales: solo aparecen si hay manejador. Conteos sin abreviar. */
  guardado?: boolean;
  alGuardar?: () => void;
  alCompartir?: () => void;
  alPreguntar?: () => void;
  guardados?: number;
  compartidos?: number;
  preguntas?: number;
  /** Botón de compra propio; o `alElegir` para el de siempre («Elegir números»). */
  accion?: ReactNode;
  alElegir?: () => void;
  /** Barra de arriba (logo, sonido, buscar). */
  arriba?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Velo para que el texto se lea sobre el video (no decorativo). */
function VeloVideo() {
  const id = `velo-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#000" stopOpacity={0.55} />
          <Stop offset="0.22" stopColor="#000" stopOpacity={0} />
          <Stop offset="0.45" stopColor="#000" stopOpacity={0} />
          <Stop offset="1" stopColor="#000" stopOpacity={0.8} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

/**
 * Video vertical ligado a una rifa (equivale a cl-video): rifador con insignia, premio, precio,
 * porcentaje vendido, sello, autorización y juego responsable; a la derecha, seguir y acciones.
 */
export function Video({
  titulo,
  rifador,
  rifadorVerificado = true,
  precio,
  fechaSorteo,
  vendidos,
  total,
  seguido = false,
  alSeguir,
  children,
  loteria,
  resolucion,
  guardado = false,
  alGuardar,
  alCompartir,
  alPreguntar,
  guardados,
  compartidos,
  preguntas,
  accion,
  alElegir,
  arriba,
  style,
  testID,
}: VideoProps) {
  const acciones: { icono: NombreIcono; etiqueta: string; cuenta?: number; activo?: boolean; onPress: () => void }[] = [];
  if (alGuardar) acciones.push({ icono: "guardar", etiqueta: guardado ? "Guardado" : "Guardar", cuenta: guardados, activo: guardado, onPress: alGuardar });
  if (alCompartir) acciones.push({ icono: "compartir", etiqueta: "Compartir", cuenta: compartidos, onPress: alCompartir });
  if (alPreguntar) acciones.push({ icono: "preguntar", etiqueta: "Preguntar", cuenta: preguntas, onPress: alPreguntar });
  return (
    <ProveedorTema nombre="negativo">
      <View testID={testID} style={[estilos.video, style]}>
        <View style={estilos.medio}>
          {children ?? <Icono nombre="video" tamano={48} color={color.neutro[600]} />}
        </View>
        <VeloVideo />
        {arriba ? <View style={estilos.arriba}>{arriba}</View> : null}

        <View style={estilos.info}>
          <View style={estilos.rifador}>
            <Avatar nombre={rifador} tamano={32} rifador />
            <Texto nivel="cuerpo-fuerte" numberOfLines={1} style={{ flexShrink: 1 }}>
              {rifador}
            </Texto>
            {rifadorVerificado ? <Verificado soloIcono /> : null}
          </View>
          <Texto nivel="h2" balanceado>
            {titulo}
          </Texto>
          <View style={estilos.cifras}>
            <View>
              <Texto nivel="rotulo">Boleto</Texto>
              <Texto nivel="dato">{precio}</Texto>
            </View>
            <View>
              <Texto nivel="rotulo">Sorteo</Texto>
              <Texto nivel="dato">{fechaSorteo}</Texto>
            </View>
          </View>
          <Progreso vendidos={vendidos} total={total} fina texto={loteria} />
          <View style={estilos.fila}>
            <SelloGarantias />
            {resolucion ? (
              <Texto nivel="pie" mono tono="secundario">
                {resolucion}
              </Texto>
            ) : null}
          </View>
          {accion ??
            (alElegir ? (
              <Boton variante="compra" bloque onPress={alElegir}>
                Elegir números
              </Boton>
            ) : null)}
          <LineaResponsable style={{ textAlign: "left" }} />
        </View>

        <View style={estilos.lateral}>
          <Pressable
            onPress={alSeguir}
            accessibilityRole="button"
            accessibilityLabel={seguido ? `Dejar de seguir a ${rifador}` : `Seguir a ${rifador}`}
            accessibilityState={{ selected: seguido }}
            style={(e: EstadoPulsable) => [estilos.seguir, estiloFoco(e, temas.negativo)]}
          >
            <Avatar nombre={rifador} tamano={48} rifador style={{ borderWidth: 2, borderColor: color.papel }} />
            <View style={estilos.mas}>
              <Icono nombre={seguido ? "check" : "mas"} tamano={16} color={color.tinta} />
            </View>
          </Pressable>
          {acciones.map((a) => (
            <Pressable
              key={a.etiqueta}
              onPress={a.onPress}
              accessibilityRole="button"
              accessibilityLabel={a.cuenta !== undefined ? `${a.etiqueta}, ${formatoMiles(a.cuenta)}` : a.etiqueta}
              accessibilityState={{ selected: a.activo }}
              style={(e: EstadoPulsable) => [estilos.accion, estiloFoco(e, temas.negativo)]}
            >
              <View style={[estilos.circulo, a.activo ? { backgroundColor: color.papel } : null]}>
                <Icono nombre={a.icono} tamano={24} color={a.activo ? color.tinta : color.papel} />
              </View>
              {a.cuenta !== undefined ? (
                <Texto nivel="pie" mono style={{ color: color.papel }}>
                  {formatoMiles(a.cuenta)}
                </Texto>
              ) : null}
            </Pressable>
          ))}
        </View>
      </View>
    </ProveedorTema>
  );
}

const estilos = StyleSheet.create({
  video: { flex: 1, minHeight: 640, overflow: "hidden", backgroundColor: color.neutro[900] },
  medio: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center", backgroundColor: color.neutro[800] },
  arriba: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 2 },
  info: {
    position: "absolute",
    left: 0,
    right: 72,
    bottom: 0,
    gap: espacio[3],
    paddingLeft: medida.margenMovil,
    paddingBottom: espacio[4],
  },
  rifador: { flexDirection: "row", alignItems: "center", gap: espacio[2] },
  cifras: { flexDirection: "row", columnGap: espacio[5] },
  fila: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: espacio[2] },
  lateral: { position: "absolute", right: 8, bottom: 136, alignItems: "center", gap: espacio[3] },
  seguir: { alignItems: "center", marginBottom: espacio[2] },
  mas: {
    position: "absolute",
    bottom: -8,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.papel,
  },
  accion: { alignItems: "center", gap: 2 },
  circulo: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.45)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
  },
});
