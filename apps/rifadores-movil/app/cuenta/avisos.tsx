/**
 * Avisos: ventas, preguntas, revisiones, sorteo, regalos y pagos, por día. Tocar uno lo marca leído y abre su pantalla.
 * No tiene tablero en la app: sigue la bandeja de compradores y la lista de la web. `?variante=` vacio · cargando · error.
 */
import type { AvisoRecibido } from "@clover/datos-rifadores";
import { formatearFecha, formatearHora } from "@clover/datos-rifadores";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useCarga, useRepositorio, useUltimos } from "@/datos/repositorio";
import { sinCorte } from "@/flujos/f6/partes";
import { FilasEsqueleto, useAvisoBreve, AvisoBreve } from "@/flujos/f7/comun";
import { Traducida, useIdioma } from "@/idiomas";
import { Boton, BotonIcono, CajaIcono, ErrorCarga, Grupo, Pantalla, Seccion, Texto, TituloGrande, Vacio, useTema } from "@/locales";
import { ponerSinLeer, useSinLeer } from "@/pantallas/avisos/Campana";
import { grupoDeAviso, ICONO_AVISO, rutaDeAviso } from "@/pantallas/avisos/rutas";
import { color, espacio } from "@/tema";

const TANDA = 20;
const GRUPOS = [
  { id: "hoy", titulo: "Hoy" },
  { id: "ayer", titulo: "Ayer" },
  { id: "antes", titulo: "Antes" },
] as const;

function FilaAviso({ a, cuando, linea, onPress }: { a: AvisoRecibido; cuando: string; linea: boolean; onPress: () => void }) {
  const tema = useTema();
  const { t } = useIdioma();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[a.leido ? null : t("Sin leer"), a.titulo, a.detalle, cuando].filter(Boolean).join(". ")}
      style={({ pressed }) => ({ flexDirection: "row", gap: 14, paddingVertical: 14, borderBottomWidth: linea ? 1 : 0, borderBottomColor: tema.borde, opacity: pressed ? 0.6 : 1 })}
    >
      <CajaIcono icono={ICONO_AVISO[a.icono]} tono={a.leido ? "gris" : undefined} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: espacio[2] }}>
          <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
            {sinCorte(a.titulo)}
          </Texto>
          {a.leido ? null : <View style={{ width: 10, height: 10, borderRadius: 5, marginTop: 7, backgroundColor: color.protagonista }} />}
        </View>
        {a.detalle ? (
          <Texto nivel="pie" tono="secundario">
            {a.detalle}
          </Texto>
        ) : null}
        <Texto nivel="rotulo" tono="secundario">
          {cuando}
        </Texto>
      </View>
    </Pressable>
  );
}

function Contenido() {
  const { variante = "" } = useLocalSearchParams<{ variante?: string }>();
  const repo = useRepositorio();
  const { t } = useIdioma();
  const [cuantos, setCuantos] = useState(TANDA);
  const [marcando, setMarcando] = useState(false);
  const toast = useAvisoBreve();
  const sinLeer = useSinLeer();
  const c = useCarga(async (r) => {
    const [pagina, n] = await Promise.all([r.listarAvisos(cuantos), r.contarAvisosSinLeer().catch(() => null)]);
    if (n !== null) ponerSinLeer(n);
    return pagina;
  }, [cuantos]);
  const datos = useUltimos(c.datos);
  const lista = variante === "vacio" ? [] : (datos?.avisos ?? null);

  const abrir = (a: AvisoRecibido) => {
    if (!a.leido) {
      if (c.datos) c.fijar({ ...c.datos, avisos: c.datos.avisos.map((x) => (x.id === a.id ? { ...x, leido: true } : x)) });
      // Si no se pudo marcar, se abre igual: volverá a salir sin leer.
      repo.marcarAvisosLeidos(a.id).then(() => ponerSinLeer(Math.max(0, sinLeer - 1)), () => undefined);
    }
    const ruta = rutaDeAviso(a);
    if (ruta) router.push(ruta as Href);
  };
  const marcarTodos = async () => {
    setMarcando(true);
    try {
      await repo.marcarAvisosLeidos();
      ponerSinLeer(0);
      if (c.datos) c.fijar({ ...c.datos, avisos: c.datos.avisos.map((x) => ({ ...x, leido: true })) });
    } catch {
      toast.mostrar(t("No pudimos marcarlos. Intenta otra vez."));
    } finally {
      setMarcando(false);
    }
  };

  const total = datos?.total ?? 0;
  return (
    <Pantalla
      testID="avisos"
      cabecera={{ acciones: <BotonIcono relleno icono="ajustes" etiqueta="Elegir qué avisos recibo" onPress={() => router.push("/cuenta/notificaciones")} /> }}
      onActualizar={c.recargar}
      actualizando={c.actualizando}
      encima={<AvisoBreve texto={toast.aviso?.texto ?? ""} visible={toast.aviso !== null} onCerrar={toast.cerrar} />}
    >
      <TituloGrande>Avisos</TituloGrande>
      {variante === "error" || (c.estado === "error" && !lista) ? (
        <ErrorCarga titulo="No pudimos cargar tus avisos" onReintentar={c.reintentar} />
      ) : variante === "cargando" || !lista ? (
        <FilasEsqueleto filas={5} etiqueta={t("Cargando tus avisos")} />
      ) : lista.length === 0 ? (
        <Vacio icono="notificaciones" titulo="Estás al día" texto="Aquí te avisamos de ventas, preguntas y pagos." />
      ) : (
        <>
          {GRUPOS.map((g) => {
            const suyos = lista.filter((a) => grupoDeAviso(a.instante) === g.id);
            return suyos.length ? (
              <Seccion key={g.id} titulo={g.titulo}>
                <Grupo>
                  {suyos.map((a, i) => (
                    <FilaAviso key={a.id} a={a} cuando={g.id === "antes" ? formatearFecha(a.instante) : formatearHora(a.instante)} linea={i < suyos.length - 1} onPress={() => abrir(a)} />
                  ))}
                </Grupo>
              </Seccion>
            ) : null;
          })}
          <View style={{ gap: 10 }}>
            {lista.length < total ? <Boton bloque variante="secundario" texto="Ver más avisos" onPress={() => setCuantos((n) => n + TANDA)} /> : null}
            {lista.some((a) => !a.leido) ? <Boton bloque variante="secundario" texto="Marcar todos como leídos" cargando={marcando} onPress={() => void marcarTodos()} /> : null}
          </View>
        </>
      )}
    </Pantalla>
  );
}

export default function Avisos() {
  return (
    <Traducida>
      <Contenido />
    </Traducida>
  );
}
