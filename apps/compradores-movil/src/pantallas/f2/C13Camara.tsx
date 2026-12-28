/**
 * C13 · Visor de cámara para la cédula (`/verificacion/[boletoId]/camara?lado=frente|reverso`).
 * El visor (`VisorCedula`) es el mismo del registro. Antes, el Permiso previo propio o el estado negado.
 */
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { imagenDe } from "@/datos/imagen";
import { useRepositorio } from "@/datos/repositorio";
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
  const { boletoId, lado, sola } = useLocalSearchParams<{ boletoId: string; lado?: string; sola?: string }>();
  const ladoFoto = lado === "reverso" ? "reverso" : "frente";
  const cerrar = () => (router.canGoBack() ? router.back() : router.replace(`/verificacion/${boletoId}`));
  const textos = textosCamaraVerificacion(cerrar);
  return (
    <ConCamara textos={textos} onCerrar={cerrar} onAhoraNo={cerrar}>
      <Visor key={ladoFoto} boletoId={boletoId} lado={ladoFoto} soloEsta={sola === "1"} onCerrar={cerrar} textos={textos} />
    </ConCamara>
  );
}

function Visor({ boletoId, lado, soloEsta, onCerrar, textos }: { boletoId: string; lado: "frente" | "reverso"; /** Tras un rechazo, el respaldo puede no hacer falta. */ soloEsta: boolean; onCerrar: () => void; textos: TextosCamara }) {
  const repo = useRepositorio();
  const capturas = useCapturas(boletoId);
  const [fallo, setFallo] = useState(false);
  const frente = lado === "frente";
  const nombre = frente ? "frente" : "respaldo";
  const revisar = async (uri: string) => repo.revisarCedula(nombre, await imagenDe(uri, `cedula-${nombre}.jpg`), "identidad");

  function guardar(ref: string, uri: string) {
    guardarCaptura(boletoId, lado, { uri, ref });
    if (frente && !capturas.reverso && !soloEsta) {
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
      <VisorCedula lado={nombre} onCerrar={onCerrar} revisar={revisar} onLista={guardar} onFallo={() => setFallo(true)} />
    </>
  );
}
