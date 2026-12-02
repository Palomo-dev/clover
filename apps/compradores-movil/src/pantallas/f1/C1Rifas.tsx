/**
 * C1 · Rifas. Catálogo de rifas en venta: buscador, chips de categoría, hojas «Filtros» y «Ordenar»,
 * tarjetas de rifa y la línea de juego responsable fija encima de la barra de pestañas.
 */
import { CATEGORIAS, cantidad, miles, pesos, type Categoria, type FiltroRifas, type Loteria, type Rifa, type Rifador } from "@clover/datos-compradores";
import { router, useLocalSearchParams, useScrollToTop } from "expo-router";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, TextInput, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, BotonIcono, Chip, Esqueleto, Estado, FilaChips, Hoja, Icono, LineaResponsable, Pantalla, Texto, useTema } from "@/locales";
import { color, esquina, espacio, estilosTexto, margen, radio } from "@/tema";
import { BarraVentas, DatosClave, OpcionUnica, SelloLinea } from "./comun/piezas";
import { InsigniaVerificado } from "@clover/ui-movil";

type Orden = "para_ti" | "sorteo_cercano" | "precio_menor" | "recientes";
const ORDENES: { valor: Orden; texto: string; repo: NonNullable<FiltroRifas["orden"]> }[] = [
  { valor: "para_ti", texto: "Para ti", repo: "recomendadas" },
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
}
const SIN_FILTROS: Filtros = { precio: null, fecha: null, cantidad: null, loteria: null };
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
    return cumpleFecha(r, f.fecha, ahora);
  });
}

const cuentaFiltros = (f: Filtros) => [f.precio, f.fecha, f.cantidad, f.loteria].filter((v) => v !== null).length;

export default function C1Rifas() {
  const repo = useRepositorio();
  const { sesion, avisar } = useApp();
  const parametros = useLocalSearchParams<{ categoria?: string }>();
  const [categoria, setCategoria] = useState<Categoria | "Todas">("Todas");
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<Orden>("para_ti");
  const [filtros, setFiltros] = useState<Filtros>(SIN_FILTROS);
  const [borrador, setBorrador] = useState<Filtros>(SIN_FILTROS);
  const [hoja, setHoja] = useState<"filtros" | "ordenar" | null>(null);
  const [guardadas, setGuardadas] = useState<string[]>([]);
  const lista = useRef<FlatList<Rifa>>(null);
  useScrollToTop(lista);

  /* «Ver rifas parecidas» (C2) abre el catálogo filtrado por categoría. */
  const [parametroVisto, setParametroVisto] = useState<string | undefined>(undefined);
  if (parametros.categoria !== parametroVisto) {
    setParametroVisto(parametros.categoria);
    const c = parametros.categoria;
    if (c && (CATEGORIAS as readonly string[]).includes(c)) setCategoria(c as Categoria);
  }

  const ordenRepo = ORDENES.find((o) => o.valor === orden)?.repo ?? "recomendadas";
  const carga = useCarga(
    async (r) => {
      const rifas = await r.rifas({ orden: ordenRepo });
      const ids = [...new Set(rifas.map((x) => x.rifadorId))];
      const rifadores = await Promise.all(ids.map((id) => r.rifador(id)));
      return { rifas, rifadores };
    },
    [ordenRepo],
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
      if (categoria !== "Todas" && r.categoria !== categoria) return false;
      if (!q) return true;
      const rifador = datos.rifadores.find((x) => x.id === r.rifadorId)?.nombre ?? "";
      return normalizar(r.nombre).includes(q) || normalizar(rifador).includes(q);
    });
  }, [datos, busqueda, categoria]);
  const visibles = useMemo(() => aplicar(base, filtros, ahora), [base, filtros, ahora]);
  const enBorrador = useMemo(() => aplicar(base, borrador, ahora).length, [base, borrador, ahora]);
  /* La cantidad de boletos no es una lista fija: se ofrecen los tamaños que hay en el catálogo. */
  const tamanos = useMemo(() => [...new Set((datos?.rifas ?? []).map((r) => r.cantidadBoletos))].sort((a, b) => a - b), [datos]);

  const intereses = sesion?.intereses ?? [];
  const categorias: (Categoria | "Todas")[] = ["Todas", ...intereses, ...CATEGORIAS.filter((c) => !intereses.includes(c))];
  const nFiltros = cuentaFiltros(filtros);

  const guardar = async (rifa: Rifa) => {
    const nueva = !guardadas.includes(rifa.id);
    setGuardadas((g) => (nueva ? [...g, rifa.id] : g.filter((x) => x !== rifa.id)));
    try {
      await repo.guardarRifa(rifa.id, nueva);
    } catch {
      setGuardadas((g) => (nueva ? g.filter((x) => x !== rifa.id) : [...g, rifa.id]));
      avisar("No pudimos guardar el cambio. Inténtalo de nuevo.");
    }
  };

  const quitarFiltros = () => {
    setFiltros(SIN_FILTROS);
    setCategoria("Todas");
  };

  return (
    <Pantalla sinZonaInferior testID="c1">
      <View style={{ paddingHorizontal: margen, paddingTop: espacio[2], gap: espacio[3] }}>
        <Texto nivel="h2">Rifas</Texto>
        <Buscador valor={busqueda} onCambio={setBusqueda} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio[2], paddingHorizontal: margen, paddingVertical: espacio[3] }} style={{ flexGrow: 0, flexShrink: 0 }}>
        <Chip icono="filtro" activo={nFiltros > 0} onPress={() => {
            setBorrador(filtros);
            setHoja("filtros");
          }}>
          {nFiltros > 0 ? `Filtros · ${nFiltros}` : "Filtros"}
        </Chip>
        {categorias.map((c) => (
          <Chip key={c} activo={categoria === c} onPress={() => setCategoria(c)}>
            {c}
          </Chip>
        ))}
      </ScrollView>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: margen, paddingRight: espacio[1] }}>
        <Texto nivel="dato" tono="2" accessibilityLiveRegion="polite">
          {datos ? `${cantidad(visibles.length, "rifa")} en venta` : " "}
        </Texto>
        <Boton variante="texto" iconoFinal="abajo" onPress={() => setHoja("ordenar")}>
          {`Ordenar: ${ORDENES.find((o) => o.valor === orden)?.texto ?? "Para ti"}`}
        </Boton>
      </View>

      {fallaActualizar ? (
        <Aviso tono="alerta" style={{ marginHorizontal: margen, marginBottom: espacio[2] }}>
          No pudimos actualizar. Mostramos lo último que cargó.
        </Aviso>
      ) : null}

      {carga.estado === "cargando" && !ultimo ? (
        <View style={{ paddingHorizontal: margen, gap: espacio[4], paddingTop: espacio[2] }}>
          <EsqueletoTarjeta />
          <EsqueletoTarjeta />
        </View>
      ) : carga.estado === "error" && !ultimo ? (
        <ScrollView refreshControl={<RefreshControl refreshing={false} onRefresh={carga.reintentar} />}>
          <Estado
            icono="alerta"
            titulo="No pudimos cargar las rifas"
            texto="Revisa tu conexión e inténtalo de nuevo."
            accion={{ texto: "Reintentar", onPress: carga.reintentar, variante: "secundario" }}
          />
        </ScrollView>
      ) : (
        <FlatList
          ref={lista}
          data={visibles}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{ paddingHorizontal: margen, paddingTop: espacio[2], paddingBottom: espacio[6], gap: espacio[4] }}
          refreshControl={<RefreshControl refreshing={carga.actualizando} onRefresh={() => void carga.recargar()} />}
          keyboardDismissMode="on-drag"
          ListEmptyComponent={
            busqueda.trim() && nFiltros === 0 ? (
              <Estado icono="buscar" titulo={`No encontramos rifas para "${busqueda.trim()}"`} texto="Revisa cómo lo escribiste o busca por categoría." />
            ) : (
              <Estado
                icono="buscar"
                titulo="No hay rifas con estos filtros"
                texto="Prueba con otro precio u otra fecha de sorteo."
                accion={{ texto: "Quitar filtros", onPress: quitarFiltros, variante: "secundario" }}
              />
            )
          }
          renderItem={({ item }) => (
            <TarjetaRifa rifa={item} rifador={rifadorDe(item.rifadorId)} guardada={guardadas.includes(item.id)} onGuardar={() => void guardar(item)} />
          )}
        />
      )}

      {/* Línea de juego responsable fija encima de la barra de pestañas. */}
      <FranjaResponsable />

      <Hoja visible={hoja === "filtros"} onCerrar={() => setHoja(null)} titulo="Filtros">
        <GrupoFiltro titulo="Precio del boleto">
          {PRECIOS.map((p, i) => (
            <Chip key={p.texto} activo={borrador.precio === i} onPress={() => setBorrador((b) => ({ ...b, precio: b.precio === i ? null : i }))}>
              {p.texto}
            </Chip>
          ))}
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
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3], paddingTop: espacio[2] }}>
          <Boton variante="texto" onPress={() => setBorrador(SIN_FILTROS)}>
            Limpiar
          </Boton>
          <Boton
            onPress={() => {
              setFiltros(borrador);
              setHoja(null);
            }}
          >
            {`Ver ${cantidad(enBorrador, "rifa")}`}
          </Boton>
        </View>
      </Hoja>

      <Hoja visible={hoja === "ordenar"} onCerrar={() => setHoja(null)} titulo="Ordenar">
        <View accessibilityRole="radiogroup">
          {ORDENES.map((o) => (
            <OpcionUnica
              key={o.valor}
              texto={o.texto}
              detalle={o.valor === "para_ti" ? "Según tus intereses" : undefined}
              elegida={orden === o.valor}
              onPress={() => {
                setOrden(o.valor);
                setHoja(null);
              }}
            />
          ))}
        </View>
      </Hoja>
    </Pantalla>
  );
}

/* ---------- Piezas ---------- */

function Buscador({ valor, onCambio }: { valor: string; onCambio: (v: string) => void }) {
  const tema = useTema();
  return (
    <View style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: espacio[2], paddingLeft: espacio[4], paddingRight: espacio[1], backgroundColor: tema.superficie, borderRadius: radio.pildora }}>
      <Icono nombre="buscar" tamano={20} color={tema.texto2} />
      <TextInput
        value={valor}
        onChangeText={onCambio}
        placeholder="Busca un premio o un rifador"
        placeholderTextColor={tema.texto2}
        accessibilityLabel="Busca un premio o un rifador"
        returnKeyType="search"
        style={[estilosTexto.cuerpo, { flex: 1, height: 46, color: tema.texto, paddingVertical: 0 }]}
      />
      {valor ? <BotonIcono icono="cerrar" etiqueta="Borrar" onPress={() => onCambio("")} /> : null}
    </View>
  );
}

function TarjetaRifa({ rifa, rifador, guardada, onGuardar }: { rifa: Rifa; rifador?: Rifador; guardada: boolean; onGuardar: () => void }) {
  const tema = useTema();
  return (
    <View style={{ borderWidth: 1, borderColor: tema.linea, backgroundColor: tema.fondo, overflow: "hidden", ...esquina.m }}>
      <Pressable
        onPress={() => router.push(`/rifa/${rifa.id}`)}
        accessibilityRole="button"
        accessibilityLabel={`${rifa.nombre}, de ${rifador?.nombre ?? "rifador"}. Boleto ${pesos(rifa.precioBoleto)}. Ver la rifa`}
        style={({ pressed }) => (pressed ? { opacity: 0.9 } : null)}
      >
        <View style={{ height: 180, backgroundColor: tema.superficie2, alignItems: "center", justifyContent: "center" }}>
          <Icono nombre="premio" tamano={48} color={tema.texto2} />
          <Texto nivel="datoPie" tono="2" style={{ position: "absolute", left: 8, bottom: 6 }}>
            Foto del premio
          </Texto>
        </View>
        <View style={{ padding: espacio[4], gap: 12 }}>
          <View style={{ gap: 2 }}>
            <Texto nivel="h3">{rifa.nombre}</Texto>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Texto nivel="pie" tono="2">
                {rifador?.nombre ?? ""}
              </Texto>
              {rifador?.verificado ? <InsigniaVerificado tamano={16} /> : null}
            </View>
          </View>
          <DatosClave rifa={rifa} />
          <BarraVentas rifa={rifa} />
          <SelloLinea rifa={rifa} />
        </View>
      </Pressable>
      {/* Guardar va encima de la tarjeta, no dentro del botón de la tarjeta. */}
      <Pressable
        onPress={onGuardar}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={guardada ? "Guardada. Quitar de guardadas" : "Guardar"}
        accessibilityState={{ selected: guardada }}
        style={{ position: "absolute", top: 12, right: 12, width: 40, height: 40, borderRadius: 20, backgroundColor: color.papel, alignItems: "center", justifyContent: "center" }}
      >
        <Icono nombre="guardar" tamano={20} color={guardada ? color.textoVerde : color.tinta} />
      </Pressable>
    </View>
  );
}

function EsqueletoTarjeta() {
  const tema = useTema();
  return (
    <View style={{ borderWidth: 1, borderColor: tema.linea, overflow: "hidden", ...esquina.m }}>
      <Esqueleto alto={180} style={{ borderRadius: 0 }} />
      <View style={{ padding: espacio[4], gap: 12 }}>
        <Esqueleto alto={20} ancho="70%" />
        <Esqueleto alto={14} ancho="45%" />
        <Esqueleto alto={14} ancho="85%" />
        <Esqueleto alto={4} />
      </View>
    </View>
  );
}

function GrupoFiltro({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: ReactNode }) {
  return (
    <View style={{ gap: espacio[2] }}>
      <Texto nivel="cuerpoFuerte" accessibilityRole="header">
        {titulo}
      </Texto>
      <FilaChips>{children}</FilaChips>
      {ayuda ? (
        <Texto nivel="pie" tono="2">
          {ayuda}
        </Texto>
      ) : null}
    </View>
  );
}

function FranjaResponsable() {
  const tema = useTema();
  return (
    <View style={{ minHeight: 28, justifyContent: "center", paddingVertical: 4, paddingHorizontal: margen, borderTopWidth: 1, borderTopColor: tema.linea, backgroundColor: tema.fondo }}>
      <LineaResponsable />
    </View>
  );
}
