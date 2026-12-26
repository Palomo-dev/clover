/** Invitar a alguien a uno de tus grupos, desde su perfil (tablero CompradorInvitar). */
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, Esqueleto, Fila, Hoja, Texto } from "@/locales";
import { AvatarGrupo } from "./gente-comun";
import { Aparte, Fallo, FilaRadio, NoCargo } from "./piezas";
import { mensajeError, miembros } from "./textos";

export function HojaInvitarAGrupo({ visible, onCerrar, persona, yaEsta }: { visible: boolean; onCerrar: () => void; persona: { id: string; alias: string }; yaEsta: string[] }) {
  const repo = useRepositorio();
  const { avisar } = useApp();
  const c = useCarga(async (r) => {
    if (!visible) return [];
    const grupos = (await r.conversaciones()).filter((x) => x.tipo === "grupo");
    // El perfil solo dice los grupos que la persona muestra: si ya está en este, lo sabe la lista de miembros.
    return Promise.all(grupos.map(async (g) => ({ ...g, esta: yaEsta.includes(g.id) || (await r.grupo(g.id).then((x) => x.miembros.some((m) => m.id === persona.id), () => false)) })));
  }, [visible, persona.id]);
  const [elegido, setElegido] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const cerrar = () => {
    setElegido(null);
    setFallo(null);
    onCerrar();
  };
  const invitar = async () => {
    if (!elegido) return;
    setOcupado(true);
    setFallo(null);
    try {
      await repo.invitarAGrupo(elegido, [persona.id]);
      cerrar();
      avisar(`Le llega una invitación a ${persona.alias}. Entra solo si la acepta.`);
    } catch (e) {
      setFallo(mensajeError(e, "No pudimos invitar. Intenta de nuevo."));
    } finally {
      setOcupado(false);
    }
  };
  const lista = c.estado === "listo" ? c.datos : [];
  const puede = lista.some((g) => !g.esta);
  const nuevo = () => {
    cerrar();
    router.push("/grupo/nuevo");
  };
  return (
    <Hoja
      visible={visible}
      onCerrar={cerrar}
      titulo={`Invitar a ${persona.alias}`}
      acciones={
        puede ? (
          <Boton bloque deshabilitado={!elegido} cargando={ocupado} onPress={() => void invitar()}>
            Enviar invitación
          </Boton>
        ) : undefined
      }
    >
      {c.estado === "cargando" ? (
        <View accessible accessibilityRole="progressbar" accessibilityLabel="Cargando tus grupos" style={{ gap: 12 }}>
          <Esqueleto alto={60} />
          <Esqueleto alto={60} />
        </View>
      ) : c.estado === "error" ? (
        <NoCargo titulo="No cargaron tus grupos" onReintentar={c.reintentar} />
      ) : (
        <View>
          {lista.length === 0 ? <Texto tono="2">Todavía no estás en ningún grupo.</Texto> : null}
          <View accessibilityRole="radiogroup" accessibilityLabel="Tus grupos">
            {lista.map((g) => {
              const esta = g.esta;
              return (
                <FilaRadio
                  key={g.id}
                  texto={g.nombre}
                  detalle={esta ? "Ya está en el grupo" : g.miembros ? miembros(g.miembros) : "Tu grupo"}
                  deshabilitada={esta}
                  elegida={elegido === g.id}
                  onPress={() => setElegido(g.id)}
                  izquierda={<AvatarGrupo tamano={44} foto={g.foto} />}
                />
              );
            })}
          </View>
          <Fila icono="mas" titulo="Crear un grupo nuevo" onPress={nuevo} linea={false} />
        </View>
      )}
      {fallo ? <Fallo>{fallo}</Fallo> : null}
      <Aparte>Entra solo si acepta.</Aparte>
    </Hoja>
  );
}
