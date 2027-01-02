/**
 * C13 · Selfie con prueba de vida (`/verificacion/[boletoId]/selfie`). Cámara frontal con la cara en un óvalo y
 * el avance en su borde. Primero se explica cómo es. Después se pide un movimiento a la vez, en un orden que manda el servidor y que
 * cambia cada vez, con cuenta regresiva antes de cada foto; él la revisa y dice por qué no sirvió. Al terminar, la
 * persona ve la selfie y decide si la usa o la repite.
 */
import { falloDeFoto } from "@clover/datos-compradores";
import { CAMARA_NO_ABRE } from "@clover/tokens/prueba-vida";
import { CajaCamara, haptica, useCamaraViva, usePruebaVida, VisorSelfie } from "@clover/ui-movil";
import { CameraView } from "expo-camera";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet } from "react-native";
import { imagenDe } from "@/datos/imagen";
import { useRepositorio } from "@/datos/repositorio";
import { Boton, Pantalla } from "@/locales";
import { PermisoNegado } from "@/permisos/permisos";
import { EncabezadoCamara } from "./comun/componentes";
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
      <CamaraSelfie boletoId={boletoId} onCerrar={cerrar} negado={textos.negado} />
    </ConCamara>
  );
}

function CamaraSelfie({ boletoId, onCerrar, negado }: { boletoId: string; onCerrar: () => void; negado: ReturnType<typeof textosCamaraVerificacion>["negado"] }) {
  const repo = useRepositorio();
  const camara = useRef<CameraView>(null);
  const [foto, setFoto] = useState("");
  const viva = useCamaraViva();
  const [empezo, setEmpezo] = useState(false);
  const [sinCamara, setSinCamara] = useState(false);
  const { estado, repetir } = usePruebaVida<string>(viva.abierta && empezo && !sinCamara, {
    empezar: () => repo.empezarPruebaVida(),
    darPaso: async (id, paso, uri) => {
      if (paso === "frente") setFoto(uri); // la que se guarda como selfie; las demás solo prueban que es en vivo
      return repo.pasoPruebaVida(id, paso, await imagenDe(uri, `rostro-${paso}.jpg`));
    },
    // Sin espejo: el servidor mira hacia qué lado gira de verdad.
    tomar: async () => {
      const r = await camara.current?.takePictureAsync({ quality: 0.5, shutterSound: false }).catch(() => undefined);
      return r?.uri ?? null;
    },
    reabrir: viva.reabrir,
    selfieHecha: () => repo.selfieHecha(),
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

  const visto = viva.muerta ? CAMARA_NO_ABRE : estado;
  return (
    <Pantalla negativa testID="visor-selfie">
      <Stack.Screen options={{ gestureEnabled: false }} />
      <EncabezadoCamara titulo="Selfie" onCerrar={onCerrar} />
      <VisorSelfie
        camara={
          <CajaCamara>
            <CameraView key={viva.llave} ref={camara} style={StyleSheet.absoluteFill} facing="front" mirror={false} onCameraReady={viva.alAbrir} onMountError={() => setSinCamara(true)} />
          </CajaCamara>
        }
        foto={foto}
        estado={empezo ? visto : null}
        botones={
          !empezo ? (
            <Boton variante="compra" onPress={() => setEmpezo(true)}>
              Empezar
            </Boton>
          ) : selfie ? (
            <>
              <Boton variante="secundario" onPress={repetir}>
                Repetir
              </Boton>
              <Boton variante="compra" onPress={usar}>
                Usar esta
              </Boton>
            </>
          ) : visto.fase === "detenida" ? (
            <Boton variante="compra" onPress={viva.muerta ? viva.otraVez : repetir}>
              Intentar otra vez
            </Boton>
          ) : null
        }
        enlace={
          negado.alternativa ? (
            <Boton variante="texto" onPress={negado.alternativa.onPress}>
              Lo hago en persona
            </Boton>
          ) : null
        }
      />
    </Pantalla>
  );
}
