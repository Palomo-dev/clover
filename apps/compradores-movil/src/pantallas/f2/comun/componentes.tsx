/**
 * Componentes nuevos del flujo 2 que aún no están en la base (ver informe):
 * Lista de datos, Boleto compacto, Celda de número, Marcador de premio, Pasos con avance,
 * Encabezado de cámara, Marco del visor, Carga de archivo e ícono de linterna.
 */
import { Fragment, type ReactNode } from "react";
import { Linking, Platform, Pressable, Share, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { BotonIcono, Etiqueta, Icono, Progreso, Texto, useTema, Verificado, type NombreIcono } from "@/locales";
import { color, esquina, espacio, fuente, margen } from "@/tema";
import { type Parte } from "./texto";

/* ---------- Texto con cifras en mono ---------- */

export function TextoPartes({ partes, nivel = "cuerpo", tono }: { partes: Parte[]; nivel?: "cuerpo" | "pie"; tono?: "1" | "2" }) {
  return (
    <Texto nivel={nivel} tono={tono}>
      {partes.map((p, i) =>
        typeof p === "string" ? (
          <Fragment key={i}>{p}</Fragment>
        ) : (
          <Texto key={i} nivel={nivel} tono={tono} style={{ fontFamily: fuente.mono, fontWeight: "500" }}>
            {p.mono}
          </Texto>
        ),
      )}
    </Texto>
  );
}

/* ---------- Lista de datos (nuevo) ---------- */

export interface FilaDato {
  rotulo: string;
  valor: string;
  /** Valor en Geist Mono (fechas, montos, códigos). */
  mono?: boolean;
  /** Algo debajo del valor (Insignia de verificado, Etiqueta). */
  extra?: ReactNode;
  /** En lugar del valor de texto (p. ej. una Etiqueta). */
  nodo?: ReactNode;
}

/** Pares etiqueta y valor con separadores gris 200. No navega (distinta de la Lista de ajustes). */
export function ListaDatos({ filas, style }: { filas: FilaDato[]; style?: StyleProp<ViewStyle> }) {
  const tema = useTema();
  return (
    <View style={style}>
      {filas.map((f, i) => (
        <View
          key={f.rotulo}
          accessible
          accessibilityLabel={`${f.rotulo}: ${f.valor}`}
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            gap: espacio[4],
            paddingVertical: espacio[3],
            minHeight: 48,
            borderBottomWidth: i === filas.length - 1 ? 0 : 1,
            borderBottomColor: tema.linea,
          }}
        >
          <Texto tono="2" style={{ flexShrink: 1 }}>
            {f.rotulo}
          </Texto>
          <View style={{ flexShrink: 1, alignItems: "flex-end", gap: 4 }}>
            {f.nodo ?? (
              <Texto nivel={f.mono ? "dato" : "cuerpo"} alineacion="right">
                {f.valor}
              </Texto>
            )}
            {f.extra}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Valor con la Insignia de verificado debajo. */
export const verificadoExtra = (verificado: boolean) => (verificado ? <Verificado /> : null);

/* ---------- Boleto compacto ---------- */

export function BoletoCompacto({ numero, tono = "normal", onPress, etiqueta }: { numero: string; tono?: "normal" | "ganador" | "apagado"; onPress?: () => void; etiqueta?: string }) {
  const tema = useTema();
  const apagado = tono === "apagado";
  const contenido = (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        height: 32,
        paddingHorizontal: 10,
        borderWidth: 1,
        borderColor: apagado ? tema.linea : tema.texto,
        backgroundColor: tema.fondo,
        ...esquina.s,
      }}
    >
      <Icono nombre={tono === "ganador" ? "ganador" : "boleto"} tamano={16} color={tono === "ganador" ? tema.textoVerde : apagado ? tema.texto2 : tema.texto} />
      <Texto nivel="dato" tono={apagado ? "2" : "1"}>
        {numero}
      </Texto>
    </View>
  );
  if (!onPress) return <View style={{ alignSelf: "flex-start" }}>{contenido}</View>;
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={etiqueta ?? `Boleto ${numero}`} style={{ alignSelf: "flex-start" }}>
      {contenido}
    </Pressable>
  );
}

/* ---------- Celda de número ---------- */

/** Celda de número: «Tuyo» en negro; «ganador» en verde con texto negro; el resto en gris. */
export function CeldaNumero({ numero, estado }: { numero: string; estado: "tuyo" | "ganador" | "no_ganador" }) {
  const tema = useTema();
  const fondo = estado === "tuyo" ? tema.accion : estado === "ganador" ? color.verdeTrebol : tema.superficie;
  const texto = estado === "tuyo" ? tema.sobreAccion : estado === "ganador" ? color.sobreVerde : tema.texto2;
  return (
    <View
      accessible
      accessibilityLabel={`Número ${numero}, ${estado === "tuyo" ? "tuyo" : estado === "ganador" ? "ganador" : "no ganador"}`}
      style={{
        minWidth: 64,
        height: 48,
        paddingHorizontal: espacio[3],
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: fondo,
        borderWidth: estado === "ganador" ? 2 : 0,
        borderColor: color.tinta,
        ...esquina.s,
      }}
    >
      <Texto nivel="dato" style={{ color: texto }}>
        {numero}
      </Texto>
    </View>
  );
}

/* ---------- Marcador de imagen con ícono ---------- */

export function MarcadorPremio({ tamano, alto, icono = "premio", nota, etiqueta }: { tamano?: number; alto?: number; icono?: NombreIcono; nota?: string; etiqueta?: string }) {
  const tema = useTema();
  return (
    <View
      accessible={Boolean(etiqueta)}
      accessibilityRole={etiqueta ? "image" : undefined}
      accessibilityLabel={etiqueta}
      importantForAccessibility={etiqueta ? "yes" : "no-hide-descendants"}
      style={{
        width: tamano ?? "100%",
        height: alto ?? tamano,
        backgroundColor: tema.superficie2,
        alignItems: "center",
        justifyContent: "center",
        ...(tamano && tamano <= 64 ? esquina.s : esquina.m),
      }}
    >
      <Icono nombre={icono} tamano={tamano && tamano <= 48 ? 20 : tamano && tamano <= 64 ? 24 : 48} color={tema.texto2} />
      {nota ? (
        <Texto nivel="rotulo" tono="2" style={{ position: "absolute", left: espacio[2], bottom: espacio[2] }}>
          {nota}
        </Texto>
      ) : null}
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

export function PasosAvance({ pasos, hechos }: { pasos: PasoAvance[]; hechos: number }) {
  const tema = useTema();
  const total = pasos.length;
  return (
    <View style={{ gap: espacio[3] }}>
      <Progreso valor={(hechos / total) * 100} fina etiqueta={`${hechos} de ${total} pasos`} />
      <Texto nivel="datoPie" tono="2">{`${hechos} de ${total} pasos`}</Texto>
      <View>
        {pasos.map((p, i) => {
          const ultimo = i === total - 1;
          return (
            <View
              key={p.titulo}
              accessible
              accessibilityLabel={`Paso ${i + 1}, ${p.titulo}, ${p.estado}${p.texto ? `. ${p.texto}` : ""}`}
              style={{ flexDirection: "row", gap: espacio[3], paddingBottom: ultimo ? 0 : espacio[4] }}
            >
              {!ultimo ? <View style={{ position: "absolute", left: 15, top: 34, bottom: 2, width: 2, backgroundColor: tema.linea }} /> : null}
              <View
                style={{
                  width: 32,
                  height: 32,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: p.forma === "disponible" ? tema.accion : tema.superficie,
                  ...esquina.s,
                }}
              >
                {p.forma === "hecho" ? (
                  <Icono nombre="check" tamano={20} color={tema.textoVerde} />
                ) : (
                  <Texto nivel="dato" style={{ color: p.forma === "disponible" ? tema.sobreAccion : color.neutro[400] }}>
                    {String(i + 1)}
                  </Texto>
                )}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: "row", alignItems: "flex-start", gap: espacio[2] }}>
                  <Texto nivel={p.forma === "bloqueado" ? "cuerpo" : "cuerpoFuerte"} tono={p.forma === "bloqueado" ? "2" : "1"} style={{ flex: 1 }}>
                    {p.titulo}
                  </Texto>
                  <Etiqueta tono={p.destacado ? "activa" : "neutra"}>{p.estado}</Etiqueta>
                </View>
                {p.texto ? <Texto tono="2">{p.texto}</Texto> : null}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/* ---------- Encabezado de sección en mayúsculas (C9) ---------- */

export function RotuloSeccion({ children }: { children: string }) {
  return (
    <Texto nivel="rotulo" tono="2" accessibilityRole="header">
      {children}
    </Texto>
  );
}

/* ---------- Linterna ---------- */

/** Ícono de linterna (no está entre los 88 de la base): mismo trazo de 2 px en retícula 24. */
export function IconoLinterna({ encendida, tamano = 24 }: { encendida?: boolean; tamano?: number }) {
  const c = color.papel;
  return (
    <Svg width={tamano} height={tamano} viewBox="0 0 24 24" fill="none">
      <Path d="M7 3h10v3l-2 4v10a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V10L7 6V3Z" stroke={c} strokeWidth={2} strokeLinejoin="round" fill={encendida ? c : "none"} />
      <Path d="M7 6h10M12 13v2" stroke={encendida ? color.tinta : c} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

/* ---------- Visor de cámara (nuevo) ---------- */

/** Velo negro al 60 % fuera del marco. */
export const VELO = `${color.tinta}99`;

export function EncabezadoCamara({ titulo, subtitulo, onCerrar, derecha }: { titulo: string; subtitulo?: string; onCerrar: () => void; derecha?: ReactNode }) {
  return (
    <View style={{ minHeight: 56, flexDirection: "row", alignItems: "center", paddingHorizontal: espacio[1] }}>
      <BotonIcono icono="cerrar" etiqueta="Cerrar" onPress={onCerrar} color={color.papel} />
      <View style={{ flex: 1, alignItems: "center" }}>
        <Texto nivel="cuerpoFuerte" style={{ color: color.papel }} accessibilityRole="header">
          {titulo}
        </Texto>
        {subtitulo ? <Texto nivel="datoPie" style={{ color: color.neutro[400] }}>{subtitulo}</Texto> : null}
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
          {borde ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 2, borderColor: color.papel, ...esquina.l }]} /> : null}
        </View>
        <View style={{ flex: 1, backgroundColor: VELO }} />
      </View>
      <View style={{ flex: 1.4, backgroundColor: VELO, paddingHorizontal: margen, paddingTop: espacio[4], alignItems: "center" }}>{abajo}</View>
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
      <Rect x={4} y={4} width={w} height={h} rx={r} stroke={color.neutro[600]} strokeWidth={4} strokeDasharray={dash} fill="none" />
      <Rect x={4} y={4} width={w} height={h} rx={r} stroke={color.verdeTrebol} strokeWidth={4} strokeDasharray={verde} fill="none" />
    </Svg>
  );
}

/** Botón de captura: círculo blanco de 72 px con anillo. */
export function BotonCaptura({ onPress, deshabilitado }: { onPress: () => void; deshabilitado?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={deshabilitado}
      accessibilityRole="button"
      accessibilityLabel="Tomar la foto"
      accessibilityState={{ disabled: Boolean(deshabilitado) }}
      style={{ width: 80, height: 80, borderRadius: 40, borderWidth: 4, borderColor: color.papel, alignItems: "center", justifyContent: "center", opacity: deshabilitado ? 0.5 : 1 }}
    >
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: color.papel }} />
    </Pressable>
  );
}

/* ---------- Carga de archivo (nuevo) ---------- */

export function ZonaCarga({ titulo, ayuda, onPress, deshabilitado }: { titulo: string; ayuda: string; onPress: () => void; deshabilitado?: boolean }) {
  const tema = useTema();
  return (
    <Pressable
      onPress={onPress}
      disabled={deshabilitado}
      accessibilityRole="button"
      accessibilityLabel={`${titulo}. ${ayuda}`}
      accessibilityState={{ disabled: Boolean(deshabilitado) }}
      style={{
        minHeight: 96,
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: color.neutro[deshabilitado ? 200 : 400],
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
        padding: espacio[4],
        ...esquina.m,
      }}
    >
      <Icono nombre="subir" tamano={24} color={deshabilitado ? tema.texto3 : tema.texto} />
      <Texto nivel="cuerpoFuerte" tono={deshabilitado ? "3" : "1"}>
        {titulo}
      </Texto>
      <Texto nivel="pie" tono="2">
        {ayuda}
      </Texto>
    </Pressable>
  );
}

export function Subiendo({ nombre, avance }: { nombre: string; avance: number }) {
  const tema = useTema();
  return (
    <View style={{ gap: espacio[2], padding: espacio[4], borderWidth: 1, borderColor: tema.linea, ...esquina.m }} accessibilityLiveRegion="polite">
      <Texto numberOfLines={1}>{nombre}</Texto>
      <Progreso valor={avance} fina etiqueta={`Subiendo, ${avance} %`} />
      <Texto nivel="pie" tono="2">
        Subiendo…{" "}
        <Texto nivel="pie" tono="2" style={{ fontFamily: fuente.mono, fontWeight: "500" }}>{`${avance} %`}</Texto>
      </Texto>
    </View>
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

/**
 * Abre un documento o enlace externo. Las rutas de ejemplo (sin http) no tienen visor todavía:
 * se devuelve false para que la pantalla avise.
 */
export async function abrirDocumento(ruta: string | undefined): Promise<boolean> {
  if (!ruta || !/^https?:\/\//.test(ruta)) return false;
  try {
    await Linking.openURL(ruta);
    return true;
  } catch {
    return false;
  }
}
