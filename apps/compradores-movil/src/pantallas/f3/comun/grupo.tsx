/** C26 · Lo que comparten Chat, Miembros y Rifas del grupo: carga, encabezado con pestañas, menú e invitar. */
import { type Conversacion, type Grupo, type Mensaje, type Rifa } from "@clover/datos-compradores";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Share, View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, BotonIcono, Casilla, Dialogo, Esqueleto, Estado, Hoja, Icono, Pantalla, Texto, useTema } from "@/locales";
import { espacio, fuente, margen } from "@/tema";
import { copiarTexto } from "./chat";
import { alternar, useEstadoF3 } from "./estadoLocal";
import { AvatarF3, MenuHoja, PestanasSeccion } from "./piezas";

export type PestanaGrupo = "chat" | "miembros" | "rifas";

export interface DatosGrupo {
  grupo: Grupo;
  conversacion: Conversacion | null;
  mensajes: Mensaje[];
  rifas: Record<string, Rifa>;
}

export function useGrupo(id: string) {
  return useCarga<DatosGrupo>(async (r) => {
    const [grupo, conversacion, mensajes] = await Promise.all([r.grupo(id), r.conversacion(id).catch(() => null), r.mensajes(id).catch(() => [])]);
    const ids = [...new Set([...grupo.rifas, ...mensajes.map((m) => m.rifaId).filter((x): x is string => Boolean(x))])];
    const fichas = await Promise.all(ids.map((x) => r.rifa(x).then((f) => f.rifa).catch(() => null)));
    const rifas: Record<string, Rifa> = {};
    fichas.forEach((f) => {
      if (f) rifas[f.id] = f;
    });
    return { grupo, conversacion, mensajes, rifas };
  }, [id]);
}

const RUTA: Record<PestanaGrupo, (id: string) => string> = {
  chat: (id) => `/grupo/${id}`,
  miembros: (id) => `/grupo/${id}/miembros`,
  rifas: (id) => `/grupo/${id}/rifas`,
};

/** Encabezado del grupo + pestañas de sección + menú, invitar y salir. */
export function MarcoGrupo({ id, pestana, datos, children, cargando, error, onReintentar, invitarAbierto, onInvitarAbierto }: {
  id: string;
  pestana: PestanaGrupo;
  datos?: DatosGrupo;
  children?: ReactNode;
  cargando?: boolean;
  error?: boolean;
  onReintentar?: () => void;
  invitarAbierto?: boolean;
  onInvitarAbierto?: (v: boolean) => void;
}) {
  const app = useApp();
  const local = useEstadoF3();
  const [menu, setMenu] = useState(false);
  const [invitarPropio, setInvitarPropio] = useState(false);
  const [desdeSeguidos, setDesdeSeguidos] = useState(false);
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [salir, setSalir] = useState(false);
  const invitar = invitarAbierto ?? invitarPropio;
  const setInvitar = onInvitarAbierto ?? setInvitarPropio;

  const nombre = datos?.grupo.nombre ?? datos?.conversacion?.nombre ?? "";
  const miembros = datos?.conversacion?.miembros ?? datos?.grupo.miembros.length ?? 0;
  const silenciado = local.silenciadas.includes(id);
  const enlace = datos?.grupo.enlaceInvitacion ?? "";
  const volver = () => (router.canGoBack() ? router.back() : router.replace("/mensajes"));
  const cambiar = (p: PestanaGrupo) => p !== pestana && router.replace(RUTA[p](id));

  return (
    <Pantalla sinZonaInferior={pestana === "chat"}>
      <View style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: espacio[1], paddingHorizontal: espacio[1] }}>
        <BotonIcono icono="atras" etiqueta="Volver" onPress={volver} />
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
          <AvatarF3 icono="usuarios" tamano={32} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Texto nivel="cuerpoFuerte" numberOfLines={1} accessibilityRole="header" style={{ flexShrink: 1 }}>
                {nombre}
              </Texto>
              {silenciado ? <IconoSilencio /> : null}
            </View>
            {datos ? (
              <Texto nivel="pie" tono="2">
                <Texto nivel="datoPie" tono="2" style={{ fontFamily: fuente.mono }}>
                  {String(miembros)}
                </Texto>
                {miembros === 1 ? " miembro" : " miembros"}
              </Texto>
            ) : null}
          </View>
        </View>
        <BotonIcono icono="mas-opciones" etiqueta="Más opciones" onPress={() => setMenu(true)} deshabilitado={!datos} />
      </View>
      <PestanasSeccion
        etiqueta="Secciones del grupo"
        valor={pestana}
        onCambio={cambiar}
        opciones={[
          { valor: "chat", texto: "Chat" },
          { valor: "miembros", texto: "Miembros" },
          { valor: "rifas", texto: "Rifas" },
        ]}
      />
      {cargando ? (
        <View style={{ padding: margen, gap: espacio[4] }} accessibilityRole="progressbar" accessibilityLabel="Cargando el grupo">
          <Esqueleto alto={40} />
          <Esqueleto alto={96} ancho="80%" />
          <Esqueleto alto={48} ancho="60%" />
          <Esqueleto alto={48} ancho="60%" style={{ alignSelf: "flex-end" }} />
        </View>
      ) : error ? (
        <Estado icono="error-circulo" titulo="No pudimos cargar el grupo." accion={onReintentar ? { texto: "Reintentar", onPress: onReintentar } : undefined} />
      ) : (
        children
      )}

      <MenuHoja
        visible={menu}
        onCerrar={() => setMenu(false)}
        opciones={[
          { texto: "Invitar", icono: "usuarios", onPress: () => setInvitar(true) },
          {
            texto: silenciado ? "Quitar silencio" : "Silenciar",
            icono: "silencio",
            onPress: () => {
              alternar("silenciadas", id, !silenciado);
              if (!silenciado) app.avisar("Silenciaste el grupo.");
            },
          },
          { texto: "Reportar el grupo", icono: "reportar", onPress: () => router.push({ pathname: "/reportar", params: { tipo: "grupo", id } }) },
          { texto: "Salir del grupo", icono: "salir", onPress: () => setSalir(true) },
        ]}
      />
      <MenuHoja
        visible={invitar}
        onCerrar={() => setInvitar(false)}
        titulo="Invitar"
        opciones={[
          { texto: "Desde a quién sigues", icono: "usuarios", onPress: () => setDesdeSeguidos(true) },
          { texto: "Copiar enlace", icono: "copiar", onPress: () => void copiarTexto(enlace).then((ok) => app.avisar(ok ? "Copiamos el enlace." : "No pudimos copiar el enlace.")) },
          { texto: "Compartir enlace", icono: "compartir", onPress: () => void Share.share({ message: `Únete a ${nombre} en Clover: ${enlace}` }).catch(() => undefined) },
        ]}
      />
      <Hoja visible={desdeSeguidos} onCerrar={() => setDesdeSeguidos(false)} titulo="Desde a quién sigues">
        <View>
          {local.compradoresSeguidos
            .filter((c) => !datos?.grupo.miembros.some((m) => m.id === c))
            .map((c) => (
              <Casilla key={c} marcada={elegidos.includes(c)} onCambio={(v) => setElegidos((l) => (v ? [...l, c] : l.filter((x) => x !== c)))}>
                {c.replace(/-/g, ".")}
              </Casilla>
            ))}
          {local.compradoresSeguidos.every((c) => datos?.grupo.miembros.some((m) => m.id === c)) ? (
            <Texto tono="2">Todas las personas que sigues ya están en el grupo.</Texto>
          ) : null}
        </View>
        <Texto nivel="pie" tono="2">
          Les llega una invitación. Entran al grupo solo si la aceptan.
        </Texto>
        <Boton
          bloque
          deshabilitado={elegidos.length === 0}
          onPress={() => {
            setDesdeSeguidos(false);
            setElegidos([]);
            app.avisar("Enviamos las invitaciones.");
          }}
        >
          Invitar
        </Boton>
      </Hoja>
      <Dialogo
        visible={salir}
        titulo={`¿Salir de ${nombre}?`}
        texto="Dejarás de ver sus mensajes. Puedes volver si alguien te invita."
        confirmar={{
          texto: "Salir",
          onPress: () => {
            setSalir(false);
            alternar("gruposSalidos", id, true);
            if (pestana !== "chat") router.replace(RUTA.chat(id));
          },
        }}
        cancelar={{ texto: "Cancelar", onPress: () => setSalir(false) }}
      />
    </Pantalla>
  );
}

function IconoSilencio() {
  const tema = useTema();
  return <Icono nombre="silencio" tamano={16} color={tema.texto2} etiqueta="Grupo silenciado" />;
}
