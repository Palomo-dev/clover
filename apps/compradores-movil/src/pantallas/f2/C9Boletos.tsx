/**
 * C9 · Boletos. Todos los boletos de la persona agrupados por rifa: primero lo que pide acción
 * (premio por reclamar), luego los próximos sorteos por fecha y al final los sorteos realizados.
 * Se pone al día al volver (la pestaña queda montada debajo de la compra) y al arrastrar; si falla, la lista anterior
 * queda visible con un aviso.
 */
import { type BoletoConRifa, type Reclamo, type Rifa, type Rifador, cantidad, avancePremio, esCombo, fecha, miles, numeroBoleto, premioRecibido } from "@clover/datos-compradores";
import { Bloque, CifraMonumental, Ilustracion } from "@clover/ui-movil";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, RefreshControl, View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import {
  Aviso,
  Boton,
  BotonIcono,
  CajaIcono,
  Chip,
  Desplazable,
  Enlace,
  Esqueleto,
  Estado,
  Etiqueta,
  FilaChips,
  Grupo as TarjetaGrupo,
  Icono,
  LineaResponsable,
  Pantalla,
  Seccion,
  Texto,
  TituloGrande,
  useTema,
} from "@/locales";
import { color, espacio, esquina } from "@/tema";
import { useControl, useExcluida } from "@/estado/control";
import { AvisoSinLimite, BannerExcluido } from "../control/enCompra";
import { useAlVolver } from "../cuenta/gustos-comun";
import { RegaloAviso } from "../cuenta/regalo-entradas";
import { dibujoCategoria, FotoRifa, tieneImagen } from "../comun/rifa";
import { FichaNumero } from "./comun/componentes";
import { useAhora } from "./comun/estado";
import { cuentaRegresiva } from "./comun/texto";

type Filtro = "todos" | "por_sortear" | "sorteados";
type Grupo = { rifa: Rifa; rifador: Rifador; boletos: BoletoConRifa["boleto"][]; reclamo?: Reclamo };

interface Datos {
  lista: BoletoConRifa[];
  reclamos: Reclamo[];
}

const MAX_VISIBLES = 6;

/** Agrupa por rifa y decide en qué sección va cada grupo. */
export function agrupar(lista: BoletoConRifa[], reclamos: Reclamo[]) {
  const porRifa = new Map<string, Grupo>();
  for (const { boleto, rifa, rifador } of lista) {
    const g = porRifa.get(rifa.id) ?? { rifa, rifador, boletos: [] };
    g.boletos.push(boleto);
    porRifa.set(rifa.id, g);
  }
  const grupos: Grupo[] = [...porRifa.values()].map((g) => ({
    ...g,
    boletos: [...g.boletos].sort((a, b) => (a.estado === "ganador" ? -1 : b.estado === "ganador" ? 1 : a.numero.localeCompare(b.numero))),
    reclamo: reclamos.find((r) => r.rifaId === g.rifa.id),
  }));
  const pideAccion = (g: Grupo) => g.boletos.some((b) => b.estado === "ganador") && g.reclamo !== undefined && !premioRecibido(g.reclamo);
  const accion = grupos.filter(pideAccion);
  const proximos = grupos
    .filter((g) => !pideAccion(g) && (g.rifa.estado === "en_venta" || g.rifa.estado === "sorteo_pendiente"))
    .sort((a, b) => Date.parse(a.rifa.fechaSorteo) - Date.parse(b.rifa.fechaSorteo));
  const realizados = grupos
    .filter((g) => !pideAccion(g) && !proximos.includes(g))
    .sort((a, b) => Date.parse(b.rifa.fechaSorteo) - Date.parse(a.rifa.fechaSorteo));
  return { accion, proximos, realizados, rifas: grupos.length };
}

export default function C9Boletos() {
  const repo = useRepositorio();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");
  const [actualizando, setActualizando] = useState(false);
  const [fallo, setFallo] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const ahora = useAhora(1000);

  const cargar = useCallback(async (): Promise<Datos> => {
    const lista = await repo.boletos();
    const ganadores = lista.filter((b) => b.boleto.estado === "ganador");
    const reclamos = (await Promise.all(ganadores.map((b) => repo.reclamo(b.boleto.id).catch(() => null)))).filter((r): r is Reclamo => r !== null);
    return { lista, reclamos };
  }, [repo]);

  /* Cada pedido lleva su turno: una respuesta vieja que llega tarde no tapa la nueva. */
  const turno = useRef({ pedido: 0, puesto: 0 });
  const traer = useCallback(() => {
    const mio = ++turno.current.pedido;
    return cargar().then(
      (llega) => {
        if (mio < turno.current.puesto) return;
        turno.current.puesto = mio;
        setDatos(llega);
        setEstado("listo");
        setFallo(false);
      },
      () => {
        if (mio < turno.current.puesto) return;
        setEstado((e) => (e === "listo" ? e : "error"));
        setFallo(true);
      },
    );
  }, [cargar]);

  useEffect(() => {
    void traer();
  }, [traer]);
  /* Al volver de comprar, los boletos nuevos ya tienen que estar. */
  useAlVolver(() => void traer());

  const cargarDeNuevo = () => {
    setEstado("cargando");
    setFallo(false);
    void traer();
  };

  const actualizar = async () => {
    setActualizando(true);
    setFallo(false);
    await traer();
    setActualizando(false);
  };

  const { control } = useControl();
  const preguntarLimite = control?.estado === "libre" && control.preguntarLimite !== undefined;
  const secciones = useMemo(() => (datos ? agrupar(datos.lista, datos.reclamos) : null), [datos]);
  const vacio = estado === "listo" && datos?.lista.length === 0;

  return (
    <Pantalla sinZonaInferior>
      <Desplazable
        testID="lista-boletos"
        refreshControl={<RefreshControl refreshing={actualizando} onRefresh={() => void actualizar()} />}
        contentContainerStyle={{ gap: espacio[5], paddingTop: espacio[3] }}
      >
        <TituloGrande
          detalle={secciones && datos && !vacio ? `${cantidad(secciones.rifas, "rifa")} · ${cantidad(datos.lista.length, "boleto")}` : undefined}
          derecha={<BotonIcono variante="relleno" icono="qr" etiqueta="Verificar un boleto" onPress={() => router.push("/verificar")} />}
        >
          Boletos
        </TituloGrande>
        <BannerExcluido />

        {estado === "error" ? (
          <Estado
            error
            icono="alerta"
            titulo="No pudimos cargar tus boletos"
            texto="Revisa tu conexión e intenta de nuevo. Tus boletos siguen registrados a tu nombre."
            accion={{ texto: "Intentar de nuevo", onPress: cargarDeNuevo }}
          />
        ) : vacio ? (
          <EstadoVacio />
        ) : (
          <>
            <FilaChips corrida>
              <Chip activo={filtro === "todos"} onPress={() => setFiltro("todos")}>
                Todos
              </Chip>
              <Chip activo={filtro === "por_sortear"} onPress={() => setFiltro("por_sortear")}>
                Por sortear
              </Chip>
              <Chip activo={filtro === "sorteados"} onPress={() => setFiltro("sorteados")}>
                Sorteados
              </Chip>
            </FilaChips>
            {fallo ? <Aviso tono="alerta">No pudimos actualizar. Revisa tu conexión.</Aviso> : null}
            {estado === "cargando" || !secciones ? (
              <View style={{ gap: espacio[4] }} accessible accessibilityLabel="Cargando tus boletos">
                <Esqueleto alto={220} />
                <Esqueleto alto={180} />
              </View>
            ) : (
              <Secciones secciones={secciones} filtro={filtro} ahora={ahora} onVerTodos={() => setFiltro("todos")} />
            )}
          </>
        )}
        <LineaResponsable />
      </Desplazable>
      {preguntarLimite ? <AvisoSinLimite /> : <RegaloAviso />}
    </Pantalla>
  );
}

function Secciones({ secciones, filtro, ahora, onVerTodos }: { secciones: ReturnType<typeof agrupar>; filtro: Filtro; ahora: Date; onVerTodos: () => void }) {
  const accion = filtro === "por_sortear" ? [] : secciones.accion;
  const lista = [
    { titulo: "Próximos sorteos", grupos: filtro === "sorteados" ? [] : secciones.proximos },
    { titulo: "Ya se jugaron", grupos: filtro === "por_sortear" ? [] : secciones.realizados },
  ].filter((s) => s.grupos.length > 0);
  if (accion.length + lista.length === 0) {
    return (
      <Estado
        icono="boleto"
        titulo={filtro === "por_sortear" ? "No tienes boletos por sortear" : "Todavía no se ha sorteado ninguna"}
        accionSecundaria={{ texto: "Ver todos", onPress: onVerTodos }}
      />
    );
  }
  return (
    <>
      {accion.map((g) => (
        <Ganado key={g.rifa.id} grupo={g} />
      ))}
      {lista.map((s) => (
        <Seccion key={s.titulo} titulo={s.titulo}>
          <TarjetaGrupo>
            {s.grupos.map((g, i) => (
              <FilaGrupo key={g.rifa.id} grupo={g} ahora={ahora} linea={i < s.grupos.length - 1} />
            ))}
          </TarjetaGrupo>
        </Seccion>
      ))}
    </>
  );
}

/** El premio por reclamar va primero y en Trébol: es lo único de la pantalla que tiene plazo. */
function Ganado({ grupo: { rifa, boletos, reclamo } }: { grupo: Grupo }) {
  const ganador = boletos.find((b) => b.estado === "ganador");
  if (!ganador) return null;
  const avance = avancePremio(reclamo);
  const plazo = !reclamo
    ? null
    : avance === "por_reclamar"
      ? `Reclama antes del ${fecha(reclamo.plazo)}`
      : reclamo.combo
        ? `Vas en ${reclamo.combo.entregados} de ${reclamo.combo.total}`
        : "Ya te lo entregaron";
  const numero = numeroBoleto(ganador.numero, rifa.cifras);
  return (
    <Bloque tono="trebol" testID={`grupo-${rifa.id}`}>
      <Pressable onPress={() => router.push(`/boleto/${ganador.id}`)} accessibilityRole="button" accessibilityLabel={`${rifa.nombre}, ganador, boleto ${numero}`} style={{ gap: espacio[3] }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: espacio[2] }}>
          <Etiqueta tono="ganador" icono="ganador">
            Ganador
          </Etiqueta>
          {plazo ? <Texto nivel="pieFuerte">{plazo}</Texto> : null}
        </View>
        <View>
          <CifraMonumental tamano="numero" valor={numero} />
          <Texto nivel="h3">{rifa.nombre}</Texto>
          {/* Los otros números de esta rifa no se ven aquí: sin decirlo, el total de arriba no cuadra. */}
          {boletos.length > 1 ? <Texto nivel="pie">{`Jugaste con ${miles(boletos.length)} boletos`}</Texto> : null}
        </View>
      </Pressable>
      <Boton bloque onPress={() => router.push(`/premio/${ganador.id}`)}>
        {avance === "por_reclamar" ? (esCombo(rifa) ? "Reclamar mis premios" : "Reclamar mi premio") : esCombo(rifa) ? "Ver mis premios" : "Ver mi premio"}
      </Boton>
    </Bloque>
  );
}

/** Una rifa con sus números. Tocar la fila abre el primer boleto; tocar un número, ese. */
function FilaGrupo({ grupo, ahora, linea }: { grupo: Grupo; ahora: Date; linea: boolean }) {
  const tema = useTema();
  const { rifa, boletos } = grupo;
  const primero = boletos[0];
  const gano = boletos.some((b) => b.estado === "ganador");
  const perdio = boletos.every((b) => b.estado === "no_ganador");
  const cuenta = rifa.resultado || gano || perdio ? null : cuentaRegresiva(rifa, ahora);
  const num = (n: string) => numeroBoleto(n, rifa.cifras);
  const detalle = gano
    ? `Ganaste · ${rifa.loteria || "Número aleatorio"}`
    : rifa.resultado
      ? `Ganó el ${num(rifa.resultado.numeroGanador)} · ${rifa.loteria || "Número aleatorio"}`
      : perdio
        ? `Esta vez no ganaste · ${rifa.loteria || "Número aleatorio"}`
        : `${cuenta?.texto ?? `Sorteo ${fecha(rifa.fechaSorteo)}`} · ${rifa.loteria || "Número aleatorio"}`;
  const [todos, setTodos] = useState(false);
  const ocultos = todos ? 0 : boletos.length - MAX_VISIBLES;
  return (
    <View testID={`grupo-${rifa.id}`} style={{ paddingVertical: 14, gap: 10, borderBottomWidth: linea ? 1 : 0, borderBottomColor: tema.borde }}>
      <Pressable
        onPress={() => primero && router.push(`/boleto/${primero.id}`)}
        accessibilityRole="button"
        accessibilityLabel={`${rifa.nombre}, ${cuenta?.hablado ?? detalle}, ${boletos.length === 1 ? "boleto" : "boletos"} ${boletos.map((b) => num(b.numero)).join(", ")}`}
        style={{ flexDirection: "row", alignItems: "center", gap: 14 }}
      >
        {tieneImagen(rifa) ? (
          <FotoRifa testID={`foto-${rifa.id}`} rifa={rifa} proporcion="1:1" style={[{ width: 44 }, esquina.celda]} />
        ) : (
          <View style={[{ width: 44, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: color.energia }, esquina.celda]}>
            <Ilustracion categoria={dibujoCategoria(rifa)} tamano={32} />
          </View>
        )}
        <View style={{ flex: 1, gap: 1 }}>
          <Texto nivel="h3">{rifa.nombre}</Texto>
          <Texto nivel="pie" tono="2">
            {detalle}
          </Texto>
        </View>
        <Icono nombre="adelante" tamano={20} />
      </Pressable>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6, paddingLeft: 58 }}>
        {(todos ? boletos : boletos.slice(0, MAX_VISIBLES)).map((b) => (
          <FichaNumero
            key={b.id}
            numero={num(b.numero)}
            tono={b.estado === "ganador" ? "ganador" : b.estado === "no_ganador" ? "apagado" : "normal"}
            onPress={() => router.push(`/boleto/${b.id}`)}
            etiqueta={`Abrir el boleto ${num(b.numero)}`}
          />
        ))}
        {ocultos > 0 ? (
          <Pressable onPress={() => setTodos(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Ver ${ocultos} ${ocultos === 1 ? "boleto" : "boletos"} más`} style={{ height: 32, justifyContent: "center", paddingHorizontal: 4 }}>
            <Texto nivel="datoPie" style={{ textDecorationLine: "underline" }}>{`+${ocultos} más`}</Texto>
          </Pressable>
        ) : null}
        {rifa.resultado ? (
          <View style={{ marginLeft: "auto" }}>
            <Enlace onPress={() => router.push(`/rifa/${rifa.id}/resultado`)} etiqueta={`Ver el resultado de ${rifa.nombre}`}>
              Ver resultado
            </Enlace>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function EstadoVacio() {
  const excluida = useExcluida();
  return (
    <View style={{ gap: espacio[5], paddingTop: espacio[5] }}>
      <CajaIcono icono="boleto" grande tono="verde" />
      <TituloGrande detalle={excluida ? "Los que tengas en juego aparecen aquí, con su resultado." : "Cuando compres uno, aparece aquí con su número, la fecha del sorteo y el resultado."}>Aún no tienes boletos</TituloGrande>
      {excluida ? null : (
        <View style={{ gap: 10 }}>
          <Boton bloque onPress={() => router.push("/descubrir")}>
            Descubrir rifas
          </Boton>
          <Boton bloque variante="secundario" onPress={() => router.push("/rifas")}>
            Ver el catálogo
          </Boton>
        </View>
      )}
    </View>
  );
}
