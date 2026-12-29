/** Lo que el asistente agrega con la compra mínima y el lugar (tableros AsistenteMinimo y AsistenteLugar). */
import { fecha, nombreLoteria, numeroBoleto, pesos, type Rifa } from "@clover/datos-compradores";
import { Numero } from "@clover/ui-movil";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Boton, Enlace, LineaResponsable, Tarjeta, Texto } from "@/locales";
import { espacio, esquina } from "@/tema";
import { Enlaces, FotoRifa } from "../comun/rifa";
import { HojaQueLugar } from "./lugar";

/** Varios números en una sola compra: nada se reserva sin tocar «Sí, reservar los 5». */
export function PropuestaVarios({ rifa, numeros, activo, reservando, onReservar, onCambiar }: { rifa: Rifa; numeros: string[]; activo: boolean; reservando: boolean; onReservar: () => void; onCambiar: () => void }) {
  return (
    <>
      <Tarjeta style={{ gap: espacio[4] }}>
        <View accessible style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <FotoRifa rifa={rifa} proporcion="1:1" style={[{ width: 52 }, esquina.chica]} />
          <View style={{ flex: 1, gap: 1 }}>
            <Texto nivel="h3" style={{ fontSize: 16 }}>
              {rifa.nombre}
            </Texto>
            <Texto nivel="pie" tono="2">{`${fecha(rifa.fechaSorteo)} · ${nombreLoteria(rifa.loteria)}`}</Texto>
          </View>
        </View>
        <View accessible accessibilityLabel={`Números ${numeros.join(", ")}`} style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
          {numeros.map((n) => (
            <Numero key={n} numero={numeroBoleto(n, rifa.cifras)} estado="seleccionado" estatico ancho={86} />
          ))}
        </View>
        <View accessible style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: espacio[2] }}>
          <Texto nivel="pie" tono="2">{`${numeros.length} boletos de ${pesos(rifa.precioBoleto, rifa.moneda)}`}</Texto>
          <Texto nivel="h2">{pesos(rifa.precioBoleto * numeros.length, rifa.moneda)}</Texto>
        </View>
        {activo ? (
          <Boton bloque grande variante="compra" cargando={reservando} onPress={onReservar}>
            {`Sí, reservar los ${numeros.length}`}
          </Boton>
        ) : null}
      </Tarjeta>
      {activo ? (
        <Enlaces>
          <Enlace onPress={onCambiar}>Cambiar números</Enlace>
          {(rifa.compraMinima ?? 1) > 1 ? <Enlace onPress={() => router.navigate("/rifas?minimo=no")}>Ver rifas sin mínimo</Enlace> : null}
        </Enlaces>
      ) : null}
      <LineaResponsable />
    </>
  );
}

/** «Ver rifas para Medellín» y qué significa cada lugar. */
export function BotonesPorLugar({ ciudad }: { ciudad?: string }) {
  const [que, setQue] = useState(false);
  return (
    <View style={{ alignItems: "flex-start", gap: espacio[2] }}>
      <Boton compacto onPress={() => router.navigate("/rifas?orden=cerca")}>
        {ciudad ? `Ver rifas para ${ciudad}` : "Ver rifas para tu ciudad"}
      </Boton>
      <Boton compacto variante="secundario" onPress={() => setQue(true)}>
        Qué significa cada lugar
      </Boton>
      <HojaQueLugar visible={que} onCerrar={() => setQue(false)} />
    </View>
  );
}
