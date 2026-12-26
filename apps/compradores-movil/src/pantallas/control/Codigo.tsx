/** El código de 6 cifras que llega al correo: confirma que quien lo pide es la persona dueña de la cuenta. */
import { ErrorDatos, segundosRestantes, type CodigoControl } from "@clover/datos-compradores";
import { Campo as CampoBase, CodigoVerificacion } from "@clover/ui-movil";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useReloj } from "../f1/comun/piezas";
import { Boton, Enlace, Esqueleto, Texto } from "@/locales";
import { espacio } from "@/tema";
import { Fallo } from "../cuenta/piezas";

const reloj = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/** Se pide al llegar al paso del código (`enviar`) y se puede pedir otro cuando pasa el minuto. */
export function useCodigo(pedir: () => Promise<CodigoControl>) {
  const [enviado, setEnviado] = useState<{ codigo: CodigoControl; en: number } | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [pidiendo, setPidiendo] = useState(false);
  const enviar = useCallback(async () => {
    setPidiendo(true);
    setFallo(null);
    try {
      const codigo = await pedir();
      setEnviado({ codigo, en: Date.now() });
    } catch (e) {
      setFallo(e instanceof ErrorDatos && e.message ? e.message : "No pudimos enviar el código. Revisa tu conexión.");
    } finally {
      setPidiendo(false);
    }
  }, [pedir]);
  return { enviado, fallo, pidiendo, enviar };
}

export function CampoCodigo({ codigo: { enviado, fallo, pidiendo, enviar }, valor, onCambio, onCompleto, error, ocupado }: { codigo: ReturnType<typeof useCodigo>; valor: string; onCambio: (v: string) => void; onCompleto?: (v: string) => void; error: string | null; ocupado: boolean }) {
  const ahora = useReloj();
  if (!enviado)
    return fallo ? (
      <View style={{ gap: espacio[3] }}>
        <Fallo>{fallo}</Fallo>
        <Boton bloque variante="secundario" cargando={pidiendo} onPress={() => void enviar()}>
          Intentar de nuevo
        </Boton>
      </View>
    ) : (
      <View accessible accessibilityRole="progressbar" accessibilityLabel="Enviando el código" style={{ gap: espacio[3] }}>
        <Esqueleto alto={24} />
        <Esqueleto alto={64} />
      </View>
    );
  /* El reloj de la pantalla va hasta un segundo atrás de cuando llegó el código. */
  const momento = new Date(Math.max(ahora.getTime(), enviado.en));
  const vence = segundosRestantes(enviado.codigo.venceEn, momento);
  const espera = Math.ceil(enviado.codigo.reenviarEnSegundos - (momento.getTime() - enviado.en) / 1000);
  return (
    <View style={{ gap: espacio[4] }}>
      <Texto tono="2">{`Lo enviamos a ${enviado.codigo.destino} para saber que eres tú.`}</Texto>
      <CampoBase etiqueta={`Código de ${enviado.codigo.cifras} cifras`} error={error ?? fallo ?? undefined}>
        <CodigoVerificacion etiqueta={`Código de ${enviado.codigo.cifras} cifras`} longitud={enviado.codigo.cifras} valor={valor} deshabilitado={ocupado} alCambiar={onCambio} alCompletar={onCompleto} />
      </CampoBase>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: espacio[3] }}>
        <Texto nivel="pie" tono="2">
          {vence > 0 ? `Vence en ${reloj(vence)}` : "El código venció"}
        </Texto>
        {espera > 0 && vence > 0 ? (
          <Texto nivel="pie" tono="2">{`Enviar otro en ${espera} s`}</Texto>
        ) : (
          <Enlace onPress={() => (onCambio(""), void enviar())}>Enviar otro</Enlace>
        )}
      </View>
    </View>
  );
}
