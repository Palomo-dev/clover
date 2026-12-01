/**
 * C9 · Boletos. Todos los boletos de la persona agrupados por rifa: primero lo que pide acción
 * (premio por reclamar), luego los próximos sorteos por fecha y al final los sorteos realizados.
 * Arrastrar para actualizar; si falla, la lista anterior queda visible con un aviso.
 */
import {
  type BoletoConRifa,
  type Reclamo,
  type Rifa,
  type Rifador,
  cantidad,
  fecha,
  fechaHora,
  miles,
  nombreLoteria,
  numeroBoleto,
  porcentaje,
} from "@clover/datos-compradores";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { Aviso, Boton, BotonIcono, Chip, Esqueleto, Estado, Etiqueta, Icono, LineaResponsable, Pantalla, Progreso, Texto, useTema } from "@/locales";
import { esquina, espacio, fuente, margen } from "@/tema";
import { BoletoCompacto, MarcadorPremio, RotuloSeccion } from "./comun/componentes";
import { useAhora } from "./comun/estado";
import { ETIQUETA_BOLETO, cuentaRegresiva } from "./comun/texto";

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
  const pideAccion = (g: Grupo) => g.boletos.some((b) => b.estado === "ganador") && g.reclamo !== undefined && !(g.reclamo.entrega?.recibido ?? false);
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

  const cargarDeNuevo = useCallback(async () => {
    setEstado("cargando");
    try {
      setDatos(await cargar());
      setEstado("listo");
    } catch {
      setEstado("error");
    }
  }, [cargar]);

  useEffect(() => {
    let vivo = true;
    cargar()
      .then((d) => {
        if (!vivo) return;
        setDatos(d);
        setEstado("listo");
      })
      .catch(() => {
        if (vivo) setEstado("error");
      });
    return () => {
      vivo = false;
    };
  }, [cargar]);

  const actualizar = useCallback(async () => {
    setActualizando(true);
    setFallo(false);
    try {
      setDatos(await cargar());
    } catch {
      setFallo(true);
    } finally {
      setActualizando(false);
    }
  }, [cargar]);

  const secciones = useMemo(() => (datos ? agrupar(datos.lista, datos.reclamos) : null), [datos]);
  const vacio = estado === "listo" && datos?.lista.length === 0;

  return (
    <Pantalla sinZonaInferior>
      <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: margen, paddingRight: espacio[1], paddingTop: espacio[2], minHeight: 56 }}>
        <Texto nivel="h2" style={{ flex: 1 }} accessibilityRole="header">
          Boletos
        </Texto>
        <BotonIcono icono="verificado" etiqueta="Verificar un boleto" onPress={() => router.push("/verificar")} />
      </View>

      {estado === "error" ? (
        <Estado
          icono="error-circulo"
          titulo="No pudimos cargar tus boletos"
          texto="Revisa tu conexión e intenta de nuevo. Tus boletos siguen registrados a tu nombre."
          accion={{ texto: "Intentar de nuevo", onPress: () => void cargarDeNuevo() }}
        />
      ) : vacio ? (
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}>
          <EstadoVacio />
        </ScrollView>
      ) : (
        <ScrollView
          testID="lista-boletos"
          refreshControl={<RefreshControl refreshing={actualizando} onRefresh={() => void actualizar()} />}
          contentContainerStyle={{ paddingHorizontal: margen, paddingBottom: espacio[6], gap: espacio[5] }}
        >
          <View style={{ gap: espacio[2] }}>
            {secciones && datos ? <Texto nivel="dato" tono="2">{`${cantidad(secciones.rifas, "rifa")} · ${cantidad(datos.lista.length, "boleto")}`}</Texto> : null}
            <ScrollView horizontal style={{ flexGrow: 0, flexShrink: 0 }} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio[2] }}>
              <Chip activo={filtro === "todos"} onPress={() => setFiltro("todos")}>
                Todos
              </Chip>
              <Chip activo={filtro === "por_sortear"} onPress={() => setFiltro("por_sortear")}>
                Por sortear
              </Chip>
              <Chip activo={filtro === "sorteados"} onPress={() => setFiltro("sorteados")}>
                Sorteados
              </Chip>
            </ScrollView>
          </View>

          {fallo ? <Aviso tono="alerta">No pudimos actualizar. Revisa tu conexión.</Aviso> : null}

          {estado === "cargando" || !secciones ? (
            <View style={{ gap: espacio[4] }} accessible accessibilityLabel="Cargando tus boletos">
              {[0, 1, 2].map((i) => (
                <EsqueletoGrupo key={i} />
              ))}
            </View>
          ) : (
            <Secciones secciones={secciones} filtro={filtro} ahora={ahora} onVerTodos={() => setFiltro("todos")} />
          )}
        </ScrollView>
      )}
    </Pantalla>
  );
}

function Secciones({ secciones, filtro, ahora, onVerTodos }: { secciones: ReturnType<typeof agrupar>; filtro: Filtro; ahora: Date; onVerTodos: () => void }) {
  const lista: { titulo: string; grupos: Grupo[]; ver: boolean }[] = [
    { titulo: "Requiere tu acción", grupos: secciones.accion, ver: filtro !== "por_sortear" },
    { titulo: "Próximos sorteos", grupos: secciones.proximos, ver: filtro !== "sorteados" },
    { titulo: "Sorteos realizados", grupos: secciones.realizados, ver: filtro !== "por_sortear" },
  ];
  const visibles = lista.filter((s) => s.ver && s.grupos.length > 0);
  if (visibles.length === 0) {
    return (
      <View style={{ alignItems: "center", gap: espacio[3], paddingVertical: espacio[7] }}>
        <Texto alineacion="center" tono="2">
          {filtro === "por_sortear" ? "No tienes boletos por sortear." : "Todavía no se ha sorteado ninguna de tus rifas."}
        </Texto>
        <Boton variante="texto" onPress={onVerTodos}>
          Ver todos
        </Boton>
      </View>
    );
  }
  return (
    <>
      {visibles.map((s) => (
        <View key={s.titulo} style={{ gap: espacio[3] }}>
          <RotuloSeccion>{s.titulo}</RotuloSeccion>
          {s.grupos.map((g) => (
            <GrupoRifa key={g.rifa.id} grupo={g} ahora={ahora} />
          ))}
        </View>
      ))}
    </>
  );
}

/** Grupo de boletos por rifa (nuevo): variantes En venta, Sorteo pendiente, Ganador y No ganador. */
function GrupoRifa({ grupo, ahora }: { grupo: Grupo; ahora: Date }) {
  const tema = useTema();
  const { rifa, rifador, boletos, reclamo } = grupo;
  const ganador = boletos.find((b) => b.estado === "ganador");
  const primero = boletos[0];
  const etiqueta = ETIQUETA_BOLETO[ganador ? "ganador" : (primero?.estado ?? "en_venta")];
  const cuenta = rifa.estado === "en_venta" || rifa.estado === "sorteo_pendiente" ? cuentaRegresiva(rifa, ahora) : null;
  const num = (n: string) => numeroBoleto(n, rifa.cifras);
  const abrir = (id: string) => router.push(`/boleto/${id}`);
  const visibles = boletos.slice(0, MAX_VISIBLES);
  const ocultos = boletos.length - visibles.length;
  const numeros = boletos.map((b) => num(b.numero)).join(", ");
  const pct = porcentaje(rifa.vendidos, rifa.cantidadBoletos);

  return (
    <View style={{ borderWidth: 1, borderColor: tema.linea, padding: espacio[4], gap: espacio[3], ...esquina.m }} testID={`grupo-${rifa.id}`}>
      <Pressable
        onPress={() => primero && abrir(primero.id)}
        accessibilityRole="button"
        accessibilityLabel={`${rifa.nombre}, ${etiqueta.texto.toLowerCase()}, ${boletos.length === 1 ? "boleto" : "boletos"} ${numeros}${cuenta ? `, ${cuenta.hablado}` : ""}`}
        style={{ gap: espacio[3] }}
      >
        <View style={{ flexDirection: "row", gap: espacio[3] }}>
          <MarcadorPremio tamano={64} />
          <View style={{ flex: 1, gap: 2 }}>
            <Texto nivel="cuerpoFuerte">{rifa.nombre}</Texto>
            <Texto nivel="pie" tono="2">
              {rifador.nombre}
            </Texto>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: espacio[2], marginTop: 4 }}>
              <Etiqueta tono={etiqueta.tono} icono={etiqueta.icono}>
                {etiqueta.texto}
              </Etiqueta>
              {cuenta ? (
                <Texto nivel="cuerpo" style={{ fontFamily: fuente.mono, fontWeight: "500" }}>
                  {cuenta.texto}
                </Texto>
              ) : null}
            </View>
          </View>
        </View>
        <Texto nivel="datoPie" tono="2">{`Sorteo ${fechaHora(rifa.fechaSorteo)}\n${nombreLoteria(rifa.loteria)}`}</Texto>
        {rifa.estado === "sorteo_pendiente" ? (
          <Texto nivel="datoPie" tono="2">{`Ventas cerradas · ${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} vendidos`}</Texto>
        ) : null}
        {rifa.estado === "en_venta" ? (
          <Progreso valor={pct} fina izquierda={`${pct} % vendido`} derecha={`${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} vendidos`} />
        ) : null}
        {rifa.resultado && !ganador ? <Texto nivel="datoPie" tono="2">{`Ganó el ${num(rifa.resultado.numeroGanador)}`}</Texto> : null}
      </Pressable>

      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: espacio[2] }}>
        {visibles.map((b) => (
          <BoletoCompacto
            key={b.id}
            numero={num(b.numero)}
            tono={b.estado === "ganador" ? "ganador" : b.estado === "no_ganador" ? "apagado" : "normal"}
            onPress={() => abrir(b.id)}
            etiqueta={`Abrir el boleto ${num(b.numero)}`}
          />
        ))}
        {ocultos > 0 ? <Texto nivel="datoPie" tono="2">{`+${ocultos} más`}</Texto> : null}
        {rifa.resultado && !ganador ? (
          <View style={{ marginLeft: "auto" }}>
            <Boton variante="texto" onPress={() => router.push(`/rifa/${rifa.id}/resultado`)}>
              Ver resultado
            </Boton>
          </View>
        ) : null}
      </View>

      {ganador ? (
        <>
          <Texto>
            Ganaste con el <Texto nivel="dato">{num(ganador.numero)}</Texto>
            {reclamo ? (
              <>
                . Reclámalo antes del <Texto nivel="dato">{fecha(reclamo.plazo)}</Texto>.
              </>
            ) : (
              "."
            )}
          </Texto>
          {reclamo && !(reclamo.entrega?.recibido ?? false) ? (
            <Boton bloque onPress={() => router.push(`/premio/${ganador.id}`)}>
              Reclamar mi premio
            </Boton>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function EstadoVacio() {
  const tema = useTema();
  return (
    <View style={{ alignItems: "center", gap: espacio[3], paddingHorizontal: margen, paddingVertical: espacio[6] }}>
      <View style={{ width: 80, height: 80, alignItems: "center", justifyContent: "center", backgroundColor: tema.superficie, ...esquina.m }}>
        <Icono nombre="boleto" tamano={48} />
      </View>
      <Texto nivel="h3" alineacion="center" accessibilityRole="header">
        Aún no tienes boletos
      </Texto>
      <Texto tono="2" alineacion="center">
        Cuando compres uno, aparece aquí con su QR, la fecha del sorteo y el resultado.
      </Texto>
      <View style={{ alignSelf: "stretch", gap: espacio[2], marginTop: espacio[2] }}>
        <Boton bloque onPress={() => router.push("/descubrir")}>
          Descubrir rifas
        </Boton>
        <Boton bloque variante="secundario" onPress={() => router.push("/rifas")}>
          Ver el catálogo
        </Boton>
      </View>
      <LineaResponsable style={{ marginTop: espacio[3] }} />
    </View>
  );
}

function EsqueletoGrupo() {
  const tema = useTema();
  return (
    <View style={{ borderWidth: 1, borderColor: tema.linea, padding: espacio[4], gap: espacio[3], flexDirection: "row", ...esquina.m }}>
      <Esqueleto alto={64} ancho={64} />
      <View style={{ flex: 1, gap: espacio[2] }}>
        <Esqueleto alto={18} ancho="70%" />
        <Esqueleto alto={14} ancho="50%" />
        <Esqueleto alto={24} ancho={96} />
      </View>
    </View>
  );
}
