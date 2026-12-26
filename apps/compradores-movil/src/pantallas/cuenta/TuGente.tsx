/** Amigos, rifadores que sigue y seguidores (tableros PerfilAmigos y PerfilSiguiendo). */
import type { Persona } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, BotonIcono, Chip, Dialogo, FilaChips, Grupo, Seccion } from "@/locales";
import { espacio } from "@/tema";
import { FilaPersona, compartirPerfil, useEscribirle, useSeguimiento } from "./gente-comun";
import { useAlVolver } from "./gustos-comun";
import { Aparte, Centrado, ConSesion, Esperando, MarcoCuenta, NoCargo } from "./piezas";

export type VistaGente = "amigos" | "rifadores" | "seguidores";
const TITULO: Record<VistaGente, string> = { amigos: "Amigos", rifadores: "Rifadores", seguidores: "Seguidores" };
const esVista = (v: string | undefined): v is VistaGente => v === "amigos" || v === "rifadores" || v === "seguidores";

function Contenido() {
  const { ver } = useLocalSearchParams<{ ver?: string }>();
  const { sesion } = useApp();
  const [vista, setVista] = useState<VistaGente>(esVista(ver) ? ver : "amigos");
  const c = useCarga(async (r) => {
    const [amigos, seguidos, seguidores] = await Promise.all([r.amigos(), r.seguidos(), r.seguidores()]);
    return { amigos, seguidos, seguidores };
  }, []);
  useAlVolver(() => void c.refrescar());
  const { sigue, seguir } = useSeguimiento();
  const escribirle = useEscribirle();
  const [dejar, setDejar] = useState<Persona | null>(null);

  const botonSeguir = (p: Persona, texto: string) => {
    const si = sigue(p);
    return (
      <Boton compacto variante={si ? "secundario" : "principal"} etiqueta={si ? `Dejar de seguir a ${p.nombre}` : `${texto} a ${p.nombre}`} onPress={() => (si ? setDejar(p) : void seguir(p, true))}>
        {si ? "Siguiendo" : texto}
      </Boton>
    );
  };
  const botonEscribir = (p: Persona) => (
    <Boton compacto variante="secundario" etiqueta={`Escribirle a ${p.nombre}`} onPress={() => void escribirle(p.id)}>
      Escribirle
    </Boton>
  );
  const lista = (gente: Persona[], boton: (p: Persona) => ReactNode) => (
    <Grupo>
      {gente.map((p, i) => (
        <FilaPersona key={p.id} p={p} boton={boton(p)} linea={i < gente.length - 1} />
      ))}
    </Grupo>
  );

  const cuerpo = () => {
    if (c.estado === "cargando") return <Esperando etiqueta="Cargando tu gente" altos={[44, 144, 144]} />;
    if (c.estado === "error") return <NoCargo titulo="No cargó tu gente" onReintentar={c.reintentar} />;
    const { amigos, seguidos, seguidores } = c.datos;
    const rifadores = seguidos.filter((p) => p.tipo === "rifador");
    const deAmigos = new Set(amigos.map((p) => p.id));
    const meSiguen = seguidores.filter((p) => !deAmigos.has(p.id));
    const idsMeSiguen = new Set(meSiguen.map((p) => p.id));
    // A quien sigue y no le sigue: no es amigo, pero tampoco se pierde de vista.
    const soloYo = seguidos.filter((p) => p.tipo === "comprador" && !deAmigos.has(p.id) && !idsMeSiguen.has(p.id));
    const cuentas: Record<VistaGente, number> = { amigos: amigos.length, rifadores: rifadores.filter((p) => sigue({ ...p, loSigo: true })).length, seguidores: seguidores.length };
    return (
      <>
        <FilaChips corrida enfocar={(Object.keys(TITULO) as VistaGente[]).indexOf(vista)}>
          {(Object.keys(TITULO) as VistaGente[]).map((v) => (
            <Chip key={v} activo={vista === v} onPress={() => setVista(v)}>
              {`${TITULO[v]} · ${cuentas[v]}`}
            </Chip>
          ))}
        </FilaChips>
        {vista === "amigos" ? (
          <>
            {amigos.length > 0 ? (
              <View style={{ gap: espacio[3] }}>
                {lista(amigos, botonEscribir)}
                <Aparte>Son amigos cuando los dos se siguen. Se escriben directo y se invitan a grupos.</Aparte>
              </View>
            ) : (
              <Centrado
                icono="usuarios"
                titulo="Todavía no tienes amigos aquí"
                texto="Sigue a alguien. Si también te sigue, quedan como amigos."
                acciones={[{ texto: "Buscar personas", onPress: () => router.push("/comunidad") }]}
              />
            )}
            {meSiguen.length > 0 ? <Seccion titulo="Te siguen">{lista(meSiguen, (p) => botonSeguir(p, "Seguir también"))}</Seccion> : null}
            {soloYo.length > 0 ? <Seccion titulo="Sigues a">{lista(soloYo, (p) => botonSeguir({ ...p, loSigo: true }, "Seguir"))}</Seccion> : null}
          </>
        ) : vista === "rifadores" ? (
          rifadores.length > 0 ? (
            <View style={{ gap: espacio[3] }}>
              {lista(rifadores, (p) => botonSeguir({ ...p, loSigo: true }, "Seguir"))}
              <Aparte>Sus videos nuevos aparecen primero en Descubrir.</Aparte>
            </View>
          ) : (
            <Centrado icono="seguir" titulo="No sigues a ningún rifador" texto="Sigue a uno desde su perfil y ves primero sus rifas." acciones={[{ texto: "Ver rifas", onPress: () => router.navigate("/rifas") }]} />
          )
        ) : seguidores.length > 0 ? (
          lista(seguidores, (p) => (p.esAmigo || deAmigos.has(p.id) ? botonEscribir(p) : botonSeguir(p, "Seguir también")))
        ) : (
          <Centrado icono="usuarios" titulo="Todavía nadie te sigue" texto="Comparte tu perfil con quien quieras tener cerca." acciones={[{ texto: "Compartir mi perfil", icono: "compartir", onPress: () => compartirPerfil(sesion?.alias ?? "") }]} />
        )}
      </>
    );
  };

  return (
    <MarcoCuenta
      titulo={TITULO[vista]}
      testID="tu-gente"
      acciones={<BotonIcono variante="relleno" icono="mas" etiqueta="Buscar personas" onPress={() => router.push("/comunidad")} />}
      refrescar={{ actualizando: c.actualizando, onRefresh: () => void c.recargar() }}
      capas={
        <Dialogo
          visible={dejar !== null}
          titulo={`¿Dejar de seguir a ${dejar?.nombre ?? ""}?`}
          texto={dejar?.tipo === "rifador" ? "Sus videos ya no aparecerán primero en Descubrir." : "Si te escribe, le llega como solicitud. No le avisamos."}
          confirmar={{
            texto: "Dejar de seguir",
            onPress: () => {
              if (dejar) void seguir(dejar, false);
              setDejar(null);
            },
          }}
          cancelar={{ texto: "Cancelar", onPress: () => setDejar(null) }}
        />
      }
    >
      {cuerpo()}
    </MarcoCuenta>
  );
}

export default function PantallaTuGente() {
  return (
    <ConSesion ruta="/tu-gente" texto="Ingresa para ver a tu gente.">
      <Contenido />
    </ConSesion>
  );
}
