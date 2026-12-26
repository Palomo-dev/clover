/** Bandeja de avisos: lo que Clover le contó, por día. Tocar uno lo marca leído y lleva a su pantalla. */
import { fecha, grupoDeAviso, hora, type AvisoBandeja } from "@clover/datos-compradores";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, BotonIcono, CajaIcono, Chip, FilaChips, Grupo, Seccion, Texto, TituloGrande, useTema } from "@/locales";
import { color, espacio } from "@/tema";
import { DIBUJO, ponerSinLeer, useSinLeer } from "./avisos-comun";
import { Aparte, Centrado, ConSesion, Esperando, MarcoCuenta, NoCargo } from "./piezas";
import { rutaDeAviso } from "./rutas";
import { pegarPesos } from "./textos";

const GRUPOS = [
  { id: "hoy", titulo: "Hoy" },
  { id: "ayer", titulo: "Ayer" },
  { id: "antes", titulo: "Antes" },
] as const;

function FilaAviso({ a, cuando, linea, onPress }: { a: AvisoBandeja; cuando: string; linea: boolean; onPress: () => void }) {
  const tema = useTema();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[a.leido ? null : "Sin leer", a.titulo, a.detalle, cuando].filter(Boolean).join(". ")}
      style={({ pressed }) => ({ flexDirection: "row", gap: 14, paddingVertical: 14, borderBottomWidth: linea ? 1 : 0, borderBottomColor: tema.borde, opacity: pressed ? 0.6 : 1 })}
    >
      <CajaIcono icono={DIBUJO[a.icono] ?? "notificaciones"} tono={a.leido ? "gris" : undefined} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: espacio[2] }}>
          <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
            {pegarPesos(a.titulo)}
          </Texto>
          {a.leido ? null : <View style={{ width: 10, height: 10, borderRadius: 5, marginTop: 7, backgroundColor: color.protagonista }} />}
        </View>
        {a.detalle ? (
          <Texto nivel="pie" tono="2">
            {pegarPesos(a.detalle)}
          </Texto>
        ) : null}
        <Texto nivel="rotulo" tono="2">
          {cuando}
        </Texto>
      </View>
    </Pressable>
  );
}

function Contenido() {
  const repo = useRepositorio();
  const { avisar } = useApp();
  const [filtro, setFiltro] = useState<"todos" | "sin_leer" | "control">("todos");
  const soloNoLeidos = filtro === "sin_leer";
  const [mas, setMas] = useState(false);
  const [marcando, setMarcando] = useState(false);
  const sinLeer = useSinLeer();
  const c = useCarga(async (r) => {
    const [pagina, n] = await Promise.all([r.avisos({ soloNoLeidos }), r.avisosNoLeidos().catch(() => null)]);
    if (n !== null) ponerSinLeer(n);
    return pagina;
  }, [soloNoLeidos]);
  const datos = c.estado === "listo" ? c.datos : null;

  const abrir = (a: AvisoBandeja) => {
    if (!a.leido) {
      c.actualizar((d) => ({ ...d, avisos: d.avisos.map((x) => (x.id === a.id ? { ...x, leido: true } : x)) }));
      // Si no se pudo marcar, se abre igual: volverá a salir sin leer.
      repo.leerAviso(a.id).then(ponerSinLeer, () => undefined);
    }
    const ruta = rutaDeAviso(a.enlace);
    if (ruta) router.push(ruta);
  };
  const marcarTodos = async () => {
    setMarcando(true);
    try {
      ponerSinLeer(await repo.leerTodosLosAvisos());
      if (soloNoLeidos) await c.recargar();
      else c.actualizar((d) => ({ ...d, avisos: d.avisos.map((x) => ({ ...x, leido: true })) }));
    } catch {
      avisar("No pudimos marcarlos. Intenta otra vez.", "falla");
    } finally {
      setMarcando(false);
    }
  };
  const verMas = async () => {
    if (!datos?.siguiente) return;
    setMas(true);
    try {
      const otra = await repo.avisos({ soloNoLeidos, pagina: datos.siguiente });
      c.actualizar((d) => ({ ...otra, avisos: [...d.avisos, ...otra.avisos.filter((x) => !d.avisos.some((y) => y.id === x.id))] }));
    } catch {
      avisar("No pudimos traer los demás. Intenta otra vez.", "falla");
    } finally {
      setMas(false);
    }
  };

  const ahora = new Date();
  const lista = (datos?.avisos ?? []).filter((a) => filtro !== "control" || a.tipo.startsWith("control"));
  return (
    <MarcoCuenta
      testID="avisos"
      respaldo="/rifas"
      acciones={<BotonIcono variante="relleno" icono="ajustes" etiqueta="Elegir qué avisos recibo" onPress={() => router.push("/perfil/cuenta")} />}
      refrescar={{ actualizando: c.actualizando, onRefresh: () => void c.recargar() }}
    >
      <View style={{ gap: espacio[3] }}>
        <TituloGrande>Avisos</TituloGrande>
        <FilaChips>
          <Chip activo={filtro === "todos"} onPress={() => setFiltro("todos")}>
            Todos
          </Chip>
          <Chip activo={filtro === "sin_leer"} onPress={() => setFiltro("sin_leer")}>
            Sin leer
          </Chip>
          <Chip activo={filtro === "control"} onPress={() => setFiltro("control")}>
            Tu control
          </Chip>
        </FilaChips>
      </View>
      {c.estado === "cargando" ? (
        <Esperando etiqueta="Cargando tus avisos" altos={[96, 96, 96, 96]} />
      ) : c.estado === "error" ? (
        <NoCargo titulo="No pudimos cargar tus avisos" onReintentar={c.reintentar} />
      ) : lista.length === 0 && !(filtro === "control" && datos?.siguiente) ? (
        <Centrado icono="notificaciones" titulo="Estás al día" texto={filtro === "control" ? "Aquí te avisamos cuando te acerques a tu límite o cambie algo que pediste." : soloNoLeidos ? "Ya leíste todos tus avisos." : "Aquí te contamos de tus boletos, tus regalos y tus mensajes."} />
      ) : (
        <>
          {GRUPOS.map((g) => {
            const suyos = lista.filter((a) => grupoDeAviso(a.fecha, ahora) === g.id);
            return suyos.length ? (
              <Seccion key={g.id} titulo={g.titulo}>
                <Grupo>
                  {suyos.map((a, i) => (
                    <FilaAviso key={a.id} a={a} cuando={g.id === "antes" ? fecha(a.fecha) : hora(a.fecha)} linea={i < suyos.length - 1} onPress={() => abrir(a)} />
                  ))}
                </Grupo>
              </Seccion>
            ) : null;
          })}
          {filtro === "control" ? <Aparte>Estos avisos llegan siempre a la app y al correo. No llevan rifas ni promociones.</Aparte> : null}
          <View style={{ gap: 10 }}>
            {datos?.siguiente ? (
              <Boton bloque variante="secundario" cargando={mas} onPress={() => void verMas()}>
                Ver más avisos
              </Boton>
            ) : null}
            {sinLeer > 0 ? (
              <Boton bloque variante="secundario" cargando={marcando} onPress={() => void marcarTodos()}>
                Marcar todos como leídos
              </Boton>
            ) : null}
          </View>
        </>
      )}
    </MarcoCuenta>
  );
}

export default function PantallaAvisos() {
  return (
    <ConSesion ruta="/avisos" texto="Ingresa para ver tus avisos.">
      <Contenido />
    </ConSesion>
  );
}
