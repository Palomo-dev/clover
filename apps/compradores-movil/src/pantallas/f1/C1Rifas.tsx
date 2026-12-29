/**
 * C1 · Rifas. Catálogo de rifas en venta: tu ciudad, buscador, categorías, hojas «Filtros» y «Ordenar», y las tarjetas.
 * Por cercanía va en secciones: solo en tu ciudad, en tu departamento y en todo el país.
 * Se abre también con `?categoria=`, `?grupo=combos`, `?minimo=no` y `?orden=cerca`.
 */
import { CATEGORIAS, cantidad, miles, porCercania, type Categoria, type FiltroRifas, type Loteria, type LugarVenta, type Rifa, type Rifador } from "@clover/datos-compradores";
import { router, useLocalSearchParams, useScrollToTop } from "expo-router";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useInvitado } from "@/datos/invitado";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { useLugar } from "@/estado/ciudad";
import { Traducida, useIdioma } from "@/idiomas";
import { Aviso, Avatar, Boton, Cabecera, CajaIcono, Chip, Enlace, ErrorCarga, Esqueleto, Estado, FilaChips, Hoja, LineaResponsable, Pantalla, Tarjeta, Texto, useHuecoInferior } from "@/locales";
import { espacio, margen } from "@/tema";
import { TarjetaDeRifa } from "../comun/rifa";
import { AvisoCiudad, AvisoViaje, BotonCiudad } from "../compra2026/lugar";
import { useSinRifas } from "../control/enCompra";
import { Campana } from "../cuenta/avisos-comun";
import { useAlVolver } from "../cuenta/gustos-comun";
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

const PRECIOS = [
  { texto: "Hasta $ 20.000", min: 0, max: 20000 },
  { texto: "$ 20.000 a $ 50.000", min: 20000, max: 50000 },
  { texto: "$ 50.000 a $ 100.000", min: 50000, max: 100000 },
  { texto: "Más de $ 100.000", min: 100000, max: Number.POSITIVE_INFINITY },
] as const;
const FECHAS = ["Esta semana", "Este mes", "Próximos 3 meses", "Más adelante"] as const;
const LOTERIAS: Loteria[] = ["Medellín", "Manizales", "Bogotá", "Boyacá"];

interface Filtros {
  precio: number | null;
  fecha: (typeof FECHAS)[number] | null;
  cantidad: number | null;
  loteria: Loteria | null;
  /** Dónde se vende. */
  lugar: LugarVenta["tipo"] | null;
  /** Solo las que se compran de a un boleto. */
  sinMinimo: boolean;
}
const SIN_FILTROS: Filtros = { precio: null, fecha: null, cantidad: null, loteria: null, lugar: null, sinMinimo: false };
/** Cuántas de todo el país se ven cuando no hay locales. */
const PRIMERAS = 2;

type Elemento = { clave: string; rifa: Rifa; destacada: boolean } | { clave: string; seccion: string; cuantas: number; enlace?: { texto: string; onPress: () => void } };
const DIA = 24 * 60 * 60 * 1000;

function normalizar(t: string): string {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

function cumpleFecha(rifa: Rifa, f: Filtros["fecha"], ahora: Date): boolean {
  if (!f) return true;
  const t = Date.parse(rifa.fechaSorteo) - ahora.getTime();
  if (f === "Esta semana") return t <= 7 * DIA;
  if (f === "Este mes") {
    const fin = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 1).getTime();
    return Date.parse(rifa.fechaSorteo) < fin;
  }
  if (f === "Próximos 3 meses") return t <= 90 * DIA;
  return t > 90 * DIA;
}

function aplicar(rifas: Rifa[], f: Filtros, ahora: Date): Rifa[] {
  return rifas.filter((r) => {
    const precio = f.precio === null ? null : PRECIOS[f.precio];
    if (precio && (r.precioBoleto < precio.min || r.precioBoleto > precio.max)) return false;
    if (f.cantidad !== null && r.cantidadBoletos !== f.cantidad) return false;
    if (f.loteria && r.loteria !== f.loteria) return false;
    if (f.lugar && (r.lugar?.tipo ?? "pais") !== f.lugar) return false;
    if (f.sinMinimo && (r.compraMinima ?? 1) > 1) return false;
    return cumpleFecha(r, f.fecha, ahora);
  });
}

const cuentaFiltros = (f: Filtros) => [f.precio, f.fecha, f.cantidad, f.loteria, f.lugar].filter((v) => v !== null).length + (f.sinMinimo ? 1 : 0);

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
  const parametros = useLocalSearchParams<{ categoria?: string; grupo?: string; minimo?: string; orden?: string }>();
  const { ciudad, elegida, listo: lugarListo } = useLugar();
  const [categoria, setCategoria] = useState<Categoria | "Todas" | "Combos">("Todas");
  const [todasDelPais, setTodasDelPais] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<Orden>("para_ti");
  const [filtros, setFiltros] = useState<Filtros>(SIN_FILTROS);
  const [borrador, setBorrador] = useState<Filtros>(SIN_FILTROS);
  const [hoja, setHoja] = useState<"filtros" | "ordenar" | null>(null);
  const invitado = useInvitado();
  const intereses = sesion?.intereses ?? invitado.intereses;
  /* Lo que cambió aquí; lo demás viene de la cuenta o, sin ella, de este teléfono. */
  const suyas = useCarga((r) => r.rifasGuardadas().catch((): string[] => []), [sesion?.id]);
  const guardadas = suyas.datos ?? [];
  const lista = useRef<FlatList<Elemento>>(null);
  useScrollToTop(lista);
  useAlVolver(() => void suyas.refrescar());

  /* «Ver rifas parecidas» (C2) abre el catálogo filtrado por categoría. */
  const [parametroVisto, setParametroVisto] = useState<string | undefined>(undefined);
  const parametro = [parametros.categoria, parametros.grupo, parametros.minimo, parametros.orden].join("|");
  if (parametro !== parametroVisto) {
    setParametroVisto(parametro);
    const c = parametros.categoria;
    if (c && (CATEGORIAS as readonly string[]).includes(c)) setCategoria(c as Categoria);
    if (parametros.grupo === "combos") setCategoria("Combos");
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

  /* Si actualizar falla con la lista ya cargada, se conserva lo último y se avisa. */
  const [ultimo, setUltimo] = useState<{ rifas: Rifa[]; rifadores: Rifador[] } | null>(null);
  if (carga.estado === "listo" && carga.datos !== ultimo) setUltimo(carga.datos);
  const datos = carga.estado === "listo" ? carga.datos : ultimo;
  const fallaActualizar = carga.estado === "error" && ultimo !== null;

  const ahora = useMemo(() => new Date(), []);
  const rifadorDe = (id: string) => datos?.rifadores.find((x) => x.id === id);
  const base = useMemo(() => {
    if (!datos) return [];
    const q = normalizar(busqueda);
    return datos.rifas.filter((r) => {
      if (categoria === "Combos" ? !r.esCombo : categoria !== "Todas" && r.categoria !== categoria) return false;
      if (!q) return true;
      const rifador = datos.rifadores.find((x) => x.id === r.rifadorId)?.nombre ?? "";
      return normalizar(r.nombre).includes(q) || normalizar(rifador).includes(q);
    });
  }, [datos, busqueda, categoria]);
  const visibles = useMemo(() => aplicar(base, filtros, ahora), [base, filtros, ahora]);
  const enBorrador = useMemo(() => aplicar(base, borrador, ahora).length, [base, borrador, ahora]);
  /* La cantidad de boletos no es una lista fija: se ofrecen los tamaños que hay en el catálogo. */
  const tamanos = useMemo(() => [...new Set((datos?.rifas ?? []).map((r) => r.cantidadBoletos))].sort((a, b) => a - b), [datos]);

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

  /* Por cercanía, o sin ciudad: el catálogo va por lugar. Con algo buscado o filtrado, la lista de siempre. */
  const limpio = !busqueda.trim() && nFiltros === 0 && categoria === "Todas";
  const cerca = orden === "cerca" && ciudad !== null && limpio ? porCercania(visibles) : null;
  const sinLocales = cerca !== null && visibles.length > 0 && cerca.municipio.length === 0 && cerca.departamento.length === 0;
  const sinCiudad = lugarListo && !ciudad && limpio && orden === "para_ti";
  const porLugar = cerca !== null || sinCiudad;
  const verMirando = () => {
    setOrden("cerca");
    setFiltros(SIN_FILTROS);
    setCategoria("Todas");
    setBusqueda("");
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
        valor={busqueda}
        alCambiar={setBusqueda}
        etiqueta={t("Busca un premio o un rifador")}
        ayuda={t("Busca premio o rifador")}
        filtros={nFiltros}
        alFiltrar={() => {
          setBorrador(filtros);
          setHoja("filtros");
        }}
      />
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
              <Avatar iniciales={inicial || "?"} tamano={48} />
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
          refreshControl={<RefreshControl refreshing={carga.actualizando} onRefresh={() => void carga.recargar()} />}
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
            busqueda.trim() && nFiltros === 0 ? (
              <Estado icono="buscar" titulo={`No encontramos rifas para "${busqueda.trim()}"`} texto="Revisa cómo lo escribiste o busca por categoría." />
            ) : (
              <Estado
                icono="buscar"
                titulo="No hay rifas con estos filtros"
                texto="Prueba con otro precio u otra fecha de sorteo."
                accion={{ texto: "Quitar filtros", onPress: quitarFiltros }}
              />
            )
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

      <Hoja
        visible={hoja === "filtros"}
        onCerrar={() => setHoja(null)}
        titulo="Filtros"
        acciones={
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Boton variante="secundario" style={{ flex: 1 }} onPress={() => setBorrador(SIN_FILTROS)}>
              Limpiar
            </Boton>
            <Boton
              style={{ flex: 2 }}
              onPress={() => {
                setFiltros(borrador);
                setHoja(null);
              }}
            >
              {`Ver ${cantidad(enBorrador, "rifa")}`}
            </Boton>
          </View>
        }
      >
        {ciudad ? (
          <GrupoFiltro titulo="Dónde se vende">
            {([["municipio", `Solo ${ciudad.nombre}`], ["departamento", ciudad.departamento], ["pais", "Todo el país"]] as const).map(([valor, texto]) => (
              <Chip key={valor} activo={borrador.lugar === valor} onPress={() => setBorrador((b) => ({ ...b, lugar: b.lugar === valor ? null : valor }))}>
                {texto}
              </Chip>
            ))}
          </GrupoFiltro>
        ) : null}
        <GrupoFiltro titulo="Precio del boleto">
          {PRECIOS.map((p, i) => (
            <Chip key={p.texto} activo={borrador.precio === i} onPress={() => setBorrador((b) => ({ ...b, precio: b.precio === i ? null : i }))}>
              {p.texto}
            </Chip>
          ))}
        </GrupoFiltro>
        <GrupoFiltro titulo="Compra mínima">
          <Chip activo={borrador.sinMinimo} onPress={() => setBorrador((b) => ({ ...b, sinMinimo: !b.sinMinimo }))}>
            Sin mínimo
          </Chip>
        </GrupoFiltro>
        <GrupoFiltro titulo="Fecha del sorteo">
          {FECHAS.map((f) => (
            <Chip key={f} activo={borrador.fecha === f} onPress={() => setBorrador((b) => ({ ...b, fecha: b.fecha === f ? null : f }))}>
              {f}
            </Chip>
          ))}
        </GrupoFiltro>
        <GrupoFiltro titulo="Cantidad de boletos" ayuda="Menos boletos, más probabilidad de que salga el tuyo.">
          {tamanos.map((n) => (
            <Chip key={n} activo={borrador.cantidad === n} onPress={() => setBorrador((b) => ({ ...b, cantidad: b.cantidad === n ? null : n }))}>
              {miles(n)}
            </Chip>
          ))}
        </GrupoFiltro>
        <GrupoFiltro titulo="Lotería">
          {LOTERIAS.map((l) => (
            <Chip key={l} activo={borrador.loteria === l} onPress={() => setBorrador((b) => ({ ...b, loteria: b.loteria === l ? null : l }))}>
              {l}
            </Chip>
          ))}
        </GrupoFiltro>
      </Hoja>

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

function GrupoFiltro({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: ReactNode }) {
  return (
    <View style={{ gap: espacio[2] }}>
      <Texto nivel="h3" accessibilityRole="header">
        {titulo}
      </Texto>
      <FilaChips>{children}</FilaChips>
      {ayuda ? (
        <Texto nivel="datoPie" tono="2">
          {ayuda}
        </Texto>
      ) : null}
    </View>
  );
}
