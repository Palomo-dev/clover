/** La compra mínima: desde cuántos boletos se compra y por qué (tableros FichaMinimo y MinimoQue). */
import { pesos, type Rifa } from "@clover/datos-compradores";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Boton, Fila, Grupo, Hoja, Texto } from "@/locales";
import { espacio } from "@/tema";

type ConMinimo = Pick<Rifa, "compraMinima" | "pagoMinimo" | "precioBoleto" | "moneda">;

export function HojaMinimo({ rifa, visible, onCerrar }: { rifa: ConMinimo; visible: boolean; onCerrar: () => void }) {
  const n = rifa.compraMinima ?? 1;
  return (
    <Hoja
      visible={visible}
      onCerrar={onCerrar}
      titulo={`Desde ${n} boletos`}
      acciones={
        <View style={{ gap: 10 }}>
          <Boton bloque grande onPress={onCerrar}>
            Entendido
          </Boton>
          <Boton
            bloque
            grande
            variante="secundario"
            onPress={() => {
              onCerrar();
              router.navigate("/rifas?minimo=no");
            }}
          >
            Ver rifas sin mínimo
          </Boton>
        </View>
      }
      testID="hoja-minimo"
    >
      <View style={{ gap: espacio[2] }}>
        <Texto>{`Este rifador vende sus boletos de a ${n} o más, porque cada pago tiene un costo fijo y el boleto vale muy poco.`}</Texto>
        <View>
          <Fila icono="boleto" titulo="Cada boleto cuesta lo mismo" detalle={`${pesos(rifa.precioBoleto, rifa.moneda)}, lleves ${n} o ${n * 4}`} />
          <Fila icono="azar" titulo="Tú escoges los números" detalle="A mano o al azar" />
          <Fila icono="tarjeta" titulo="Es por compra" detalle={`Si vuelves otro día, también desde ${n}`} />
          <Fila icono="check" titulo={`Si quedan menos de ${n}`} detalle="Puedes llevarte los que queden" linea={false} />
        </View>
      </View>
    </Hoja>
  );
}

/** «Se compra desde 5 boletos · Son $ 10.000 por compra». Abre el porqué. */
export function FilaMinimo({ rifa }: { rifa: ConMinimo }) {
  const [abierta, setAbierta] = useState(false);
  const n = rifa.compraMinima ?? 1;
  return (
    <>
      <Grupo>
        <Fila icono="boleto" titulo={`Se compra desde ${n} boletos`} detalle={`Son ${pesos(rifa.pagoMinimo ?? n * rifa.precioBoleto, rifa.moneda)} por compra`} onPress={() => setAbierta(true)} linea={false} />
      </Grupo>
      <HojaMinimo rifa={rifa} visible={abierta} onCerrar={() => setAbierta(false)} />
    </>
  );
}
