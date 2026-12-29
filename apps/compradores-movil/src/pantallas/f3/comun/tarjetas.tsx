/** Rifas dentro de una conversación: la tarjeta compartida, la rifa de la que se habla y sus garantías. */
import { fecha, nivelDe, pesos, type Rifa, type Rifador } from "@clover/datos-compradores";
import { Garantias } from "@clover/ui-movil";
import { router } from "expo-router";
import { type ReactNode } from "react";
import { View } from "react-native";
import { FotoRifa } from "@/pantallas/comun/rifa";
import { garantiasDe } from "@/pantallas/f1/comun/garantias";
import { Boton, Icono, SelloGarantias, Tarjeta, Texto } from "@/locales";
import { esquina, espacio } from "@/tema";

/** Franja blanca con la rifa: foto de 48, un título y una línea. Lleva a la ficha. */
/** Compartida en un chat: con su botón, como en el tablero. */
export function RifaCompartida({ rifa }: { rifa: Rifa }) {
  return (
    <Tarjeta style={{ gap: espacio[3] }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <FotoRifa rifa={rifa} proporcion="1:1" style={[{ width: 56 }, esquina.chica]} />
        <View style={{ flex: 1, gap: 1 }}>
          <Texto nivel="cuerpoFuerte" numberOfLines={2}>
            {rifa.nombre}
          </Texto>
          <Texto nivel="pie" tono="2">
            {lineaRifa(rifa)}
          </Texto>
        </View>
      </View>
      <Boton bloque compacto etiqueta={`Ver la rifa ${rifa.nombre}`} onPress={() => router.push(`/rifa/${rifa.id}`)}>
        Ver la rifa
      </Boton>
    </Tarjeta>
  );
}

export function RifaEnChat({ rifa, titulo = rifa.nombre, detalle, pie }: { rifa: Rifa; titulo?: string; detalle: string; pie?: ReactNode }) {
  return (
    <Tarjeta onPress={() => router.push(`/rifa/${rifa.id}`)} etiqueta={`${titulo}. ${detalle}. Ver la rifa`} style={{ padding: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
        <FotoRifa rifa={rifa} proporcion="1:1" style={[{ width: 48 }, esquina.chica]} />
        <View style={{ flex: 1, gap: 1 }}>
          <Texto nivel="cuerpoFuerte" numberOfLines={2}>
            {titulo}
          </Texto>
          <Texto nivel="pie" tono="2">
            {detalle}
          </Texto>
        </View>
        <Icono nombre="adelante" tamano={20} />
      </View>
      {pie}
    </Tarjeta>
  );
}

/** «$ 80.000 · Sortea 15/01/2027». */
export const lineaRifa = (r: Rifa) => (r.estado === "en_venta" ? `${pesos(r.precioBoleto, r.moneda)} · Sortea ${fecha(r.fechaSorteo)}` : `Ventas cerradas · ${fecha(r.fechaSorteo)}`);

/** Respuesta con una rifa (C30): foto, nombre, sorteo, precio con su sello y las acciones. */
export function TarjetaRespuesta({ rifa, acciones }: { rifa: Rifa; acciones?: ReactNode }) {
  return (
    <Tarjeta style={{ gap: espacio[3] }}>
      <FotoRifa rifa={rifa} proporcion="16:9" />
      <View style={{ gap: 2 }}>
        <Texto nivel="h3">{rifa.nombre}</Texto>
        <Texto nivel="pie" tono="2">{`Sortea ${fecha(rifa.fechaSorteo)}`}</Texto>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: espacio[2] }}>
        <Texto nivel="h2">{pesos(rifa.precioBoleto, rifa.moneda)}</Texto>
        <SelloGarantias nivel={nivelDe(rifa)} />
      </View>
      {acciones}
    </Tarjeta>
  );
}

const CLAVE = { rifador: "rifador", premio: "premio", autorizacion: "autorizacion", poliza: "entrega", derechos: "derechos" } as const;

/** Las garantías de la rifa, dichas como son: lo que falta se ve pendiente. */
export function SelloCompleto({ rifa, rifador }: { rifa: Rifa; rifador: Rifador }) {
  return (
    <Garantias
      nivel={nivelDe(rifa)}
      items={garantiasDe(rifa, rifador).map((g) => ({
        clave: CLAVE[g.tipo],
        titulo: g.titulo,
        detalle: g.cumplida ? g.corto : "Todavía no la tiene",
        estado: g.cumplida ? "listo" : "pendiente",
      }))}
    />
  );
}
