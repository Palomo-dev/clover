/** C26 · Grupo, pestaña «Rifas»: rifas compartidas en el grupo, con quién las compartió. */
import { fecha, miles, pesos, type Rifa } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";
import { Estado, LineaResponsable, Texto } from "@/locales";
import { espacio, margen } from "@/tema";
import { MarcoGrupo, useGrupo } from "./comun/grupo";
import { TarjetaCompacta } from "./comun/tarjetas";

function lineaRifa(r: Rifa): string {
  return r.estado === "en_venta"
    ? `${pesos(r.precioBoleto)} · Sorteo ${fecha(r.fechaSorteo)} · ${miles(r.vendidos)} de ${miles(r.cantidadBoletos)} vendidos`
    : `Ventas cerradas · Sorteo ${fecha(r.fechaSorteo)}`;
}

export default function C26Rifas() {
  const { id = "g-moteros-medellin" } = useLocalSearchParams<{ id: string }>();
  const carga = useGrupo(id);
  const d = carga.datos;
  const rifas = d ? d.grupo.rifas.map((x) => d.rifas[x]).filter((r): r is Rifa => Boolean(r)) : [];

  return (
    <MarcoGrupo id={id} pestana="rifas" datos={d} cargando={carga.estado === "cargando"} error={carga.estado === "error"} onReintentar={carga.reintentar}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: margen, paddingVertical: espacio[4], gap: espacio[3] }}>
        {rifas.length === 0 ? (
          <Estado icono="rifas" titulo="Todavía nadie ha compartido una rifa." />
        ) : (
          <>
            <Texto nivel="cuerpoFuerte" accessibilityRole="header">
              Rifas compartidas en el grupo
            </Texto>
            {rifas.map((r) => {
              const quien = d?.grupo.compartidasPor?.[r.id];
              return (
                <TarjetaCompacta
                  key={r.id}
                  titulo={r.nombre}
                  lineas={[lineaRifa(r)]}
                  abajo={quien ? <Texto nivel="pie" tono="2">{`Compartida por ${quien}`}</Texto> : undefined}
                  onPress={() => router.push(`/rifa/${r.id}`)}
                />
              );
            })}
            <View style={{ paddingTop: espacio[2] }}>
              <LineaResponsable />
            </View>
          </>
        )}
      </ScrollView>
    </MarcoGrupo>
  );
}
