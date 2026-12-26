/**
 * C13 · Visor de cámara para la cédula (`/verificacion/[boletoId]/camara?lado=frente|reverso`).
 * El visor (`VisorCedula`) es el mismo del registro. Antes, el Permiso previo propio o el estado negado.
 */
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pantalla } from "@/locales";
import { PermisoNegado } from "@/permisos/permisos";
import { ConCamara, type TextosCamara } from "./comun/ConCamara";
import { guardarCaptura, pedirEnPersona, useCapturas } from "./comun/estado";
import { VisorCedula } from "./comun/VisorCedula";

export function textosCamaraVerificacion(cerrar: () => void): TextosCamara {
  return {
    previa: {
      texto: "La usamos solo mientras tomas las fotos. Nunca grabamos sonido.",
      puntos: ["Van directo a la verificación, no a tu galería.", "Puedes quitar el permiso en Ajustes."],
    },
    negado: {
      texto: "Para verificar tu identidad necesitas la cámara. Actívala en Ajustes y vuelve a la app: seguirás donde ibas.",
      alternativa: {
        texto: "Prefiero verificarme en persona",
        onPress: () => {
          pedirEnPersona(true);
          cerrar();
        },
      },
    },
  };
}

export default function C13Camara() {
  const { boletoId, lado } = useLocalSearchParams<{ boletoId: string; lado?: string }>();
  const ladoFoto = lado === "reverso" ? "reverso" : "frente";
  const cerrar = () => (router.canGoBack() ? router.back() : router.replace(`/verificacion/${boletoId}`));
  const textos = textosCamaraVerificacion(cerrar);
  return (
    <ConCamara textos={textos} onCerrar={cerrar} onAhoraNo={cerrar}>
      <Visor key={ladoFoto} boletoId={boletoId} lado={ladoFoto} onCerrar={cerrar} textos={textos} />
    </ConCamara>
  );
}

function Visor({ boletoId, lado, onCerrar, textos }: { boletoId: string; lado: "frente" | "reverso"; onCerrar: () => void; textos: TextosCamara }) {
  const capturas = useCapturas(boletoId);
  const [fallo, setFallo] = useState(false);
  const frente = lado === "frente";

  function usar(uri: string) {
    guardarCaptura(boletoId, lado, { uri });
    if (frente && !capturas.reverso) {
      router.replace({ pathname: "/verificacion/[boletoId]/camara", params: { boletoId, lado: "reverso" } });
    } else {
      onCerrar();
    }
  }

  if (fallo) {
    return (
      <Pantalla>
        <PermisoNegado forma="camara" titulo="La cámara está desactivada" texto={textos.negado.texto} alternativa={textos.negado.alternativa} />
      </Pantalla>
    );
  }

  return (
    <>
      <Stack.Screen options={{ gestureEnabled: false }} />
      <VisorCedula lado={frente ? "frente" : "respaldo"} onCerrar={onCerrar} onUsar={usar} onFallo={() => setFallo(true)} />
    </>
  );
}
