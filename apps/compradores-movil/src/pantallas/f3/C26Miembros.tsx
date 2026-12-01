/** C26 · Grupo, pestaña «Miembros»: buscar, invitar y acciones sobre cada miembro. */
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, Campo, Dialogo, Estado, Etiqueta, Texto, useTema } from "@/locales";
import { espacio, margen } from "@/tema";
import { iniciales } from "./comun/datos";
import { MarcoGrupo, useGrupo } from "./comun/grupo";
import { AvatarF3, MenuHoja, type OpcionMenu } from "./comun/piezas";

type Miembro = { id: string; alias: string; admin?: boolean };

export default function C26Miembros() {
  const { id = "g-moteros-medellin" } = useLocalSearchParams<{ id: string }>();
  const repo = useRepositorio();
  const app = useApp();
  const tema = useTema();
  const carga = useGrupo(id);
  const [busqueda, setBusqueda] = useState("");
  const [elegido, setElegido] = useState<Miembro | null>(null);
  const [bloquear, setBloquear] = useState<Miembro | null>(null);
  const [invitar, setInvitar] = useState(false);

  const yo = app.sesion?.id ?? "laura-r";
  const miembros = carga.datos?.grupo.miembros ?? [];
  const soyAdmin = miembros.some((m) => m.id === yo && m.admin);
  const q = busqueda.trim().toLowerCase();
  const visibles = miembros.filter((m) => !q || m.alias.toLowerCase().includes(q));

  const escribirle = async (m: Miembro) => {
    try {
      const conv = (await repo.conversaciones()).find((c) => c.contraparteId === m.id && c.tipo === "comprador");
      if (conv) router.push(`/chat/${conv.id}`);
      else router.push({ pathname: "/chat/[id]", params: { id: "nuevo", con: m.id } });
    } catch {
      app.avisar("No pudimos abrir la conversación. Intenta de nuevo.");
    }
  };

  const opciones = (m: Miembro): OpcionMenu[] => [
    { texto: "Ver perfil", icono: "perfil", onPress: () => router.push(`/comprador/${m.id}`) },
    { texto: "Escribirle", icono: "mensajes", onPress: () => void escribirle(m) },
    { texto: "Bloquear", icono: "bloquear", onPress: () => setBloquear(m) },
    { texto: "Reportar", icono: "reportar", onPress: () => router.push({ pathname: "/reportar", params: { tipo: "perfil", id: m.id } }) },
    ...(soyAdmin ? [{ texto: "Quitar del grupo", icono: "salir" as const, onPress: () => app.avisar(`Quitaste a ${m.alias} del grupo.`) }] : []),
  ];

  return (
    <MarcoGrupo id={id} pestana="miembros" datos={carga.datos} cargando={carga.estado === "cargando"} error={carga.estado === "error"} onReintentar={carga.reintentar} invitarAbierto={invitar} onInvitarAbierto={setInvitar}>
      <FlatList
        data={visibles}
        keyExtractor={(m) => m.id}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={carga.actualizando} onRefresh={() => void carga.recargar()} />}
        contentContainerStyle={{ paddingHorizontal: margen, paddingBottom: espacio[6] }}
        ListHeaderComponent={
          <View style={{ gap: espacio[3], paddingVertical: espacio[4] }}>
            <Campo etiqueta="Buscar" icono="buscar" placeholder="Busca un miembro" value={busqueda} onChangeText={setBusqueda} autoCapitalize="none" accessibilityLabel="Busca un miembro" />
            <Boton variante="secundario" icono="usuarios" bloque onPress={() => setInvitar(true)}>
              Invitar
            </Boton>
          </View>
        }
        ListEmptyComponent={<Estado icono="buscar" titulo={`No encontramos miembros con “${busqueda.trim()}”.`} />}
        renderItem={({ item }) => {
          const esYo = item.id === yo;
          return (
            <Pressable
              onPress={() => (esYo ? undefined : setElegido(item))}
              disabled={esYo}
              accessibilityRole="button"
              accessibilityLabel={`${item.alias}${esYo ? " (tú)" : ""}${item.admin ? ", administrador" : ""}`}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 56, paddingVertical: espacio[2], borderBottomWidth: 1, borderBottomColor: tema.linea, backgroundColor: pressed ? tema.superficie : "transparent" })}
            >
              <AvatarF3 iniciales={iniciales(item.alias)} tamano={40} />
              <Texto style={{ flex: 1 }}>{esYo ? `${item.alias} (tú)` : item.alias}</Texto>
              {item.admin ? <Etiqueta>Administrador</Etiqueta> : null}
            </Pressable>
          );
        }}
      />
      <MenuHoja visible={elegido !== null} onCerrar={() => setElegido(null)} titulo={elegido?.alias} opciones={elegido ? opciones(elegido) : []} />
      <Dialogo
        visible={bloquear !== null}
        titulo={`¿Bloquear a ${bloquear?.alias ?? ""}?`}
        texto="No podrá escribirte, ver tu perfil ni invitarte a grupos. No le avisamos."
        confirmar={{
          texto: "Bloquear",
          onPress: () => {
            const m = bloquear;
            setBloquear(null);
            if (m)
              void repo
                .bloquear(m.id)
                .then(() => app.avisar(`Bloqueaste a ${m.alias}.`))
                .catch(() => app.avisar("No pudimos hacerlo. Intenta de nuevo."));
          },
        }}
        cancelar={{ texto: "Cancelar", onPress: () => setBloquear(null) }}
      />
    </MarcoGrupo>
  );
}
