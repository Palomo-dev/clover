/** Tu gente en Clover (tablero Comunidad): quién va por las mismas rifas, grupos de lo que le gusta e invitaciones. */
import type { GrupoResumen, Persona } from "@clover/datos-compradores";
import { Bloque, Buscador } from "@clover/ui-movil";
import { router } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, BotonIcono, Enlace, Grupo, Seccion, Tarjeta, Texto, TituloGrande } from "@/locales";
import { espacio } from "@/tema";
import { FilaGrupo, FilaPersona, compartirPerfil, useEntrarAGrupo, useSeguimiento } from "./gente-comun";
import { useAlVolver } from "./gustos-comun";
import { Aparte, Centrado, ConSesion, Esperando, MarcoCuenta, NoCargo } from "./piezas";

const MINIMO = 3;
const ESPERA_MS = 300;

/** El texto cuando la persona deja de escribir. */
function useDemorado(valor: string): string {
  const [quieto, setQuieto] = useState(valor);
  useEffect(() => {
    const reloj = setTimeout(() => setQuieto(valor), ESPERA_MS);
    return () => clearTimeout(reloj);
  }, [valor]);
  return quieto;
}

const Nota = ({ children }: { children: ReactNode }) => (
  <Tarjeta style={{ gap: espacio[2] }}>
    {typeof children === "string" ? <Texto tono="2">{children}</Texto> : children}
  </Tarjeta>
);

function Contenido() {
  const { sesion } = useApp();
  const alias = sesion?.alias ?? "";
  const [texto, setTexto] = useState("");
  const q = texto.trim();
  const buscado = useDemorado(q);
  const c = useCarga(async (r) => {
    const [comunidad, invitaciones] = await Promise.all([r.comunidad(), r.invitacionesGrupos().catch(() => [])]);
    return { comunidad, invitaciones };
  }, []);
  const b = useCarga(async (r) => ({ de: buscado, r: buscado.length >= MINIMO ? await r.buscarEnComunidad(buscado) : null }), [buscado]);
  useAlVolver(() => void c.refrescar());
  const { sigue, seguir } = useSeguimiento();
  const entradas = useEntrarAGrupo();

  const personas = (lista: Persona[]) => (
    <Grupo>
      {lista.map((p, i) => {
        const si = sigue(p);
        return (
          <FilaPersona
            key={p.id}
            p={p}
            detalle={p.rifaEnComun?.nombre ?? p.motivo ?? p.ciudad}
            linea={i < lista.length - 1}
            boton={
              <Boton compacto variante={si ? "secundario" : "principal"} etiqueta={si ? `Dejar de seguir a ${p.nombre}` : `Seguir a ${p.nombre}`} onPress={() => void seguir(p, !si)}>
                {si ? (p.meSigue ? "Amigos" : "Siguiendo") : "Seguir"}
              </Boton>
            }
          />
        );
      })}
    </Grupo>
  );
  const grupos = (lista: GrupoResumen[]) => (
    <Grupo>
      {lista.map((g, i) => (
        <FilaGrupo key={g.id} g={g} entradas={entradas} linea={i < lista.length - 1} />
      ))}
    </Grupo>
  );

  const resultados = () => {
    if (b.estado === "error") return <NoCargo titulo="No pudimos buscar" onReintentar={b.reintentar} />;
    if (b.estado === "cargando" || !b.datos.r || b.datos.de !== q) return <Esperando etiqueta="Buscando" altos={[80, 80, 80]} />;
    const { personas: gente, grupos: suyos } = b.datos.r;
    if (gente.length + suyos.length === 0) return <Centrado icono="buscar" titulo={`Nada con «${buscado}»`} texto="Revisa cómo se escribe el alias. Quien se oculta no sale aquí." />;
    return (
      <>
        {gente.length > 0 ? <Seccion titulo="Personas">{personas(gente)}</Seccion> : null}
        {suyos.length > 0 ? <Seccion titulo="Grupos">{grupos(suyos)}</Seccion> : null}
      </>
    );
  };

  const inicio = () => {
    if (c.estado === "error") return <NoCargo titulo="No cargó tu gente" onReintentar={c.reintentar} />;
    if (c.estado === "cargando") return <Esperando etiqueta="Cargando tu gente" altos={[216, 240]} />;
    const { comunidad, invitaciones } = c.datos;
    const invitado = new Set(invitaciones.map((g) => g.id));
    const publicos = comunidad.grupos.filter((g) => !invitado.has(g.id));
    return (
      <>
        {invitaciones.length > 0 ? <Seccion titulo="Te invitaron">{grupos(invitaciones)}</Seccion> : null}
        <Seccion titulo="Van por tus mismas rifas">
          {comunidad.personas.length > 0 ? personas(comunidad.personas) : <Nota>{comunidad.personasVacio ?? "Todavía nadie que vaya por tus rifas quiso mostrarlas."}</Nota>}
          <Aparte>{comunidad.nota ?? "Solo sale quien elige mostrar sus rifas."}</Aparte>
        </Seccion>
        <Seccion titulo="Grupos de lo que te gusta">
          {publicos.length > 0 ? (
            grupos(publicos)
          ) : (
            <Nota>
              <Texto tono="2">{comunidad.gruposVacio ?? "Todavía no hay grupos de lo que te gusta."}</Texto>
              <Enlace onPress={() => router.push("/grupo/nuevo")}>Crear un grupo</Enlace>
            </Nota>
          )}
        </Seccion>
        <Bloque tono="trebol" style={{ padding: 20, gap: espacio[3] }}>
          <View style={{ gap: espacio[1] }}>
            <Texto nivel="h2">Trae a alguien</Texto>
            <Texto>Comparte tu perfil y síganse. Solo mayores de 18.</Texto>
          </View>
          <Boton bloque icono="compartir" onPress={() => compartirPerfil(alias)}>
            Compartir mi perfil
          </Boton>
        </Bloque>
      </>
    );
  };

  return (
    <MarcoCuenta
      testID="comunidad"
      acciones={<BotonIcono variante="relleno" icono="compartir" etiqueta="Compartir mi perfil" onPress={() => compartirPerfil(alias)} />}
      refrescar={{ actualizando: c.actualizando, onRefresh: () => void c.recargar() }}
    >
      <View style={{ gap: espacio[4] }}>
        <TituloGrande>Tu gente en Clover</TituloGrande>
        <Buscador valor={texto} alCambiar={setTexto} etiqueta="Busca un alias o un grupo" ayuda="Busca un alias o un grupo" />
      </View>
      {q.length > 0 && q.length < MINIMO ? <Nota>{`Escribe al menos ${MINIMO} letras.`}</Nota> : q.length >= MINIMO ? resultados() : inicio()}
    </MarcoCuenta>
  );
}

export default function PantallaComunidad() {
  return (
    <ConSesion ruta="/comunidad" texto="Ingresa para ver a tu gente y tus grupos.">
      <Contenido />
    </ConSesion>
  );
}
