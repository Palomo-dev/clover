/** C26 · Todas las rifas compartidas en el grupo, con quién las compartió. */
import { type Rifa } from "@clover/datos-compradores";
import { useLocalSearchParams } from "expo-router";
import { Desplazable, Estado, LineaResponsable } from "@/locales";
import { espacio } from "@/tema";
import { MarcoGrupo, useGrupo } from "./comun/grupo";
import { RifaEnChat, lineaRifa } from "./comun/tarjetas";

export default function C26Rifas() {
  const { id = "g-moteros-medellin" } = useLocalSearchParams<{ id: string }>();
  const carga = useGrupo(id);
  const d = carga.datos;
  const rifas = d ? d.grupo.rifas.map((x) => d.rifas[x]).filter((r): r is Rifa => Boolean(r)) : [];

  return (
    <MarcoGrupo id={id} pestana="rifas" datos={d} cargando={carga.estado === "cargando"} error={carga.estado === "error"} onReintentar={carga.reintentar}>
      <Desplazable contentContainerStyle={{ paddingTop: espacio[4], gap: espacio[3] }}>
        {rifas.length === 0 ? (
          <Estado icono="rifas" titulo="Todavía no hay rifas" texto="Comparte una desde el chat del grupo o desde su ficha." />
        ) : (
          <>
            {rifas.map((r) => {
              const quien = d?.grupo.compartidasPor?.[r.id];
              return <RifaEnChat key={r.id} rifa={r} detalle={quien ? `${lineaRifa(r)}\nLa compartió ${quien}` : lineaRifa(r)} />;
            })}
            <LineaResponsable />
          </>
        )}
      </Desplazable>
    </MarcoGrupo>
  );
}
