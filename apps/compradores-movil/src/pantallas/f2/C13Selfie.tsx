/**
 * C13 · Selfie con prueba de vida (`/verificacion/[boletoId]/selfie`). Cámara frontal y marco vertical con anillo de
 * avance. Primero se explica cómo es. Después se pide un movimiento a la vez, en un orden que manda el servidor y que
 * cambia cada vez, con cuenta regresiva antes de cada foto; él la revisa y dice por qué no sirvió. Al terminar, la
 * persona ve la selfie y decide si la usa o la repite.
 */
import { falloDeFoto } from "@clover/datos-compradores";
import { ASI_ES_LA_SELFIE, avisoVida } from "@clover/tokens/prueba-vida";
import { CajaCamara, haptica, usePruebaVida } from "@clover/ui-movil";
import { CameraView } from "expo-camera";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { imagenDe } from "@/datos/imagen";
import { useRepositorio } from "@/datos/repositorio";
import { Boton, Pantalla, Texto } from "@/locales";
import { PermisoNegado } from "@/permisos/permisos";
import { color, esquina, espacio, margen } from "@/tema";
import { AnilloAvance, EncabezadoCamara, GuiaSelfie, MarcoVisor } from "./comun/componentes";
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
  const [foto, setFoto] = useState("");
  const [abierta, setAbierta] = useState(false);
  const [empezo, setEmpezo] = useState(false);
  const [sinCamara, setSinCamara] = useState(false);
  const { estado, repetir } = usePruebaVida<string>(abierta && empezo && !sinCamara, {
    empezar: () => repo.empezarPruebaVida(),
    darPaso: async (id, paso, uri) => {
      const prueba = await repo.pasoPruebaVida(id, paso, await imagenDe(uri, `rostro-${paso}.jpg`));
      if (paso === "frente") setFoto(uri); // la que se guarda como selfie; las demás solo prueban que es en vivo
      return prueba;
    },
    // Sin espejo: el servidor mira hacia qué lado gira de verdad.
    tomar: async () => {
      const r = await camara.current?.takePictureAsync({ quality: 0.5, shutterSound: false }).catch(() => undefined);
      return r?.uri ?? null;
    },
    falloDe: falloDeFoto,
    alAcertar: haptica.confirmacion,
    alContar: haptica.seleccion,
  });

  const selfie = estado.fase === "lista" ? estado.selfie : null;
  const usar = () => {
    if (selfie) guardarCaptura(boletoId, "selfie", { uri: foto, ref: selfie });
    onCerrar();
  };

  if (sinCamara) {
    return (
      <Pantalla>
        <PermisoNegado forma="camara" titulo="La cámara está desactivada" texto={negado.texto} alternativa={negado.alternativa} />
      </Pantalla>
    );
  }

  const enPaso = estado.fase === "paso" ? estado : null;
  const aviso = avisoVida(estado);
  return (
    <Pantalla negativa testID="visor-selfie">
      <Stack.Screen options={{ gestureEnabled: false }} />
      <EncabezadoCamara titulo="Selfie" subtitulo={aviso.avance} onCerrar={onCerrar} />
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
                  {empezo ? aviso.titulo : "Así es la selfie"}
                </Texto>
                {empezo ? (
                  <Texto alineacion="center" tono="2">
                    {aviso.detalle}
                  </Texto>
                ) : (
                  ASI_ES_LA_SELFIE.map((linea) => (
                    <Texto key={linea} alineacion="center" tono="2" style={{ marginTop: espacio[2] }}>
                      {linea}
                    </Texto>
                  ))
                )}
              </View>
              {!empezo ? (
                <Boton variante="compra" onPress={() => setEmpezo(true)}>
                  Empezar
                </Boton>
              ) : selfie ? (
                <View style={{ flexDirection: "row", gap: espacio[3] }}>
                  <Boton variante="secundario" onPress={repetir}>
                    Repetir
                  </Boton>
                  <Boton variante="compra" onPress={usar}>
                    Usar esta
                  </Boton>
                </View>
              ) : estado.fase === "detenida" ? (
                <Boton variante="compra" onPress={repetir}>
                  Intentar otra vez
                </Boton>
              ) : null}
            </View>
          }
        >
          <View style={[StyleSheet.absoluteFill, { ...esquina.bloque, overflow: "visible" }]} pointerEvents="none">
            {selfie && foto ? <Image source={{ uri: foto }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel="Tu selfie" /> : null}
            {empezo && !selfie ? <GuiaSelfie aviso={aviso} /> : null}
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
