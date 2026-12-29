/** Perfil público de un comprador (C22 y «Ver cómo te ven» de C21): solo lo que la persona decidió mostrar. */
import { cantidad, fecha, miles, type PerfilComprador } from "@clover/datos-compradores";
import { router } from "expo-router";
import { type ReactNode } from "react";
import { View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { CajaIcono, Etiqueta, Fila, FilaChips, Grupo, Seccion, Tarjeta, Texto } from "@/locales";
import { FotoRifa } from "@/pantallas/comun/rifa";
import { AvatarGrupo } from "@/pantallas/cuenta/gente-comun";
import { ChipGusto } from "@/pantallas/cuenta/gustos-comun";
import { espacio, esquina } from "@/tema";
import { AvatarF3, Nota } from "./piezas";

/** Chips que solo se leen. */
export function ChipsLectura({ textos }: { textos: string[] }) {
  return (
    <FilaChips>
      {textos.map((t) => (
        <ChipGusto key={t} nombre={t} />
      ))}
    </FilaChips>
  );
}

/** Qué eligió mostrar, en una frase. */
export function notaPrivacidad(p: PerfilComprador, conFoto: boolean): string {
  const partes = ["su alias"];
  if (conFoto) partes.push("su foto");
  if (p.intereses && p.intereses.length > 0) partes.push("sus intereses");
  if (p.siguiendo && p.siguiendo.length > 0) partes.push("a quién sigue");
  if (p.premios && p.premios.length > 0) partes.push("sus premios");
  if (p.rifas && p.rifas.length > 0) partes.push("las rifas por las que va");
  if (p.grupos && p.grupos.length > 0) partes.push("sus grupos");
  const lista = partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`;
  return `${p.alias} eligió mostrar solo ${lista}.`;
}

/** Avatar grande, nombre y ciudad. */
export function CabeceraPerfil({ iniciales, nombre, detalle, foto, gris, empresa, sello }: { iniciales: string; nombre: string; detalle?: string; foto?: string | null; gris?: boolean; empresa?: boolean; sello?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[4] }}>
      <AvatarF3 iniciales={iniciales} tamano={88} foto={foto} gris={gris} empresa={empresa} sello={sello} />
      <View style={{ flex: 1, gap: 2 }}>
        <Texto nivel={nombre.length > 13 ? "h2" : "h1"} tono={gris ? "2" : "1"}>
          {nombre}
        </Texto>
        {detalle ? <Texto tono="2">{detalle}</Texto> : null}
      </View>
    </View>
  );
}

const TuTambien = () => (
  <View style={{ alignSelf: "center" }}>
    <Etiqueta tono="exito">Tú también</Etiqueta>
  </View>
);

/** Las rifas por las que va: con su foto si la rifa carga. */
function RifasDePerfil({ perfil }: { perfil: PerfilComprador }) {
  const rifas = perfil.rifas ?? [];
  const fichas = useCarga(async (r) => Promise.all(rifas.map((x) => r.rifa(x.id).then((f) => f.rifa).catch(() => null))), [perfil.id]);
  if (rifas.length === 0) return null;
  return (
    <Seccion titulo="Va por estas rifas">
      <Grupo>
        {rifas.map((r, i) => {
          const ficha = fichas.datos?.find((f) => f?.id === r.id);
          const sorteo = r.fechaSorteo ?? ficha?.fechaSorteo;
          return (
            <Fila
              key={r.id}
              izquierda={ficha ? <FotoRifa rifa={ficha} proporcion="1:1" style={[{ width: 56 }, esquina.chica]} /> : <CajaIcono icono="boleto" />}
              titulo={r.nombre}
              detalle={sorteo ? `Sortea ${fecha(sorteo)}` : undefined}
              derecha={r.tuTambien ? <TuTambien /> : undefined}
              sinFlecha={r.tuTambien}
              etiqueta={[r.nombre, sorteo ? `Sortea ${fecha(sorteo)}` : null, r.tuTambien ? "Tú también" : null].filter(Boolean).join(", ")}
              linea={i < rifas.length - 1}
              onPress={() => router.push(`/rifa/${r.id}`)}
            />
          );
        })}
      </Grupo>
      <Nota>Decidió mostrarlas. Nunca se ven sus números ni cuánto gasta.</Nota>
    </Seccion>
  );
}

function GruposDePerfil({ perfil }: { perfil: PerfilComprador }) {
  const grupos = perfil.grupos ?? [];
  if (grupos.length === 0) return null;
  return (
    <Seccion titulo="Grupos">
      <Grupo>
        {grupos.map((g, i) => (
          <Fila
            key={g.id}
            izquierda={<AvatarGrupo foto={g.foto} tamano={44} />}
            titulo={g.nombre}
            detalle={g.miembros ? cantidad(g.miembros, "miembro") : undefined}
            derecha={g.tuTambien ? <TuTambien /> : undefined}
            sinFlecha={g.tuTambien}
            linea={i < grupos.length - 1}
            onPress={g.tuTambien ? () => router.push(`/grupo/${g.id}`) : undefined}
          />
        ))}
      </Grupo>
    </Seccion>
  );
}

/** Seguidores, grupos y desde cuándo: solo lo que se sabe. */
export function cifrasDePerfil(p: PerfilComprador): { valor: string; texto: string }[] {
  const grupos = p.grupos?.length ?? 0;
  return [
    ...(p.seguidores !== undefined ? [{ valor: miles(p.seguidores), texto: p.seguidores === 1 ? "Seguidor" : "Seguidores" }] : []),
    ...(grupos > 0 ? [{ valor: String(grupos), texto: grupos === 1 ? "Grupo" : "Grupos" }] : []),
    ...(p.enCloverDesde ? [{ valor: String(p.enCloverDesde), texto: "En Clover desde" }] : []),
  ];
}

/** Lo visible del perfil: rifas, grupos, premios, intereses, a quién sigue y la nota de privacidad. */
export function ContenidoPublico({ perfil, conFoto, despues }: { perfil: PerfilComprador; conFoto: boolean; despues?: ReactNode }) {
  const { intereses = [], siguiendo = [], premios = [] } = perfil;
  const nada = intereses.length + siguiendo.length + premios.length + (perfil.rifas?.length ?? 0) + (perfil.grupos?.length ?? 0) === 0;
  if (nada && !despues)
    return (
      <Tarjeta style={{ alignItems: "center", gap: espacio[2], paddingVertical: espacio[6] }}>
        <CajaIcono icono="candado" grande />
        <Texto nivel="h2" alineacion="center">
          Prefiere la reserva
        </Texto>
        <Texto tono="2" alineacion="center">
          {notaPrivacidad(perfil, conFoto)}
        </Texto>
      </Tarjeta>
    );
  return (
    <>
      <RifasDePerfil perfil={perfil} />
      <GruposDePerfil perfil={perfil} />
      {premios.length > 0 ? (
        <Seccion titulo="Premios ganados">
          <Grupo>
            {premios.map((p, i) => (
              <Fila key={p.rifa} icono="premio" titulo={p.rifa} detalle={fecha(p.fecha)} linea={i < premios.length - 1} />
            ))}
          </Grupo>
        </Seccion>
      ) : null}
      {intereses.length > 0 ? (
        <Seccion titulo="Le interesan">
          <ChipsLectura textos={intereses} />
        </Seccion>
      ) : null}
      {siguiendo.length > 0 ? (
        <Seccion titulo="Sigue a">
          <Texto>{siguiendo.join(" · ")}</Texto>
        </Seccion>
      ) : null}
      <Nota>{notaPrivacidad(perfil, conFoto)}</Nota>
      {despues}
    </>
  );
}
