/**
 * Los números de la rifa en R14. Nunca pinta todos: el total se parte en diez tramos con su conteo; si un tramo tiene
 * más de 100 números se abre en otros diez (100.000 → 10.000 → 1.000 → 100) y el último nivel se ve número a número,
 * en cuadrícula o en lista. Con 100 boletos o menos la cuadrícula va directa en la pestaña.
 *
 * `MapaNumeros` de `@clover/ui-movil` es una miniatura de 100 a 1.000 números, sin niveles, buscador ni detalle: por
 * eso la navegación vive aquí. Las celdas y sus estados sí son los compartidos (`CeldaNumero`, `estadosNumero`).
 */
import type { BloqueNumeros, EstadoNumero } from "@clover/datos-rifadores";
import { formatearCantidad, formatearFecha, numeroBoleto } from "@clover/datos-rifadores";
import { estadosNumero, type EstadoNumeroToken } from "@clover/tokens";
import { CeldaNumero, Entrada, useReducirMovimiento, type EstadoNumero as EstadoCelda } from "@clover/ui-movil";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { Boton, BotonIcono, Enlace, Esqueleto, Hoja, Icono, Lista, Pantalla, Separador, Tarjeta, Texto } from "@/locales";
import { claro, color, conLuz, espacio, esquina, radio, sombra } from "@/tema";
import type { CompradorPanel } from "./complementos";
import { bloqueDe, etiquetaBloque, horaLiberacion, leerNumeroBuscado, nivelesMapa, rangoBloque, tramosDe } from "./logica";
import { useAtras } from "./partes";

export interface Conteo {
  vendidos: number;
  reservados: number;
  disponibles: number;
}

export interface Nivel {
  desde: number;
  hasta: number;
}

/** Lo que comparten la pestaña, el buscador y la pantalla de un tramo. */
export interface DatosNumeros {
  rifaId: string;
  boletos: number;
  cifras: number;
  /** Sin ventas: todo disponible, sin pedir el mapa al repositorio. */
  vacio?: boolean;
  /** Ventas cerradas: lo disponible queda «no vendido». */
  cerrado?: boolean;
  /** Boleto ganador, si ya se sorteó. */
  ganador?: number;
  horaEscena: string;
  fechaEscena: string;
  minutosReserva?: number;
  compradores: CompradorPanel[];
  /** Lleva a compartir la rifa (número disponible). Sin esto no se ofrece. */
  onCompartir?: () => void;
}

/** Los niveles que hay que abrir para ver un número. */
export const rutaDeNumero = (n: number, boletos: number): Nivel[] => nivelesMapa(boletos).map((t) => bloqueDe(n, t));

const contar = (estados: EstadoNumero[]): Conteo => {
  const vendidos = estados.filter((e) => e === "Vendido").length;
  const reservados = estados.filter((e) => e === "Reservado").length;
  return { vendidos, reservados, disponibles: estados.length - vendidos - reservados };
};

// ---------------------------------------------------------------- Leyenda

type ClaveLeyenda = Extract<EstadoNumeroToken, "ganador" | "vendido" | "reservado" | "disponible" | "no-vendido">;

function Muestra({ estado }: { estado: ClaveLeyenda }) {
  const c = estadosNumero[estado];
  return (
    <View
      style={[
        estilos.muestra,
        { backgroundColor: c.fondo, borderColor: estado === "disponible" || estado === "no-vendido" ? claro.bordeControl : c.fondo, borderStyle: estado === "no-vendido" ? "dashed" : "solid" },
      ]}
    />
  );
}

/** «Vendido 640 · Reservado 12 · Disponible 348», con el color de cada uno. */
export function LeyendaConteo({ conteo, cerrado, ganador }: { conteo: Conteo; cerrado?: boolean; ganador?: boolean }) {
  const items: { estado: ClaveLeyenda; nombre: string; n: number }[] = cerrado
    ? [
        ...(ganador ? [{ estado: "ganador" as const, nombre: "Ganador", n: 1 }] : []),
        { estado: "vendido", nombre: "Vendido", n: conteo.vendidos - (ganador ? 1 : 0) },
        ...(conteo.reservados > 0 ? [{ estado: "reservado" as const, nombre: "Reservado", n: conteo.reservados }] : []),
        { estado: "no-vendido", nombre: "No vendido", n: conteo.disponibles },
      ]
    : [
        { estado: "vendido", nombre: "Vendido", n: conteo.vendidos },
        { estado: "reservado", nombre: "Reservado", n: conteo.reservados },
        { estado: "disponible", nombre: "Disponible", n: conteo.disponibles },
      ];
  return (
    <View style={estilos.leyenda} accessible accessibilityLabel={items.map((i) => `${i.nombre} ${formatearCantidad(i.n)}`).join(", ")}>
      {items.map((i) => (
        <View key={i.estado} style={estilos.leyendaItem}>
          <Muestra estado={i.estado} />
          <Texto nivel="pieFuerte">
            {i.nombre} {formatearCantidad(i.n)}
          </Texto>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- Tarjetas de tramo

function TarjetaTramo({ b, cifras, onPress }: { b: BloqueNumeros; cifras: number; onPress: () => void }) {
  const pct = (b.vendidos * 100) / (b.hasta - b.desde + 1);
  return (
    <Tarjeta onPress={onPress} etiqueta={etiquetaBloque(b, cifras)} style={estilos.tramo}>
      <Texto nivel="h3" accessibilityRole="text" numberOfLines={1} adjustsFontSizeToFit style={cifras > 4 ? estilos.rangoLargo : estilos.rango}>
        {rangoBloque(b.desde, b.hasta, cifras)}
      </Texto>
      <Texto nivel="pie" tono="secundario">
        {formatearCantidad(b.vendidos)} {b.vendidos === 1 ? "vendido" : "vendidos"}
      </Texto>
      <View style={estilos.barra}>
        <View style={{ width: `${pct}%`, height: "100%", borderRadius: radio.pildora, backgroundColor: color.sobreEnergia }} />
      </View>
    </Tarjeta>
  );
}

function Tramos({ bloques, cifras, onAbrir }: { bloques: BloqueNumeros[]; cifras: number; onAbrir: (n: Nivel) => void }) {
  const filas: BloqueNumeros[][] = [];
  for (let i = 0; i < bloques.length; i += 2) filas.push(bloques.slice(i, i + 2));
  return (
    <View style={{ gap: 10 }}>
      {filas.map((f) => (
        <View key={f[0]?.desde} style={{ flexDirection: "row", gap: 10 }}>
          {f.map((b) => (
            <View key={b.desde} style={{ flex: 1 }}>
              <TarjetaTramo b={b} cifras={cifras} onPress={() => onAbrir({ desde: b.desde, hasta: b.hasta })} />
            </View>
          ))}
          {f.length === 1 ? <View style={{ flex: 1 }} /> : null}
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- Pestaña «Números»

export function PestanaNumeros({ d, conteo, bloques, onBuscar, onAbrir }: { d: DatosNumeros; conteo: Conteo; bloques: BloqueNumeros[]; onBuscar: () => void; onAbrir: (n: Nivel) => void }) {
  const [seleccion, setSeleccion] = useState<number | null>(null);
  const directo = d.boletos <= 100;
  const contenido = useTramo(d, directo ? { desde: 0, hasta: d.boletos - 1 } : undefined, undefined);
  return (
    <View style={{ gap: espacio[4] }}>
      <Pressable onPress={onBuscar} accessibilityRole="button" accessibilityLabel="Buscar un número" style={({ pressed }) => [estilos.buscar, pressed && { backgroundColor: claro.superficieHundida }]}>
        <Icono nombre="buscar" tamano={20} />
        <Texto tono="secundario">Buscar un número</Texto>
      </Pressable>
      <LeyendaConteo conteo={conteo} cerrado={d.cerrado} ganador={d.ganador !== undefined} />
      {directo ? (
        <>
          <ContenidoTramo d={d} contenido={contenido} seleccion={seleccion} onElegir={setSeleccion} onAbrir={onAbrir} />
          <HojaNumero d={d} numero={seleccion} estado={estadoEn(contenido, seleccion)} onCerrar={() => setSeleccion(null)} />
        </>
      ) : (
        <Tramos bloques={bloques} cifras={d.cifras} onAbrir={onAbrir} />
      )}
    </View>
  );
}

// ---------------------------------------------------------------- Buscar un número

export function BuscarNumero({ d, atras, onEncontrado }: { d: DatosNumeros; atras: () => void; onEncontrado: (n: number) => void }) {
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<string | null>(null);
  useAtras(true, atras);
  const leido = texto ? leerNumeroBuscado(texto, d.boletos, d.cifras) : null;

  const buscar = (valor: string, enviar: boolean) => {
    const limpio = valor.replace(/\D/g, "").slice(0, d.cifras);
    setTexto(limpio);
    // Con todas las cifras se abre solo; con menos, al tocar «Buscar».
    if (!enviar && limpio.length < d.cifras) return setError(null);
    const r = leerNumeroBuscado(limpio, d.boletos, d.cifras);
    if ("error" in r) setError(r.error);
    else {
      setError(null);
      onEncontrado(r.numero);
    }
  };

  return (
    <Pantalla cabecera={{ titulo: "Números", atras }} contenidoStyle={{ gap: espacio[2] }}>
      <View>
        <Entrada
          tipo="numero"
          icono="buscar"
          etiqueta="Buscar un número"
          marcador="Buscar un número"
          mono
          autoFocus
          maxLength={d.cifras}
          keyboardType="number-pad"
          returnKeyType="search"
          valor={texto}
          onChangeText={(t) => buscar(t, false)}
          onSubmitEditing={() => buscar(texto, true)}
          error={Boolean(error)}
          final={<View style={{ width: 84 }} />}
        />
        <View style={{ position: "absolute", right: 6, top: 0, bottom: 0, justifyContent: "center" }}>
          <Boton texto="Buscar" compacto onPress={() => buscar(texto, true)} />
        </View>
      </View>
      {error ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }} accessibilityRole="alert">
          <Icono nombre="alerta" tamano={16} color={claro.alertaTexto} />
          <Texto nivel="pieFuerte" tono="error" style={{ flex: 1 }}>
            {error}
          </Texto>
        </View>
      ) : (
        <Texto nivel="pie" tono="secundario" accessibilityLiveRegion="polite">
          {leido && "numero" in leido ? `Te mostramos el ${numeroBoleto(leido.numero, d.cifras)}.` : `Del ${numeroBoleto(0, d.cifras)} al ${numeroBoleto(d.boletos - 1, d.cifras)}.`}
        </Texto>
      )}
    </Pantalla>
  );
}

// ---------------------------------------------------------------- Un tramo

type Contenido = { tipo: "bloques"; bloques: BloqueNumeros[] } | { tipo: "celdas"; desde: number; estados: EstadoNumero[] } | { tipo: "nada" };

/** Lo que hay dentro de un tramo: otros tramos, o cada número si ya son 100 o menos. */
function useTramo(d: DatosNumeros, nivel: Nivel | undefined, hijo: number | undefined) {
  return useCarga<Contenido>(
    async (repo) => {
      if (!nivel) return { tipo: "nada" };
      const hasta = Math.min(nivel.hasta, d.boletos - 1);
      if (hijo === undefined) {
        if (d.vacio) return { tipo: "celdas", desde: nivel.desde, estados: Array.from({ length: hasta - nivel.desde + 1 }, () => "Disponible") };
        const m = await repo.obtenerMapa(d.rifaId, { desde: nivel.desde, hasta });
        return { tipo: "celdas", desde: m.desde, estados: m.estados };
      }
      if (d.vacio) {
        const bloques: BloqueNumeros[] = [];
        for (let x = nivel.desde; x <= hasta; x += hijo) {
          const h = Math.min(hasta, x + hijo - 1);
          bloques.push({ desde: x, hasta: h, vendidos: 0, reservados: 0, disponibles: h - x + 1 });
        }
        return { tipo: "bloques", bloques };
      }
      const todos = await repo.obtenerBloques(d.rifaId, hijo);
      return { tipo: "bloques", bloques: todos.filter((b) => b.desde >= nivel.desde && b.hasta <= hasta) };
    },
    [d.rifaId, nivel?.desde, hijo, d.vacio],
  );
}

type Carga = ReturnType<typeof useTramo>;

const estadoEn = (c: Carga, n: number | null): EstadoNumero | undefined => (n !== null && c.estado === "listo" && c.datos.tipo === "celdas" ? c.datos.estados[n - c.datos.desde] : undefined);

export function PantallaTramo({ d, inicio, marcado: inicial, atras }: { d: DatosNumeros; inicio: Nivel[]; marcado?: number; atras: () => void }) {
  const niveles = nivelesMapa(d.boletos);
  const [ruta, setRuta] = useState<Nivel[]>(inicio);
  const [seleccion, setSeleccion] = useState<number | null>(inicial ?? null);
  const [marcado, setMarcado] = useState<number | null>(inicial ?? null);
  const [lista, setLista] = useState(false);

  const actual = ruta[ruta.length - 1] as Nivel;
  const tamano = niveles[ruta.length - 1] ?? 1;
  const hijo = niveles[ruta.length];
  const padre = ruta[ruta.length - 2];
  const contenido = useTramo(d, actual, hijo);
  const enCeldas = hijo === undefined;

  const ir = (r: Nivel[]) => {
    setRuta(r);
    setSeleccion(null);
  };
  const volver = () => (ruta.length > 1 ? ir(ruta.slice(0, -1)) : atras());
  useAtras(true, volver);
  const mover = (paso: -1 | 1) => {
    const desde = actual.desde + paso * tamano;
    ir([...ruta.slice(0, -1), { desde, hasta: desde + tamano - 1 }]);
  };
  const minimo = padre?.desde ?? 0;
  const maximo = padre?.hasta ?? d.boletos - 1;

  let conteo: Conteo | null = null;
  if (contenido.estado === "listo" && contenido.datos.tipo === "celdas") conteo = contar(contenido.datos.estados);
  if (contenido.estado === "listo" && contenido.datos.tipo === "bloques") {
    conteo = contenido.datos.bloques.reduce((s, b) => ({ vendidos: s.vendidos + b.vendidos, reservados: s.reservados + b.reservados, disponibles: s.disponibles + b.disponibles }), { vendidos: 0, reservados: 0, disponibles: 0 });
  }
  const conGanador = d.ganador !== undefined && d.ganador >= actual.desde && d.ganador <= actual.hasta;
  const rango = rangoBloque(actual.desde, Math.min(actual.hasta, d.boletos - 1), d.cifras);

  return (
    <Pantalla
      cabecera={{
        titulo: "Números",
        atras: volver,
        acciones: enCeldas ? <Enlace onPress={() => setLista(!lista)}>{lista ? "Ver cuadrícula" : "Ver como lista"}</Enlace> : undefined,
      }}
      onActualizar={contenido.recargar}
      actualizando={contenido.actualizando}
      contenidoStyle={{ gap: espacio[4], paddingTop: 10 }}
    >
      {ruta.length > 1 ? (
        <View style={{ gap: espacio[2] }}>
          <View style={estilos.migas}>
            <Enlace onPress={atras}>Todos</Enlace>
            {ruta.slice(0, -1).map((n, i) => (
              <View key={n.desde} style={estilos.miga}>
                <Icono nombre="adelante" tamano={16} color={claro.textoTerciario} />
                <Enlace onPress={() => ir(ruta.slice(0, i + 1))} etiqueta={`Volver a ${rangoBloque(n.desde, n.hasta, d.cifras, " a ")}`}>
                  {rangoBloque(n.desde, n.hasta, d.cifras)}
                </Enlace>
              </View>
            ))}
          </View>
          <Texto nivel="pie" tono="secundario">
            Toca un tramo para volver
          </Texto>
        </View>
      ) : null}
      <View style={estilos.paso}>
        <BotonIcono icono="atras" etiqueta="Bloque anterior" relleno deshabilitado={actual.desde - tamano < minimo} onPress={() => mover(-1)} />
        <View style={{ flex: 1, alignItems: "center" }}>
          <Texto nivel="h1" numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={`Números ${rango.replace("–", " a ")}`} style={estilos.rangoGrande}>
            {rango.replace("–", " – ")}
          </Texto>
          <Texto nivel="pie" tono="secundario">
            {d.cerrado ? "Ventas cerradas" : conteo ? `${formatearCantidad(conteo.vendidos)} vendidos` : " "}
          </Texto>
        </View>
        <BotonIcono icono="adelante" etiqueta="Bloque siguiente" relleno deshabilitado={actual.desde + tamano > maximo} onPress={() => mover(1)} />
      </View>
      {conteo && !lista ? <LeyendaConteo conteo={conteo} cerrado={d.cerrado} ganador={conGanador} /> : null}
      <ContenidoTramo
        d={d}
        contenido={contenido}
        lista={lista}
        seleccion={seleccion ?? marcado}
        onElegir={(n) => {
          setMarcado(null);
          setSeleccion(n);
        }}
        onAbrir={(n) => ir([...ruta, n])}
      />
      <HojaNumero d={d} numero={seleccion} estado={estadoEn(contenido, seleccion)} onCerrar={() => setSeleccion(null)} />
    </Pantalla>
  );
}

function ContenidoTramo({ d, contenido, lista, seleccion, onElegir, onAbrir }: { d: DatosNumeros; contenido: Carga; lista?: boolean; seleccion: number | null; onElegir: (n: number) => void; onAbrir: (n: Nivel) => void }) {
  if (contenido.estado === "cargando") {
    return (
      <View accessible accessibilityLabel="Cargando los números" style={{ gap: espacio[2] }}>
        {[0, 1, 2, 3, 4, 5].map((f) => (
          <View key={f} style={estilos.fila}>
            {[0, 1, 2, 3, 4].map((c) => (
              <Esqueleto key={c} alto={52} ancho={56} style={{ flex: 1 }} />
            ))}
          </View>
        ))}
      </View>
    );
  }
  if (contenido.estado === "error") {
    return (
      <Tarjeta style={{ alignItems: "center", gap: espacio[1], padding: 22 }}>
        <Icono nombre="sin-red" tamano={32} />
        <Texto nivel="h3" centrado style={{ marginTop: espacio[2] }}>
          No pudimos cargar estos números
        </Texto>
        <Texto nivel="pie" tono="secundario" centrado accessibilityRole="alert">
          Los demás bloques siguen abiertos.
        </Texto>
        <Boton texto="Reintentar" variante="secundario" compacto onPress={contenido.reintentar} style={{ marginTop: 14 }} />
      </Tarjeta>
    );
  }
  const c = contenido.datos;
  if (c.tipo === "bloques") return <Tramos bloques={c.bloques} cifras={d.cifras} onAbrir={onAbrir} />;
  if (c.tipo === "celdas") return lista ? <ListaNumeros d={d} desde={c.desde} estados={c.estados} /> : <Reja d={d} desde={c.desde} estados={c.estados} seleccion={seleccion} onElegir={onElegir} />;
  return null;
}

// ---------------------------------------------------------------- Cuadrícula

const NOMBRE_CELDA: Record<EstadoCelda, string> = {
  libre: "disponible",
  reservado: "reservado",
  vendido: "vendido",
  seleccionado: "elegido",
  tuyo: "",
  mio: "",
  "no-vendido": "no vendido",
  ganador: "ganador",
};

function celdaDe(d: DatosNumeros, n: number, e: EstadoNumero): EstadoCelda {
  if (n === d.ganador) return "ganador";
  if (e === "Vendido") return "vendido";
  if (e === "Reservado") return "reservado";
  return d.cerrado ? "no-vendido" : "libre";
}

const COLUMNAS = 5;

/** Todas las celdas se tocan, también las vendidas y reservadas: abren su detalle. */
function Reja({ d, desde, estados, seleccion, onElegir }: { d: DatosNumeros; desde: number; estados: EstadoNumero[]; seleccion: number | null; onElegir: (n: number) => void }) {
  const reducir = useReducirMovimiento();
  const filas = Math.ceil(estados.length / COLUMNAS);
  return (
    <View style={{ gap: espacio[2] }}>
      {Array.from({ length: filas }, (_, f) => (
        <View key={f} style={estilos.fila}>
          {Array.from({ length: COLUMNAS }, (_x, c) => {
            const e = estados[f * COLUMNAS + c];
            if (!e) return <View key={c} style={{ flex: 1 }} />;
            const n = desde + f * COLUMNAS + c;
            const celda = celdaDe(d, n, e);
            const numero = numeroBoleto(n, d.cifras);
            return (
              <Pressable key={c} onPress={() => onElegir(n)} accessibilityRole="button" accessibilityLabel={`Número ${numero}, ${NOMBRE_CELDA[celda]}`} accessibilityState={{ selected: n === seleccion }} style={({ pressed }) => [{ flex: 1 }, pressed && { opacity: 0.6 }]}>
                <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
                  <CeldaNumero numero={numero} estado={n === seleccion && celda !== "ganador" ? "seleccionado" : celda} estatico reducir={reducir} style={{ height: 52 }} />
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- Lista

function ListaNumeros({ d, desde, estados }: { d: DatosNumeros; desde: number; estados: EstadoNumero[] }) {
  const de = (e: EstadoNumero) => estados.flatMap((x, i) => (x === e && desde + i !== d.ganador ? [desde + i] : []));
  const secciones: { clave: ClaveLeyenda; titulo: string; numeros: number[] }[] = [
    ...(d.ganador !== undefined && d.ganador >= desde && d.ganador < desde + estados.length ? [{ clave: "ganador" as const, titulo: "Ganador", numeros: [d.ganador] }] : []),
    { clave: "reservado", titulo: "Reservados", numeros: de("Reservado") },
    d.cerrado ? { clave: "no-vendido", titulo: "No vendidos", numeros: de("Disponible") } : { clave: "disponible", titulo: "Disponibles", numeros: de("Disponible") },
    { clave: "vendido", titulo: "Vendidos", numeros: de("Vendido") },
  ];
  const conAlgo = secciones.filter((s) => s.numeros.length > 0);
  return (
    <Tarjeta style={{ gap: espacio[4] }}>
      {conAlgo.map((s, i) => (
        <View key={s.clave} style={{ gap: espacio[2] }}>
          {i > 0 ? <Separador /> : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: i > 0 ? espacio[2] : 0 }}>
            <Muestra estado={s.clave} />
            <Texto nivel="h3">{s.titulo}</Texto>
            <Texto nivel="h3" accessibilityRole="text" tono="secundario">
              {formatearCantidad(s.numeros.length)}
            </Texto>
          </View>
          <Texto nivel="cuerpoFuerte" mono style={{ lineHeight: 26 }}>
            {tramosDe(s.numeros, d.cifras)}
          </Texto>
        </View>
      ))}
    </Tarjeta>
  );
}

// ---------------------------------------------------------------- Detalle de un número

function HojaNumero({ d, numero, estado, onCerrar }: { d: DatosNumeros; numero: number | null; estado: EstadoNumero | undefined; onCerrar: () => void }) {
  const vendido = estado === "Vendido";
  const datos = useCarga(
    async (repo) => {
      if (numero === null || d.vacio || !vendido) return null;
      const [n, charlas] = await Promise.all([repo.obtenerNumero(d.rifaId, numero), repo.listarConversaciones().catch(() => [])]);
      return { comprador: n.comprador, charla: charlas.find((c) => c.tipo === "comprador" && c.rifaId === d.rifaId && c.titulo === n.comprador)?.id };
    },
    [d.rifaId, numero, vendido, d.vacio],
  );
  if (numero === null || !estado) return null;

  const cifras = numeroBoleto(numero, d.cifras);
  const celda = celdaDe(d, numero, estado);
  const compra = d.compradores.find((c) => c.numero === numero);
  const listo = datos.estado === "listo" ? datos.datos : null;
  const alias = listo?.comprador ?? compra?.alias;

  const titulo = { libre: "Disponible", "no-vendido": "No vendido", reservado: "Reservado", vendido: "Vendido", ganador: "Ganador" }[celda as "libre"];
  const linea: Record<string, string | undefined> = {
    libre: "Todavía está a la venta",
    "no-vendido": "No participa en el sorteo",
    reservado: "Lo están pagando",
    vendido: compra ? (compra.cuando ?? `${formatearFecha(d.fechaEscena)} · ${compra.hora}`) : undefined,
    ganador: "Salió en el sorteo",
  };
  const charla = listo?.charla;
  let accion: ReactNode;
  if (celda === "libre" && d.onCompartir) accion = <Boton texto="Compartir la rifa" icono="compartir" variante="compra" bloque onPress={() => (onCerrar(), d.onCompartir?.())} />;
  else if (vendido && charla) accion = <Boton texto="Escribirle" icono="mensajes" variante="secundario" bloque onPress={() => (onCerrar(), router.push(`/mensajes/${charla}`))} />;

  return (
    <Hoja visible onCerrar={onCerrar} titulo={`Número ${cifras}`} accion={accion}>
      <View style={{ gap: espacio[4] }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[4] }} accessible accessibilityLabel={[`Número ${cifras}`, titulo, linea[celda]].filter(Boolean).join(", ")}>
          <Ficha numero={cifras} estado={celda} />
          <View style={{ flex: 1 }}>
            <Texto nivel="h2" accessibilityRole="text">
              {titulo}
            </Texto>
            {linea[celda] ? (
              <Texto nivel="pie" tono="secundario">
                {linea[celda]}
              </Texto>
            ) : null}
          </View>
        </View>
        {vendido && (alias || datos.estado === "listo") ? (
          <Lista suelta>
            <View style={estilos.dato} accessible accessibilityLabel={`Comprador: ${alias ?? "sin alias"}`}>
              <Texto>Comprador</Texto>
              <Texto nivel="dato">{alias ?? "Sin alias"}</Texto>
            </View>
          </Lista>
        ) : null}
        {celda === "reservado" ? (
          <Texto>
            {d.minutosReserva ? `Se libera si no se paga en ${d.minutosReserva} minutos, a las ${horaLiberacion(numero, d.horaEscena)}.` : `Si no se paga, se libera a las ${horaLiberacion(numero, d.horaEscena)}.`}
          </Texto>
        ) : null}
      </View>
    </Hoja>
  );
}

/** El número en grande con el color de su estado. */
function Ficha({ numero, estado }: { numero: string; estado: EstadoCelda }) {
  const c = estado === "ganador" ? estadosNumero.ganador : estado === "vendido" ? estadosNumero.seleccionado : estado === "reservado" ? estadosNumero.reservado : estado === "libre" ? estadosNumero.disponible : estadosNumero["no-vendido"];
  return (
    <View
      style={[
        esquina.tarjeta,
        estilos.ficha,
        { backgroundColor: c.fondo },
        estado === "vendido" ? conLuz("numeroElegido") : null,
        estado === "libre" ? sombra.tarjeta : null,
        estado === "no-vendido" ? { borderWidth: 1, borderStyle: "dashed", borderColor: claro.bordeControl } : null,
      ]}
    >
      <Texto nivel="h1" accessibilityRole="text" style={{ fontSize: 32, lineHeight: 38, color: c.texto }}>
        {numero}
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  muestra: { ...esquina.celda, width: 18, height: 18, borderTopLeftRadius: 6, borderBottomLeftRadius: 6, borderBottomRightRadius: 6, borderWidth: 1 },
  leyenda: { flexDirection: "row", flexWrap: "wrap", columnGap: espacio[4], rowGap: espacio[2] },
  leyendaItem: { flexDirection: "row", alignItems: "center", gap: espacio[2] },
  tramo: { paddingVertical: 14, gap: 0 },
  rango: { fontSize: 18, lineHeight: 23 },
  rangoLargo: { fontSize: 16, lineHeight: 23 },
  rangoGrande: { fontSize: 26, lineHeight: 31, letterSpacing: -1 },
  barra: { height: 6, borderRadius: radio.pildora, backgroundColor: claro.borde, marginTop: 10, overflow: "hidden" },
  buscar: { flexDirection: "row", alignItems: "center", gap: 10, height: 54, paddingHorizontal: 18, borderRadius: radio.pildora, backgroundColor: claro.superficieElevada, borderWidth: 1, borderColor: claro.bordeControl },
  migas: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: espacio[2], rowGap: espacio[3] },
  miga: { flexDirection: "row", alignItems: "center", gap: espacio[2] },
  paso: { flexDirection: "row", alignItems: "center", gap: espacio[3] },
  fila: { flexDirection: "row", gap: espacio[2] },
  ficha: { height: 72, paddingHorizontal: espacio[5], alignItems: "center", justifyContent: "center" },
  dato: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3], minHeight: 52 },
});
