/**
 * R21 · Mis videos. Lo que vendieron en el mes, los filtros por estado y una tarjeta por video.
 * `?variante=` cargando · vacio · vacio-sin-rifa · error · filtro-vacio · retirados-vacio · menu · quien.
 * `?filtro=` en-revision | publicados | rechazados | retirados.
 */
import { Bloque, CifraMonumental } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import type { EstadoVideo } from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Boton, BotonIcono, Chip, Enlace, ErrorCarga, FilaChips, Hoja, Lista, Pantalla, Separador, Texto, TituloGrande, Vacio } from "@/locales";
import { espacio } from "@/tema";
import { Esqueleto, FilaAccion } from "@/flujos/f7/comun";
import { RESUMEN_MES, VIDEOS_F7 } from "@/flujos/f7/guion";
import { aVideoF7, FilaMetricas, HojaReglas, TarjetaVideo, TarjetaVideoEsqueleto } from "@/flujos/f7/video";

interface Filtro {
  id: string;
  texto: string;
  estado?: EstadoVideo;
  /** Cuando el filtro no tiene videos. */
  vacio?: { titulo: string; texto?: string };
}
const TODOS: Filtro = { id: "todos", texto: "Todos" };
const FILTROS: Filtro[] = [
  TODOS,
  { id: "en-revision", texto: "En revisión", estado: "En revisión", vacio: { titulo: "No tienes videos en revisión" } },
  { id: "publicados", texto: "Publicados", estado: "Publicado", vacio: { titulo: "No tienes videos publicados" } },
  { id: "rechazados", texto: "Rechazados", estado: "Rechazado", vacio: { titulo: "No tienes videos rechazados" } },
  { id: "retirados", texto: "Retirados", estado: "Retirado", vacio: { titulo: "No has retirado videos", texto: "Los que retires quedan aquí con sus cifras." } },
];

/** Ids del ejemplo del paquete: lo demás es lo que subió el rifador en esta sesión. */
const IDS_EJEMPLO = ["VD-301", "VD-288", "VD-276", "VD-270", "VD-201"];
const MES = (RESUMEN_MES.titulo.split(" ")[0] ?? "").toLowerCase();

const subir = () => router.push("/videos/subir");
const escribirASoporte = () => router.push({ pathname: "/cuenta/historial", params: { segmento: "soporte" } });

export default function MisVideos() {
  const { variante = "", filtro: filtroParam } = useLocalSearchParams<{ variante?: string; filtro?: string }>();
  const repo = useRepositorio();
  const carga = useCarga(async (r) => ({ videos: await r.listarVideos(), rifas: await r.listarRifas() }));
  const [filtro, setFiltro] = useState(filtroParam ?? (variante === "filtro-vacio" ? "rechazados" : variante === "retirados-vacio" ? "retirados" : "todos"));
  const [menu, setMenu] = useState(variante === "menu");
  const [quien, setQuien] = useState(variante === "quien");
  const [reglas, setReglas] = useState(false);

  const cabecera = { acciones: <BotonIcono icono="mas-opciones" etiqueta="Más opciones" variante="relleno" onPress={() => setMenu(true)} /> };
  const titulo = <TituloGrande>Mis videos</TituloGrande>;
  const dock = <Boton texto="Subir video" icono="mas" variante="compra" onPress={subir} bloque />;
  const hojas = (
    <>
      <Hoja visible={menu} onCerrar={() => setMenu(false)} titulo="Mis videos">
        <Lista suelta>
          <FilaAccion icono="historial" texto="Actualizar" onPress={() => (setMenu(false), carga.recargar())} />
          <FilaAccion icono="ojo" texto="A quién se los mostramos" onPress={() => (setMenu(false), setQuien(true))} />
          <FilaAccion icono="info" texto="Reglas de los videos" onPress={() => (setMenu(false), setReglas(true))} />
          <FilaAccion icono="mensajes" texto="Escribirle a Soporte" onPress={() => (setMenu(false), escribirASoporte())} />
        </Lista>
      </Hoja>
      <Hoja visible={quien} onCerrar={() => setQuien(false)} titulo="A quién se los mostramos" accion={<Boton texto="Entendido" onPress={() => setQuien(false)} bloque />}>
        <Texto>Los videos publicados salen en Descubrir y en tu perfil, solo para mayores de 18 años y mientras la rifa está en venta.</Texto>
      </Hoja>
      <HojaReglas visible={reglas} onCerrar={() => setReglas(false)} />
    </>
  );

  if (variante === "error" || carga.estado === "error") {
    return (
      <Pantalla cabecera={cabecera}>
        {titulo}
        <ErrorCarga titulo="No pudimos cargar tus videos" mensaje="Los publicados siguen al aire. Revisa tu conexión y vuelve a intentar." onReintentar={carga.reintentar} />
        {hojas}
      </Pantalla>
    );
  }
  if (variante === "cargando" || carga.estado === "cargando") {
    return (
      <Pantalla cabecera={cabecera}>
        {titulo}
        <Esqueleto alto={232} />
        <Esqueleto ancho="45%" alto={24} />
        <View style={{ gap: espacio[3] }}>
          <TarjetaVideoEsqueleto />
          <TarjetaVideoEsqueleto />
        </View>
        {hojas}
      </Pantalla>
    );
  }

  const { rifas } = carga.datos;
  const api = repo.origen === "api";
  const nuevos = carga.datos.videos.filter((v) => api || !IDS_EJEMPLO.includes(v.id)).map((v) => aVideoF7(v, rifas));
  const quitar = variante === "filtro-vacio" ? "Rechazado" : variante === "retirados-vacio" ? "Retirado" : null;
  const videos = variante === "vacio" || variante === "vacio-sin-rifa" ? [] : [...nuevos, ...(api ? [] : VIDEOS_F7)].filter((v) => v.estado !== quitar);
  const suma = (de: (v: (typeof videos)[number]) => number | undefined) => videos.reduce((s, v) => s + (de(v) ?? 0), 0);
  const sinRifaEnVenta = variante === "vacio-sin-rifa" || !rifas.some((r) => r.estado === "En venta");

  if (videos.length === 0) {
    return (
      <Pantalla cabecera={cabecera}>
        {titulo}
        {sinRifaEnVenta ? (
          <Vacio
            icono="rifas"
            titulo="Primero publica una rifa"
            texto="Cada video va con una rifa en venta."
            accion={
              <View style={{ gap: espacio[4] }}>
                <Boton texto="Crear una rifa" onPress={() => router.push("/crear")} bloque />
                <Enlace centrado onPress={() => router.push("/mis-rifas")}>
                  Ir a Mis rifas
                </Enlace>
              </View>
            }
          />
        ) : (
          <Vacio
            icono="video"
            titulo="Muestra tu premio en un video"
            texto="Los compradores ven los videos en Descubrir y entran directo a tu rifa."
            accion={<Boton texto="Subir mi primer video" variante="compra" onPress={subir} bloque />}
          />
        )}
        {hojas}
      </Pantalla>
    );
  }

  const activo = FILTROS.find((f) => f.id === filtro) ?? TODOS;
  const visibles = activo.estado ? videos.filter((v) => v.estado === activo.estado) : videos;
  const cuenta = (f: Filtro) => (f.estado ? videos.filter((v) => v.estado === f.estado).length : videos.length);
  // El filtro elegido va de primero: así se ve cuál es sin desplazar.
  const chips = [activo, ...FILTROS.filter((f) => f.id !== activo.id)];
  const categoria = (nombre: string) => rifas.find((r) => r.titulo === nombre)?.premio.categoria;

  return (
    <Pantalla cabecera={cabecera} onActualizar={carga.recargar} actualizando={carga.actualizando} accion={dock}>
      {titulo}
      {activo.estado ? null : (
        <Bloque tono="pino">
          <CifraMonumental valor={String(api ? suma((v) => v.boletos) : RESUMEN_MES.boletos)} etiqueta={api ? "Boletos vendidos por tus videos" : `Boletos vendidos en ${MES}`} detalle="Compras hechas hasta 24 horas después de ver un video" />
          <Separador />
          <FilaMetricas
            arriba
            metricas={[
              { etiqueta: "Vistas", valor: api ? suma((v) => v.vistas) : RESUMEN_MES.vistas },
              { etiqueta: "Guardados", valor: api ? suma((v) => v.guardados) : RESUMEN_MES.guardados },
              { etiqueta: "Publicados", valor: videos.filter((v) => v.estado === "Publicado").length },
            ]}
          />
        </Bloque>
      )}

      <FilaChips corrida>
        {chips.map((f) => (
          <Chip key={f.id} texto={f.texto} cuenta={cuenta(f)} activo={f.id === activo.id} onPress={() => setFiltro(f.id)} />
        ))}
      </FilaChips>

      {visibles.length === 0 ? (
        <View style={{ flex: 1, justifyContent: "center", gap: espacio[2] }}>
          <Texto nivel="h1" accessibilityLiveRegion="polite">
            {activo.vacio?.titulo ?? ""}
          </Texto>
          {activo.vacio?.texto ? <Texto tono="secundario">{activo.vacio.texto}</Texto> : null}
          <Boton texto="Ver todos" variante="secundario" onPress={() => setFiltro("todos")} bloque style={{ marginTop: espacio[4] }} />
        </View>
      ) : (
        <View style={{ gap: espacio[3] }}>
          {visibles.map((v) => (
            <TarjetaVideo
              key={v.id}
              video={v}
              cuadro={{ categoria: categoria(v.rifa) ?? v.rifa }}
              onPress={() => router.push({ pathname: "/videos/[id]", params: { id: v.id } })}
              onCorregir={() => router.push({ pathname: "/videos/subir", params: { texto: v.texto } })}
            />
          ))}
        </View>
      )}

      {activo.id === "rechazados" && visibles.length > 0 ? (
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}>
          <Texto nivel="pie" tono="secundario">
            ¿Crees que es un error?
          </Texto>
          <Enlace enFila etiqueta="¿Crees que es un error? Escríbenos" onPress={escribirASoporte}>
            Escríbenos
          </Enlace>
        </View>
      ) : null}
      {visibles.length > 0 && activo.id !== "rechazados" ? (
        <Texto nivel="pie" tono="secundario">
          Los boletos vendidos por video son una estimación.
        </Texto>
      ) : null}
      {hojas}
    </Pantalla>
  );
}
