import { color, espacio, medida, temas } from "@clover/tokens";
import { ASI_ES_LA_SELFIE, avanceOvalo, avisoVida, OVALO, trazosOvalo, type AvisoVida, type EstadoVida } from "@clover/tokens/prueba-vida";
import { useState, type ReactNode } from "react";
import { Image, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Icono } from "../base/Icono";
import { ProveedorTema } from "../base/tema";
import { Texto } from "../base/Texto";
import { useEtiqueta } from "../base/traduccion";

export interface VisorSelfieProps {
  /** `<CameraView>` dentro de su `<CajaCamara>`. */
  camara?: ReactNode;
  /** La selfie ya tomada: se ve en el mismo sitio de la cámara. */
  foto?: string | undefined;
  /** `null`: todavía se está explicando cómo es. */
  estado: EstadoVida | null;
  /** Los botones de ese momento: siempre quedan a la vista. */
  botones?: ReactNode;
  /** La otra forma de hacerlo: «Lo hago en persona». */
  enlace?: ReactNode;
}

const GROSOR = 8;
/** Parte del alto que ocupa la cámara; el resto es del panel, que puede subir sobre ella. */
const PARTE_CAMARA = 0.72;
const ICONO_HACIA = { izquierda: "atras", derecha: "adelante", cerca: "mas" } as const;

/**
 * La selfie con prueba de vida: la cara en un óvalo, el avance en su borde (un tramo por foto) y, debajo, en un panel
 * negro, qué hacer y los botones. Las medidas salen del espacio libre: el panel nunca se corta y el óvalo se ajusta.
 */
export function VisorSelfie({ camara, foto, estado, botones, enlace }: VisorSelfieProps) {
  const { fontScale } = useWindowDimensions();
  const decir = useEtiqueta();
  const [zona, setZona] = useState({ ancho: 0, alto: 0 });
  const aviso = estado ? avisoVida(estado) : null;
  const detenida = estado?.fase === "detenida";
  const lista = estado?.fase === "lista";
  return (
    <ProveedorTema nombre="negativo">
      <View style={estilos.visor}>
        <View style={estilos.camara} collapsable={false}>
          {camara}
          {lista && foto ? <Image source={{ uri: foto }} style={[StyleSheet.absoluteFill, estilos.espejo]} resizeMode="cover" accessibilityLabel={decir("Tu selfie")} /> : null}
        </View>
        <View
          testID="zona-selfie"
          style={estilos.zona}
          pointerEvents="none"
          onLayout={({ nativeEvent: { layout } }) => setZona({ ancho: layout.width, alto: layout.height })}
        >
          {zona.alto > 0 ? <Ovalo {...zona} estado={estado} aviso={aviso} /> : null}
        </View>
        <View style={estilos.panel}>
          <ScrollView style={estilos.desplaza} contentContainerStyle={{ flexGrow: 1 }} alwaysBounceVertical={false}>
            {aviso ? (
              // Alto parejo entre un momento y otro: el óvalo no salta mientras la persona se acomoda.
              <View style={[estilos.texto, { minHeight: 100 * fontScale }]} accessibilityLiveRegion="assertive" accessibilityRole={detenida ? "alert" : undefined}>
                {aviso.avance ? (
                  <Texto nivel="metadato" centrado tono="secundario">
                    {aviso.avance}
                  </Texto>
                ) : null}
                <Texto nivel="h2" centrado>
                  {aviso.titulo}
                </Texto>
                <Texto centrado tono="secundario">
                  {aviso.detalle}
                </Texto>
              </View>
            ) : (
              <View style={[estilos.texto, { gap: espacio[2] }]}>
                <Texto nivel="h2" centrado>
                  Así es la selfie
                </Texto>
                {ASI_ES_LA_SELFIE.map((linea) => (
                  <Texto key={linea} centrado tono="secundario">
                    {linea}
                  </Texto>
                ))}
              </View>
            )}
          </ScrollView>
          {botones ? <View style={estilos.botones}>{botones}</View> : null}
          {enlace ? <View style={estilos.enlace}>{enlace}</View> : null}
        </View>
      </View>
    </ProveedorTema>
  );
}

/** Oscurece todo menos el óvalo, pinta el avance en su borde y pone abajo la cuenta o hacia dónde moverse. */
function Ovalo({ ancho, alto, estado, aviso }: { ancho: number; alto: number; estado: EstadoVida | null; aviso: AvisoVida | null }) {
  const decir = useEtiqueta();
  const h = Math.max(120, Math.min(alto - 24, 400, (ancho - 64) / OVALO));
  const w = h * OVALO;
  const [x, y] = [(ancho - w) / 2, (alto - h) / 2];
  const [rx, ry] = [w / 2 - GROSOR, h / 2 - GROSOR];
  const hueco = `M${ancho / 2 - rx} ${alto / 2} a${rx} ${ry} 0 1 0 ${rx * 2} 0 a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`;
  const { hechas, total, actual } = avanceOvalo(estado);
  const senal = Math.round(Math.min(88, Math.max(56, h * 0.26)));
  return (
    <>
      <Svg width={ancho} height={alto} style={StyleSheet.absoluteFill}>
        <Path d={`M0 0H${ancho}V${alto}H0Z ${hueco}`} fillRule="evenodd" fill={color.estructura} fillOpacity={0.68} />
      </Svg>
      <View style={{ position: "absolute", left: x, top: y, width: w, height: h }} accessible={estado?.fase === "paso"} accessibilityLabel={decir(`${hechas} de ${total} fotos listas`)} testID="avance-selfie">
        <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
          {trazosOvalo(w, h, total, GROSOR).map((d, i) => (
            <Path key={i} testID={i < hechas ? "tramo-listo" : "tramo"} d={d} fill="none" strokeWidth={GROSOR} strokeLinecap="round" stroke={i < hechas ? color.protagonista : color.lienzo} strokeOpacity={i < hechas || i === actual ? 1 : 0.38} />
          ))}
        </Svg>
      </View>
      {aviso ? <Senal aviso={aviso} lado={senal} abajo={alto - y - h + h * 0.05} /> : null}
    </>
  );
}

/** Abajo del óvalo, en el cuello y no sobre la cara: la cuenta 3, 2, 1, hacia dónde moverse o si la foto sirvió. */
function Senal({ aviso, lado, abajo }: { aviso: AvisoVida; lado: number; abajo: number }) {
  const icono = aviso.cuenta ? null : aviso.tono === "bien" ? "check" : aviso.hacia ? ICONO_HACIA[aviso.hacia] : aviso.tono === "aviso" ? "alerta" : null;
  if (!aviso.cuenta && !icono) return null;
  const bien = aviso.tono === "bien";
  return (
    <View style={[estilos.senal, { bottom: abajo }]} importantForAccessibility="no-hide-descendants" aria-hidden>
      <View style={{ width: lado, height: lado, borderRadius: lado / 2, alignItems: "center", justifyContent: "center", backgroundColor: bien ? color.protagonista : aviso.cuenta ? color.estructura : color.lienzo }}>
        {aviso.cuenta ? (
          <Texto nivel="h1" accessibilityRole="text" allowFontScaling={false} style={{ fontSize: lado * 0.72, lineHeight: lado * 0.9, color: color.lienzo }}>
            {aviso.cuenta}
          </Texto>
        ) : icono ? (
          <Icono nombre={icono} tamano={32} color={bien ? color.sobreProtagonista : color.texto} />
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  visor: { flex: 1, overflow: "hidden", backgroundColor: temas.negativo.fondo },
  camara: { position: "absolute", top: 0, left: 0, right: 0, height: `${PARTE_CAMARA * 100}%`, overflow: "hidden" },
  espejo: { transform: [{ scaleX: -1 }] },
  zona: { flex: 1, minHeight: 150, overflow: "hidden" },
  panel: { minHeight: `${(1 - PARTE_CAMARA) * 100}%`, flexShrink: 1, backgroundColor: temas.negativo.fondo, paddingTop: espacio[4], paddingBottom: espacio[3] },
  desplaza: { flexGrow: 0, flexShrink: 1 },
  texto: { paddingHorizontal: medida.margenMovil, gap: 2 },
  botones: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: espacio[3], paddingHorizontal: medida.margenMovil, paddingTop: espacio[4] },
  enlace: { flexDirection: "row", justifyContent: "center", paddingTop: espacio[1] },
  senal: { position: "absolute", left: 0, right: 0, alignItems: "center" },
});
