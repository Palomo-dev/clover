/**
 * Piezas de conversación de Mensajes, sobre las compartidas de chat: burbujas, dato oculto con su aviso, tarjeta de la
 * rifa, sugerencias del asistente, caja de escribir que flota sobre el hilo y el aviso negro con «Deshacer».
 * El asistente siempre se ve con su símbolo y las palabras «Inteligencia artificial».
 */
import { Avatar, Burbuja as BurbujaBase, DiaChat, InsigniaVerificado, Notificacion, Redactar, Vidrio } from "@clover/ui-movil";
import { Fragment, useCallback, useEffect, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View, type LayoutChangeEvent, type TextStyle, type ViewStyle } from "react-native";
import { Pressable, VistaConEtiqueta } from "@clover/ui-movil";
import { useZonaAbajo } from "@/navegacion/visibilidad";
import type { AvisoOcultado, Rifa } from "@clover/datos-rifadores";
import { Boton, Enlace, Esqueleto, Icono, Logo, MiniaturaDePremio, SelloGarantias, Tarjeta, Texto, useHuecoInferior, useTema, type NombreIcono } from "@/locales";
import { claro, color, espacio, esquina, estiloFamilia, margen, medida, radio, sombra } from "@/tema";
import { AVISOS_CHAT, TEXTO_OCULTO, textoPlano, type Parte } from "./ocultos";

/** Una burbuja nunca pasa de este ancho: queda aire del lado de la otra persona. */
const ANCHO_BURBUJA = 284;

/** 13/18 del tablero: la firma del asistente. */
const firma: TextStyle = { ...estiloFamilia(600), fontSize: 13, lineHeight: 18 };

/** Iniciales de un alias: «laura.r» → «LR», «juanca88» → «JU». */
export const iniciales = (alias: string): string => {
  const partes = alias
    .replace(/[^a-záéíóúñü.\s_]/gi, "")
    .split(/[.\s_]+/)
    .filter((p) => p && !/^(de|del|la|las|los|y)$/i.test(p));
  const letras = partes.length > 1 ? partes.slice(0, 2).map((p) => p[0]).join("") : (partes[0] ?? alias).slice(0, 2);
  return letras.toUpperCase();
};

// ---------------------------------------------------------------- Asistente

/** El trébol sobre un círculo negro: así se ve siempre el asistente. */
export function LogoAsistente({ tamano = 24 }: { tamano?: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: tamano, height: tamano, borderRadius: tamano / 2, backgroundColor: color.estructura, alignItems: "center", justifyContent: "center" }}
    >
      <Logo variante="simbolo" negativo ancho={Math.round(tamano * 0.72)} />
    </View>
  );
}

/** «(símbolo) Asistente · Inteligencia artificial», con un enlace a la derecha si hace falta. */
export function FirmaAsistente({ texto = "Asistente · Inteligencia artificial", tamano = 24, enlace }: { texto?: string; tamano?: number; enlace?: { texto: string; etiqueta?: string; onPress: () => void } }) {
  return (
    <View style={estilos.firma}>
      <LogoAsistente tamano={tamano} />
      <Texto tono="verde" style={[firma, { flex: 1 }]}>
        {texto}
      </Texto>
      {enlace ? (
        <Enlace enFila etiqueta={enlace.etiqueta} onPress={enlace.onPress}>
          {enlace.texto}
        </Enlace>
      ) : null}
    </View>
  );
}

/** Lo que propone el asistente fuera del chat, en una tarjeta blanca con su firma. */
export function TarjetaAsistente({ titulo, children }: { titulo?: string; children: ReactNode }) {
  return (
    <Tarjeta style={{ padding: 18 }}>
      <FirmaAsistente texto={titulo} tamano={26} />
      {children}
    </Tarjeta>
  );
}

// ---------------------------------------------------------------- Datos ocultos y avisos

/** Píldora en lugar de un teléfono o un enlace de pago. */
export function FragmentoOculto({ aviso, texto = TEXTO_OCULTO[aviso] }: { aviso: AvisoOcultado; texto?: string }) {
  return (
    <VistaConEtiqueta style={estilos.oculto} accessibilityLabel={`${texto}, bloqueado por seguridad`}>
      <Icono nombre="ojo-tachado" tamano={16} color={claro.textoSecundario} />
      <Texto tono="verde" style={firma}>
        {texto}
      </Texto>
    </VistaConEtiqueta>
  );
}

/** Debajo del mensaje: por qué falta un pedazo. Lo ven las dos personas; en lo tuyo dice que la otra no lo ve. */
export function AvisoBloqueo({ aviso, texto, propio }: { aviso: AvisoOcultado; texto?: string; propio?: boolean }) {
  return (
    <View style={[estilos.avisoOculto, propio ? { alignSelf: "flex-end" } : null]} accessibilityLiveRegion="polite">
      <View style={{ flexShrink: 0 }}>
        <Icono nombre="candado" tamano={16} color={claro.textoSecundario} />
      </View>
      <Texto nivel="datoPie" tono="secundario" style={{ flexShrink: 1 }}>
        {texto ?? AVISOS_CHAT[aviso]}
      </Texto>
    </View>
  );
}

/** Frase centrada al empezar el hilo. */
export function NotaHilo({ children }: { children: string }) {
  return (
    <Texto nivel="datoPie" tono="secundario" centrado style={{ alignSelf: "center", maxWidth: 310 }}>
      {children}
    </Texto>
  );
}

export function SeparadorFecha({ texto }: { texto: string }) {
  return <DiaChat>{texto}</DiaChat>;
}

/** «No se envió. Toca para reintentar», debajo de lo tuyo. */
export function ErrorEnvio({ onReintentar }: { onReintentar?: () => void }) {
  return (
    <Pressable onPress={onReintentar} accessibilityRole="button" accessibilityLabel="No se envió. Toca para reintentar" style={({ pressed }) => [estilos.errorEnvio, pressed ? { opacity: 0.6 } : null]}>
      <Icono nombre="alerta" tamano={16} color={claro.alertaTexto} />
      <Texto nivel="pieFuerte" tono="error">
        No se envió. Toca para reintentar
      </Texto>
    </Pressable>
  );
}

// ---------------------------------------------------------------- Burbujas

export type TipoBurbuja = "propia" | "ajena" | "automatica";

function Contenido({ partes, tinta }: { partes: readonly Parte[]; tinta?: string }) {
  return (
    <View style={estilos.contenido}>
      {partes.map((p, i) =>
        p.tipo === "texto" ? (
          p.texto.trim() ? (
            <Texto key={i} style={[estilos.mensaje, tinta ? { color: tinta } : null]}>
              {p.texto.trim()}
            </Texto>
          ) : null
        ) : (
          <FragmentoOculto key={i} aviso={p.aviso} texto={p.texto} />
        ),
      )}
    </View>
  );
}

/** Lo tuyo en Trébol a la derecha; lo demás, blanco a la izquierda; la respuesta automática, en Menta y firmada. */
export function Burbuja({
  tipo,
  partes,
  hora,
  autor,
  fotoAutor,
  foto,
  leido,
  pie,
  error,
  onReintentar,
}: {
  tipo: TipoBurbuja;
  partes: readonly Parte[];
  hora?: string;
  /** Quién escribe, en los grupos. */
  autor?: string;
  fotoAutor?: string;
  /** Una foto adjunta (`uri`). */
  foto?: ReactNode;
  leido?: boolean;
  /** «Enviado», debajo del último. */
  pie?: string;
  error?: boolean;
  onReintentar?: () => void;
}) {
  const derecha = tipo !== "ajena";
  const quien = tipo === "propia" ? "Tú" : tipo === "automatica" ? "Respuesta automática, inteligencia artificial" : (autor ?? "Comprador");
  const oculto = partes.some((p) => p.tipo === "oculto");
  const cuerpo = (
    <VistaConEtiqueta accessible accessibilityLabel={`${quien}${hora ? `, ${hora}` : ""}: ${foto ? "foto. " : ""}${textoPlano(partes)}`} style={{ maxWidth: ANCHO_BURBUJA, flexShrink: 1 }}>
      {tipo === "automatica" ? (
        <View style={estilos.automatica}>
          <View style={[estilos.firma, { gap: 6 }]}>
            <LogoAsistente tamano={20} />
            <Texto nivel="rotulo" tono="verde">
              Respuesta automática · IA
            </Texto>
          </View>
          <Contenido partes={partes} tinta={color.sobreEnergia} />
          {hora ? (
            <Texto nivel="datoPie" tono="verde" style={{ alignSelf: "flex-end" }}>
              {hora}
            </Texto>
          ) : null}
        </View>
      ) : (
        <BurbujaBase tipo={tipo} hora={hora} style={{ maxWidth: "100%" }}>
          {foto ?? null}
          {oculto ? (
            <View style={{ marginTop: -espacio[2] }}>
              <Contenido partes={partes} />
            </View>
          ) : (
            textoPlano(partes)
          )}
        </BurbujaBase>
      )}
    </VistaConEtiqueta>
  );
  return (
    <View style={{ alignItems: derecha ? "flex-end" : "flex-start", gap: 6 }}>
      {autor && tipo === "ajena" ? (
        <View style={{ gap: 4 }}>
          <Texto nivel="rotulo" tono="secundario" style={{ marginLeft: 44 }}>
            {autor}
          </Texto>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: espacio[2], maxWidth: ANCHO_BURBUJA + 40 }}>
            <Avatar nombre={autor} iniciales={iniciales(autor)} imagen={fotoAutor} tamano={32} decorativo />
            {cuerpo}
          </View>
        </View>
      ) : (
        cuerpo
      )}
      {error ? <ErrorEnvio onReintentar={onReintentar} /> : pie || leido ? (
        <Texto nivel="datoPie" tono="secundario">
          {pie ?? "Leído"}
        </Texto>
      ) : null}
    </View>
  );
}

/** El hilo mientras carga: cinco bloques a un lado y al otro. */
export function BurbujasEsqueleto() {
  return (
    <VistaConEtiqueta style={{ gap: 14 }} accessibilityLabel="Cargando la conversación" accessibilityRole="progressbar">
      {([60, 70, 48, 66, 55] as const).map((ancho, i) => (
        <Esqueleto key={ancho} alto={58} ancho={`${ancho}%`} style={{ alignSelf: i % 2 ? "flex-end" : "flex-start", borderRadius: 20, borderTopRightRadius: 20 }} />
      ))}
    </VistaConEtiqueta>
  );
}

// ---------------------------------------------------------------- Tarjeta de la rifa

/** De qué rifa se habla. Abre su panel. */
export function TarjetaRifaChat({ rifa, onPress }: { rifa: Rifa; onPress: () => void }) {
  return (
    <Tarjeta onPress={onPress} etiqueta={`${rifa.titulo}. Abrir el panel de la rifa`} style={estilos.tarjetaRifa}>
      <MiniaturaDePremio premio={rifa.premio} tono="pino" lado={44} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto nivel="h3" accessibilityRole="text" numberOfLines={2} style={{ fontSize: 15, lineHeight: 20 }}>
          {rifa.titulo}
        </Texto>
        <SelloGarantias nivel={rifa.autorizacion ? "cinco" : "verificada"} resolucion={rifa.autorizacion} transparente />
      </View>
      <Icono nombre="adelante" tamano={20} color={claro.textoTerciario} />
    </Tarjeta>
  );
}

// ---------------------------------------------------------------- Sugerencias del asistente

/** Respuesta sugerida: tocarla la pone en la caja de escribir. No envía nada. */
export function ChipSugerido({ texto, onPress, bloque }: { texto: string; onPress: () => void; bloque?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Respuesta sugerida por el asistente: ${texto}`}
      accessibilityHint="La pone en el campo de escritura. No envía nada."
      style={({ pressed }) => [estilos.chip, bloque ? { width: "100%" } : null, pressed ? { backgroundColor: color.energiaHundida } : null]}
    >
      <Texto nivel="pieFuerte" tono="verde" style={{ lineHeight: 19 }}>
        {texto}
      </Texto>
    </Pressable>
  );
}

export function FilaSugerencias({ sugerencias, cargando, onElegir, onOcultar }: { sugerencias: readonly string[]; cargando?: boolean; onElegir: (texto: string) => void; onOcultar: () => void }) {
  return (
    <View style={{ gap: 10 }}>
      <FirmaAsistente
        tamano={22}
        texto={cargando ? "El asistente está pensando…" : "Sugerencias · Inteligencia artificial"}
        enlace={cargando ? undefined : { texto: "Ocultar", etiqueta: "Ocultar las sugerencias", onPress: onOcultar }}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -margen, flexGrow: 0 }} contentContainerStyle={{ gap: espacio[2], paddingHorizontal: margen }}>
        {cargando
          ? [230, 230].map((ancho, i) => <Esqueleto key={i} ancho={ancho} alto={76} style={estilos.formaChip} />)
          : sugerencias.map((s) => <ChipSugerido key={s} texto={s} onPress={() => onElegir(s)} />)}
      </ScrollView>
    </View>
  );
}

/** Las sugerencias escondidas: una píldora que las devuelve. */
export function PildoraSugerencias({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Ver las sugerencias del asistente" hitSlop={4} style={({ pressed }) => [estilos.pildora, { backgroundColor: pressed ? color.energiaHundida : color.energia }]}>
      <LogoAsistente tamano={24} />
      <Texto tono="verde" style={firma}>
        Sugerencias · Inteligencia artificial
      </Texto>
    </Pressable>
  );
}

/** El texto vino del asistente: se revisa antes de enviar o publicar. */
export function LineaSugerido({ onQuitar, para = "enviar" }: { onQuitar: () => void; para?: "enviar" | "publicar" }) {
  return <FirmaAsistente tamano={22} texto={`Texto sugerido. Revísalo antes de ${para}.`} enlace={{ texto: "Quitar", etiqueta: "Quitar el texto sugerido", onPress: onQuitar }} />;
}

/** Píldoras Menta con lo que se le puede pedir al asistente. */
export function ChipsAsistente({ opciones, onElegir }: { opciones: readonly { texto: string; clave: string }[]; onElegir: (clave: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: espacio[2], paddingHorizontal: margen }}>
      {opciones.map((o) => (
        <Pressable
          key={o.clave}
          onPress={() => onElegir(o.clave)}
          accessibilityRole="button"
          accessibilityLabel={`Pedirle al asistente: ${o.texto}`}
          hitSlop={{ top: 2, bottom: 2 }}
          style={({ pressed }) => [estilos.chipAsistente, { backgroundColor: pressed ? color.energiaHundida : color.energia }]}
        >
          <Texto nivel="pieFuerte" tono="verde">
            {o.texto}
          </Texto>
        </Pressable>
      ))}
    </ScrollView>
  );
}

// ---------------------------------------------------------------- Hilo y caja de escribir

/** El hilo pasa por detrás de lo que flota abajo; `hueco` es lo que debe dejar libre al final. */
export function MarcoHilo({ children, pie, aviso }: { children: (hueco: number) => ReactNode; pie: ReactNode; aviso?: (abajo: number) => ReactNode }) {
  const [alto, setAlto] = useState(80);
  return (
    <View style={{ flex: 1 }}>
      {children(alto + espacio[3])}
      <View pointerEvents="box-none" onLayout={(e: LayoutChangeEvent) => setAlto(e.nativeEvent.layout.height)} style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.desvanecido]} />
        {pie}
      </View>
      {aviso?.(alto + espacio[2])}
    </View>
  );
}

/** Caja de escribir de vidrio, con lo que vaya encima y una línea debajo. */
export function BarraEscritura({
  valor,
  onCambio,
  onEnviar,
  marcador = "Escribe un mensaje",
  onAdjuntar,
  deshabilitado,
  arriba,
  abajo,
}: {
  valor: string;
  onCambio: (t: string) => void;
  onEnviar: () => void;
  marcador?: string;
  onAdjuntar?: () => void;
  deshabilitado?: boolean;
  arriba?: ReactNode;
  abajo?: string;
}) {
  const bottom = useZonaAbajo();
  return (
    <>
      {arriba}
      <Redactar
        valor={valor}
        alCambiar={onCambio}
        alEnviar={onEnviar}
        marcador={marcador}
        alAdjuntar={onAdjuntar}
        deshabilitado={deshabilitado}
        style={{ marginBottom: abajo ? espacio[2] : Math.max(bottom, espacio[3]) }}
      />
      {abajo ? (
        <Texto nivel="datoPie" tono="secundario" centrado style={{ fontSize: 11, lineHeight: 14, paddingHorizontal: margen, paddingBottom: Math.max(bottom, espacio[2]) }}>
          {abajo}
        </Texto>
      ) : null}
    </>
  );
}

/** En lugar de la caja de escribir, cuando ya no se puede (bloqueo, canal cerrado). */
export function BarraReemplazada({ texto, accion }: { texto: string; accion?: { texto: string; onPress: () => void } }) {
  const bottom = useZonaAbajo();
  return (
    <View accessibilityLiveRegion="polite">
      <Vidrio forma="bandeja" style={{ paddingHorizontal: margen, paddingTop: espacio[4], paddingBottom: Math.max(bottom, espacio[4]), gap: espacio[3] }}>
        <Texto nivel="cuerpoFuerte" centrado style={{ fontSize: 15, lineHeight: 21 }}>
          {texto}
        </Texto>
        {accion ? <Boton bloque texto={accion.texto} onPress={accion.onPress} /> : null}
      </Vidrio>
    </View>
  );
}

/** Tarjeta que flota sobre la caja de escribir y pide decidir antes de enviar. */
export function TarjetaFlotante({ icono, titulo, texto, children }: { icono: NombreIcono; titulo: string; texto: string; children: ReactNode }) {
  return (
    <View accessibilityLiveRegion="polite" style={[estilos.flotante, sombra.flotante]}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Icono nombre={icono} tamano={20} color={claro.textoSecundario} />
        <View style={{ flex: 1, gap: 2 }}>
          <Texto nivel="h3" style={{ fontSize: 16 }}>
            {titulo}
          </Texto>
          <Texto nivel="pie" tono="secundario">
            {texto}
          </Texto>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>{children}</View>
    </View>
  );
}

// ---------------------------------------------------------------- Aviso negro

export interface AvisoNegro {
  texto: string;
  icono?: NombreIcono;
  deshacer?: () => void;
}

/** Un aviso a la vez, cinco segundos. */
export function useAviso() {
  const [aviso, setAviso] = useState<AvisoNegro | null>(null);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 5000);
    return () => clearTimeout(t);
  }, [aviso]);
  const mostrar = useCallback((texto: string, extra: Omit<AvisoNegro, "texto"> = {}) => setAviso({ texto, ...extra }), []);
  const cerrar = useCallback(() => setAviso(null), []);
  return { aviso, mostrar, cerrar };
}

/** Va en `encima` de `Pantalla`, o en `aviso` del hilo con su altura. */
export function AvisoAbajo({ aviso, onCerrar, abajo }: { aviso: AvisoNegro | null; onCerrar: () => void; abajo?: number }) {
  const hueco = useHuecoInferior();
  if (!aviso) return null;
  const { texto, icono = "check", deshacer } = aviso;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: margen, right: margen, bottom: abajo ?? hueco + espacio[3] }}>
      <Notificacion
        icono={icono}
        accion={
          deshacer ? (
            <Enlace
              enFila
              onPress={() => {
                onCerrar();
                deshacer();
              }}
            >
              Deshacer
            </Enlace>
          ) : undefined
        }
      >
        {texto}
      </Notificacion>
    </View>
  );
}

// ---------------------------------------------------------------- Filas que se marcan

/** Fila de una lista donde se elige una sola, con el círculo a la derecha. */
export function FilaRadio({ marcada, titulo, detalle, onPress }: { marcada: boolean; titulo: string; detalle?: string; onPress: () => void }) {
  const tema = useTema();
  return (
    <Pressable
      onPress={onPress}
      role="radio"
      aria-checked={marcada}
      accessibilityState={{ checked: marcada }}
      accessibilityLabel={detalle ? `${titulo}, ${detalle}` : titulo}
      style={({ pressed }) => [estilos.filaRadio, pressed ? { opacity: 0.7 } : null]}
    >
      <View style={{ flex: 1 }}>
        <Texto nivel="cuerpoFuerte">{titulo}</Texto>
        {detalle ? (
          <Texto nivel="pie" tono="secundario">
            {detalle}
          </Texto>
        ) : null}
      </View>
      <View style={[estilos.radio, marcada ? { borderWidth: 7, borderColor: tema.accion } : { borderWidth: 2, borderColor: tema.bordeCampo }]} />
    </Pressable>
  );
}

/** «Motos del Valle S.A.S. ✓» con su avatar, la fecha debajo y algo a la derecha. */
export function Firmante({ nombre, verificado, detalle, izquierda, derecha, tamano = 40 }: { nombre: string; verificado?: boolean; detalle?: string; izquierda?: ReactNode; derecha?: ReactNode; tamano?: 32 | 40 }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      {izquierda ?? <Avatar nombre={nombre} rifador tamano={tamano} decorativo />}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <Texto nivel="cuerpoFuerte" numberOfLines={1} style={{ fontSize: 15, lineHeight: 20, flexShrink: 1 }}>
            {nombre}
          </Texto>
          {verificado ? <InsigniaVerificado tamano={16} /> : null}
        </View>
        {detalle ? (
          <Texto nivel="datoPie" tono="secundario">
            {detalle}
          </Texto>
        ) : null}
      </View>
      {derecha}
    </View>
  );
}

/** Texto con lo buscado sobre Menta. */
export function Resaltado({ texto, termino }: { texto: string; termino?: string }) {
  const t = termino?.trim().toLowerCase();
  const i = t ? texto.toLowerCase().indexOf(t) : -1;
  if (!t || i < 0) return <Fragment>{texto}</Fragment>;
  return (
    <>
      {texto.slice(0, i)}
      <Texto style={[{ fontSize: undefined, lineHeight: undefined, fontFamily: undefined }, { backgroundColor: color.energia }]}>{texto.slice(i, i + t.length)}</Texto>
      {texto.slice(i + t.length)}
    </>
  );
}

const estilos = StyleSheet.create({
  firma: { flexDirection: "row", alignItems: "center", gap: espacio[2] },
  oculto: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: radio.pildora, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: claro.superficieHundida },
  avisoOculto: { flexDirection: "row", gap: 6, maxWidth: 300, paddingHorizontal: 6 },
  errorEnvio: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: medida.areaTactil },
  contenido: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 5, rowGap: 2 },
  mensaje: { ...estiloFamilia(500), fontSize: 15, lineHeight: 21 },
  automatica: { maxWidth: 290, paddingTop: 12, paddingBottom: 10, paddingHorizontal: 16, gap: 4, borderRadius: 20, borderBottomRightRadius: 0, backgroundColor: color.energia },
  tarjetaRifa: { flexDirection: "row", alignItems: "center", paddingVertical: 10, paddingHorizontal: 12 },
  chip: { width: 236, paddingVertical: 12, paddingHorizontal: 14, minHeight: medida.areaTactil, borderRadius: 18, borderTopRightRadius: 0, backgroundColor: color.energia },
  formaChip: { borderRadius: 18, borderTopRightRadius: 0 },
  pildora: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: espacio[2], height: 44, paddingLeft: 10, paddingRight: 16, borderRadius: 22 },
  chipAsistente: { height: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: "center" },
  // El fondo de la página sube desvanecido detrás de lo que flota: lo escrito ahí siempre se lee.
  desvanecido: { backgroundImage: `linear-gradient(to bottom, ${claro.pagina}00, ${claro.pagina} 28px)` } as ViewStyle,
  flotante: { ...esquina.tarjeta, marginHorizontal: espacio[3], padding: espacio[4], gap: 14, backgroundColor: claro.superficieElevada },
  filaRadio: { flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 64, paddingVertical: 10 },
  radio: { width: 24, height: 24, borderRadius: 12, backgroundColor: color.lienzo },
});
