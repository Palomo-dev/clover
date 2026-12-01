/** Perfil público de un comprador (C22 y «Ver cómo te ven» de C21): solo lo que la persona decidió mostrar. */
import { type PerfilComprador } from "@clover/datos-compradores";
import { type ReactNode } from "react";
import { View } from "react-native";
import { Texto } from "@/locales";
import { color, espacio } from "@/tema";
import { AvatarF3, Nota } from "./piezas";

/** Chip de solo lectura: mismo dibujo que el Chip de filtro activo, sin interacción. */
export function ChipLectura({ children }: { children: string }) {
  return (
    <View style={{ height: 40, paddingHorizontal: espacio[4], borderRadius: 999, backgroundColor: color.tinta, justifyContent: "center" }}>
      <Texto style={{ color: color.papel }}>{children}</Texto>
    </View>
  );
}

export function FilaChipsLectura({ textos }: { textos: string[] }) {
  return (
    <View accessible accessibilityLabel={textos.join(", ")} style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
      {textos.map((t) => (
        <ChipLectura key={t}>{t}</ChipLectura>
      ))}
    </View>
  );
}

/** Qué eligió mostrar, en una frase. */
export function notaPrivacidad(p: PerfilComprador, conFoto: boolean): string {
  const partes = ["su alias"];
  if (conFoto) partes.push("su foto");
  if (p.intereses && p.intereses.length > 0) partes.push("sus intereses");
  if (p.siguiendo && p.siguiendo.length > 0) partes.push("a quién sigue");
  if (p.premios && p.premios.length > 0) partes.push("sus premios");
  const lista = partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`;
  return `${p.alias} eligió mostrar solo ${lista}.`;
}

export function CabeceraPerfil({ perfil, foto, gris }: { perfil: PerfilComprador; foto?: string | null; gris?: boolean }) {
  return (
    <View style={{ gap: espacio[3] }}>
      <AvatarF3 iniciales={perfil.iniciales} tamano={88} foto={foto} gris={gris} />
      <Texto nivel="h3" accessibilityRole="header" tono={gris ? "2" : "1"}>
        {perfil.alias}
      </Texto>
    </View>
  );
}

/** Lo visible del perfil: intereses, a quién sigue, premios y la nota de privacidad. */
export function ContenidoPublico({ perfil, conFoto, despues }: { perfil: PerfilComprador; conFoto: boolean; despues?: ReactNode }) {
  return (
    <View style={{ gap: espacio[5] }}>
      {perfil.intereses && perfil.intereses.length > 0 ? (
        <View style={{ gap: espacio[3] }}>
          <Texto nivel="h3" accessibilityRole="header">
            Intereses
          </Texto>
          <FilaChipsLectura textos={perfil.intereses} />
        </View>
      ) : null}
      {perfil.siguiendo && perfil.siguiendo.length > 0 ? (
        <View style={{ gap: espacio[2] }}>
          <Texto nivel="h3" accessibilityRole="header">
            Siguiendo
          </Texto>
          <Texto>{perfil.siguiendo.join(" · ")}</Texto>
        </View>
      ) : null}
      {perfil.premios && perfil.premios.length > 0 ? (
        <View style={{ gap: espacio[2] }}>
          <Texto nivel="h3" accessibilityRole="header">
            Premios ganados
          </Texto>
          {perfil.premios.map((p) => (
            <Texto key={p.rifa}>{p.rifa}</Texto>
          ))}
        </View>
      ) : null}
      <Nota>{notaPrivacidad(perfil, conFoto)}</Nota>
      {despues}
    </View>
  );
}
