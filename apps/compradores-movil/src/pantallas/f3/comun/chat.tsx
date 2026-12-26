/**
 * Piezas de conversación (C25, C26, C28, C30, C31) sobre las burbujas compartidas: burbuja que se mantiene presionada,
 * mensaje de sistema, aviso de dato oculto y el marco con la caja de escribir flotando sobre el hilo.
 */
import { fecha, trozos } from "@clover/datos-compradores";
import { AvisoBloqueo, Burbuja as BurbujaBase, DatoOculto, DiaChat, Redactar, Vidrio } from "@clover/ui-movil";
import { useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, View, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Boton, Texto } from "@/locales";
import { espacio, margen } from "@/tema";

/** El texto con «teléfono oculto» y «enlace de pago oculto» en su lugar. */
const conOcultos = (texto: string) => trozos(texto).map((p, i) => (p.oculto ? <DatoOculto key={i}>{p.texto}</DatoOculto> : p.texto));

/** Burbuja: las tuyas en Trébol a la derecha; las demás, blancas a la izquierda. */
export function Burbuja({
  propia,
  autor,
  children,
  hora,
  pie,
  onLongPress,
  etiqueta,
}: {
  propia?: boolean;
  /** Quién escribe, en los grupos. */
  autor?: string;
  children: ReactNode;
  /** «10:38 · Visto». */
  hora?: string;
  pie?: ReactNode;
  onLongPress?: () => void;
  etiqueta?: string;
}) {
  return (
    <View style={{ alignItems: propia ? "flex-end" : "flex-start", gap: 6 }}>
      <Pressable
        onLongPress={onLongPress}
        delayLongPress={350}
        accessibilityRole={onLongPress ? "button" : undefined}
        accessibilityLabel={etiqueta}
        accessibilityHint={onLongPress ? "Mantén presionado para ver opciones" : undefined}
        style={{ maxWidth: "82%" }}
      >
        <BurbujaBase tipo={propia ? "propia" : "ajena"} hora={hora} autor={autor} style={{ maxWidth: "100%" }}>
          {typeof children === "string" ? conOcultos(children) : children}
        </BurbujaBase>
      </Pressable>
      {pie}
    </View>
  );
}

/** Aviso sobre un mensaje que no se envió o que se va a cambiar: la primera frase en negrita. */
export function AvisoBloqueoChat({ texto }: { texto: string }) {
  const i = texto.indexOf(". ");
  return <AvisoBloqueo titulo={i > 0 ? texto.slice(0, i + 1) : undefined}>{i > 0 ? texto.slice(i + 2) : texto}</AvisoBloqueo>;
}

/** «Hoy · 30/11/2026» o la fecha si no es de hoy. */
export function textoSeparador(iso: string, hoy: Date = new Date()): string {
  const f = fecha(iso);
  return f === fecha(hoy) ? `Hoy · ${f}` : f;
}

export function SeparadorFecha({ texto }: { texto: string }) {
  return <DiaChat>{texto}</DiaChat>;
}

export function MensajeSistema({ texto }: { texto: string }) {
  return (
    <View style={{ alignItems: "center", paddingHorizontal: espacio[5], paddingVertical: espacio[1] }} accessible accessibilityLabel={texto}>
      <Texto nivel="pie" tono="2" alineacion="center">
        {texto}
      </Texto>
    </View>
  );
}

/** El hilo pasa por detrás de lo que flota abajo; `hueco` es lo que debe dejar libre. */
export function MarcoHilo({ children, pie }: { children: (hueco: number) => ReactNode; pie: ReactNode }) {
  const [alto, setAlto] = useState(80);
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        {children(alto + espacio[2])}
        <View pointerEvents="box-none" onLayout={(e: LayoutChangeEvent) => setAlto(e.nativeEvent.layout.height)} style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
          {pie}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

/** Caja de escribir, con lo que vaya encima (sugerencias, avisos) y una línea debajo. */
export function BarraEscritura({
  valor,
  onCambio,
  onEnviar,
  marcador,
  onAdjuntar,
  onDetener,
  arriba,
  abajo,
}: {
  valor: string;
  onCambio: (t: string) => void;
  onEnviar: () => void;
  marcador: string;
  onAdjuntar?: () => void;
  /** Con esta función, en vez de enviar aparece «Detener». */
  onDetener?: () => void;
  arriba?: ReactNode;
  abajo?: string;
}) {
  const { bottom } = useSafeAreaInsets();
  return (
    <>
      {arriba}
      <Redactar
        valor={valor}
        alCambiar={onCambio}
        alEnviar={onEnviar}
        marcador={marcador}
        alAdjuntar={onAdjuntar}
        alDetener={onDetener}
        style={{ marginBottom: abajo ? espacio[1] : Math.max(bottom, espacio[3]) }}
      />
      {abajo ? (
        <Texto nivel="pie" tono="2" alineacion="center" style={{ paddingHorizontal: margen, paddingBottom: Math.max(bottom, espacio[2]) }}>
          {abajo}
        </Texto>
      ) : null}
    </>
  );
}

/** En lugar de la caja de escribir, cuando ya no se puede (bloqueo, fuera del grupo…). */
export function BarraReemplazada({ texto, accion }: { texto: string; accion?: { texto: string; onPress: () => void } }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View accessibilityLiveRegion="polite">
      <Vidrio forma="bandeja" style={{ paddingHorizontal: margen, paddingTop: espacio[4], paddingBottom: Math.max(bottom, espacio[4]), gap: espacio[3] }}>
        <Texto alineacion="center">{texto}</Texto>
        {accion ? (
          <Boton bloque variante="secundario" onPress={accion.onPress}>
            {accion.texto}
          </Boton>
        ) : null}
      </Vidrio>
    </View>
  );
}

/**
 * Copia al portapapeles. En web usa el del navegador; en el teléfono hace falta `expo-clipboard`,
 * que no está en las dependencias de la app. Devuelve si se pudo.
 */
export async function copiarTexto(texto: string): Promise<boolean> {
  const nav = (globalThis as { navigator?: { clipboard?: { writeText?: (t: string) => Promise<void> } } }).navigator;
  try {
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(texto);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}
