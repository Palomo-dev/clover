/**
 * Piezas del flujo 1 que aún no están en la base (marcadas «(nuevo)» en f1.md): datos clave de la rifa,
 * barra de ventas, sello en línea, indicador en vivo, chip de número, temporizador de reserva,
 * ícono en contenedor, símbolo que gira y ayudas de texto y de compartir.
 */
import {
  fecha,
  miles,
  nombreLoteria,
  numeroBoleto,
  pesos,
  porcentaje,
  temporizador,
  temporizadorHablado,
  type Rifa,
} from "@clover/datos-compradores";
import * as Linking from "expo-linking";
import { useEffect, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, Share, Vibration, View, type StyleProp, type ViewStyle } from "react-native";
import { Icono, Logo, Texto, useTema, type NombreIcono } from "@/locales";
import { color, esquina, espacio, fuente, radio } from "@/tema";
import { InsigniaVerificado } from "@clover/ui-movil";

/* ---------- Colores derivados de los tokens ---------- */

/** Color de los tokens con transparencia: alfa(color.tinta, 0.4) → «rgba(0,0,0,0.4)». */
export function alfa(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const n = Number.parseInt(h.length === 3 ? h.replace(/(.)/g, "$1$1") : h.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/* ---------- Datos de una rifa ---------- */

export function disponiblesDe(rifa: Pick<Rifa, "cantidadBoletos" | "vendidos" | "reservados">): number {
  return Math.max(0, rifa.cantidadBoletos - rifa.vendidos - rifa.reservados);
}

/** «64 % vendido · 342 disponibles» */
export function textoVendido(rifa: Rifa): string {
  return `${porcentaje(rifa.vendidos, rifa.cantidadBoletos)} % vendido · ${miles(disponiblesDe(rifa))} disponibles`;
}

/** Cuántos de los cinco sellos están vigentes. */
export function garantiasCumplidas(rifa: Rifa): number {
  const g = rifa.garantias;
  return [g.rifadorVerificado, g.premioVerificado, Boolean(g.autorizacion), g.polizaVigente, g.derechosPagados].filter(Boolean).length;
}

/** «5 garantías · Res. 0000 de 2026» */
export function textoSello(rifa: Rifa): string {
  return `${garantiasCumplidas(rifa)} garantías · ${rifa.garantias.autorizacion}`;
}

/** «Ver las 5 garantías. Autorizada, resolución 0000 de 2026» */
export function etiquetaSello(rifa: Rifa): string {
  return `Ver las ${garantiasCumplidas(rifa)} garantías. Autorizada, ${rifa.garantias.autorizacion.replace("Res.", "resolución")}`;
}

/** «Mira esta rifa en Clover: Moto Yamaha MT-03 2027. Boleto: $ 80.000. Sorteo: 15/01/2027, Lotería de Medellín.» */
export function textoCompartirRifa(rifa: Rifa): string {
  return `Mira esta rifa en Clover: ${rifa.nombre}. Boleto: ${pesos(rifa.precioBoleto)}. Sorteo: ${fecha(rifa.fechaSorteo)}, ${nombreLoteria(rifa.loteria)}.`;
}

/** Hoja de compartir del sistema con el texto y el enlace de la ficha. */
export async function compartirRifa(rifa: Rifa): Promise<void> {
  const enlace = Linking.createURL(`/rifa/${rifa.id}`);
  try {
    await Share.share({ message: `${textoCompartirRifa(rifa)} ${enlace}`, url: enlace, title: rifa.nombre });
  } catch {
    /* La persona cerró la hoja o el sistema no la ofrece: no hay nada que avisar. */
  }
}

/**
 * Ejemplo del sorteo para la ficha: «En esta rifa cuentan las 3 últimas: si el premio mayor termina en 427,
 * gana el boleto 0427.» Con serie (rifas de más cifras), la descripción de la regla.
 */
export function ejemploSorteo(rifa: Rifa): string {
  const n = rifa.reglaSorteo.cifrasQueCuentan;
  if (rifa.reglaSorteo.usaSerie) return rifa.reglaSorteo.descripcion;
  const termina = "0427".slice(-n);
  const cuales = n === 1 ? "la última" : `las ${n} últimas`;
  return `En esta rifa cuentan ${cuales}: si el premio mayor termina en ${termina}, gana el boleto ${numeroBoleto(termina, rifa.cifras)}.`;
}

/** «0427, 0428 y 0431» */
export function listaConY(elementos: string[]): string {
  if (elementos.length <= 1) return elementos.join("");
  return `${elementos.slice(0, -1).join(", ")} y ${elementos[elementos.length - 1] ?? ""}`;
}

/** «0:32» */
export function duracion(segundos: number): string {
  const s = Math.max(0, Math.round(segundos));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
}

/** Vibración leve (solo Android: en iOS `Vibration` no permite una vibración corta). */
export function vibrarLeve() {
  if (Platform.OS === "android") Vibration.vibrate(12);
}

/* ---------- Reloj ---------- */

/** Hora actual que se renueva cada `cadaMs` (por defecto, cada segundo). */
export function useReloj(cadaMs = 1000): Date {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), cadaMs);
    return () => clearInterval(t);
  }, [cadaMs]);
  return ahora;
}

/* ---------- Datos clave de la rifa (nuevo) ---------- */

/** Trío rótulo + valor: «Boleto» / «$ 80.000» · «Sorteo» / «15/01/2027» · «Boletos» / «1.000». */
export function DatosClave({ rifa, sobreVideo }: { rifa: Rifa; sobreVideo?: boolean }) {
  const pares = [
    { rotulo: "Boleto", valor: pesos(rifa.precioBoleto) },
    { rotulo: "Sorteo", valor: fecha(rifa.fechaSorteo) },
    { rotulo: "Boletos", valor: miles(rifa.cantidadBoletos) },
  ];
  return (
    <View style={{ flexDirection: "row", gap: espacio[3] }}>
      {pares.map((p) => (
        <View key={p.rotulo} style={{ flex: 1, gap: 2 }} accessible accessibilityLabel={`${p.rotulo}: ${p.valor}`}>
          <Texto nivel="rotulo" tono="2">
            {p.rotulo}
          </Texto>
          <Texto nivel="dato" style={sobreVideo ? { color: color.papel } : null} numberOfLines={1}>
            {p.valor}
          </Texto>
        </View>
      ))}
    </View>
  );
}

/* ---------- Barra de ventas ---------- */

/** Barra de progreso de ventas en Verde Trébol. Sobre video: fondo blanco al 30 %. */
export function BarraVentas({ rifa, alto = 4, sobreVideo, texto }: { rifa: Rifa; alto?: 4 | 8; sobreVideo?: boolean; texto?: string }) {
  const tema = useTema();
  const v = Math.min(100, (rifa.vendidos / Math.max(1, rifa.cantidadBoletos)) * 100);
  const fondo = sobreVideo ? alfa(color.papel, 0.3) : color.neutro[200];
  return (
    <View
      style={{ gap: 6 }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={texto ?? textoVendido(rifa)}
      accessibilityValue={{ min: 0, max: 100, now: Math.floor(v) }}
    >
      <View style={{ height: alto, borderRadius: radio.pildora, backgroundColor: fondo, overflow: "hidden" }}>
        <View style={{ width: `${v}%`, height: "100%", borderRadius: radio.pildora, backgroundColor: color.verdeTrebol }} />
      </View>
      {texto !== "" ? (
        <Texto nivel="datoPie" style={{ color: sobreVideo ? color.papel : tema.texto2 }}>
          {texto ?? textoVendido(rifa)}
        </Texto>
      ) : null}
    </View>
  );
}

/* ---------- Sello de garantías en línea ---------- */

/**
 * Sello de garantías con texto: «5 garantías · Res. 0000 de 2026».
 * `sobreVideo`: píldora con esquina ganadora, negro al 40 % y borde blanco al 40 %, con chevrón.
 */
export function SelloLinea({ rifa, onPress, sobreVideo }: { rifa: Rifa; onPress?: () => void; sobreVideo?: boolean }) {
  const tema = useTema();
  const c = sobreVideo ? color.papel : tema.texto;
  const contenido = (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: 28,
        paddingVertical: 4,
        paddingLeft: 8,
        paddingRight: sobreVideo ? 4 : 8,
        backgroundColor: sobreVideo ? alfa(color.tinta, 0.4) : tema.fondo,
        borderWidth: 1,
        borderColor: sobreVideo ? alfa(color.papel, 0.4) : tema.linea,
        ...esquina.s,
      }}
    >
      <Icono nombre="verificado" tamano={16} color={sobreVideo ? color.papel : tema.textoVerde} />
      <Texto nivel="pieFuerte" style={{ color: c }} numberOfLines={1}>
        {textoSello(rifa)}
      </Texto>
      {sobreVideo ? <Icono nombre="adelante" tamano={16} color={c} /> : null}
    </View>
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={textoSello(rifa)} style={{ alignSelf: "flex-start" }}>
        {contenido}
      </View>
    );
  }
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={etiquetaSello(rifa)} style={{ alignSelf: "flex-start" }}>
      {contenido}
    </Pressable>
  );
}

/* ---------- Indicador en vivo (nuevo) ---------- */

/** Punto Verde Trébol de 8 px con pulso suave + texto. Sin pulso con «reducir movimiento». */
export function IndicadorVivo({ texto, fuerte }: { texto: string; fuerte?: boolean }) {
  const [pulso] = useState(() => new Animated.Value(1));
  useEffect(() => {
    let anim: Animated.CompositeAnimation | null = null;
    let vivo = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((reducido) => {
        if (!vivo || reducido) return;
        anim = Animated.loop(
          Animated.sequence([
            Animated.timing(pulso, { toValue: 0.35, duration: 900, useNativeDriver: true }),
            Animated.timing(pulso, { toValue: 1, duration: 900, useNativeDriver: true }),
          ]),
        );
        anim.start();
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
      anim?.stop();
    };
  }, [pulso]);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }} accessible accessibilityLabel={texto}>
      <Animated.View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color.verdeTrebol, opacity: pulso }} />
      <Texto nivel={fuerte ? "pieFuerte" : "pie"} tono="2">
        {texto}
      </Texto>
    </View>
  );
}

/* ---------- Chip de número (nuevo) ---------- */

/** Número elegido en Geist Mono, negro; con × para quitarlo o, en solo lectura, con borde. */
export function ChipNumero({ numero, onQuitar }: { numero: string; onQuitar?: () => void }) {
  const tema = useTema();
  if (!onQuitar) {
    return (
      <View
        accessible
        accessibilityLabel={`Número ${numero}`}
        style={{ height: 32, paddingHorizontal: 12, borderRadius: radio.pildora, borderWidth: 1, borderColor: tema.lineaControl, alignItems: "center", justifyContent: "center", alignSelf: "flex-start" }}
      >
        <Texto nivel="dato">{numero}</Texto>
      </View>
    );
  }
  return (
    <Pressable
      onPress={onQuitar}
      hitSlop={{ top: 6, bottom: 6 }}
      accessibilityRole="button"
      accessibilityLabel={`Quitar el ${numero}`}
      style={{ height: 36, paddingLeft: 14, paddingRight: 10, borderRadius: radio.pildora, backgroundColor: tema.accion, flexDirection: "row", alignItems: "center", gap: 6 }}
    >
      <Texto nivel="dato" style={{ color: tema.sobreAccion }}>
        {numero}
      </Texto>
      <Icono nombre="cerrar" tamano={16} color={tema.sobreAccion} />
    </Pressable>
  );
}

/* ---------- Temporizador de reserva ---------- */

/** Compacto (C5): franja de 40 px, «Reservamos el 0427 por» y el tiempo. Último minuto: negro con alerta. */
export function TemporizadorCompacto({ numeros, segundos }: { numeros: string[]; segundos: number }) {
  const tema = useTema();
  const urgente = segundos <= 60;
  const c = urgente ? color.papel : tema.texto;
  const cuales = numeros.length === 1 ? `el ${numeros[0] ?? ""}` : `los ${listaConY(numeros)}`;
  return (
    <View
      accessible
      accessibilityLabel={`Reservamos ${cuales} por ${temporizadorHablado(segundos)}`}
      style={{ minHeight: 40, flexDirection: "row", alignItems: "center", gap: espacio[2], paddingHorizontal: 12, backgroundColor: urgente ? color.tinta : tema.superficie, ...esquina.s }}
    >
      <Icono nombre={urgente ? "alerta" : "boleto"} tamano={20} color={c} />
      <Texto style={{ flex: 1, color: c }} numberOfLines={1}>
        {`Reservamos ${cuales} por`}
      </Texto>
      <Texto nivel="dato" style={{ color: c }}>
        {temporizador(segundos)}
      </Texto>
    </View>
  );
}

/** Completo (C6): «Tu reserva vence en», tiempo en mono 28/32, barra negra que se vacía y texto. */
export function TemporizadorCompleto({ segundos, total = 600 }: { segundos: number; total?: number }) {
  const tema = useTema();
  const urgente = segundos <= 60;
  const c = urgente ? color.papel : tema.texto;
  const c2 = urgente ? color.textoSobreTintaSecundario : tema.texto2;
  const lleno = Math.max(0, Math.min(1, segundos / total));
  return (
    <View
      accessible
      accessibilityLabel={`Tu reserva vence en ${temporizadorHablado(segundos)}`}
      style={{ backgroundColor: urgente ? color.tinta : tema.superficie, padding: espacio[4], gap: espacio[3], ...esquina.m }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
        {urgente ? <Icono nombre="alerta" tamano={20} color={c} /> : null}
        <Texto nivel="pie" style={{ color: c2, flex: 1 }}>
          Tu reserva vence en
        </Texto>
        <Texto style={{ fontFamily: fuente.mono, fontWeight: "500", fontSize: 28, lineHeight: 32, color: c }}>{temporizador(segundos)}</Texto>
      </View>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: urgente ? color.neutro[700] : color.neutro[200], overflow: "hidden" }}>
        <View style={{ width: `${lleno * 100}%`, height: "100%", backgroundColor: urgente ? color.papel : color.tinta }} />
      </View>
      <Texto style={{ color: c2 }}>
        {urgente ? "Termina el pago ahora. Si el tiempo se acaba, tus números se liberan." : "Si no pagas antes, tus números vuelven a estar disponibles."}
      </Texto>
    </View>
  );
}

/* ---------- Ícono en contenedor (nuevo) ---------- */

/** Ícono de 24 en caja de 40 px con esquina ganadora: gris 50, gris 100 o, para éxito, Verde Trébol. */
/** Con `insignia`, la insignia de rifador verificado (sello ondulado) en lugar del ícono. */
export function IconoEnContenedor({ icono, tono = "gris", insignia }: { icono: NombreIcono; tono?: "gris" | "gris2" | "verde"; insignia?: boolean }) {
  const tema = useTema();
  const fondo = tono === "verde" ? color.verdeTrebol : tono === "gris2" ? tema.superficie2 : tema.superficie;
  return (
    <View style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center", backgroundColor: fondo, ...esquina.s }}>
      {insignia ? <InsigniaVerificado tamano={24} decorativo /> : <Icono nombre={icono} tamano={24} color={tono === "verde" ? color.sobreVerde : tema.texto} />}
    </View>
  );
}

/* ---------- Símbolo que gira (cargando) ---------- */

/** Símbolo de Clover que gira 12° cada 600 ms (solo para cargar). Quieto con «reducir movimiento». */
export function SimboloGirando({ tamano = 48, blanco }: { tamano?: number; blanco?: boolean }) {
  const [giro] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let anim: Animated.CompositeAnimation | null = null;
    let vivo = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((reducido) => {
        if (!vivo || reducido) return;
        anim = Animated.loop(Animated.timing(giro, { toValue: 1, duration: 18000, easing: Easing.linear, useNativeDriver: true }));
        anim.start();
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
      anim?.stop();
    };
  }, [giro]);
  const rotar = giro.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  return (
    <Animated.View style={{ transform: [{ rotate: rotar }] }} importantForAccessibility="no-hide-descendants">
      <Logo nombre={blanco ? "simbolo_mono_blanco" : "simbolo_mono_negro"} ancho={tamano} />
    </Animated.View>
  );
}

/* ---------- Fila rótulo / valor ---------- */

export function FilaDato({ rotulo, valor, children, linea = true, style }: { rotulo: string; valor?: string; children?: ReactNode; linea?: boolean; style?: StyleProp<ViewStyle> }) {
  const tema = useTema();
  return (
    <View
      accessible={valor !== undefined}
      accessibilityLabel={valor !== undefined ? `${rotulo}: ${valor}` : undefined}
      style={[
        { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3], minHeight: 44, borderBottomWidth: linea ? 1 : 0, borderBottomColor: tema.linea },
        style,
      ]}
    >
      <Texto nivel="pie" tono="2">
        {rotulo}
      </Texto>
      {valor !== undefined ? (
        <Texto nivel="dato" style={{ flexShrink: 1, textAlign: "right" }}>
          {valor}
        </Texto>
      ) : (
        children
      )}
    </View>
  );
}

/* ---------- Opción de una sola elección (hojas) ---------- */

/** Fila de 56 px de una sola elección: la elegida en negrita y con visto bueno (no solo color). */
export function OpcionUnica({ texto, detalle, elegida, onPress }: { texto: string; detalle?: string; elegida: boolean; onPress: () => void }) {
  const tema = useTema();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: elegida, selected: elegida }}
      accessibilityLabel={detalle ? `${texto}, ${detalle}` : texto}
      style={({ pressed }) => ({ minHeight: 56, flexDirection: "row", alignItems: "center", gap: espacio[3], borderBottomWidth: 1, borderBottomColor: tema.linea, backgroundColor: pressed ? tema.superficie : "transparent" })}
    >
      <View style={{ flex: 1 }}>
        <Texto nivel={elegida ? "cuerpoFuerte" : "cuerpo"}>{texto}</Texto>
        {detalle ? (
          <Texto nivel="pie" tono="2">
            {detalle}
          </Texto>
        ) : null}
      </View>
      {elegida ? <Icono nombre="check" tamano={24} /> : null}
    </Pressable>
  );
}

/* ---------- Reglas del reproductor de Descubrir (C17) ----------
 * Pedido del usuario (01/12/2026): avance automático, información que se oculta sola, mantener
 * presionado el centro para pausar y los costados para ver a 2×.
 */

/** La información se oculta a los 4 s de empezar cada video o de la última interacción. */
export const OCULTAR_INFO_MS = 4000;
/** Cuánto hay que mantener presionado para que cuente como «mantener» y no como toque. */
export const MANTENER_MS = 250;
/** Franja del borde izquierdo que no reacciona, para no pelear con el gesto de volver de iOS. */
export const BORDE_VOLVER = 24;
/** Velocidad al mantener presionado un costado. */
export const VELOCIDAD_RAPIDA = 2;

export type Zona = "izquierda" | "centro" | "derecha";

/** Tercio de la pantalla donde se mantuvo presionado. */
export function zonaDeToque(x: number, ancho: number): Zona {
  if (ancho <= 0) return "centro";
  if (x < ancho / 3) return "izquierda";
  if (x > (ancho * 2) / 3) return "derecha";
  return "centro";
}

export interface EstadoReproductor {
  /** Pausa con el botón. */
  pausado: boolean;
  /** Mantiene presionado (centro o costado). */
  presionado: boolean;
  /** Hay una hoja abierta (Más, compartir…). */
  hojaAbierta: boolean;
  /** Lector de pantalla activo o «reducir movimiento» del sistema. */
  accesible: boolean;
}

/** Al terminar un video, ¿se pasa solo al siguiente? */
export function puedeAvanzar(e: EstadoReproductor): boolean {
  return !e.pausado && !e.presionado && !e.hojaAbierta && !e.accesible;
}

/** ¿Corre la cuenta para ocultar la información? (En pausa, con hoja o en modo accesible, no). */
export function puedeOcultarInfo(e: EstadoReproductor): boolean {
  return !e.pausado && !e.hojaAbierta && !e.accesible;
}

/** El video avanza (y su barra) mientras está visible y no está en pausa ni presionado en el centro. */
export function reproduce(activo: boolean, e: Pick<EstadoReproductor, "pausado" | "presionado">, zona: Zona | null): boolean {
  if (!activo || e.pausado) return false;
  return !(e.presionado && zona === "centro");
}

/** Velocidad efectiva: 2× solo mientras se mantiene un costado. */
export function velocidadDe(presionado: boolean, zona: Zona | null): 1 | 2 {
  return presionado && (zona === "izquierda" || zona === "derecha") ? VELOCIDAD_RAPIDA : 1;
}
