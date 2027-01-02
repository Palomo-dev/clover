/** Descubrir: lo que se ve al manejar el video con los dedos (láminas 2A a 2G). Las reglas están en `@clover/datos-compradores`. */
import { fraccionEnBarra, SEGUNDOS_SALTO, textoVelocidad, VELOCIDAD_LENTA } from "@clover/datos-compradores";
import { SOMBRA_TEXTO } from "@clover/ui-movil";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View, type GestureResponderEvent } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Icono, Texto } from "@/locales";
import { color, espacio, estiloFamilia, margen, mono, radio } from "@/tema";
import { alfa, duracion } from "./piezas";

const BLANCO = color.lienzo;
const NEGRO = color.estructura;

/** Dos flechas seguidas, hacia adelante o hacia atrás. */
function Flechas({ hacia, tamano }: { hacia: "adelante" | "atras"; tamano: number }) {
  return (
    <Svg width={tamano} height={tamano} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path
        d={hacia === "adelante" ? "M5 6l7 6-7 6zM13 6l7 6-7 6z" : "M19 6l-7 6 7 6zM11 6l-7 6 7 6z"}
        fill={BLANCO}
        stroke={BLANCO}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** «Más rápido · 1,5×» o «Más lento · 0,5×», arriba, mientras no va a velocidad normal. */
export function PastillaVelocidad({ velocidad }: { velocidad: number }) {
  const lento = velocidad === VELOCIDAD_LENTA;
  return (
    <View pointerEvents="none" style={{ alignItems: "center", marginTop: espacio[2] }} accessibilityLiveRegion="polite">
      <View testID="c17-pastilla-velocidad" style={estilos.pastilla}>
        {lento ? <Icono nombre="reloj" tamano={20} color={BLANCO} /> : <Flechas hacia="adelante" tamano={18} />}
        <Texto nivel="pieFuerte" style={estilos.fuerte}>{`${lento ? "Más lento" : "Más rápido"} · ${textoVelocidad(velocidad)}`}</Texto>
      </View>
    </View>
  );
}

/** Cuánto lleva saltado con los toques en un costado: «5 s atrás», «10 s adelante». */
export function SenalToque({ lado, segundos, alto }: { lado: "atras" | "adelante"; segundos: number; alto: number }) {
  const atras = lado === "atras";
  return (
    <View
      testID="c17-senal-toque"
      pointerEvents="none"
      style={[
        estilos.senal,
        { top: Math.round(alto * 0.225), height: Math.round(alto * 0.355) },
        atras ? { left: 0, borderTopRightRadius: 200, borderBottomRightRadius: 200 } : { right: 0, borderTopLeftRadius: 200, borderBottomLeftRadius: 200 },
      ]}
    >
      <Flechas hacia={lado} tamano={34} />
      <Texto nivel="pieFuerte" style={[SOMBRA_TEXTO, estilos.fuerte]}>
        {`${segundos} s ${atras ? "atrás" : "adelante"}`}
      </Texto>
    </View>
  );
}

/** En una pantalla más baja que esta, la pausa sube para no tapar el nombre del rifador. */
const PANTALLA_BAJA = 700;

/** En pausa: el ícono grande y por dónde va el video. */
export function EnPausa({ alto, va, dura }: { alto: number; va: number; dura: number }) {
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: Math.round(alto * (alto < PANTALLA_BAJA ? 0.25 : 0.35)), alignItems: "center", gap: espacio[3] }}>
      <View testID="c17-indicador-pausa" style={estilos.pausa}>
        <Icono nombre="reproducir" tamano={32} color={BLANCO} />
      </View>
      <View style={estilos.hora}>
        <Texto nivel="pieFuerte" style={estilos.fuerte}>{`${duracion(va)} / ${duracion(dura)}`}</Texto>
      </View>
    </View>
  );
}

/** Cuánto se corre el dedo para que sea arrastrar la barra y no un toque en ella. */
const EMPIEZA = 4;
/** El video sigue al dedo, pero no a cada píxel. */
const CADA_MS = 120;
/** Alto de la zona que se puede tocar y dónde queda la línea dentro de ella. */
const ZONA = 44;
const LINEA = 11.5;

/**
 * La barra de avance. Delgada mientras reproduce; en pausa crece y muestra la bolita. Se toca o se arrastra para ir a
 * cualquier parte; si el dedo sube o baja, no es con ella: la persona está pasando de video.
 */
export function BarraAvance({
  progreso,
  dura,
  ancho,
  abajo,
  gruesa,
  quieta = false,
  onArrastrar,
  onLlevar,
  onSumar,
}: {
  progreso: number;
  dura: number;
  ancho: number;
  /** Dónde queda la línea, contando desde abajo. */
  abajo: number;
  gruesa: boolean;
  quieta?: boolean;
  onArrastrar: (si: boolean) => void;
  /** A esta parte del video, de 0 a 1. */
  onLlevar: (fraccion: number) => void;
  onSumar: (segundos: number) => void;
}) {
  const [dedo, setDedo] = useState<number | null>(null);
  const [arrastra, setArrastra] = useState(false);
  const toma = useRef({ base: 0, x: 0, ultimo: 0, va: false });
  const reloj = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(
    () => () => {
      clearTimeout(reloj.current);
      clearTimeout(espera.current);
    },
    [],
  );

  const llevar = (e: GestureResponderEvent, yaMismo = false) => {
    const f = fraccionEnBarra(e.nativeEvent.pageX - toma.current.base, ancho, margen);
    setDedo(f);
    const lleva = () => {
      toma.current.ultimo = Date.now();
      onLlevar(f);
    };
    /* Si va muy seguido, espera: así la imagen queda donde el dedo se detuvo. */
    const falta = yaMismo ? 0 : CADA_MS - (Date.now() - toma.current.ultimo);
    clearTimeout(espera.current);
    if (falta > 0) espera.current = setTimeout(lleva, falta);
    else lleva();
  };
  const acabar = () => {
    clearTimeout(espera.current);
    if (toma.current.va) onArrastrar(false);
    toma.current.va = false;
    setArrastra(false);
    /* El reproductor tarda un momento en decir el segundo nuevo: mientras tanto la bolita no se devuelve. */
    clearTimeout(reloj.current);
    reloj.current = setTimeout(() => setDedo(null), 400);
  };

  const va = dedo ?? progreso;
  const grueso = arrastra ? 8 : gruesa ? 6 : 3;
  const bolita = arrastra ? 20 : gruesa ? 18 : 0;
  const parte = `${Math.round(va * 1000) / 10}%` as const;
  return (
    <>
      {arrastra ? (
        <View testID="c17-tiempo" pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: abajo + 66, flexDirection: "row", justifyContent: "center", alignItems: "baseline", gap: 6 }}>
          <Texto style={[SOMBRA_TEXTO, estiloFamilia(800, "marca"), { color: BLANCO, fontSize: 40, lineHeight: 44, letterSpacing: -1.2 }]}>{duracion(va * dura)}</Texto>
          <Texto style={[SOMBRA_TEXTO, mono, { color: BLANCO, fontSize: 20, lineHeight: 26 }]}>{`/ ${duracion(dura)}`}</Texto>
        </View>
      ) : null}
      <View
        testID="c17-avance"
        pointerEvents={quieta ? "none" : "auto"}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Avance del video"
        accessibilityValue={{ min: 0, max: Math.round(dura), now: Math.round(va * dura), text: `${Math.round(va * dura)} de ${Math.round(dura)} segundos` }}
        accessibilityActions={[
          { name: "increment", label: `${SEGUNDOS_SALTO} segundos adelante` },
          { name: "decrement", label: `${SEGUNDOS_SALTO} segundos atrás` },
        ]}
        onAccessibilityAction={(e) => onSumar(e.nativeEvent.actionName === "increment" ? SEGUNDOS_SALTO : -SEGUNDOS_SALTO)}
        style={{ position: "absolute", left: 0, right: 0, bottom: abajo - LINEA, height: ZONA }}
        onStartShouldSetResponder={() => true}
        /* Ya arrastrando, el feed no se la quita. */
        onResponderTerminationRequest={() => !toma.current.va}
        onResponderGrant={(e) => {
          clearTimeout(reloj.current);
          toma.current = { base: e.nativeEvent.pageX - e.nativeEvent.locationX, x: e.nativeEvent.pageX, ultimo: 0, va: false };
        }}
        onResponderMove={(e) => {
          if (!toma.current.va) {
            if (Math.abs(e.nativeEvent.pageX - toma.current.x) < EMPIEZA) return;
            toma.current.va = true;
            setArrastra(true);
            onArrastrar(true);
          }
          llevar(e);
        }}
        onResponderRelease={(e) => {
          llevar(e, true);
          acabar();
        }}
        onResponderTerminate={acabar}
      >
        <View pointerEvents="none" style={{ position: "absolute", left: margen, right: margen, bottom: LINEA - grueso / 2, height: grueso, borderRadius: grueso, backgroundColor: alfa(BLANCO, 0.35) }}>
          <View style={{ height: grueso, borderRadius: grueso, width: parte, backgroundColor: color.protagonista }} />
          {bolita ? (
            <View testID="c17-bolita" style={{ position: "absolute", left: parte, top: (grueso - bolita) / 2, width: bolita, height: bolita, marginLeft: -bolita / 2, borderRadius: bolita, backgroundColor: BLANCO }} />
          ) : null}
        </View>
      </View>
    </>
  );
}

/** `gesto`: «Dos toques». `nota`: letra pequeña debajo. */
function Columna({ icono, gesto: toque, hace: logra, manten, nota }: { icono: React.ReactNode; gesto: string; hace: string; manten?: string; nota?: string }) {
  const par = (gesto: string, hace: string) => (
    <View style={{ alignItems: "center" }}>
      <Texto nivel="pie" style={{ color: BLANCO }}>
        {gesto}
      </Texto>
      <Texto nivel="h3" alineacion="center" style={{ color: BLANCO }}>
        {hace}
      </Texto>
    </View>
  );
  return (
    <View style={{ flex: 1, alignItems: "center", gap: 10, paddingHorizontal: espacio[1], paddingVertical: espacio[5] }}>
      {icono}
      {par(toque, logra)}
      {manten ? par("Mantén", manten) : null}
      {nota ? (
        <Texto nivel="datoPie" alineacion="center" style={{ color: BLANCO }}>
          {nota}
        </Texto>
      ) : null}
    </View>
  );
}

/** La primera vez que abre Descubrir: qué hace cada parte de la pantalla. Cualquier toque la cierra y no vuelve. */
export function AyudaToques({ arriba, abajo, onCerrar }: { arriba: number; abajo: number; onCerrar: () => void }) {
  const raya = <View style={{ width: 1, backgroundColor: alfa(BLANCO, 0.35) }} />;
  return (
    <View testID="c17-ayuda" style={[StyleSheet.absoluteFill, { backgroundColor: alfa(NEGRO, 0.66), paddingTop: arriba, paddingBottom: abajo }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onCerrar} accessible={false} importantForAccessibility="no" />
      <View pointerEvents="box-none" style={{ flex: 1, justifyContent: "center", gap: espacio[5] }}>
        <Texto nivel="h2" alineacion="center" style={{ color: BLANCO, marginHorizontal: margen }}>
          Así manejas el video
        </Texto>
        <View pointerEvents="none" style={{ flexDirection: "row", marginHorizontal: espacio[2] }}>
          <Columna icono={<Flechas hacia="atras" tamano={32} />} gesto="Dos toques" hace={`${SEGUNDOS_SALTO} s atrás`} manten="Más lento" />
          {raya}
          <Columna icono={<Icono nombre="reproducir" tamano={32} color={BLANCO} />} gesto="Un toque" hace="Pausa o sigue" nota="En cualquier parte" />
          {raya}
          <Columna icono={<Flechas hacia="adelante" tamano={32} />} gesto="Dos toques" hace={`${SEGUNDOS_SALTO} s adelante`} manten="Al doble" />
        </View>
        <Pressable onPress={onCerrar} accessibilityRole="button" style={estilos.entendido}>
          <Texto style={[estiloFamilia(800, "marca"), { color: NEGRO, fontSize: 16, lineHeight: 24, letterSpacing: -0.32 }]}>
            Entendido
          </Texto>
        </Pressable>
      </View>
      <Texto alineacion="center" style={[estiloFamilia(700, "marca"), { color: BLANCO, fontSize: 15, lineHeight: 20, marginHorizontal: margen }]}>
        Arrastra la barra para ir a otra parte
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  fuerte: { ...mono, color: BLANCO, fontSize: 15 },
  pastilla: { minHeight: 40, paddingHorizontal: espacio[4], borderRadius: radio.pildora, backgroundColor: alfa(NEGRO, 0.62), flexDirection: "row", alignItems: "center", gap: espacio[2] },
  senal: { position: "absolute", width: 132, backgroundColor: alfa(BLANCO, 0.2), alignItems: "center", justifyContent: "center", gap: 6 },
  pausa: { width: 76, height: 76, borderRadius: 38, backgroundColor: alfa(NEGRO, 0.52), alignItems: "center", justifyContent: "center" },
  hora: { paddingHorizontal: espacio[3], paddingVertical: espacio[1], borderRadius: radio.pildora, backgroundColor: alfa(NEGRO, 0.52) },
  entendido: { alignSelf: "center", minWidth: 180, minHeight: 48, paddingHorizontal: espacio[5], borderRadius: radio.pildora, backgroundColor: BLANCO, alignItems: "center", justifyContent: "center" },
});
