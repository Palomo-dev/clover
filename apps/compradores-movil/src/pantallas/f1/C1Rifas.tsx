/**
 * C1 · Rifas. Catálogo de rifas en venta: tu ciudad, la caja que abre el buscador, categorías, hojas «Filtros» y «Ordenar», y las tarjetas.
 * Por cercanía va en secciones: solo en tu ciudad, en tu departamento y en todo el país.
 * Se abre también con `?categoria=`, `?grupo=combos`, `?minimo=no` y `?orden=cerca`.
 */
import { CATEGORIAS, cantidad, porCercania, type Categoria, type FiltroRifas, type Rifa, type Rifador } from "@clover/datos-compradores";
import { router, useLocalSearchParams, useScrollToTop } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useInvitado } from "@/datos/invitado";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { useLugar } from "@/estado/ciudad";
import { Traducida, useIdioma } from "@/idiomas";
import { Aviso, Avatar, Boton, Cabecera, CajaIcono, Chip, Enlace, ErrorCarga, Esqueleto, Estado, Hoja, LineaResponsable, Pantalla, Tarjeta, Texto, useHuecoInferior } from "@/locales";
import { espacio, margen } from "@/tema";
import { TarjetaDeRifa } from "../comun/rifa";
import { AvisoCiudad, AvisoViaje, BotonCiudad } from "../compra2026/lugar";
import { useSinRifas } from "../control/enCompra";
import { Campana } from "../cuenta/avisos-comun";
import { useAlVolver } from "../cuenta/gustos-comun";
import { useMiFoto } from "../f3/comun/estadoLocal";
import { EnVivoEnRifas } from "../vivo/lista";
import { aplicar, cuentaFiltros, HojaFiltros, SIN_FILTROS, type Filtros } from "./comun/filtros";
import { OpcionUnica } from "./comun/piezas";
import { Bloque, Buscador } from "@clover/ui-movil";

type Orden = "para_ti" | "cerca" | "sorteo_cercano" | "precio_menor" | "recientes";
const ORDENES: { valor: Orden; texto: string; repo: NonNullable<FiltroRifas["orden"]> }[] = [
  { valor: "para_ti", texto: "Para ti", repo: "recomendadas" },
  // El servidor no ordena por cercanía: las secciones salen del lugar de cada rifa.
  { valor: "cerca", texto: "Cerca de ti", repo: "recomendadas" },
  { valor: "sorteo_cercano", texto: "Sorteo más cercano", repo: "sorteo_cercano" },
  { valor: "precio_menor", texto: "Precio más bajo", repo: "precio_menor" },
  // El repositorio aún no tiene fecha de publicación: «Más recientes» usa el orden por defecto.
  { valor: "recientes", texto: "Más recientes", repo: "recomendadas" },
];

/** Cuántas de todo el país se ven cuando no hay locales. */
const PRIMERAS = 2;

type Elemento = { clave: string; rifa: Rifa; destacada: boolean } | { clave: string; seccion: string; cuantas: number; enlace?: { texto: string; onPress: () => void } };

export default function C1Rifas() {
  const sinRifas = useSinRifas();
  if (sinRifas) return sinRifas;
  return (
    <Traducida>
      <Catalogo />
    </Traducida>
  );
}

function Catalogo() {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const { sesion, avisar } = useApp();
  const parametros = useLocalSearchParams<{ categoria?: string; grupo?: string; minimo?: string; orden?: string; vez?: string }>();
  const { ciudad, elegida, listo: lugarListo } = useLugar();
  const [categoria, setCategoria] = useState<Categoria | "Todas" | "Combos">("Todas");
  const [todasDelPais, setTodasDelPais] = useState(false);
  const [orden, setOrden] = useState<Orden>("para_ti");
  const [filtros, setFiltros] = useState<Filtros>(SIN_FILTROS);
  const [hoja, setHoja] = useState<"filtros" | "ordenar" | null>(null);
  const invitado = useInvitado();
  const intereses = sesion?.intereses ?? invitado.intereses;
  /* Lo que cambió aquí; lo demás viene de la cuenta o, sin ella, de este teléfono. */
  const suyas = useCarga((r) => r.rifasGuardadas().catch((): string[] => []), [sesion?.id]);
  const guardadas = suyas.datos ?? [];
  const lista = useRef<FlatList<Elemento>>(null);
  useScrollToTop(lista);

  /* «Ver rifas parecidas» (C2) abre el catálogo filtrado por categoría. */
  const [parametroVisto, setParametroVisto] = useState<string | undefined>(undefined);
  const parametro = [parametros.categoria, parametros.grupo, parametros.minimo, parametros.orden, parametros.vez].join("|");
  if (parametro !== parametroVisto) {
    setParametroVisto(parametro);
    const c = parametros.categoria;
    if (c && (CATEGORIAS as readonly string[]).includes(c)) setCategoria(c as Categoria);
    if (parametros.grupo === "combos") setCategoria("Combos");
    if (parametros.vez) setFiltros(SIN_FILTROS);
    if (parametros.minimo === "no") setFiltros((f) => ({ ...f, sinMinimo: true }));
    if (parametros.orden === "cerca") setOrden("cerca");
  }

  const ordenRepo = ORDENES.find((o) => o.valor === orden)?.repo ?? "recomendadas";
  const enCombos = categoria === "Combos";
  /* La ciudad del registro la sabe el servidor: solo se manda la que la persona eligió para mirar. */
  const municipio = elegida?.municipio;
  const carga = useCarga(
    async (r) => {
      const rifas = await r.rifas({ orden: ordenRepo, ...(enCombos ? { combos: true } : {}), ...(filtros.sinMinimo ? { sinMinimo: true } : {}), ...(municipio ? { municipio } : {}) });
      const ids = [...new Set(rifas.map((x) => x.rifadorId))];
      const rifadores = await Promise.all(ids.map((id) => r.rifador(id)));
      return { rifas, rifadores };
    },
    [ordenRepo, enCombos, filtros.sinMinimo, municipio, intereses.join()],
  );
  /* La pestaña queda montada: al volver (de comprar, por ejemplo) cambian los vendidos, los disponibles y las guardadas. */
  useAlVolver(() => {
    void suyas.refrescar();
    void carga.refrescar();
  });

  /* Si actualizar falla con la lista ya cargada, se conserva lo último y se avisa. */
  const [ultimo, setUltimo] = useState<{ rifas: Rifa[]; rifadores: Rifador[] } | null>(null);
  if (carga.estado === "listo" && carga.datos !== ultimo) setUltimo(carga.datos);
  const datos = carga.estado === "listo" ? carga.datos : ultimo;
  const fallaActualizar = carga.estado === "error" && ultimo !== null;

  const ahora = useMemo(() => new Date(), []);
  const rifadorDe = (id: string) => datos?.rifadores.find((x) => x.id === id);
  const base = useMemo(() => {
    if (!datos) return [];
    return datos.rifas.filter((r) => (categoria === "Combos" ? r.esCombo : categoria === "Todas" || r.categoria === categoria));
  }, [datos, categoria]);
  const visibles = useMemo(() => aplicar(base, filtros, ahora), [base, filtros, ahora]);

  const categorias: (Categoria | "Todas" | "Combos")[] = ["Todas", "Combos", ...intereses, ...CATEGORIAS.filter((c) => !intereses.includes(c))];
  const nFiltros = cuentaFiltros(filtros);
  const hueco = useHuecoInferior();

  const guardar = async (rifa: Rifa) => {
    const nueva = !guardadas.includes(rifa.id);
    const poner = (si: boolean) => suyas.actualizar((g) => (si ? [...g, rifa.id] : g.filter((x) => x !== rifa.id)));
    poner(nueva);
    try {
      await repo.guardarRifa(rifa.id, nueva);
    } catch {
      poner(!nueva);
      avisar("No pudimos guardar el cambio. Inténtalo de nuevo.", "falla");
    }
  };

  const quitarFiltros = () => {
    setFiltros(SIN_FILTROS);
    setCategoria("Todas");
  };

  /* Por cercanía, o sin ciudad: el catálogo va por lugar. Con algo filtrado, la lista de siempre. */
  const limpio = nFiltros === 0 && categoria === "Todas";
  const cerca = orden === "cerca" && ciudad !== null && limpio ? porCercania(visibles) : null;
  const sinLocales = cerca !== null && visibles.length > 0 && cerca.municipio.length === 0 && cerca.departamento.length === 0;
  const sinCiudad = lugarListo && !ciudad && limpio && orden === "para_ti";
  const porLugar = cerca !== null || sinCiudad;
  const verMirando = () => {
    setOrden("cerca");
    setFiltros(SIN_FILTROS);
    setCategoria("Todas");
    setTodasDelPais(false);
    lista.current?.scrollToOffset({ offset: 0, animated: false });
  };
  const elementos: Elemento[] = [];
  const poner = (rifas: Rifa[]) => rifas.forEach((rifa) => elementos.push({ clave: rifa.id, rifa, destacada: false }));
  if (cerca && ciudad && !sinLocales) {
    if (cerca.municipio.length > 0) elementos.push({ clave: "s-municipio", seccion: `Solo en ${ciudad.nombre}`, cuantas: cerca.municipio.length });
    poner(cerca.municipio);
    if (cerca.departamento.length > 0) elementos.push({ clave: "s-departamento", seccion: `En ${ciudad.departamento}`, cuantas: cerca.departamento.length });
    poner(cerca.departamento);
    if (cerca.pais.length > 0) {
      const mas = cerca.pais.length > 3 && !todasDelPais;
      elementos.push({ clave: "s-pais", seccion: "En todo el país", cuantas: cerca.pais.length, ...(mas ? { enlace: { texto: `Ver las ${cerca.pais.length}`, onPress: () => setTodasDelPais(true) } } : {}) });
      poner(mas ? cerca.pais.slice(0, 1) : cerca.pais);
    }
  } else if (sinLocales || sinCiudad) {
    if (visibles.length > 0) elementos.push({ clave: "s-pais", seccion: "En todo el país", cuantas: visibles.length });
    poner(todasDelPais || visibles.length <= PRIMERAS + 1 ? visibles : visibles.slice(0, PRIMERAS));
  } else {
    visibles.forEach((rifa, i) => elementos.push({ clave: rifa.id, rifa, destacada: i === 0 && orden === "para_ti" }));
  }
  const faltanPorVer = sinLocales || sinCiudad ? visibles.length - elementos.filter((e) => "rifa" in e).length : 0;
  const resumen = enCombos
    ? cantidad(visibles.length, "combo en venta", "combos en venta")
    : `${cantidad(visibles.length, "rifa")} ${sesion && limpio && orden === "para_ti" ? "para ti" : "en venta"}`;

  const [vuelta, setVuelta] = useState(0);
  const miFoto = useMiFoto();
  const inicial = sesion ? `${sesion.nombre[0] ?? ""}${sesion.apellido[0] ?? ""}`.toUpperCase() : "";
  const cabeza = (
    <View style={{ gap: espacio[3] }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: espacio[3] }}>
        <Texto nivel="h1" accessibilityRole="header">
          Rifas
        </Texto>
        <BotonCiudad onElegir={verMirando} />
      </View>
      <Buscador
        alTocar={() => router.push("/buscar")}
        etiqueta={t("Busca un premio o un rifador")}
        ayuda={t("Busca premio o rifador")}
        filtros={nFiltros}
        alFiltrar={() => setHoja("filtros")}
      />
      {limpio ? <EnVivoEnRifas vuelta={vuelta} /> : null}
      {porLugar ? null : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -margen }} contentContainerStyle={{ gap: espacio[2], paddingHorizontal: margen, paddingVertical: 2 }}>
            {categorias.map((c) => (
              <Chip key={c} activo={categoria === c} onPress={() => setCategoria(c)}>
                {c}
              </Chip>
            ))}
          </ScrollView>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 32 }}>
            <Texto nivel="h3" accessibilityRole="header" accessibilityLiveRegion="polite">
              {datos ? resumen : " "}
            </Texto>
            <Enlace onPress={() => setHoja("ordenar")}>Ordenar</Enlace>
          </View>
        </>
      )}
      {sinCiudad ? (
        <Bloque tono="menta" style={{ gap: espacio[2] }}>
          <Texto nivel="h2">Solo ves las rifas de todo el país</Texto>
          <Texto nivel="pieFuerte" style={{ fontSize: 15, lineHeight: 22 }}>
            Con tu ciudad te mostramos también las locales.
          </Texto>
          <Boton bloque grande style={{ marginTop: espacio[2] }} onPress={() => router.push("/ciudad")}>
            Elegir mi ciudad
          </Boton>
        </Bloque>
      ) : null}
      {sinLocales && ciudad ? (
        <Tarjeta style={{ gap: espacio[2] }}>
          <CajaIcono icono="ubicacion" />
          <Texto nivel="h3" accessibilityRole="header" style={{ marginTop: espacio[1] }}>{`Hoy no hay rifas solo de ${ciudad.nombre}`}</Texto>
          <Texto nivel="pie" tono="2">
            {visibles.length === 1 ? "Esta se vende en todo el país y la puedes comprar desde ahí." : `Estas ${visibles.length} se venden en todo el país y las puedes comprar desde ahí.`}
          </Texto>
        </Tarjeta>
      ) : null}
      {fallaActualizar ? <Aviso tono="alerta">No pudimos actualizar. Mostramos lo último que cargó.</Aviso> : null}
    </View>
  );

  return (
    <Pantalla sinZonaInferior testID="c1">
      <Cabecera
        marca
        acciones={
          <>
            <Campana />
            <Pressable
              onPress={() => router.navigate(sesion ? "/perfil" : "/ingreso")}
              accessibilityRole="button"
              accessibilityLabel={t(sesion ? "Tu perfil" : "Ingresar")}
              style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}
            >
              <Avatar iniciales={inicial || "?"} foto={miFoto} tamano={48} />
            </Pressable>
          </>
        }
      />
      {carga.estado === "cargando" && !ultimo ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: margen, gap: espacio[4], paddingBottom: hueco + espacio[6] }}>
          {cabeza}
          <Esqueleto tarjeta />
          <Esqueleto tarjeta />
        </ScrollView>
      ) : carga.estado === "error" && !ultimo ? (
        <ScrollView refreshControl={<RefreshControl refreshing={false} onRefresh={carga.reintentar} />} contentContainerStyle={{ paddingHorizontal: margen, gap: espacio[4], paddingBottom: hueco + espacio[6] }}>
          {cabeza}
          <ErrorCarga onReintentar={carga.reintentar} />
        </ScrollView>
      ) : (
        <FlatList
          ref={lista}
          data={elementos}
          keyExtractor={(e) => e.clave}
          contentContainerStyle={{ paddingHorizontal: margen, paddingBottom: hueco + espacio[6], gap: espacio[4] }}
          refreshControl={<RefreshControl refreshing={carga.actualizando} onRefresh={() => (setVuelta((v) => v + 1), void carga.recargar())} />}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={cabeza}
          ListFooterComponent={
            <View style={{ gap: espacio[3] }}>
              {faltanPorVer > 0 ? (
                <Boton variante="secundario" bloque grande onPress={() => setTodasDelPais(true)}>
                  {`Ver las otras ${faltanPorVer}`}
                </Boton>
              ) : null}
              {porLugar ? (
                <Boton variante="texto" onPress={() => setHoja("ordenar")}>
                  Ordenar de otra forma
                </Boton>
              ) : null}
              <LineaResponsable style={{ marginTop: espacio[3] }} />
            </View>
          }
          ListEmptyComponent={
            <Estado icono="buscar" titulo="No hay rifas con estos filtros" texto="Prueba con otro precio u otra fecha de sorteo." accion={{ texto: "Quitar filtros", onPress: quitarFiltros }} />
          }
          renderItem={({ item }) =>
            "seccion" in item ? (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3], marginTop: espacio[2] }}>
                <Texto nivel="h2" accessibilityRole="header" accessibilityLabel={`${t(item.seccion)}, ${t(cantidad(item.cuantas, "rifa"))}`} style={{ flexShrink: 1 }}>
                  {`${t(item.seccion)} `}
                  {/* Sin rol: un título dentro de otro confunde al lector de pantalla. */}
                  <Texto nivel="h2" tono="3" accessibilityRole="none">
                    {item.cuantas}
                  </Texto>
                </Texto>
                {item.enlace ? <Enlace onPress={item.enlace.onPress}>{item.enlace.texto}</Enlace> : null}
              </View>
            ) : (
              <TarjetaDeRifa
                rifa={item.rifa}
                rifador={rifadorDe(item.rifa.rifadorId)}
                destacada={item.destacada}
                guardada={guardadas.includes(item.rifa.id)}
                onGuardar={() => void guardar(item.rifa)}
              />
            )
          }
        />
      )}

      <HojaFiltros
        visible={hoja === "filtros"}
        onCerrar={() => setHoja(null)}
        filtros={filtros}
        onAplicar={setFiltros}
        rifas={base}
        tamanos={datos?.rifas}
        ciudad={ciudad}
      />

      <Hoja visible={hoja === "ordenar"} onCerrar={() => setHoja(null)} titulo="Ordenar">
        <View accessibilityRole="radiogroup">
          {ORDENES.map((o, i) => (
            <OpcionUnica
              key={o.valor}
              texto={o.texto}
              detalle={o.valor === "para_ti" ? "Según tus intereses" : o.valor === "cerca" && ciudad ? `Primero las de ${ciudad.nombre} y ${ciudad.departamento}` : undefined}
              elegida={orden === o.valor}
              linea={i < ORDENES.length - 1}
              onPress={() => {
                setHoja(null);
                if (o.valor === "cerca" && !ciudad) router.push("/ciudad");
                else if (o.valor === "cerca") verMirando();
                else setOrden(o.valor);
              }}
            />
          ))}
        </View>
      </Hoja>
      <AvisoViaje onElegir={verMirando} />
      <AvisoCiudad onDeshacer={() => setOrden("para_ti")} />
    </Pantalla>
  );
}
