/**
 * Mapa de números de R14 por bloques. Nunca pinta todos los números: el total se parte en
 * diez bloques con su conteo; si un bloque tiene más de 100 números se abre en sub-bloques
 * (niveles: 100.000 → 10.000 → 1.000 → 100) y el último nivel se ve número a número en una
 * cuadrícula mini. Con 1.000 boletos se ve como en la mesa: diez filas de 100 y la cuadrícula.
 */
import type { BloqueNumeros, EstadoNumero } from "@clover/datos-rifadores";
import { formatearBoleto, formatearCantidad, formatearFecha, numeroBoleto } from "@clover/datos-rifadores";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { Boton, Campo, Hoja, Icono, Texto } from "@/locales";
import { claro, color, espacio } from "@/tema";
import type { CompradorPanel } from "./complementos";
import { Muestra, Rayado } from "./componentes";
import {
  bloqueDe,
  conteosBloque,
  etiquetaBloque,
  horaLiberacion,
  leerNumeroBuscado,
  nivelesMapa,
  rangoBloque,
} from "./logica";

export interface Conteo {
  vendidos: number;
  reservados: number;
  disponibles: number;
}

// ---------------------------------------------------------------- Leyenda

export function Leyenda({ conteo }: { conteo: Conteo }) {
  const items: [EstadoNumero, number][] = [
    ["Vendido", conteo.vendidos],
    ["Reservado", conteo.reservados],
    ["Disponible", conteo.disponibles],
  ];
  return (
    <View style={estilos.leyenda} accessible accessibilityLabel={items.map(([e, n]) => `${e} ${formatearCantidad(n)}`).join(", ")}>
      {items.map(([e, n]) => (
        <View key={e} style={estilos.leyendaItem}>
          <Muestra estado={e} />
          <Texto nivel="pie">
            {e}{" "}
            <Texto nivel="pie" mono>
              {formatearCantidad(n)}
            </Texto>
          </Texto>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- Fila de bloque

function BarraApilada({ b, tamano }: { b: Conteo; tamano: number }) {
  const v = (b.vendidos * 100) / tamano;
  const r = (b.reservados * 100) / tamano;
  return (
    <View style={estilos.barra} importantForAccessibility="no-hide-descendants">
      <View style={{ width: `${v}%`, backgroundColor: color.tinta }} />
      {b.reservados > 0 ? (
        <View style={[estilos.barraReservado, { width: `${r}%` }]}>
          <Rayado />
        </View>
      ) : null}
    </View>
  );
}

export function FilaBloque({ b, cifras, onPress, ultima }: { b: BloqueNumeros; cifras: number; onPress: () => void; ultima?: boolean }) {
  const tamano = b.hasta - b.desde + 1;
  const conteos = conteosBloque(b);
  const largo = conteos.length > 12 || cifras > 4;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={etiquetaBloque(b, cifras)}
      style={({ pressed }) => [estilos.bloque, !ultima && estilos.bloqueLinea, pressed && { backgroundColor: claro.superficie }]}
    >
      {largo ? (
        <View style={{ flex: 1, gap: 6, paddingVertical: espacio[2] }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: espacio[2] }}>
            <Texto nivel="dato">{rangoBloque(b.desde, b.hasta, cifras)}</Texto>
            <Texto nivel="dato">{conteos}</Texto>
          </View>
          <BarraApilada b={b} tamano={tamano} />
        </View>
      ) : (
        <>
          <Texto nivel="dato" style={{ width: 82 }}>
            {rangoBloque(b.desde, b.hasta, cifras)}
          </Texto>
          <View style={{ flex: 1 }}>
            <BarraApilada b={b} tamano={tamano} />
          </View>
          <Texto nivel="dato" style={{ minWidth: 84, textAlign: "right" }}>
            {conteos}
          </Texto>
        </>
      )}
      <Icono nombre="adelante" tamano={16} color={claro.texto2} />
    </Pressable>
  );
}

// ---------------------------------------------------------------- Cuadrícula de un bloque

function Celda({ n, estado, marcado, onPress }: { n: number; estado: EstadoNumero; marcado: boolean; onPress: () => void }) {
  const vendido = estado === "Vendido";
  const cifras = numeroBoleto(n % 100, 2);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Número ${numeroBoleto(n)}, ${estado.toLowerCase()}`} accessibilityState={{ selected: marcado }} hitSlop={2}>
      <View
        style={[
          estilos.celda,
          vendido && { backgroundColor: color.tinta, borderColor: color.tinta },
          estado === "Reservado" && { borderColor: color.tinta, borderStyle: "dashed" },
        ]}
      >
        {estado === "Reservado" ? <Rayado /> : null}
        <Texto nivel="pie" mono style={{ color: vendido ? color.papel : color.tinta }}>
          {cifras}
        </Texto>
      </View>
      {marcado ? <View style={estilos.celdaMarcada} pointerEvents="none" /> : null}
    </Pressable>
  );
}

// ---------------------------------------------------------------- Mapa completo

export interface PropsMapa {
  rifaId: string;
  boletos: number;
  cifras: number;
  conteo: Conteo;
  bloques: BloqueNumeros[];
  /** Sin ventas: todo disponible, sin pedir el mapa al repositorio. */
  vacio?: boolean;
  horaEscena: string;
  fechaEscena: string;
  compradores: CompradorPanel[];
  /** Abre la hoja con este número marcado (variante «bloque»). */
  inicial?: number;
}

interface Nivel {
  desde: number;
  hasta: number;
}

type Contenido = { tipo: "bloques"; bloques: BloqueNumeros[] } | { tipo: "celdas"; desde: number; estados: EstadoNumero[] } | { tipo: "nada" };

export function MapaNumeros(p: PropsMapa) {
  const niveles = nivelesMapa(p.boletos);
  const rutaDe = (n: number): Nivel[] => niveles.map((t) => bloqueDe(n, t));
  const [ruta, setRuta] = useState<Nivel[]>(p.inicial !== undefined ? rutaDe(p.inicial) : []);
  const [marcado, setMarcado] = useState<number | null>(p.inicial ?? null);
  const [seleccion, setSeleccion] = useState<number | null>(p.inicial ?? null);
  const [busqueda, setBusqueda] = useState("");
  const [error, setError] = useState<string | null>(null);

  const actual = ruta[ruta.length - 1];
  const tamano = niveles[ruta.length - 1] ?? niveles[0] ?? 1;
  const hijo = niveles[ruta.length];

  const contenido = useCarga<Contenido>(
    async (repo) => {
      if (!actual) return { tipo: "nada" };
      const hasta = Math.min(actual.hasta, p.boletos - 1);
      if (hijo === undefined) {
        if (p.vacio) return { tipo: "celdas", desde: actual.desde, estados: Array.from({ length: hasta - actual.desde + 1 }, () => "Disponible") };
        const m = await repo.obtenerMapa(p.rifaId, { desde: actual.desde, hasta });
        return { tipo: "celdas", desde: m.desde, estados: m.estados };
      }
      if (p.vacio) {
        const bloques: BloqueNumeros[] = [];
        for (let d = actual.desde; d <= hasta; d += hijo) {
          const h = Math.min(hasta, d + hijo - 1);
          bloques.push({ desde: d, hasta: h, vendidos: 0, reservados: 0, disponibles: h - d + 1 });
        }
        return { tipo: "bloques", bloques };
      }
      const todos = await repo.obtenerBloques(p.rifaId, hijo);
      return { tipo: "bloques", bloques: todos.filter((b) => b.desde >= actual.desde && b.hasta <= hasta) };
    },
    [p.rifaId, actual?.desde, ruta.length, p.vacio],
  );

  const elegido = useCarga(
    (repo) => (seleccion === null || p.vacio ? Promise.resolve(null) : repo.obtenerNumero(p.rifaId, seleccion)),
    [p.rifaId, seleccion, p.vacio],
  );

  const abrir = (n: number) => {
    setRuta(rutaDe(n));
    setMarcado(n);
    setSeleccion(n);
  };

  const buscar = (texto: string, enviar: boolean) => {
    const limpio = texto.replace(/\D/g, "").slice(0, p.cifras);
    setBusqueda(limpio);
    if (!enviar && limpio.length < p.cifras) {
      setError(null);
      return;
    }
    const r = leerNumeroBuscado(limpio, p.boletos, p.cifras);
    if ("error" in r) setError(r.error);
    else {
      setError(null);
      abrir(r.numero);
    }
  };

  const cerrar = () => {
    setRuta([]);
    setMarcado(null);
    setSeleccion(null);
  };

  const mover = (paso: -1 | 1) => {
    if (!actual) return;
    const desde = actual.desde + paso * tamano;
    if (desde < 0 || desde >= p.boletos) return;
    setRuta([...ruta.slice(0, -1), { desde, hasta: desde + tamano - 1 }]);
    setSeleccion(null);
  };

  const padre = ruta[ruta.length - 2];
  const limiteInf = padre ? padre.desde : 0;
  const limiteSup = padre ? padre.hasta : p.boletos - 1;

  let resumen: Conteo | null = null;
  if (contenido.estado === "listo") {
    const c = contenido.datos;
    if (c.tipo === "bloques") {
      resumen = c.bloques.reduce((s, b) => ({ vendidos: s.vendidos + b.vendidos, reservados: s.reservados + b.reservados, disponibles: s.disponibles + b.disponibles }), {
        vendidos: 0,
        reservados: 0,
        disponibles: 0,
      });
    } else if (c.tipo === "celdas") {
      const v = c.estados.filter((e) => e === "Vendido").length;
      const r = c.estados.filter((e) => e === "Reservado").length;
      resumen = { vendidos: v, reservados: r, disponibles: c.estados.length - v - r };
    }
  }

  const detalle = (() => {
    if (seleccion === null || contenido.estado !== "listo" || contenido.datos.tipo !== "celdas") return null;
    const c = contenido.datos;
    const estado = c.estados[seleccion - c.desde];
    if (!estado) return null;
    const num = formatearBoleto(seleccion, p.cifras);
    if (estado === "Disponible") return { estado, texto: `${num} · Disponible` };
    if (estado === "Reservado") return { estado, texto: `${num} · Reservado · Si no se paga, se libera a las ${horaLiberacion(seleccion, p.horaEscena)}` };
    const alias = elegido.estado === "listo" ? elegido.datos?.comprador : undefined;
    const compra = p.compradores.find((x) => x.numero === seleccion);
    const partes = [num, "Vendido", alias ?? compra?.alias, compra ? `${formatearFecha(p.fechaEscena)} · ${compra.hora}` : undefined].filter(Boolean);
    return { estado, texto: partes.join(" · ") };
  })();

  return (
    <View style={{ gap: espacio[4] }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: espacio[2] }}>
        <Texto nivel="h3">Mapa de números</Texto>
        <Texto nivel="dato" tono="secundario">
          {rangoBloque(0, p.boletos - 1, p.cifras, " a ")}
        </Texto>
      </View>
      <Campo
        etiqueta="Buscar un número"
        placeholder={numeroBoleto(427 % p.boletos, p.cifras)}
        keyboardType="number-pad"
        maxLength={p.cifras}
        mono
        value={busqueda}
        onChangeText={(t) => buscar(t, false)}
        onSubmitEditing={() => buscar(busqueda, true)}
        returnKeyType="search"
        error={error}
        accesorio={<Icono nombre="buscar" tamano={20} color={claro.texto2} />}
      />
      <Leyenda conteo={p.conteo} />
      <View>
        {p.bloques.map((b, i) => (
          <FilaBloque key={b.desde} b={b} cifras={p.cifras} ultima={i === p.bloques.length - 1} onPress={() => {
            setRuta([{ desde: b.desde, hasta: b.hasta }]);
            setMarcado(null);
            setSeleccion(null);
          }} />
        ))}
      </View>
      <Texto nivel="pie" tono="secundario">
        Toca un bloque para ver sus {formatearCantidad(niveles[0] ?? 0)} números.
      </Texto>

      <Hoja
        visible={Boolean(actual)}
        onCerrar={cerrar}
        alta={hijo !== undefined}
        titulo={actual ? `Números ${rangoBloque(actual.desde, Math.min(actual.hasta, p.boletos - 1), p.cifras, " a ")}` : undefined}
        accion={
          <>
            <View style={{ flexDirection: "row", gap: espacio[3] }}>
              <Boton
                texto="Bloque anterior"
                variante="secundario"
                deshabilitado={!actual || actual.desde - tamano < limiteInf}
                onPress={() => mover(-1)}
                style={{ flex: 1, paddingHorizontal: espacio[3] }}
              />
              <Boton
                texto="Bloque siguiente"
                variante="secundario"
                deshabilitado={!actual || actual.desde + tamano > limiteSup}
                onPress={() => mover(1)}
                style={{ flex: 1, paddingHorizontal: espacio[3] }}
              />
            </View>
            {padre ? (
              <Boton
                texto={`Volver a ${rangoBloque(padre.desde, padre.hasta, p.cifras, " a ")}`}
                variante="texto"
                icono="atras"
                onPress={() => {
                  setRuta(ruta.slice(0, -1));
                  setSeleccion(null);
                }}
              />
            ) : null}
            <Boton texto="Cerrar" variante="texto" onPress={cerrar} />
          </>
        }
      >
        {resumen ? (
          <Texto nivel="dato" tono="secundario">
            {formatearCantidad(resumen.vendidos)} vendidos · {formatearCantidad(resumen.reservados)} reservados · {formatearCantidad(resumen.disponibles)} disponibles
          </Texto>
        ) : null}
        {contenido.estado === "cargando" ? (
          <Texto tono="secundario">Cargando…</Texto>
        ) : contenido.estado === "error" ? (
          <Texto tono="secundario">{contenido.error}</Texto>
        ) : contenido.datos.tipo === "bloques" ? (
          // La hoja compartida no encoge su contenido en web: se limita la lista de sub-bloques.
          <ScrollView style={{ maxHeight: 400 }} nestedScrollEnabled>
            {contenido.datos.bloques.map((b, i, todos) => (
              <FilaBloque
                key={b.desde}
                b={b}
                cifras={p.cifras}
                ultima={i === todos.length - 1}
                onPress={() => {
                  setRuta([...ruta, { desde: b.desde, hasta: b.hasta }]);
                  setSeleccion(null);
                }}
              />
            ))}
          </ScrollView>
        ) : contenido.datos.tipo === "celdas" ? (
          <>
            <View style={estilos.celdas}>
              {contenido.datos.estados.map((e, i) => {
                const n = (contenido.datos.tipo === "celdas" ? contenido.datos.desde : 0) + i;
                return <Celda key={n} n={n} estado={e} marcado={n === marcado || n === seleccion} onPress={() => setSeleccion(n)} />;
              })}
            </View>
            {detalle ? (
              <View style={estilos.detalle} accessibilityLiveRegion="polite">
                <Muestra estado={detalle.estado} tamano={20} />
                <Texto nivel="dato" style={{ flex: 1 }}>
                  {detalle.texto}
                </Texto>
              </View>
            ) : null}
          </>
        ) : null}
      </Hoja>
    </View>
  );
}

const estilos = StyleSheet.create({
  leyenda: { flexDirection: "row", flexWrap: "wrap", columnGap: espacio[3], rowGap: espacio[2] },
  leyendaItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  bloque: { flexDirection: "row", alignItems: "center", gap: espacio[2], minHeight: 48 },
  bloqueLinea: { borderBottomWidth: 1, borderBottomColor: claro.linea },
  barra: {
    flexDirection: "row",
    height: 14,
    borderWidth: 1,
    borderColor: color.neutro[500],
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    overflow: "hidden",
    backgroundColor: color.papel,
  },
  barraReservado: { minWidth: 4, borderLeftWidth: 1, borderRightWidth: 1, borderStyle: "dashed", borderColor: color.tinta, overflow: "hidden" },
  celdas: { flexDirection: "row", flexWrap: "wrap", gap: 4, width: 356, alignSelf: "center" },
  celda: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: color.neutro[500],
    backgroundColor: color.papel,
    borderTopLeftRadius: 6,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    overflow: "hidden",
  },
  celdaMarcada: {
    position: "absolute",
    top: -3,
    left: -3,
    right: -3,
    bottom: -3,
    borderWidth: 2,
    borderColor: color.tinta,
    borderTopLeftRadius: 8,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
  },
  detalle: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[3],
    padding: espacio[3],
    borderWidth: 1,
    borderColor: claro.linea,
    borderTopLeftRadius: 8,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
  },
});
