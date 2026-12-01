/**
 * Piezas de conversación (C25, C26, C28, C30, C31): burbuja, dato oculto, aviso de bloqueo,
 * separador de fecha, mensaje de sistema y barra de escritura pegada al teclado.
 */
import { fecha, trozos } from "@clover/datos-compradores";
import { useState, type ReactNode } from "react";
import { Platform, Pressable, TextInput, View } from "react-native";
import { Boton, BotonIcono, Icono, Texto, useTema } from "@/locales";
import { color, espacio, estilosTexto, fuente, margen, radio } from "@/tema";

/** Texto con «teléfono oculto» y «enlace de pago oculto» en mono sobre Gris 200 (sin corchetes). */
export function TextoConOcultos({ texto, propio }: { texto: string; propio?: boolean }) {
  const partes = trozos(texto);
  return (
    <Texto style={{ color: propio ? color.papel : color.tinta }}>
      {partes.map((p, i) =>
        p.oculto ? (
          <Texto key={i} nivel="datoPie" style={{ backgroundColor: color.neutro[200], color: color.tinta, fontFamily: fuente.mono }}>
            {` ${p.texto} `}
          </Texto>
        ) : (
          p.texto
        ),
      )}
    </Texto>
  );
}

/** Burbuja: propias en Tinta a la derecha; de otros en Gris 100 a la izquierda. */
export function Burbuja({
  propia,
  children,
  hora,
  pie,
  conBorde,
  ancho = "80%",
  onLongPress,
  etiqueta,
}: {
  propia?: boolean;
  children: ReactNode;
  hora?: string;
  pie?: ReactNode;
  conBorde?: boolean;
  ancho?: `${number}%`;
  onLongPress?: () => void;
  etiqueta?: string;
}) {
  const tema = useTema();
  const fondo = propia ? color.tinta : conBorde ? tema.fondo : color.neutro[100];
  return (
    <View style={{ alignItems: propia ? "flex-end" : "flex-start", gap: 4 }}>
      <Pressable
        onLongPress={onLongPress}
        delayLongPress={350}
        accessibilityRole={onLongPress ? "button" : undefined}
        accessibilityLabel={etiqueta}
        accessibilityHint={onLongPress ? "Mantén presionado para ver opciones" : undefined}
        style={{
          maxWidth: ancho,
          backgroundColor: fondo,
          borderWidth: conBorde ? 1 : 0,
          borderColor: color.neutro[200],
          paddingHorizontal: espacio[4],
          paddingVertical: espacio[3],
          gap: 4,
          borderRadius: 16,
          borderTopRightRadius: propia ? 0 : 16,
          borderTopLeftRadius: propia ? 16 : 0,
        }}
      >
        {typeof children === "string" ? <TextoConOcultos texto={children} propio={propia} /> : children}
        {hora ? (
          <Texto nivel="datoPie" alineacion="right" style={{ color: propia ? color.neutro[300] : color.neutro[600] }}>
            {hora}
          </Texto>
        ) : null}
      </Pressable>
      {pie}
    </View>
  );
}

/** Aviso de bloqueo en chat: fila Gris 50, candado, primera oración en negrita, acciones opcionales. */
export function AvisoBloqueoChat({ texto, acciones }: { texto: string; acciones?: ReactNode }) {
  const i = texto.indexOf(". ");
  const primera = i > 0 ? texto.slice(0, i + 1) : texto;
  const resto = i > 0 ? texto.slice(i + 1) : "";
  return (
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: color.neutro[50], borderWidth: 1, borderColor: color.neutro[200], borderRadius: 8, padding: espacio[3], gap: espacio[2] }}>
      <View style={{ flexDirection: "row", gap: espacio[2] }}>
        <View style={{ paddingTop: 2 }}>
          <Icono nombre="candado" tamano={16} />
        </View>
        <Texto style={{ flex: 1 }}>
          <Texto nivel="cuerpoFuerte">{primera}</Texto>
          {resto}
        </Texto>
      </View>
      {acciones ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2], marginLeft: espacio[5] }}>{acciones}</View> : null}
    </View>
  );
}

/** «Hoy · 30/11/2026» o la fecha si no es de hoy. */
export function textoSeparador(iso: string, hoy: Date = new Date()): string {
  const f = fecha(iso);
  return f === fecha(hoy) ? `Hoy · ${f}` : f;
}

export function SeparadorFecha({ texto }: { texto: string }) {
  return (
    <View style={{ alignItems: "center", paddingVertical: espacio[2] }}>
      <Texto nivel="datoPie" tono="2">
        {texto}
      </Texto>
    </View>
  );
}

export function MensajeSistema({ texto }: { texto: string }) {
  return (
    <View style={{ alignItems: "center", paddingHorizontal: espacio[5] }} accessible accessibilityLabel={texto}>
      <Texto nivel="pie" tono="2" alineacion="center">
        {texto}
      </Texto>
    </View>
  );
}

/** Barra de escritura: más (adjuntar) · campo que crece hasta 5 líneas · enviar (Tinta; inactivo sin texto). */
export function BarraEscritura({
  valor,
  onCambio,
  onEnviar,
  marcador,
  onAdjuntar,
  deshabilitado,
  pensando,
  onDetener,
  arriba,
  abajo,
}: {
  valor: string;
  onCambio: (t: string) => void;
  onEnviar: () => void;
  marcador: string;
  onAdjuntar?: () => void;
  deshabilitado?: boolean;
  pensando?: boolean;
  onDetener?: () => void;
  arriba?: ReactNode;
  abajo?: ReactNode;
}) {
  const tema = useTema();
  const [alto, setAlto] = useState(24);
  const hayTexto = valor.trim().length > 0;
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: tema.linea, backgroundColor: tema.fondo }}>
      {arriba}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: espacio[1], paddingHorizontal: espacio[1], paddingVertical: espacio[2] }}>
        {onAdjuntar ? <BotonIcono icono="mas" etiqueta="Adjuntar" onPress={onAdjuntar} deshabilitado={deshabilitado} /> : <View style={{ width: espacio[3] }} />}
        <View style={{ flex: 1, minHeight: 48, justifyContent: "center", borderWidth: 1, borderColor: tema.lineaControl, borderRadius: radio.pildora, paddingHorizontal: espacio[4], backgroundColor: deshabilitado ? tema.superficie : tema.fondo }}>
          <TextInput
            value={valor}
            onChangeText={onCambio}
            editable={!deshabilitado}
            placeholder={marcador}
            placeholderTextColor={tema.texto2}
            accessibilityLabel={marcador}
            multiline
            numberOfLines={1}
            onContentSizeChange={(e) => setAlto(Math.min(5 * 24, Math.max(24, e.nativeEvent.contentSize.height)))}
            style={[estilosTexto.cuerpo, { color: tema.texto, paddingVertical: Platform.OS === "web" ? 12 : 10, height: Platform.OS === "web" ? undefined : Math.max(24, alto) + 20, maxHeight: 5 * 24 + 20 }]}
          />
        </View>
        {pensando ? (
          <BotonIcono icono="pausa" etiqueta="Detener" variante="tinta" onPress={onDetener} />
        ) : (
          <BotonIcono icono="enviar" etiqueta="Enviar" variante={hayTexto && !deshabilitado ? "tinta" : "relleno"} deshabilitado={!hayTexto || deshabilitado} onPress={onEnviar} />
        )}
      </View>
      {abajo}
    </View>
  );
}

/** Barra reemplazada (bloqueado, fuera del grupo…). */
export function BarraReemplazada({ texto, accion }: { texto: string; accion?: { texto: string; onPress: () => void } }) {
  const tema = useTema();
  return (
    <View accessibilityLiveRegion="polite" style={{ borderTopWidth: 1, borderTopColor: tema.linea, paddingHorizontal: margen, paddingVertical: espacio[3], gap: espacio[1], alignItems: "center" }}>
      <Texto tono="2" alineacion="center">
        {texto}
      </Texto>
      {accion ? (
        <Boton variante="texto" onPress={accion.onPress}>
          {accion.texto}
        </Boton>
      ) : null}
    </View>
  );
}

/**
 * Copia al portapapeles. En web usa el del navegador; en el teléfono hace falta `expo-clipboard`,
 * que no está en las dependencias de la app (ver informe). Devuelve si se pudo.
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
