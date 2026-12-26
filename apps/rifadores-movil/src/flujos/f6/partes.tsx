/**
 * Piezas del flujo 6 (R14 a R17) que se arman con las compartidas: el encabezado de la rifa, las cuatro pestañas del
 * panel, la píldora del enlace, el aviso emergente con su reloj, la cuenta regresiva y las filas de un desglose.
 */
import { formatearFecha, formatearPesos, type PedidoDescarga, type RepositorioRifadores, type Rifa } from "@clover/datos-rifadores";
import { useCallback, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { BackHandler, Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useBajar } from "@/datos/documentos";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { AvisoEmergente, Boton, Esqueleto, Icono, MiniaturaPremio, Texto, type NombreIcono, type Pasos, type TonoMiniatura } from "@/locales";
import { MosaicoCombo } from "@/flujos/combo/piezas";
import { claro, color, espacio, radio, sombra } from "@/tema";

// ---------------------------------------------------------------- La rifa, arriba

/** Miniatura del premio, nombre, sorteo y precio, y en qué va. */
export function EncabezadoRifa({ rifa, estado, detalle, tono = "pino", lado = 64 }: { rifa: Rifa; estado?: string; detalle?: string; tono?: TonoMiniatura; lado?: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
      {rifa.combo ? <MosaicoCombo premios={rifa.combo.premios} alto={lado} style={{ width: lado }} /> : <MiniaturaPremio categoria={rifa.premio.categoria} tono={tono} lado={lado} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texto nivel="h3">{rifa.titulo}</Texto>
        <Texto nivel="pie" tono="secundario">
          {detalle ?? `Sortea el ${formatearFecha(rifa.fechaSorteo)} · ${formatearPesos(rifa.precio)}`}
        </Texto>
        {estado ? <Texto nivel="pieFuerte">{estado}</Texto> : null}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- Pestañas

/**
 * Cuatro pestañas en una línea a 390. El `Segmentado` compartido reparte en partes iguales y con cuatro nombres
 * «Compradores» no cabe; aquí cada una mide lo que pide su texto. Mismo papel y mismos estados para el lector.
 */
export function PestanasRifa<T extends string>({ opciones, valor, onCambiar, etiqueta }: { opciones: readonly { valor: T; texto: string }[]; valor: T; onCambiar: (v: T) => void; etiqueta: string }) {
  return (
    <View role="tablist" accessibilityRole="tablist" accessibilityLabel={etiqueta} style={estilos.riel}>
      {opciones.map((o) => {
        const activa = o.valor === valor;
        return (
          <Pressable
            key={o.valor}
            role="tab"
            accessibilityRole="tab"
            accessibilityState={{ selected: activa }}
            aria-selected={activa}
            onPress={() => onCambiar(o.valor)}
            style={({ pressed }) => [estilos.pestana, activa ? { backgroundColor: color.estructura } : pressed ? { opacity: 0.6 } : null]}
          >
            <Texto nivel="pieFuerte" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.2} tono={activa ? "sobreTinta" : "primario"} style={estilos.pestanaTexto}>
              {o.texto}
            </Texto>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- Enlace para copiar

/** Píldora blanca con el enlace y «Copiar» en negro. */
export function PastillaEnlace({ enlace, onCopiar }: { enlace: string; onCopiar: () => void }) {
  return (
    <View style={estilos.pastilla}>
      <Texto nivel="pieFuerte" numberOfLines={1} style={{ flex: 1, color: claro.texto }}>
        {enlace}
      </Texto>
      <Boton texto="Copiar" compacto onPress={onCopiar} etiqueta={`Copiar el enlace ${enlace}`} />
    </View>
  );
}

// ---------------------------------------------------------------- Aviso emergente

type Avisar = (texto: string, icono?: NombreIcono) => void;

/**
 * «Enlace copiado.» por unos segundos. `aviso` va en `encima` de `Pantalla`. `descargar` baja un documento del servidor
 * y abre la hoja del sistema; con los datos de ejemplo no hay archivo y solo sale `textoEjemplo`.
 */
export function useAviso(): { aviso: ReactNode; avisar: Avisar; descargar: (pedido: PedidoDescarga, textoEjemplo: string) => Promise<void>; bajando: string | null } {
  const repo = useRepositorio();
  const [dicho, setDicho] = useState<{ texto: string; icono: NombreIcono } | null>(null);
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { bajando, bajar } = useBajar();
  const avisar = useCallback<Avisar>((texto, icono = "check") => {
    if (reloj.current) clearTimeout(reloj.current);
    setDicho({ texto, icono });
    // Lo que salió mal se deja más tiempo: hay que alcanzar a leerlo.
    reloj.current = setTimeout(() => setDicho(null), icono === "alerta" ? 6000 : 3000);
  }, []);
  const descargar = useCallback(
    async (pedido: PedidoDescarga, textoEjemplo: string) => {
      if (repo.origen === "ejemplo") return avisar(textoEjemplo);
      const fallo = await bajar(pedido.clave, () => repo.descargarDocumento(pedido));
      if (fallo) avisar(fallo, "alerta");
    },
    [repo, avisar, bajar],
  );
  useEffect(
    () => () => {
      if (reloj.current) clearTimeout(reloj.current);
    },
    [],
  );
  return { aviso: <AvisoEmergente visible={Boolean(dicho)} texto={dicho?.texto ?? ""} icono={dicho?.icono} />, avisar, descargar, bajando };
}

/** Un paso de la línea de tiempo compartida. */
export type Paso = ComponentProps<typeof Pasos>["pasos"][number];

// ---------------------------------------------------------------- Datos que se actualizan solos

/**
 * `useCarga` para lo que se refresca solo: si una actualización falla, sigue con los últimos datos buenos y dice de
 * qué hora son (`viejos`, «20:01»), en vez de cambiar la pantalla por un error.
 */
export function useCargaViva<T>(cargar: (repo: RepositorioRifadores) => Promise<T>, deps: readonly unknown[]) {
  const ultimo = useRef<{ clave: string; datos: T; hora: string } | null>(null);
  const clave = JSON.stringify(deps);
  return useCarga<{ datos: T; viejos: string | null }>(async (repo) => {
    try {
      const datos = await cargar(repo);
      ultimo.current = { clave, datos, hora: new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(11, 16) };
      return { datos, viejos: null };
    } catch (e) {
      const u = ultimo.current;
      if (u && u.clave === clave) return { datos: u.datos, viejos: u.hora };
      throw e;
    }
  }, deps);
}

// ---------------------------------------------------------------- Cargando

/** Silueta de las pantallas de una rifa: el bloque de color y unas filas. */
export function Silueta({ etiqueta, bloque = 190, filas = 3 }: { etiqueta: string; bloque?: number; filas?: number }) {
  return (
    <View accessible accessibilityLabel={etiqueta} style={{ gap: 18 }}>
      <Esqueleto alto={bloque} />
      <Esqueleto alto={24} ancho="45%" style={{ marginTop: 10 }} />
      {Array.from({ length: filas }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <Esqueleto alto={52} ancho={52} />
          <View style={{ flex: 1, gap: 10 }}>
            <Esqueleto ancho="80%" />
            <Esqueleto ancho="50%" alto={12} />
          </View>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- Tiempo y «atrás»

/** Segundos que faltan de `desde` a `hasta`, contando con el reloj real desde que se monta. */
export function useCuentaRegresiva(desde: string, hasta: string, activa = true): number {
  const total = Math.round((Date.parse(hasta) - Date.parse(desde)) / 1000);
  const [pasados, setPasados] = useState(0);
  useEffect(() => {
    if (!activa) return;
    const t = setInterval(() => setPasados((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [activa]);
  return Math.max(0, total - pasados);
}

/** El «atrás» de Android cierra la vista que se abrió dentro de la misma ruta. */
export function useAtras(activo: boolean, volver: () => void) {
  const ref = useRef(volver);
  useEffect(() => {
    ref.current = volver;
  });
  useEffect(() => {
    if (!activo || Platform.OS === "web") return;
    const s = BackHandler.addEventListener("hardwareBackPress", () => {
      ref.current();
      return true;
    });
    return () => s.remove();
  }, [activo]);
}

// ---------------------------------------------------------------- Filas de datos

/** Concepto a la izquierda y dato a la derecha, con línea arriba desde la segunda. Para tarjetas y hojas. */
export function FilasDato({ filas, style }: { filas: { concepto: string; valor: string; detalle?: string; fuerte?: boolean; extra?: ReactNode }[]; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      {filas.map((f, i) => (
        <View key={f.concepto} style={[estilos.dato, i > 0 && estilos.linea]} accessible accessibilityLabel={`${f.concepto}: ${f.valor}${f.detalle ? `. ${f.detalle}` : ""}`}>
          <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: espacio[3] }}>
            <Texto nivel={f.fuerte ? "cuerpoFuerte" : "cuerpo"} style={{ flexShrink: 1 }}>
              {f.concepto}
            </Texto>
            <Texto nivel="dato" style={{ flexShrink: 1, textAlign: "right" }}>
              {f.valor}
            </Texto>
          </View>
          {f.detalle ? (
            <Texto nivel="pie" tono="secundario">
              {sinCorte(f.detalle)}
            </Texto>
          ) : null}
          {f.extra}
        </View>
      ))}
    </View>
  );
}

/** Que «$» no quede al final de un renglón y la cifra en el siguiente, ni se parta «RF-00142». Los enlaces no se tocan. */
export const sinCorte = (texto: string) => texto.replace(/([$+−-]) (?=[$\d])/g, "$1\u00a0").replace(/(^|\s)(R[FC]|SP)-(?=\d)/g, "$1$2\u2011");

/** Nota con ícono a la izquierda, sin caja. */
export function Nota({ icono = "info", children }: { icono?: NombreIcono; children: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <Icono nombre={icono} tamano={20} />
      <Texto nivel="pie" style={{ flex: 1 }}>
        {children}
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  riel: { flexDirection: "row", padding: espacio[1], borderRadius: radio.pildora, backgroundColor: claro.borde },
  pestana: { flexGrow: 1, flexShrink: 1, height: 44, paddingHorizontal: 6, alignItems: "center", justifyContent: "center", borderRadius: radio.pildora },
  pestanaTexto: { fontSize: 13, letterSpacing: -0.13 },
  pastilla: { ...sombra.tarjeta, flexDirection: "row", alignItems: "center", gap: espacio[2], paddingVertical: 6, paddingRight: 6, paddingLeft: espacio[4], borderRadius: radio.pildora, backgroundColor: claro.superficieElevada },
  dato: { paddingVertical: 14, gap: 2 },
  linea: { borderTopWidth: 1, borderTopColor: claro.borde },
});
