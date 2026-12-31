/** C26 · El grupo por dentro (tablero GrupoMiembros): invitar, miembros con sus acciones y rifas compartidas. */
import { cantidad, type Rifa } from "@clover/datos-compradores";
import { Buscador } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { RefreshControl, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, Desplazable, Dialogo, Enlace, Estado, Fila, Grupo, Seccion, Texto } from "@/locales";
import { espacio, esquina } from "@/tema";
import { FotoRifa } from "@/pantallas/comun/rifa";
import { QuierenEntrar } from "@/pantallas/cuenta/solicitud-piezas";
import { iniciales } from "./comun/datos";
import { useEstadoF3, useMiFoto } from "./comun/estadoLocal";
import { MarcoGrupo, totalMiembros, useGrupo } from "./comun/grupo";
import { AvatarChatGrupo, AvatarF3, MenuHoja, type OpcionMenu } from "./comun/piezas";
import { lineaRifa } from "./comun/tarjetas";

type Miembro = { id: string; alias: string; admin?: boolean };

/** Con más personas, se ven estas y un enlace a todas. */
const A_LA_VISTA = 6;

export default function C26Miembros() {
  const { id = "g-moteros-medellin" } = useLocalSearchParams<{ id: string }>();
  const repo = useRepositorio();
  const app = useApp();
  const carga = useGrupo(id);
  const [busqueda, setBusqueda] = useState("");
  const [elegido, setElegido] = useState<Miembro | null>(null);
  const [bloquear, setBloquear] = useState<Miembro | null>(null);
  const [invitar, setInvitar] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [todos, setTodos] = useState(false);
  const salio = useEstadoF3().gruposSalidos.includes(id);
  // Solo suma «Amigos»: si no carga, la lista sale igual.
  const amigos = useCarga((r) => r.amigos().then((l) => l.map((p) => p.id), () => [] as string[]), []);
  const d = carga.datos;

  const yo = app.sesion?.id ?? "laura-r";
  const miFoto = useMiFoto();
  const miembros = carga.datos?.grupo.miembros ?? [];
  const soyAdmin = carga.datos?.grupo.soyAdmin ?? miembros.some((m) => m.id === yo && m.admin);
  const q = busqueda.trim().toLowerCase();
  const encontrados = miembros.filter((m) => !q || m.alias.toLowerCase().includes(q));
  const visibles = buscando || todos ? encontrados : encontrados.slice(0, A_LA_VISTA);
  const rifas = d ? d.grupo.rifas.map((x) => d.rifas[x]).filter((r): r is Rifa => Boolean(r)) : [];
  const alternarBusqueda = () => {
    setBuscando(!buscando);
    setBusqueda("");
  };

  const escribirle = async (m: Miembro) => {
    try {
      const conv = (await repo.conversaciones()).find((c) => c.contraparteId === m.id && c.tipo === "comprador");
      if (conv) router.push(`/chat/${conv.id}`);
      else router.push({ pathname: "/chat/[id]", params: { id: "nuevo", con: m.id } });
    } catch {
      app.avisar("No pudimos abrir la conversación. Intenta de nuevo.", "falla");
    }
  };

  const quitar = async (m: Miembro) => {
    try {
      await repo.quitarMiembro(id, m.id);
      app.avisar(`Quitaste a ${m.alias} del grupo.`);
      await carga.recargar();
    } catch {
      app.avisar("No pudimos hacerlo. Intenta de nuevo.", "falla");
    }
  };

  const opciones = (m: Miembro): OpcionMenu[] => [
    { texto: "Ver perfil", icono: "perfil", onPress: () => router.push(`/comprador/${m.id}`) },
    { texto: "Escribirle", icono: "mensajes", onPress: () => void escribirle(m) },
    { texto: "Bloquear", icono: "bloquear", onPress: () => setBloquear(m) },
    { texto: "Reportar", icono: "reportar", onPress: () => router.push({ pathname: "/reportar", params: { tipo: "perfil", id: m.id } }) },
    ...(soyAdmin ? [{ texto: "Quitar del grupo", icono: "salir" as const, onPress: () => void quitar(m) }] : []),
  ];

  return (
    <MarcoGrupo id={id} pestana="miembros" datos={carga.datos} cargando={carga.estado === "cargando"} error={carga.estado === "error"} onReintentar={carga.reintentar} invitarAbierto={invitar} onInvitarAbierto={setInvitar}>
      <Desplazable refreshControl={<RefreshControl refreshing={carga.actualizando} onRefresh={() => void carga.recargar()} />} contentContainerStyle={{ paddingTop: espacio[1] }}>
        <View style={{ gap: espacio[4], alignItems: "center" }}>
          <AvatarChatGrupo foto={d?.grupo.foto} tamano={96} />
          <View style={{ gap: espacio[1] }}>
            <Texto nivel="h1" alineacion="center">
              {d?.grupo.nombre ?? ""}
            </Texto>
            {d?.grupo.descripcion ? (
              <Texto nivel="pie" tono="2" alineacion="center">
                {d.grupo.descripcion}
              </Texto>
            ) : null}
          </View>
          {d?.grupo.fotoEnRevision ? (
            <Texto nivel="pie" tono="2" alineacion="center">
              {d.grupo.fotoEnRevision}
            </Texto>
          ) : null}
          {salio ? null : (
            <Boton icono="seguir" bloque style={{ alignSelf: "stretch" }} onPress={() => setInvitar(true)}>
              Invitar
            </Boton>
          )}
        </View>
        {soyAdmin ? <QuierenEntrar grupoId={id} onCambio={() => void carga.recargar()} /> : null}
        <Seccion titulo={d ? cantidad(totalMiembros(d), "miembro") : ""} accion={miembros.length > A_LA_VISTA ? { texto: buscando ? "Cerrar" : "Buscar", onPress: alternarBusqueda } : undefined}>
          {buscando ? <Buscador valor={busqueda} alCambiar={setBusqueda} etiqueta="Busca un miembro" ayuda="Busca un miembro" /> : null}
          {visibles.length === 0 ? (
            <Estado icono="buscar" titulo="No encontramos a nadie" texto={`Ningún miembro tiene “${busqueda.trim()}” en su alias.`} />
          ) : (
            <Grupo>
              {visibles.map((m, i) => {
                const esYo = m.id === yo;
                return (
                  <Fila
                    key={m.id}
                    titulo={esYo ? `${m.alias} (tú)` : m.alias}
                    detalle={m.admin ? "Administra el grupo" : amigos.datos?.includes(m.id) ? "Amigos" : undefined}
                    izquierda={<AvatarF3 iniciales={iniciales(m.alias)} foto={esYo ? miFoto : m.foto} tamano={48} />}
                    linea={i < visibles.length - 1}
                    onPress={esYo ? undefined : () => setElegido(m)}
                  />
                );
              })}
            </Grupo>
          )}
          {!buscando && !todos && miembros.length > A_LA_VISTA ? <Enlace onPress={() => setTodos(true)}>{`Ver los ${miembros.length} miembros`}</Enlace> : null}
        </Seccion>
        {rifas.length > 0 ? (
          <Seccion titulo="Rifas compartidas" accion={rifas.length > 3 ? { texto: "Ver todas", onPress: () => router.push(`/grupo/${id}/rifas`) } : undefined}>
            <Grupo>
              {rifas.slice(0, 3).map((r, i, l) => {
                const quien = d?.grupo.compartidasPor?.[r.id];
                return (
                  <Fila
                    key={r.id}
                    izquierda={<FotoRifa rifa={r} proporcion="1:1" style={[{ width: 56 }, esquina.chica]} />}
                    titulo={r.nombre}
                    detalle={quien ? `La compartió ${quien}` : lineaRifa(r)}
                    linea={i < l.length - 1}
                    onPress={() => router.push(`/rifa/${r.id}`)}
                  />
                );
              })}
            </Grupo>
          </Seccion>
        ) : null}
      </Desplazable>
      <MenuHoja visible={elegido !== null} onCerrar={() => setElegido(null)} titulo={elegido?.alias} opciones={elegido ? opciones(elegido) : []} />
      <Dialogo
        visible={bloquear !== null}
        titulo={`¿Bloquear a ${bloquear?.alias ?? ""}?`}
        texto="No podrá escribirte, ver tu perfil ni invitarte a grupos. No le avisamos."
        confirmar={{
          texto: "Bloquear",
          peligro: true,
          onPress: () => {
            const m = bloquear;
            setBloquear(null);
            if (m)
              void repo
                .bloquear(m.id)
                .then(() => app.avisar(`Bloqueaste a ${m.alias}.`))
                .catch(() => app.avisar("No pudimos hacerlo. Intenta de nuevo.", "falla"));
          },
        }}
        cancelar={{ texto: "Cancelar", onPress: () => setBloquear(null) }}
      />
    </MarcoGrupo>
  );
}
