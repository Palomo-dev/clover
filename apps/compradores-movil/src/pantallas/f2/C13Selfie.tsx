/**
 * C13 · Selfie con prueba de vida (`/verificacion/[boletoId]/selfie`). Cámara frontal y marco vertical con anillo de
 * avance. Se pide un movimiento a la vez, en un orden que manda el servidor y que cambia cada vez; él revisa cada foto
 * y dice por qué no sirvió. Al terminar vuelve con la selfie «Lista».
 */
import { falloDeFoto } from "@clover/datos-compradores";
import { GUIA_VIDA } from "@clover/tokens/prueba-vida";
import { CajaCamara, haptica, usePruebaVida } from "@clover/ui-movil";
import { CameraView } from "expo-camera";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { imagenDe } from "@/datos/imagen";
import { useRepositorio } from "@/datos/repositorio";
import { Boton, Pantalla, Texto } from "@/locales";
import { PermisoNegado } from "@/permisos/permisos";
import { color, esquina, espacio, margen } from "@/tema";
import { AnilloAvance, EncabezadoCamara, MarcoVisor } from "./comun/componentes";
import { ConCamara } from "./comun/ConCamara";
import { guardarCaptura, useAutorizado } from "./comun/estado";
import { textosCamaraVerificacion } from "./C13Camara";

export default function C13Selfie() {
  const { boletoId } = useLocalSearchParams<{ boletoId: string }>();
  const autorizado = useAutorizado(boletoId);
  const cerrar = () => (router.canGoBack() ? router.back() : router.replace(`/verificacion/${boletoId}`));
  const textos = textosCamaraVerificacion(cerrar);
  // Sin autorización no se toma ni una foto del rostro: se vuelve a la pantalla que la pide.
  useEffect(() => {
    if (!autorizado) router.replace(`/verificacion/${boletoId}`);
  }, [autorizado, boletoId]);
  if (!autorizado) return null;
  return (
    <ConCamara textos={textos} onCerrar={cerrar} onAhoraNo={cerrar}>
      <VisorSelfie boletoId={boletoId} onCerrar={cerrar} negado={textos.negado} />
    </ConCamara>
  );
}

function VisorSelfie({ boletoId, onCerrar, negado }: { boletoId: string; onCerrar: () => void; negado: ReturnType<typeof textosCamaraVerificacion>["negado"] }) {
  const repo = useRepositorio();
  const camara = useRef<CameraView>(null);
  const foto = useRef("");
  const [abierta, setAbierta] = useState(false);
  const [sinCamara, setSinCamara] = useState(false);
  const { estado, repetir } = usePruebaVida<string>(abierta && !sinCamara, {
    empezar: () => repo.empezarPruebaVida(),
    darPaso: async (id, paso, uri) => repo.pasoPruebaVida(id, paso, await imagenDe(uri, `rostro-${paso}.jpg`)),
    // Sin espejo: el servidor mira hacia qué lado gira de verdad.
    tomar: async () => {
      const r = await camara.current?.takePictureAsync({ quality: 0.5, shutterSound: false }).catch(() => undefined);
      if (r?.uri) foto.current = r.uri;
      return r?.uri ?? null;
    },
    falloDe: falloDeFoto,
    alAcertar: haptica.confirmacion,
  });

  const alCerrar = useRef(onCerrar);
  useEffect(() => {
    alCerrar.current = onCerrar;
  });
  const selfie = estado.fase === "lista" ? estado.selfie : null;
  useEffect(() => {
    if (!selfie) return;
    guardarCaptura(boletoId, "selfie", { uri: foto.current, ref: selfie });
    const t = setTimeout(() => alCerrar.current(), 900);
    return () => clearTimeout(t);
  }, [selfie, boletoId]);

  if (sinCamara) {
    return (
      <Pantalla>
        <PermisoNegado forma="camara" titulo="La cámara está desactivada" texto={negado.texto} alternativa={negado.alternativa} />
      </Pantalla>
    );
  }

  const enPaso = estado.fase === "paso" ? estado : null;
  const fallo = estado.fase === "detenida" ? estado.fallo : enPaso?.fallo;
  const guia = enPaso ? GUIA_VIDA[enPaso.paso] : null;
  const titulo = fallo?.titulo ?? guia?.pide ?? (selfie ? "Listo" : "Un momento…");
  const detalle = enPaso?.revisando ? "Quédate así, estamos mirando" : (fallo?.texto ?? guia?.detalle ?? (selfie ? "Ya tenemos tu selfie" : "Sin gafas oscuras ni gorra"));
  return (
    <Pantalla negativa testID="visor-selfie">
      <Stack.Screen options={{ gestureEnabled: false }} />
      <EncabezadoCamara titulo="Selfie" subtitulo={enPaso ? `Paso ${enPaso.hechos + 1} de ${enPaso.total}` : undefined} onCerrar={onCerrar} />
      <View style={{ flex: 1 }}>
        <CajaCamara>
          <CameraView ref={camara} style={StyleSheet.absoluteFill} facing="front" mirror={false} onCameraReady={() => setAbierta(true)} onMountError={() => setSinCamara(true)} />
        </CajaCamara>
        <MarcoVisor
          ancho={240}
          alto={300}
          abajo={
            <View style={{ gap: espacio[3], alignItems: "center" }}>
              <View style={{ gap: 2 }} accessibilityLiveRegion="assertive">
                <Texto nivel="h2" alineacion="center">
                  {titulo}
                </Texto>
                <Texto alineacion="center" tono="2">
                  {detalle}
                </Texto>
              </View>
              {estado.fase === "detenida" ? (
                <Boton variante="compra" onPress={repetir}>
                  Intentar otra vez
                </Boton>
              ) : null}
            </View>
          }
        >
          <View style={[StyleSheet.absoluteFill, { ...esquina.bloque, overflow: "visible" }]} pointerEvents="none">
            <AnilloAvance ancho={240} alto={300} hechos={selfie ? 1 : (enPaso?.hechos ?? 0)} total={selfie ? 1 : enPaso?.total} />
          </View>
        </MarcoVisor>
      </View>
      {negado.alternativa ? (
        <View style={{ padding: margen, alignItems: "center", backgroundColor: color.estructura }}>
          <Boton variante="texto" onPress={negado.alternativa.onPress}>
            Lo hago en persona
          </Boton>
        </View>
      ) : null}
    </Pantalla>
  );
}
