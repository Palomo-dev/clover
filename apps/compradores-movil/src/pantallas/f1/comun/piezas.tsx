/** Piezas que comparten las pantallas de comprar: textos cortos, reloj, reserva, punto en vivo y reglas del reproductor. */
import {
  fecha,
  miles,
  nombreLoteria,
  pesos,
  textoPorcentaje,
  temporizador,
  temporizadorHablado,
  VELOCIDAD_DOBLE,
  VELOCIDAD_LENTA,
  type Rifa,
  type VelocidadVideo,
} from "@clover/datos-compradores";
import * as Linking from "expo-linking";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, Share, Vibration, View } from "react-native";
import { SinTraducir } from "@/idiomas";
import { Icono, Logo, Texto, useTema } from "@/locales";
import { color, esquina, espacio, mono } from "@/tema";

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
  return `${textoPorcentaje(rifa.vendidos, rifa.cantidadBoletos)} vendido · ${miles(disponiblesDe(rifa))} disponibles`;
}

/** «Mira esta rifa en Clover: Moto Yamaha MT-03 2027. Boleto: $ 80.000. Sorteo: 15/01/2027, Lotería de Medellín.» */
export function textoCompartirRifa(rifa: Rifa): string {
  return `Mira esta rifa en Clover: ${rifa.nombre}. Boleto: ${pesos(rifa.precioBoleto, rifa.moneda)}. Sorteo: ${fecha(rifa.fechaSorteo)}, ${nombreLoteria(rifa.loteria)}.`;
}

/** Hoja de compartir del sistema con el texto y el enlace de la ficha. `true` si el teléfono dice que sí se compartió. */
export async function compartirRifa(rifa: Rifa): Promise<boolean> {
  const enlace = Linking.createURL(`/rifa/${rifa.id}`);
  try {
    const r = await Share.share({ message: `${textoCompartirRifa(rifa)} ${enlace}`, url: enlace, title: rifa.nombre });
    return r.action === Share.sharedAction;
  } catch {
    /* La persona cerró la hoja o el sistema no la ofrece: no hay nada que avisar. */
    return false;
  }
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

/* ---------- Indicador en vivo ---------- */

/** Punto Verde Trébol de 8 con pulso suave y su texto. Quieto con «reducir movimiento». */
export function IndicadorVivo({ texto, fuerte }: { texto: string; fuerte?: boolean }) {
  const [pulso] = useState(() => new Animated.Value(1));
  useAnimacionEnBucle(() =>
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulso, { toValue: 0.35, duration: 900, useNativeDriver: true }),
        Animated.timing(pulso, { toValue: 1, duration: 900, useNativeDriver: true }),
      ]),
    ),
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }} accessible accessibilityLabel={texto}>
      <Animated.View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color.protagonista, opacity: pulso }} />
      <Texto nivel={fuerte ? "pieFuerte" : "datoPie"} tono="2">
        {texto}
      </Texto>
    </View>
  );
}

function useAnimacionEnBucle(crear: () => Animated.CompositeAnimation) {
  const [animacion] = useState(crear);
  useEffect(() => {
    let vivo = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((reducido) => {
        if (vivo && !reducido) animacion.start();
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
      animacion.stop();
    };
  }, [animacion]);
}

/* ---------- Temporizador de reserva ---------- */

/** Franja con el tiempo que queda de la reserva. En el último minuto pasa a ámbar y lo dice. */
export function TemporizadorReserva({ numeros, segundos }: { numeros?: string[]; segundos: number }) {
  const urgente = segundos <= 60;
  const cuales = !numeros || numeros.length === 0 ? "tu reserva" : numeros.length === 1 ? `el ${numeros[0] ?? ""}` : `los ${listaConY(numeros)}`;
  return (
    <View
      accessible
      accessibilityLabel={`Guardamos ${cuales} por ${temporizadorHablado(segundos)}`}
      style={{
        minHeight: 56,
        flexDirection: "row",
        alignItems: "center",
        gap: espacio[3],
        paddingVertical: 10,
        paddingHorizontal: espacio[4],
        backgroundColor: urgente ? color.energia : color.reserva,
        ...esquina.tarjeta,
      }}
    >
      <Icono nombre={urgente ? "alerta" : "reloj"} tamano={20} color={color.estructura} />
      <Texto nivel="pieFuerte" style={{ flex: 1, color: color.estructura }} numberOfLines={2}>
        {urgente ? "Último minuto para pagar" : `Guardamos ${cuales}`}
      </Texto>
      <SinTraducir>
        <Texto style={{ ...mono, fontSize: 22, lineHeight: 27, color: color.estructura }}>{temporizador(segundos)}</Texto>
      </SinTraducir>
    </View>
  );
}

/* ---------- Símbolo que gira (cargando) ---------- */

/** Símbolo de Clover que gira despacio (solo para esperar). Quieto con «reducir movimiento». */
export function SimboloGirando({ tamano = 48, blanco }: { tamano?: number; blanco?: boolean }) {
  const [giro] = useState(() => new Animated.Value(0));
  useAnimacionEnBucle(() => Animated.loop(Animated.timing(giro, { toValue: 1, duration: 18000, easing: Easing.linear, useNativeDriver: true })));
  const rotar = giro.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  return (
    <Animated.View style={{ transform: [{ rotate: rotar }] }} importantForAccessibility="no-hide-descendants">
      <Logo nombre={blanco ? "simbolo_mono_blanco" : "simbolo_mono_negro"} ancho={tamano} />
    </Animated.View>
  );
}

/* ---------- Opción de una sola elección (hojas) ---------- */

/** Fila de 56 de una sola elección: la elegida en negrita y con visto bueno (no solo color). */
export function OpcionUnica({ texto, detalle, elegida, onPress, linea = true }: { texto: string; detalle?: string; elegida: boolean; onPress: () => void; linea?: boolean }) {
  const tema = useTema();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: elegida, selected: elegida }}
      accessibilityLabel={detalle ? `${texto}, ${detalle}` : texto}
      style={({ pressed }) => ({ minHeight: 56, flexDirection: "row", alignItems: "center", gap: espacio[3], borderBottomWidth: linea ? 1 : 0, borderBottomColor: tema.borde, opacity: pressed ? 0.6 : 1 })}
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
 * Pedido del usuario (01/12/2026 y 31/12/2026): avance automático e información que se oculta sola. Tocar el centro
 * pausa o sigue, la derecha va más rápido y la izquierda vuelve 5 s. Mantener presionado: el centro pausa, la derecha
 * va a 2× y la izquierda a 0,5×.
 */

/** La información se oculta a los 4 s de empezar cada video o de la última interacción. */
export const OCULTAR_INFO_MS = 4000;
/** Cuánto hay que mantener presionado para que cuente como «mantener» y no como toque. */
export const MANTENER_MS = 250;
/** Franja del borde izquierdo que no reacciona, para no pelear con el gesto de volver de iOS. */
export const BORDE_VOLVER = 24;
export type Zona = "izquierda" | "centro" | "derecha";

/** Tercio de la pantalla donde tocó. */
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

/** A qué velocidad va: la que eligió en «Más», o la del costado que mantiene presionado. */
export function velocidadDe(presionado: boolean, zona: Zona | null, elegida: VelocidadVideo = 1): number {
  if (!presionado || zona === "centro" || zona === null) return elegida;
  return zona === "derecha" ? VELOCIDAD_DOBLE : VELOCIDAD_LENTA;
}
