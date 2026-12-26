/** Lo que comparten las pantallas de gente y grupos: seguir, escribirle, pedir entrar y las filas con su botón. */
import { type GrupoResumen, type Persona } from "@clover/datos-compradores";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, Share, View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, Icono, Texto, useTema } from "@/locales";
import { enlacePerfil, iniciales } from "@/pantallas/f3/comun/datos";
import { AvatarF3, FotoGrupo } from "@/pantallas/f3/comun/piezas";
import { color, espacio } from "@/tema";
import { DibujoGusto } from "./gustos-comun";
import { mensajeError, miembros, nombreCorto } from "./textos";

export const abrirPersona = (p: Pick<Persona, "id" | "tipo">) => router.push(p.tipo === "rifador" ? `/rifador/${encodeURIComponent(p.id)}` : `/comprador/${encodeURIComponent(p.id)}`);

export const compartirPerfil = (alias: string) => void Share.share({ message: `Mi perfil en Clover: ${enlacePerfil(alias)}` }).catch(() => undefined);

/** Lleva al chat que ya existe con esa persona, o a uno nuevo. Una solicitud sin responder no cuenta. */
export function useEscribirle() {
  const repo = useRepositorio();
  return async (id: string) => {
    const todas = await repo.conversaciones().catch(() => []);
    const c = todas.find((x) => x.contraparteId === id && (x.tipo === "comprador" || x.tipo === "rifador") && x.solicitud !== "recibida");
    if (c) router.push(`/chat/${encodeURIComponent(c.id)}`);
    else router.push({ pathname: "/chat/[id]", params: { id: "nuevo", con: id } });
  };
}

/** A quién sigue: el cambio se ve de una vez y, si no se guarda, vuelve atrás. */
export function useSeguimiento() {
  const repo = useRepositorio();
  const { avisar } = useApp();
  const [cambios, setCambios] = useState<Record<string, boolean>>({});
  const sigue = (p: Persona) => cambios[p.id] ?? p.loSigo ?? false;
  const seguir = async (p: Persona, si: boolean) => {
    const poner = (v: boolean) => setCambios((c) => ({ ...c, [p.id]: v }));
    poner(si);
    try {
      await repo.seguir(p.id, si);
      if (si) avisar(p.meSigue ? `Ahora ${p.nombre} y tú son amigos.` : `Sigues a ${nombreCorto(p.nombre)}.`);
    } catch (e) {
      poner(!si);
      avisar(mensajeError(e, "No pudimos guardar el cambio. Intenta de nuevo."), "falla");
    }
  };
  return { sigue, seguir };
}

/** Pide entrar, acepta la invitación o retira la solicitud. Quien administra decide, también con el enlace. */
export function useEntrarAGrupo() {
  const repo = useRepositorio();
  const { avisar } = useApp();
  const [estados, setEstados] = useState<Record<string, GrupoResumen["estado"]>>({});
  const [ocupado, setOcupado] = useState<string | null>(null);
  const estadoDe = (g: GrupoResumen) => estados[g.id] ?? g.estado;
  const hacer = async (g: GrupoResumen, tarea: () => Promise<GrupoResumen["estado"]>, siNo: string) => {
    setOcupado(g.id);
    try {
      const estado = await tarea();
      setEstados((x) => ({ ...x, [g.id]: estado }));
      return estado;
    } catch (e) {
      avisar(mensajeError(e, siNo), "falla");
      return null;
    } finally {
      setOcupado(null);
    }
  };
  const entrar = async (g: GrupoResumen, enlace?: string) => {
    const estado = await hacer(
      g,
      async () => {
        const r = await repo.unirseAGrupo(g.id, enlace);
        return r.estado ?? (g.estado === "invitado" ? "miembro" : "solicitado");
      },
      "No pudimos enviar tu solicitud. Intenta de nuevo.",
    );
    if (estado === "solicitado") avisar(`Listo. Quien administra ${g.nombre} decide si entras.`);
    return estado;
  };
  const retirar = (g: GrupoResumen) =>
    hacer(
      g,
      async () => {
        await repo.retirarseDeGrupo(g.id);
        return "fuera" as const;
      },
      "No pudimos retirar tu solicitud. Intenta de nuevo.",
    );
  return { estadoDe, ocupado, entrar, retirar };
}

/* ---------- Filas ---------- */

/** El nombre abre; el botón va aparte para que el lector de pantalla los encuentre a los dos. */
export function FilaConBoton({ avatar, nombre, detalle, onPress, boton, linea, abajo }: { avatar: ReactNode; nombre: string; detalle?: string; onPress?: () => void; boton?: ReactNode; linea: boolean; /** Dos botones: van debajo. */ abajo?: boolean }) {
  const tema = useTema();
  const quien = (
    <>
      {avatar}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Texto nivel="cuerpoFuerte">{nombre}</Texto>
        {detalle ? (
          <Texto nivel="pie" tono="2">
            {detalle}
          </Texto>
        ) : null}
      </View>
    </>
  );
  const estilo = { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 48 } as const;
  return (
    <View style={{ flexDirection: abajo ? "column" : "row", alignItems: abajo ? "stretch" : "center", gap: espacio[3], paddingVertical: 10, borderBottomWidth: linea ? 1 : 0, borderBottomColor: tema.borde }}>
      {onPress ? (
        <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={detalle ? `${nombre}, ${detalle}` : nombre} style={({ pressed }) => [estilo, { flex: abajo ? undefined : 1, opacity: pressed ? 0.6 : 1 }]}>
          {quien}
        </Pressable>
      ) : (
        <View accessible style={[estilo, { flex: abajo ? undefined : 1 }]}>
          {quien}
        </View>
      )}
      {boton ? <View style={{ alignSelf: abajo ? "stretch" : "center" }}>{boton}</View> : null}
    </View>
  );
}

export function FilaPersona({ p, detalle, boton, linea }: { p: Persona; detalle?: string; boton?: ReactNode; linea: boolean }) {
  const rifador = p.tipo === "rifador";
  return (
    <FilaConBoton
      avatar={<AvatarF3 iniciales={iniciales(p.nombre)} tamano={48} empresa={rifador} sello={rifador && p.verificado} foto={p.foto} />}
      nombre={nombreCorto(p.nombre)}
      detalle={detalle ?? p.ciudad}
      onPress={() => abrirPersona(p)}
      boton={boton}
      linea={linea}
    />
  );
}

/** Círculo Menta con el dibujo de lo que le gusta al grupo, o con el de personas. */
export function AvatarGrupo({ categoria, foto, tamano = 48 }: { categoria?: string; foto?: string; tamano?: number }) {
  const dibujo = <DibujoGrupo categoria={categoria} tamano={tamano} />;
  return foto ? <FotoGrupo ruta={foto} tamano={tamano} mientras={dibujo} /> : dibujo;
}

function DibujoGrupo({ categoria, tamano }: { categoria?: string; tamano: number }) {
  return (
    <View style={{ width: tamano, height: tamano, borderRadius: tamano / 2, alignItems: "center", justifyContent: "center", backgroundColor: color.energia }}>
      {categoria ? <DibujoGusto nombre={categoria} tamano={tamano * 0.68} /> : <Icono nombre="usuarios" tamano={tamano >= 64 ? 48 : 24} color={color.sobreEnergia} />}
    </View>
  );
}

export function FilaGrupo({ g, entradas, linea }: { g: GrupoResumen; entradas: ReturnType<typeof useEntrarAGrupo>; linea: boolean }) {
  const estado = entradas.estadoDe(g);
  const ocupado = entradas.ocupado === g.id;
  const ir = () => router.push(`/grupo/${encodeURIComponent(g.id)}`);
  const boton =
    estado === "miembro" ? (
      <Boton compacto variante="secundario" onPress={ir}>
        Ir al grupo
      </Boton>
    ) : estado === "solicitado" ? (
      <Boton compacto variante="secundario" deshabilitado={ocupado} etiqueta={`Retirar la solicitud para entrar a ${g.nombre}`} onPress={() => void entradas.retirar(g)}>
        Retirar solicitud
      </Boton>
    ) : estado === "invitado" ? (
      <View style={{ flexDirection: "row", gap: espacio[2] }}>
        <Boton compacto variante="secundario" style={{ flex: 1 }} deshabilitado={ocupado} etiqueta={`No entrar a ${g.nombre}`} onPress={() => void entradas.retirar(g)}>
          No, gracias
        </Boton>
        <Boton compacto style={{ flex: 1 }} deshabilitado={ocupado} etiqueta={`Entrar a ${g.nombre}`} onPress={() => void entradas.entrar(g).then((r) => r === "miembro" && ir())}>
          Entrar
        </Boton>
      </View>
    ) : (
      <Boton compacto variante="secundario" deshabilitado={ocupado} etiqueta={`Pedir entrar a ${g.nombre}`} onPress={() => void entradas.entrar(g)}>
        Pedir entrar
      </Boton>
    );
  return (
    <FilaConBoton
      avatar={<AvatarGrupo categoria={g.categoria} foto={g.foto} />}
      nombre={g.nombre}
      detalle={g.invitadoPor ? `Te invitó ${g.invitadoPor}` : miembros(g.cantidadMiembros)}
      boton={boton}
      linea={linea}
      abajo={estado === "invitado" || estado === "solicitado"}
    />
  );
}
