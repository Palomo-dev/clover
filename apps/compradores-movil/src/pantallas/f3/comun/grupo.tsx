/** C26 · Lo que comparten el chat, los miembros y las rifas del grupo: carga, encabezado, menú, invitar y salir. */
import { cantidad, ErrorDatos, type Conversacion, type Grupo as DatosDelGrupo, type Mensaje, type Rifa } from "@clover/datos-compradores";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, Share, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, BotonIcono, Cabecera, Dialogo, Enlace, Esqueleto, Estado, Hoja, Pantalla, Texto, useTema } from "@/locales";
import { espacio, margen } from "@/tema";
import { copiarTexto } from "./chat";
import { marcarSalida, useAjustesConversacion, useEstadoF3 } from "./estadoLocal";
import { AvatarChatGrupo, FilaInvitar, MenuHoja } from "./piezas";
import { useCompradoresSeguidos } from "./seguidos";

export type PestanaGrupo = "chat" | "miembros" | "rifas";

export interface DatosGrupo {
  grupo: DatosDelGrupo;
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

/** Cuántas personas hay: la bandeja sabe el total aunque el grupo traiga solo una parte. */
export const totalMiembros = (d: DatosGrupo) => d.conversacion?.miembros ?? d.grupo.miembros.length;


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
  const repo = useRepositorio();
  const local = useEstadoF3();
  const { estaSilenciada, ajustar } = useAjustesConversacion();
  const [menu, setMenu] = useState(false);
  const [invitarPropio, setInvitarPropio] = useState(false);
  const [salir, setSalir] = useState(false);
  const setInvitar = onInvitarAbierto ?? setInvitarPropio;

  const nombre = datos?.grupo.nombre ?? datos?.conversacion?.nombre ?? "";
  const silenciado = estaSilenciada(datos?.conversacion ?? { id });
  const salio = local.gruposSalidos.includes(id);
  const volver = () => (router.canGoBack() ? router.back() : router.replace(pestana === "chat" ? "/mensajes" : `/grupo/${id}`));
  const verGrupo = () => router.push(`/grupo/${id}/miembros`);
  const subtitulo = datos ? `${cantidad(totalMiembros(datos), "miembro")}${silenciado ? " · Silenciado" : ""}` : undefined;

  return (
    <Pantalla sinZonaInferior>
      <Cabecera
        titulo={pestana === "rifas" ? "Rifas compartidas" : undefined}
        onAtras={volver}
        inicio={
          pestana === "chat" && nombre ? (
            // `flex: 99`: la cabecera reserva un hueco detrás de lo que va aquí, y el nombre necesita ese ancho.
            <Pressable
              onPress={verGrupo}
              accessibilityRole="button"
              accessibilityLabel={[nombre, subtitulo, "Ver miembros y rifas"].filter(Boolean).join(". ")}
              style={({ pressed }) => ({ flex: 99, minHeight: 48, flexDirection: "row", alignItems: "center", gap: espacio[2], opacity: pressed ? 0.6 : 1 })}
            >
              <AvatarChatGrupo foto={datos?.grupo.foto ?? datos?.conversacion?.foto} tamano={40} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Texto nivel="h3" numberOfLines={1}>
                  {nombre}
                </Texto>
                <Texto nivel="rotulo" tono="2">
                  {subtitulo ?? ""}
                </Texto>
              </View>
            </Pressable>
          ) : undefined
        }
        acciones={<BotonIcono variante="relleno" icono="mas-opciones" etiqueta="Más opciones" onPress={() => setMenu(true)} deshabilitado={!datos} />}
      />
      {cargando ? (
        <View style={{ padding: margen, gap: espacio[4] }} accessibilityRole="progressbar" accessibilityLabel="Cargando el grupo">
          <Esqueleto alto={40} />
          <Esqueleto alto={96} ancho="80%" />
          <Esqueleto alto={48} ancho="60%" />
          <Esqueleto alto={48} ancho="60%" style={{ alignSelf: "flex-end" }} />
        </View>
      ) : error && salio ? (
        <Estado icono="usuarios" titulo="Ya no eres parte de este grupo." />
      ) : error ? (
        <Estado error icono="alerta" titulo="No pudimos cargar el grupo" accion={onReintentar ? { texto: "Reintentar", onPress: onReintentar } : undefined} />
      ) : (
        children
      )}

      <MenuHoja
        visible={menu}
        onCerrar={() => setMenu(false)}
        titulo={nombre}
        opciones={[
          ...(salio ? [] : [{ texto: "Invitar", detalle: "A quienes sigues o con un enlace", icono: "seguir" as const, onPress: () => setInvitar(true) }]),
          ...(pestana === "chat" ? [{ texto: "Ver miembros y rifas", icono: "usuarios" as const, onPress: verGrupo }] : []),
          {
            texto: "Silenciar",
            activo: silenciado,
            detalle: "No te avisamos de mensajes nuevos",
            icono: "silencio",
            onPress: () => {
              void ajustar(datos?.conversacion ?? { id }, { silenciada: !silenciado }).then((ok) => ok && !silenciado && app.avisar("Silenciaste el grupo."));
            },
          },
          { texto: "Reportar grupo", icono: "reportar", onPress: () => router.push({ pathname: "/reportar", params: { tipo: "grupo", id } }) },
          ...(salio ? [] : [{ texto: "Salir del grupo", icono: "salir" as const, onPress: () => setSalir(true) }]),
        ]}
      />
      {datos ? <HojaInvitar visible={invitarAbierto ?? invitarPropio} onCerrar={() => setInvitar(false)} grupo={datos.grupo} /> : null}
      <Dialogo
        visible={salir}
        titulo={`¿Salir de ${nombre}?`}
        texto="Dejas de ver los mensajes. Para volver, alguien tiene que invitarte."
        confirmar={{
          texto: "Salir del grupo",
          peligro: true,
          onPress: () => {
            setSalir(false);
            void repo.salirDeGrupo(id).then(
              () => {
                marcarSalida(id);
                if (pestana !== "chat") router.replace(`/grupo/${id}`);
              },
              (e: unknown) => app.avisar(e instanceof ErrorDatos && e.message ? e.message : "No pudimos sacarte del grupo. Intenta de nuevo.", "falla"),
            );
          },
        }}
        cancelar={{ texto: "Cancelar", onPress: () => setSalir(false) }}
      />
    </Pantalla>
  );
}

/** Invitar: el enlace para copiar o compartir y las personas que sigues. */
function HojaInvitar({ visible, onCerrar, grupo }: { visible: boolean; onCerrar: () => void; grupo: DatosDelGrupo }) {
  const app = useApp();
  const tema = useTema();
  const repo = useRepositorio();
  const seguidos = useCompradoresSeguidos();
  const [elegidos, setElegidos] = useState<string[]>([]);
  const enlace = grupo.enlaceInvitacion;
  const gente = (seguidos.datos ?? []).filter((c) => !grupo.miembros.some((m) => m.id === c.id));
  const porInvitar = gente.filter((c) => c.aceptaMensajes);
  const compartir = () => void Share.share({ message: `Únete a ${grupo.nombre} en Clover: ${enlace}` }).catch(() => undefined);
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo="Invitar">
      {enlace ? (
        <View style={{ gap: espacio[2] }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2], minHeight: 60, paddingLeft: espacio[4], paddingRight: espacio[2], borderRadius: 30, backgroundColor: tema.superficieHundida }}>
            <View style={{ flex: 1 }}>
              <Texto nivel="pieFuerte" numberOfLines={1} accessibilityLabel={`Enlace del grupo: ${enlace}`}>
                {enlace}
              </Texto>
            </View>
            <View>
              <Boton compacto icono="copiar" etiqueta="Copiar el enlace" onPress={() => void copiarTexto(enlace).then((ok) => (ok ? app.avisar("Copiamos el enlace.") : compartir()))}>
                Copiar
              </Boton>
            </View>
          </View>
          <View style={{ alignItems: "flex-start" }}>
            <Enlace enFila onPress={compartir}>
              Compartir enlace
            </Enlace>
          </View>
          <Texto nivel="pie" tono="2">
            Quien lo tenga puede pedir entrar.
          </Texto>
        </View>
      ) : null}
      <View style={{ gap: espacio[2] }}>
        <Texto nivel="h3" accessibilityRole="header">
          Personas que sigues
        </Texto>
        {gente.length === 0 ? (
          <Texto tono="2">
            {(seguidos.datos ?? []).length > 0 ? "Quienes sigues ya están en el grupo." : enlace ? "Todavía no sigues a ningún comprador. Invita con el enlace." : "Todavía no sigues a ningún comprador."}
          </Texto>
        ) : (
          <View>
            {gente.map((c, i) => (
              <FilaInvitar
                key={c.id}
                alias={c.alias}
                foto={c.foto}
                recibe={c.aceptaMensajes}
                elegida={elegidos.includes(c.id)}
                onCambio={(v) => setElegidos((l) => (v ? [...l, c.id] : l.filter((x) => x !== c.id)))}
                linea={i < gente.length - 1}
              />
            ))}
          </View>
        )}
        {porInvitar.length > 0 ? (
          <Texto nivel="pie" tono="2">
            Entran al grupo solo si aceptan.
          </Texto>
        ) : null}
      </View>
      {porInvitar.length > 0 ? (
        <Boton
          bloque
          deshabilitado={elegidos.length === 0}
          onPress={() => {
            onCerrar();
            setElegidos([]);
            void repo.invitarAGrupo(grupo.id, elegidos).then(
              () => app.avisar("Enviamos las invitaciones."),
              (e: unknown) => app.avisar(e instanceof ErrorDatos && e.message ? e.message : "No pudimos invitar. Intenta de nuevo.", "falla"),
            );
          }}
        >
          {elegidos.length > 0 ? `Invitar a ${elegidos.length}` : "Invitar"}
        </Boton>
      ) : null}
    </Hoja>
  );
}
