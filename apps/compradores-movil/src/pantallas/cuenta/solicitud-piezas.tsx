/** Solicitudes: la fila de la bandeja, el pie del chat mientras se responde y quién quiere entrar a un grupo. */
import type { Conversacion, Persona } from "@clover/datos-compradores";
import { Vidrio } from "@clover/ui-movil";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, Enlace, Grupo, Icono, Seccion, Tarjeta, Texto } from "@/locales";
import { AvatarF3, ContadorNoLeidos } from "@/pantallas/f3/comun/piezas";
import { iniciales } from "@/pantallas/f3/comun/datos";
import { color, espacio, margen } from "@/tema";
import { FilaConBoton } from "./gente-comun";
import { mensajeError } from "./textos";

/** «Solicitudes», debajo del Asistente. Con una sola lleva directo al mensaje; con varias, a la lista. */
export function FilaSolicitudes({ solicitudes }: { solicitudes: Conversacion[] }) {
  const [primera] = solicitudes;
  if (!primera) return null;
  const n = solicitudes.length;
  const texto = n === 1 ? `${primera.nombre} quiere escribirte` : `${primera.nombre} y ${n - 1} más quieren escribirte`;
  return (
    <Pressable
      onPress={() => router.push(n === 1 ? `/chat/${encodeURIComponent(primera.id)}` : "/solicitudes")}
      accessibilityRole="button"
      accessibilityLabel={`Solicitudes. ${texto}. ${n} por responder`}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 56, paddingVertical: 10, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: color.energia }}>
        <Icono nombre="seguir" tamano={24} color={color.sobreEnergia} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Texto nivel="cuerpoFuerte">Solicitudes</Texto>
        <Texto nivel="pie" tono="2">
          {texto}
        </Texto>
      </View>
      <ContadorNoLeidos n={n} />
    </Pressable>
  );
}

/** En lugar de la barra de escribir, hasta que la persona responda. No flota por su cuenta: `MarcoHilo` mide su alto. */
export function PieSolicitud({ nombre, ocupado, onResponder, onReportar }: { nombre: string; ocupado: boolean; onResponder: (aceptar: boolean) => void; onReportar: () => void }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <Vidrio modo="claro" forma="bandeja" style={{ paddingTop: 14, paddingHorizontal: margen, paddingBottom: 14 + bottom, gap: espacio[2] }}>
      <View style={{ alignItems: "center", gap: 2 }}>
        <Texto nivel="h3" alineacion="center">{`¿Quieres hablar con ${nombre}?`}</Texto>
        <Texto nivel="pie" tono="2" alineacion="center">
          No sabe que lo leíste hasta que aceptes.
        </Texto>
      </View>
      <View style={{ flexDirection: "row", gap: espacio[2] }}>
        <Boton style={{ flex: 1 }} variante="secundario" deshabilitado={ocupado} onPress={() => onResponder(false)}>
          No, gracias
        </Boton>
        <Boton style={{ flex: 1 }} deshabilitado={ocupado} onPress={() => onResponder(true)}>
          Aceptar
        </Boton>
      </View>
      <Pressable onPress={onReportar} disabled={ocupado} accessibilityRole="button" style={{ minHeight: 44, alignSelf: "center", justifyContent: "center" }}>
        <Texto nivel="pieFuerte" tono="error" style={{ textDecorationLine: "underline" }}>
          Reportar y bloquear
        </Texto>
      </Pressable>
    </Vidrio>
  );
}

/** El primer mensaje a quien solo recibe de quien sigue: en qué va. */
export function LlegoComoSolicitud({ mandado }: { mandado: boolean }) {
  return (
    <Tarjeta style={{ alignItems: "center", gap: 2 }}>
      <Texto nivel="h3" alineacion="center" accessibilityLiveRegion="polite">
        {mandado ? "Le llegó como solicitud" : "Tu primer mensaje le llega como solicitud"}
      </Texto>
      <Texto nivel="pie" tono="2" alineacion="center">
        Cuando la acepte, podrán seguir hablando.
      </Texto>
    </Tarjeta>
  );
}

/** Quién quiere entrar al grupo: solo para quien lo administra. */
export function QuierenEntrar({ grupoId, onCambio }: { grupoId: string; onCambio: () => void }) {
  const repo = useRepositorio();
  const { avisar } = useApp();
  const c = useCarga((r) => r.solicitudesGrupo(grupoId), [grupoId]);
  const [resueltas, setResueltas] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const responder = async (p: Persona, aceptar: boolean) => {
    setOcupado(p.id);
    try {
      await repo.responderSolicitudGrupo(grupoId, p.id, aceptar);
      setResueltas((x) => [...x, p.id]);
      avisar(aceptar ? `${p.nombre} ya está en el grupo.` : `${p.nombre} no entra al grupo.`);
      if (aceptar) onCambio();
    } catch (e) {
      avisar(mensajeError(e, "No pudimos guardar tu respuesta. Intenta de nuevo."), "falla");
    } finally {
      setOcupado(null);
    }
  };
  if (c.estado === "error")
    return (
      <Seccion titulo="Quieren entrar">
        <Texto tono="2">No cargaron las solicitudes.</Texto>
        <Enlace onPress={c.reintentar}>Intentar de nuevo</Enlace>
      </Seccion>
    );
  const lista = (c.datos ?? []).filter((p) => !resueltas.includes(p.id));
  if (lista.length === 0) return null;
  return (
    <Seccion titulo="Quieren entrar">
      <Grupo>
        {lista.map((p, i) => (
          <FilaConBoton
            key={p.id}
            avatar={<AvatarF3 iniciales={iniciales(p.nombre)} tamano={40} foto={p.foto} />}
            nombre={p.nombre}
            detalle={p.ciudad}
            onPress={() => router.push(`/comprador/${encodeURIComponent(p.id)}`)}
            linea={i < lista.length - 1}
            boton={
              <View style={{ flexDirection: "row", gap: espacio[2] }}>
                <Boton compacto variante="secundario" deshabilitado={ocupado === p.id} etiqueta={`No dejar entrar a ${p.nombre}`} onPress={() => void responder(p, false)}>
                  No
                </Boton>
                <Boton compacto deshabilitado={ocupado === p.id} etiqueta={`Aceptar a ${p.nombre}`} onPress={() => void responder(p, true)}>
                  Aceptar
                </Boton>
              </View>
            }
          />
        ))}
      </Grupo>
    </Seccion>
  );
}
