/** «Ver todo lo de «electro»»: las rifas y los rifadores hallados, cada lista completa y por partes al bajar. */
import { conSeguido, halladaDe, type Hallazgo, type Rifa, type RifadorHallado, type RifaHallada } from "@clover/datos-compradores";
import { Buscador } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { useLugar } from "@/estado/ciudad";
import { Traducida, useIdioma } from "@/idiomas";
import { BotonIcono, Chip, ErrorCarga, Estado, Pantalla, useHuecoInferior } from "@/locales";
import { espacio, margen } from "@/tema";
import { useSinRifas } from "../control/enCompra";
import { aplicar, cuentaFiltros, HojaFiltros, SIN_FILTROS, type Filtros } from "../f1/comun/filtros";
import { BotonSeguir, FilaRifa, FilaRifador, Huesos, Renglon } from "./piezas";

type Ver = "rifas" | "rifadores";
type Hallada = { rifa: RifaHallada } | { rifador: RifadorHallado };

export default function Resultados() {
  const sinRifas = useSinRifas();
  if (sinRifas) return sinRifas;
  return (
    <Traducida>
      <Todo />
    </Traducida>
  );
}

function Todo() {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const { q = "", ver: inicial } = useLocalSearchParams<{ q?: string; ver?: string }>();
  const { ciudad, elegida, listo } = useLugar();
  const municipio = elegida?.municipio;
  const [ver, setVer] = useState<Ver>(inicial === "rifadores" ? "rifadores" : "rifas");
  const [h, setH] = useState<Hallazgo | null>(null);
  const [falla, setFalla] = useState<"entera" | "mas" | null>(null);
  const [vez, setVez] = useState(0);
  const [hoja, setHoja] = useState(false);
  const [filtros, setFiltros] = useState<Filtros>(SIN_FILTROS);
  /* Los filtros se aplican sobre las rifas completas: se piden al abrir la hoja. */
  const [completas, setCompletas] = useState<Rifa[] | null>(null);
  const pidiendo = useRef(false);
  const hueco = useHuecoInferior();

  useEffect(() => {
    if (!listo) return;
    let vigente = true;
    repo.buscar(q, { exacto: true, ...(municipio ? { municipio } : {}) }).then(
      (r) => vigente && (setH(r), setFalla(null)),
      () => vigente && setFalla("entera"),
    );
    return () => {
      vigente = false;
    };
  }, [repo, q, municipio, listo, vez]);

  const mas = useCallback(async () => {
    const pagina = h?.[ver].siguiente;
    if (!h || !pagina || pidiendo.current) return;
    pidiendo.current = true;
    try {
      const r = await repo.buscar(q, { exacto: true, solo: ver, pagina, ...(municipio ? { municipio } : {}) });
      setH((a) => {
        if (!a) return a;
        const sumar = <T extends { id: string }>(x: { items: T[]; total: number }, y: { items: T[]; total: number; siguiente?: number }) => ({
          total: y.total,
          items: [...x.items, ...y.items.filter((n) => !x.items.some((v) => v.id === n.id))],
          ...(y.siguiente ? { siguiente: y.siguiente } : {}),
        });
        return ver === "rifas" ? { ...a, rifas: sumar(a.rifas, r.rifas) } : { ...a, rifadores: sumar(a.rifadores, r.rifadores) };
      });
      setFalla(null);
    } catch {
      setFalla("mas");
    } finally {
      pidiendo.current = false;
    }
  }, [h, ver, repo, q, municipio]);

  const abrirFiltros = () => {
    setHoja(true);
    if (!completas) repo.rifas({ busqueda: q, ...(municipio ? { municipio } : {}) }).then(setCompletas, () => undefined);
  };

  const puestos = cuentaFiltros(filtros);
  const filtradas = useMemo(() => (puestos && completas ? aplicar(completas, filtros, new Date()).map(halladaDe) : null), [puestos, completas, filtros]);
  const totalRifas = filtradas?.length ?? h?.rifas.total ?? 0;
  const datos: Hallada[] = ver === "rifas" ? (filtradas ?? h?.rifas.items ?? []).map((rifa) => ({ rifa })) : (h?.rifadores.items ?? []).map((rifador) => ({ rifador }));
  const palabras = h?.palabras ?? [];
  const volver = (nueva: string) => router.dismissTo({ pathname: "/buscar", params: { q: nueva, vez: String(Date.now()) } });

  return (
    <Pantalla sinZonaInferior testID="resultados">
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[1], paddingLeft: espacio[2], paddingRight: 20, paddingVertical: 10 }}>
        <BotonIcono icono="atras" etiqueta={t("Volver")} onPress={() => (router.canGoBack() ? router.back() : volver(q))} />
        <Buscador
          style={{ flex: 1 }}
          valor={q}
          alTocar={() => volver(q)}
          alCambiar={() => volver("")}
          etiqueta={t("Busca un premio o un rifador")}
          filtros={puestos}
          {...(ver === "rifas" ? { alFiltrar: abrirFiltros } : {})}
        />
      </View>
      <FlatList
        testID="lista-hallada"
        data={datos}
        keyExtractor={(x) => ("rifa" in x ? x.rifa.id : x.rifador.id)}
        contentContainerStyle={{ paddingHorizontal: margen, paddingTop: espacio[2], paddingBottom: hueco + espacio[6] }}
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (!(ver === "rifas" && filtradas)) void mas();
        }}
        ListHeaderComponent={
          <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: espacio[2], paddingBottom: espacio[4] }}>
            <Chip activo={ver === "rifas"} onPress={() => setVer("rifas")}>
              {h ? `Rifas · ${totalRifas}` : "Rifas"}
            </Chip>
            <Chip activo={ver === "rifadores"} onPress={() => setVer("rifadores")}>
              {h ? `Rifadores · ${h.rifadores.total}` : "Rifadores"}
            </Chip>
          </View>
        }
        ListEmptyComponent={
          falla === "entera" ? (
            <ErrorCarga onReintentar={() => setVez((v) => v + 1)} />
          ) : !h ? (
            <Huesos filas={4} />
          ) : filtradas ? (
            <Estado icono="buscar" titulo="No hay rifas con estos filtros" texto="Prueba con otro precio u otra fecha de sorteo." accion={{ texto: "Quitar filtros", onPress: () => setFiltros(SIN_FILTROS) }} />
          ) : ver === "rifas" ? (
            <Estado icono="buscar" titulo="Hoy no hay rifas en venta con eso" texto="Mira los rifadores: si sigues a uno, te avisamos cuando publique." />
          ) : (
            <Estado icono="buscar" titulo="Ningún rifador se llama así" texto="Mira las rifas que encontramos." />
          )
        }
        ListFooterComponent={falla === "mas" ? <View style={{ paddingTop: espacio[4] }}><ErrorCarga onReintentar={() => void mas()} /></View> : undefined}
        renderItem={({ item, index }) => (
          <Renglon i={index} total={datos.length}>
            {"rifa" in item ? (
              <FilaRifa r={item.rifa} palabras={palabras} onPress={() => router.push({ pathname: "/rifa/[id]", params: { id: item.rifa.id } })} />
            ) : (
              <FilaRifador
                r={item.rifador}
                palabras={palabras}
                onPress={() => router.push({ pathname: "/rifador/[id]", params: { id: item.rifador.id } })}
                seguir={<BotonSeguir r={item.rifador} alSeguir={(id, si) => setH((a) => (a ? conSeguido(a, id, si) : a))} />}
              />
            )}
          </Renglon>
        )}
      />
      <HojaFiltros visible={hoja} onCerrar={() => setHoja(false)} filtros={filtros} onAplicar={setFiltros} rifas={completas ?? undefined} ciudad={ciudad} />
    </Pantalla>
  );
}
