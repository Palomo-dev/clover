/** Lo que ofrece el Asistente cuando alguien le cuenta que no puede parar: una pausa ya mismo y con quién hablar. */
import { fechaCorta, enDias, type TuControl } from "@clover/datos-compradores";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { useControl } from "@/estado/control";
import { Boton, Enlace, Tarjeta, Texto } from "@/locales";
import { espacio } from "@/tema";
import { RUTA, SiFalla, TarjetaLinea, useAccion } from "./piezas";

const SEMANA = 168;

export function AyudaDelAsistente({ linea, vieja }: { linea: string; /** De otro día: la pausa se toma desde «Tu control». */ vieja?: boolean }) {
  const repo = useRepositorio();
  const { control } = useControl();
  const { ocupado, fallo, hacer } = useAccion();
  const [quedo, setQuedo] = useState<TuControl | null>(null);
  const pausa = quedo?.pausa ?? control?.pausa;
  const excluida = control?.estado === "autoexclusion";
  return (
    <View style={{ gap: espacio[3] }}>
      {excluida || vieja || !control ? null : (
        <Tarjeta style={{ gap: espacio[3] }}>
          <View style={{ gap: 1 }}>
            <Texto nivel="h3">{pausa ? "Estás en pausa" : "Pausa de 7 días"}</Texto>
            <Texto nivel="pie" tono="2">{`No puedes comprar hasta el ${fechaCorta(pausa?.hasta ?? enDias(new Date(), SEMANA / 24))}`}</Texto>
          </View>
          {pausa ? (
            <Boton bloque variante="secundario" onPress={() => router.push(RUTA)}>
              Ver mi pausa
            </Boton>
          ) : (
            <Boton bloque cargando={ocupado} onPress={() => void hacer(() => repo.tomarPausa(SEMANA, "asistente")).then((c) => c && setQuedo(c))}>
              Empezar la pausa
            </Boton>
          )}
          <SiFalla>{fallo}</SiFalla>
        </Tarjeta>
      )}
      <TarjetaLinea numero={linea} detalle={linea === "106" ? "Hay alguien ahora mismo. Es gratis." : "Es gratis y en reserva."} />
      {excluida ? null : <Enlace onPress={() => router.push(`${RUTA}/autoexclusion`)}>Prefiero la autoexclusión</Enlace>}
    </View>
  );
}
