/** Se cumplió el tiempo y quiere volver a comprar: elige un límite, lo confirma con el código y espera unos días. */
import { diaSinAno, enDias, PERIODO, PERIODOS, type PeriodoLimite, type TuControl } from "@clover/datos-compradores";
import { Redirect, router } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { Boton, Segmentado, Texto, useAtrasAndroid } from "@/locales";
import { espacio } from "@/tema";
import { MarcoCuenta } from "../cuenta/piezas";
import { CampoCodigo, useCodigo } from "./Codigo";
import { CampoMonto, conControl, NotaFuerte, Rapidos, RUTA, useAccion } from "./piezas";

function Contenido({ control }: { control: TuControl }) {
  const repo = useRepositorio();
  const [paso, setPaso] = useState<"limite" | "codigo">("limite");
  const [periodo, setPeriodo] = useState<PeriodoLimite>("mes");
  const [valor, setValor] = useState(0);
  const [escrito, setEscrito] = useState("");
  const { ocupado, fallo, hacer, olvidarFallo } = useAccion();
  const pedir = useCallback(() => repo.pedirCodigoRegreso(), [repo]);
  const codigo = useCodigo(pedir);
  const atras = () => {
    olvidarFallo();
    setEscrito("");
    if (paso === "codigo") setPaso("limite");
    else if (router.canGoBack()) router.back();
    else router.navigate(RUTA);
  };
  useAtrasAndroid(() => {
    if (!ocupado) atras();
    return true;
  });
  const { esperaVolverDias: espera, limiteVolverMeses: meses } = control.opciones;
  const x = control.autoexclusion;
  if (!x?.puedePedirVolver || x.regreso) return <Redirect href={RUTA} />;

  const enviar = async (v = escrito) => {
    if (await hacer(() => repo.pedirRegreso({ periodo, limite: valor, codigo: v }))) router.navigate(RUTA);
    else setEscrito("");
  };
  const cifras = codigo.enviado?.codigo.cifras ?? 6;
  return (
    <MarcoCuenta
      titulo="Volver a comprar"
      onAtras={atras}
      testID={`volver-${paso}`}
      pie={
        paso === "limite" ? (
          <Boton bloque deshabilitado={valor === 0} onPress={() => (setPaso("codigo"), void codigo.enviar())}>
            Pedir volver
          </Boton>
        ) : (
          <Boton bloque cargando={ocupado} deshabilitado={escrito.length < cifras} onPress={() => void enviar()}>
            Confirmar el pedido
          </Boton>
        )
      }
    >
      {paso === "limite" ? (
        <>
          <NotaFuerte fuerte={`Piénsalo ${espera} días.`}>{`Piénsalo ${espera} días. El ${diaSinAno(enDias(new Date(), espera))} te preguntamos otra vez. Si no respondes, la autoexclusión sigue.`}</NotaFuerte>
          <View style={{ gap: espacio[1] }}>
            <Texto nivel="h2">Vuelve con un límite</Texto>
            <Texto tono="2">{`Es obligatorio los primeros ${meses} meses. Luego lo cambias cuando quieras.`}</Texto>
          </View>
          <Segmentado etiqueta="Cada cuánto" opciones={PERIODOS.map((p) => ({ valor: p, texto: PERIODO[p].chip }))} valor={periodo} onCambio={setPeriodo} />
          <CampoMonto valor={valor} moneda={control.moneda} onCambio={setValor} etiqueta={`Tu límite por ${PERIODO[periodo].nombre}`} />
          <Rapidos valores={control.opciones.botonesVolver} valor={valor} moneda={control.moneda} onElegir={setValor} />
        </>
      ) : (
        <>
          <Texto nivel="h1">Escribe el código</Texto>
          <CampoCodigo codigo={codigo} valor={escrito} onCambio={(v) => (olvidarFallo(), setEscrito(v))} error={fallo} ocupado={ocupado} />
        </>
      )}
    </MarcoCuenta>
  );
}
export default conControl(Contenido, "Volver a comprar");
