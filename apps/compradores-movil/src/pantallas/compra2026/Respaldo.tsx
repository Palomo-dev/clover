/** Respaldo de entrega Clover (tablero Respaldo): qué cubre, de dónde sale la plata y qué hay que saber. */
import { RESPALDO_NO_ES_SEGURO } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { BotonIcono, Enlace, Grupo, Seccion, Texto } from "@/locales";
import { espacio } from "@/tema";
import { Esperando, MarcoCuenta, NoCargo } from "../cuenta/piezas";
import { FilaQue } from "./caso-piezas";
import { buscarRespaldo, Certificado, compartirRespaldo, RespaldoNoExiste } from "./respaldo-piezas";

export default function Respaldo() {
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  const carga = useCarga((repo) => buscarRespaldo(repo, codigo), [codigo]);
  const r = carga.estado === "listo" ? carga.datos : undefined;
  return (
    <MarcoCuenta
      titulo="Respaldo de entrega"
      respaldo="/rifas"
      centrada={carga.estado === "error" || r === null}
      acciones={r ? <BotonIcono variante="relleno" icono="compartir" etiqueta="Compartir" onPress={() => void compartirRespaldo(r)} /> : undefined}
      refrescar={{ actualizando: carga.actualizando, onRefresh: () => void carga.recargar() }}
      testID="respaldo"
    >
      {carga.estado === "error" ? (
        <NoCargo titulo="No pudimos cargar el respaldo" onReintentar={carga.reintentar} />
      ) : r === undefined ? (
        <Esperando etiqueta="Cargando el respaldo" altos={[248, 120, 220, 280]} />
      ) : r === null ? (
        <RespaldoNoExiste codigo={codigo} onOtro={() => router.replace("/verificar")} />
      ) : (
        <>
          <Certificado r={r} />
          <View style={{ gap: espacio[2] }}>
            <Texto nivel="h1" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 35 }}>
              Si no te entregan, respondemos
            </Texto>
            <Texto>{`Si ganas y pasan ${r.diasEntrega} días sin que el rifador te entregue, Clover te entrega el mismo premio o uno equivalente, de igual o mayor valor.`}</Texto>
          </View>
          <Seccion titulo="De dónde sale la plata">
            <Grupo>
              <FilaQue icono="candado" titulo="De las ventas, que están guardadas" texto="El rifador no las recibe hasta entregar" />
              <FilaQue icono="banco" titulo="Del fondo de Clover" texto="Si las ventas no alcanzan" />
              <FilaQue icono="documento" titulo="Del rifador" texto="Firmó que le responde a Clover" linea={false} />
            </Grupo>
          </Seccion>
          <Seccion titulo="Lo que tienes que saber">
            <Grupo>
              <FilaQue icono="check" titulo="No te cuesta nada" texto="Ya viene con tu boleto" />
              <FilaQue icono="perfil" titulo="Reclama a tiempo" texto="Tu identidad se verifica como en cualquier premio" />
              <FilaQue icono="poliza" titulo="Hace las veces de la póliza" texto="Todavía no trabajamos con una aseguradora. Cuando la haya, responde ella" />
              <FilaQue icono="info" titulo={RESPALDO_NO_ES_SEGURO} linea={false} />
            </Grupo>
          </Seccion>
          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: espacio[5], rowGap: espacio[2] }}>
            <Enlace onPress={() => router.push(`/respaldo/${r.codigo}/documento`)}>Ver el documento</Enlace>
            <Enlace onPress={() => router.push(`/verificar/${r.codigo}`)}>Comprobar el código</Enlace>
          </View>
        </>
      )}
    </MarcoCuenta>
  );
}
