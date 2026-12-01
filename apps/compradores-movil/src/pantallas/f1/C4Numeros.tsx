/**
 * C4 · Selector de números. El tamaño de la rifa no es fijo (puede ir de 0000 a 99999):
 * - Hasta 1.000 números: cuadrícula por bloques de 100 con la tira de rangos (un solo bloque si son 100 o menos).
 * - Más de 1.000: primero se elige el bloque de 1.000 (lista con disponibles), luego la tira de centenas y la cuadrícula.
 * La disponibilidad se pide por bloques (`repo.bloques`, `repo.numeros` de a 100), nunca la rifa entera.
 * Buscador y «Al azar» siempre a la mano. Sin barra de pestañas. Máximo `MAXIMO_NUMEROS` por compra.
 */
import {
  cantidad,
  DURACION_RESERVA_MS,
  ErrorDatos,
  fecha,
  MAXIMO_NUMEROS,
  miles,
  nombreLoteria,
  numeroBoleto,
  pesos,
  rangoBoletos,
  type BloqueNumeros,
  type EstadoNumero,
  type Numero,
  type RangoNumeros,
  type Rifa,
} from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, TextInput, useWindowDimensions, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import {
  Aviso,
  Boton,
  BotonIcono,
  Cabecera,
  Dialogo,
  Esqueleto,
  Estado,
  Hoja,
  Icono,
  LineaResponsable,
  Pantalla,
  PieFijo,
  Texto,
  useTema,
} from "@/locales";
import { color, espacio, estilosTexto, fuente, margen, radio } from "@/tema";
import { compra } from "./comun/compra";
import { ChipNumero, IndicadorVivo, listaConY, vibrarLeve } from "./comun/piezas";
import { volverAtras } from "@/navegacion/volver";

const CENTENA = 100;
const MIL = 1000;
const MINUTOS_RESERVA = Math.round(DURACION_RESERVA_MS / 60000);
const CELDA_ALTO = 48;
const CELDA_ESPACIO = 8;
const ESPACIO_DECENA = 4;
const SONDEO_MS = 15000;

/** Estado visible de una celda: el del repositorio, o «elegido» si está en tu selección. */
type EstadoCelda = EstadoNumero | "elegido";
interface AvisoC4 {
  texto: string;
  accion?: { texto: string; onPress: () => void };
}
type Resultado = { tipo: "error"; texto: string } | { tipo: "numero"; numero: Numero; cercanos: string[] };

const guion = (b: Pick<BloqueNumeros, "desde" | "hasta">) => `${b.desde}–${b.hasta}`;

export default function C4Numeros() {
  const { rifaId, numeros: preelegidos } = useLocalSearchParams<{ rifaId: string; numeros?: string }>();
  const carga = useCarga((r) => r.rifa(rifaId), [rifaId]);

  return (
    <Pantalla sinZonaInferior testID="c4">
      <Cabecera titulo="Elige tus números" onAtras={() => volverAtras()} acciones={<BotonComoFunciona />} />
      {carga.estado === "error" ? (
        <Estado
          icono="alerta"
          titulo="No pudimos cargar los números"
          texto="Revisa tu conexión e inténtalo de nuevo."
          accion={{ texto: "Reintentar", onPress: carga.reintentar, variante: "secundario" }}
        />
      ) : carga.estado === "cargando" ? (
        <SelectorCargando />
      ) : (
        <Selector rifa={carga.datos.rifa} preelegidos={preelegidos} />
      )}
    </Pantalla>
  );
}

/* ---------- Selector ---------- */

function Selector({ rifa, preelegidos }: { rifa: Rifa; preelegidos?: string }) {
  const repo = useRepositorio();
  const app = useApp();
  const grande = rifa.cantidadBoletos > MIL;
  const total = rifa.cantidadBoletos;
  const rango = useCallback((desde: number, tam: number): RangoNumeros => ({ desde, hasta: Math.min(total - 1, desde + tam - 1) }), [total]);

  const [superiores, setSuperiores] = useState<BloqueNumeros[] | null>(null);
  const [mil, setMil] = useState<RangoNumeros | null>(grande ? null : rango(0, total));
  const [centenas, setCentenas] = useState<BloqueNumeros[] | null>(null);
  const [bloque, setBloque] = useState<RangoNumeros | null>(null);
  const [celdas, setCeldas] = useState<Numero[] | null>(null);
  const [cargandoCeldas, setCargandoCeldas] = useState(false);
  const [errorInicial, setErrorInicial] = useState(false);
  const [sinConexion, setSinConexion] = useState(false);
  const [actualizando, setActualizando] = useState(false);

  const [seleccion, setSeleccion] = useState<string[]>([]);
  const [resaltado, setResaltado] = useState<string | null>(null);
  const [consulta, setConsulta] = useState("");
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [aviso, setAviso] = useState<AvisoC4 | null>(null);
  const [reservando, setReservando] = useState(false);
  const [conflicto, setConflicto] = useState<{ ocupados: string[]; quedan: string[] } | null>(null);

  const grilla = useRef<ComponentRef<typeof ScrollView>>(null);
  const temporizadorAviso = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seleccionRef = useRef(seleccion);
  useEffect(() => {
    seleccionRef.current = seleccion;
    compra.guardarSeleccion(rifa.id, seleccion);
  }, [seleccion, rifa.id]);

  const avisar = useCallback((a: AvisoC4, ms = 4000) => {
    if (temporizadorAviso.current) clearTimeout(temporizadorAviso.current);
    setAviso(a);
    temporizadorAviso.current = setTimeout(() => setAviso(null), ms);
  }, []);
  useEffect(() => () => {
    if (temporizadorAviso.current) clearTimeout(temporizadorAviso.current);
  }, []);

  /* --- Carga por bloques --- */

  const cargarCeldas = useCallback(
    async (r: RangoNumeros) => {
      setBloque(r);
      setCargandoCeldas(true);
      try {
        const c = await repo.numeros(rifa.id, r);
        setCeldas(c);
        setSinConexion(false);
      } catch {
        setSinConexion(true);
      } finally {
        setCargandoCeldas(false);
      }
    },
    [repo, rifa.id],
  );

  /** Abre el bloque de 100 que contiene `indice` (y su bloque de 1.000 en rifas grandes). */
  const abrirIndice = useCallback(
    async (indice: number) => {
      const desdeMil = grande ? Math.floor(indice / MIL) * MIL : 0;
      const nuevoMil = grande ? rango(desdeMil, MIL) : rango(0, total);
      if (!centenas || !mil || mil.desde !== nuevoMil.desde) {
        setMil(nuevoMil);
        setCentenas(null);
        try {
          setCentenas(await repo.bloques(rifa.id, grande ? nuevoMil : undefined, grande ? CENTENA : undefined));
        } catch {
          setSinConexion(true);
        }
      }
      await cargarCeldas(rango(Math.floor(indice / CENTENA) * CENTENA, CENTENA));
    },
    [grande, rango, total, centenas, mil, repo, rifa.id, cargarCeldas],
  );

  /* Primera carga: bloques de arriba y, si hay números preelegidos (C8) o guardados, su bloque. */
  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        if (grande) {
          const sup = await repo.bloques(rifa.id, undefined, MIL);
          if (vivo) setSuperiores(sup);
        }
        const pedidos = (preelegidos ? preelegidos.split(",") : compra.seleccion(rifa.id)).filter(Boolean);
        const validos: string[] = [];
        for (const n of pedidos.slice(0, MAXIMO_NUMEROS)) {
          const r = await repo.buscarNumero(rifa.id, n).catch(() => null);
          if (r?.estado === "disponible") validos.push(r.numero);
        }
        if (!vivo) return;
        setSeleccion(validos);
        const primero = validos[0];
        if (primero !== undefined) await abrirIndice(Number(primero));
        else if (!grande) await abrirIndice(0);
      } catch {
        if (vivo) setErrorInicial(true);
      }
    })();
    return () => {
      vivo = false;
    };
    // Solo al montar: después se navega con la tira, el buscador y «Al azar».
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* --- Tiempo real: estados del bloque, conteos y tus números --- */

  /** «Elegir otro al azar» desde el aviso de número tomado: siempre la versión más reciente. */
  const alAzarRef = useRef<() => Promise<void>>(async () => undefined);

  const refrescar = useCallback(async () => {
    try {
      const [sup, cen, cel, mios] = await Promise.all([
        grande ? repo.bloques(rifa.id, undefined, MIL) : Promise.resolve(null),
        mil ? repo.bloques(rifa.id, grande ? mil : undefined, grande ? CENTENA : undefined) : Promise.resolve(null),
        bloque ? repo.numeros(rifa.id, bloque) : Promise.resolve(null),
        Promise.all(seleccionRef.current.map((n) => repo.buscarNumero(rifa.id, n))),
      ]);
      if (sup) setSuperiores(sup);
      if (cen) setCentenas(cen);
      if (cel) setCeldas(cel);
      setSinConexion(false);
      const tomados = mios.filter((n) => n.estado !== "disponible").map((n) => n.numero);
      if (tomados.length > 0) {
        setSeleccion((s) => s.filter((n) => !tomados.includes(n)));
        avisar(
          {
            texto: `Alguien reservó el ${listaConY(tomados)} antes que tú. Lo quitamos de tu selección.`,
            accion: { texto: "Elegir otro al azar", onPress: () => void alAzarRef.current() },
          },
          6000,
        );
      }
    } catch {
      setSinConexion(true);
    }
  }, [grande, repo, rifa.id, mil, bloque, avisar]);

  useEffect(() => {
    const t = setInterval(() => void refrescar(), SONDEO_MS);
    return () => clearInterval(t);
  }, [refrescar]);

  const actualizar = async () => {
    setActualizando(true);
    await refrescar();
    setActualizando(false);
  };

  /* --- Elegir --- */

  const alternar = useCallback(
    (celda: Numero) => {
      const n = celda.numero;
      if (seleccionRef.current.includes(n)) {
        vibrarLeve();
        setSeleccion((s) => s.filter((x) => x !== n));
        return;
      }
      if (celda.estado === "reservado") {
        avisar({ texto: `El ${n} está reservado. Si no se paga en ${MINUTOS_RESERVA} minutos, vuelve a estar disponible.` });
        return;
      }
      if (celda.estado === "vendido") {
        avisar({ texto: `El ${n} ya se vendió.` });
        return;
      }
      if (celda.estado === "tuyo") {
        avisar({ texto: `El ${n} ya es tuyo.` });
        return;
      }
      if (seleccionRef.current.length >= MAXIMO_NUMEROS) {
        avisar({ texto: `Puedes elegir hasta ${MAXIMO_NUMEROS} números por compra.` });
        return;
      }
      vibrarLeve();
      setSeleccion((s) => (s.includes(n) || s.length >= MAXIMO_NUMEROS ? s : [...s, n]));
    },
    [avisar],
  );

  const resaltar = useCallback(
    (n: string, desde: number) => {
      setResaltado(n);
      setTimeout(() => setResaltado((r) => (r === n ? null : r)), 2000);
      const fila = Math.floor((Number(n) - desde) / 5);
      const y = fila * (CELDA_ALTO + CELDA_ESPACIO) + Math.floor(fila / 2) * ESPACIO_DECENA;
      setTimeout(() => grilla.current?.scrollTo({ y: Math.max(0, y - CELDA_ALTO), animated: true }), 50);
    },
    [],
  );

  const alAzar = async () => {
    if (seleccionRef.current.length >= MAXIMO_NUMEROS) {
      avisar({ texto: `Puedes elegir hasta ${MAXIMO_NUMEROS} números por compra.` });
      return;
    }
    try {
      const pedidos = await repo.alAzar(rifa.id, Math.min(MAXIMO_NUMEROS, seleccionRef.current.length + 1));
      const n = pedidos.find((x) => !seleccionRef.current.includes(x));
      if (!n) {
        avisar({ texto: "Ya no quedan números disponibles en esta rifa." });
        return;
      }
      vibrarLeve();
      setSeleccion((s) => [...s, n]);
      const i = Number(n);
      await abrirIndice(i);
      resaltar(n, Math.floor(i / CENTENA) * CENTENA);
      avisar({ texto: `Te elegimos el ${n}.`, accion: {
            texto: "Deshacer",
            onPress: () => {
              setSeleccion((s) => s.filter((x) => x !== n));
              setAviso(null);
            },
          },
        }, 5000);
    } catch {
      setSinConexion(true);
    }
  };

  useEffect(() => {
    alAzarRef.current = alAzar;
  });

  /* --- Buscador --- */

  const buscar = useCallback(
    async (texto: string) => {
      const cifras = texto.replace(/\D/g, "");
      if (!cifras) {
        setResultado(null);
        return;
      }
      if (Number(cifras) > total - 1) {
        setResultado({ tipo: "error", texto: `Esta rifa va de ${rangoBoletos(total, rifa.cifras)}.` });
        return;
      }
      try {
        const encontrado = await repo.buscarNumero(rifa.id, cifras);
        const i = Number(encontrado.numero);
        const desde = Math.floor(i / CENTENA) * CENTENA;
        await abrirIndice(i);
        const delBloque = await repo.numeros(rifa.id, rango(desde, CENTENA)).catch(() => []);
        const cercanos = delBloque
          .filter((c) => c.estado === "disponible" && c.numero !== encontrado.numero && !seleccionRef.current.includes(c.numero))
          .sort((a, b) => Math.abs(Number(a.numero) - i) - Math.abs(Number(b.numero) - i))
          .slice(0, 3)
          .map((c) => c.numero)
          .sort();
        setResultado({ tipo: "numero", numero: encontrado, cercanos });
        resaltar(encontrado.numero, desde);
      } catch (e) {
        if (e instanceof ErrorDatos && e.codigo === "rango_invalido") setResultado({ tipo: "error", texto: `Esta rifa va de ${rangoBoletos(total, rifa.cifras)}.` });
        else setSinConexion(true);
      }
    },
    [total, rifa.cifras, rifa.id, repo, abrirIndice, rango, resaltar],
  );

  /* Busca al dejar de escribir (el teclado numérico no siempre tiene «Ir»). */
  useEffect(() => {
    if (!consulta) return;
    const t = setTimeout(() => void buscar(consulta), 600);
    return () => clearTimeout(t);
    // buscar cambia con el bloque abierto; solo debe correr al cambiar lo escrito.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consulta]);

  const elegirNumero = (n: string) => {
    if (seleccionRef.current.includes(n)) return;
    if (seleccionRef.current.length >= MAXIMO_NUMEROS) {
      avisar({ texto: `Puedes elegir hasta ${MAXIMO_NUMEROS} números por compra.` });
      return;
    }
    vibrarLeve();
    setSeleccion((s) => (s.includes(n) || s.length >= MAXIMO_NUMEROS ? s : [...s, n]));
    setConsulta("");
    setResultado(null);
  };

  /* --- Reservar --- */

  const reservar = async (numeros: string[]) => {
    if (numeros.length === 0) return;
    setReservando(true);
    try {
      const r = await repo.reservar(rifa.id, numeros);
      compra.setEnCurso({ rifaId: rifa.id, numeros: r.numeros, vence: r.vence, reservaId: r.id });
      compra.guardarSeleccion(rifa.id, []);
      setSeleccion([]);
      if (app.sesion) {
        router.push(`/compra/${r.id}`);
      } else {
        app.setDespuesDeIngresar(`/compra/${r.id}`);
        router.push("/ingreso");
      }
    } catch (e) {
      if (e instanceof ErrorDatos && e.codigo === "sin_sesion") {
        /* El repositorio no reserva sin sesión: los números esperan apartados aquí hasta que la persona ingrese (C5). */
        compra.setEnCurso({ rifaId: rifa.id, numeros, vence: new Date(Date.now() + DURACION_RESERVA_MS).toISOString(), reservaId: null });
        app.setDespuesDeIngresar(null);
        router.push("/ingreso");
      } else if (e instanceof ErrorDatos && e.codigo === "no_disponible") {
        const detalle = e.detalle as { numeros?: string[] } | undefined;
        const ocupados = detalle?.numeros ?? [];
        const quedan = numeros.filter((n) => !ocupados.includes(n));
        setSeleccion(quedan);
        if (ocupados.length > 0) setConflicto({ ocupados, quedan });
        else avisar({ texto: e.message });
      } else {
        setSinConexion(true);
      }
    } finally {
      setReservando(false);
    }
  };

  /* --- Derivados --- */

  const disponibles = useMemo(() => {
    const fuente = grande ? superiores : centenas;
    if (!fuente) return Math.max(0, rifa.cantidadBoletos - rifa.vendidos - rifa.reservados);
    return fuente.reduce((s, b) => s + b.disponibles, 0);
  }, [grande, superiores, centenas, rifa]);

  const siguiente = useMemo(() => {
    if (!bloque || bloque.hasta >= total - 1) return null;
    const desde = bloque.hasta + 1;
    return { desde, texto: `${numeroBoleto(desde, rifa.cifras)}–${numeroBoleto(Math.min(total - 1, desde + CENTENA - 1), rifa.cifras)}` };
  }, [bloque, total, rifa.cifras]);

  const elegirBloques = grande && mil === null;
  const conTira = !elegirBloques && (centenas?.length ?? 2) > 1;
  const precioTotal = rifa.precioBoleto * seleccion.length;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ResumenRifa rifa={rifa} disponibles={disponibles} />

      {/* Búsqueda y azar */}
      <View style={{ flexDirection: "row", gap: espacio[2], paddingHorizontal: margen, paddingTop: espacio[2] }}>
        <Buscador
          valor={consulta}
          onCambio={(t) => {
            setConsulta(t);
            if (!t) setResultado(null);
          }} onEnviar={() => void buscar(consulta)} cifras={rifa.cifras} error={resultado?.tipo === "error"} />
        <Boton variante="secundario" icono="azar" onPress={() => void alAzar()} style={{ paddingHorizontal: espacio[4] }}>
          Al azar
        </Boton>
      </View>
      {resultado ? <ResultadoBusqueda resultado={resultado} elegidos={seleccion} onElegir={elegirNumero} /> : null}

      {/* Bloque de 1.000 activo (rifas grandes) */}
      {grande && mil ? (
        <Pressable
          onPress={() => {
            setMil(null);
            setBloque(null);
            setCeldas(null);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Bloque ${numeroBoleto(mil.desde, rifa.cifras)} a ${numeroBoleto(mil.hasta, rifa.cifras)}. Cambiar bloque`}
          style={{ flexDirection: "row", alignItems: "center", gap: espacio[2], minHeight: 48, paddingHorizontal: margen, marginTop: espacio[2] }}
        >
          <Icono nombre="atras" tamano={20} />
          <Texto nivel="dato" style={{ flex: 1 }}>{`${numeroBoleto(mil.desde, rifa.cifras)}–${numeroBoleto(mil.hasta, rifa.cifras)}`}</Texto>
          <Texto nivel="pieFuerte" style={{ textDecorationLine: "underline" }}>
            Cambiar bloque
          </Texto>
        </Pressable>
      ) : null}

      {conTira ? <TiraRangos bloques={centenas} activo={bloque?.desde ?? null} cifras={rifa.cifras} onElegir={(desde) => void cargarCeldas(rango(desde, CENTENA))} /> : null}
      {elegirBloques ? null : <Leyenda />}

      {sinConexion ? (
        <View style={{ paddingHorizontal: margen, paddingBottom: espacio[2] }}>
          <Aviso tono="alerta">
            <View style={{ gap: espacio[1], alignItems: "flex-start" }}>
              <Texto>Sin conexión. Los números pueden haber cambiado.</Texto>
              <Boton variante="texto" style={{ paddingHorizontal: 0, minHeight: 32 }} onPress={() => void refrescar()}>
                Reintentar
              </Boton>
            </View>
          </Aviso>
        </View>
      ) : null}
      {aviso ? (
        <View style={{ paddingHorizontal: margen, paddingBottom: espacio[2] }} accessibilityLiveRegion="polite">
          <Aviso>
            <View style={{ gap: espacio[1], alignItems: "flex-start" }}>
              <Texto>{aviso.texto}</Texto>
              {aviso.accion ? (
                <Boton variante="texto" style={{ paddingHorizontal: 0, minHeight: 32 }} onPress={aviso.accion.onPress}>
                  {aviso.accion.texto}
                </Boton>
              ) : null}
            </View>
          </Aviso>
        </View>
      ) : null}

      <View style={{ flex: 1 }}>
        {errorInicial ? (
          <Estado
            icono="alerta"
            titulo="No pudimos cargar los números"
            texto="Revisa tu conexión e inténtalo de nuevo."
            accion={{
              texto: "Reintentar",
              onPress: () => {
                setErrorInicial(false);
                void abrirIndice(0);
              },
              variante: "secundario",
            }}
          />
        ) : elegirBloques ? (
          <ListaBloques bloques={superiores} onElegir={(desde) => void abrirIndice(desde)} />
        ) : (
          <ScrollView
            ref={grilla}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            refreshControl={<RefreshControl refreshing={actualizando} onRefresh={() => void actualizar()} />}
            contentContainerStyle={{ paddingHorizontal: margen, paddingTop: espacio[1], paddingBottom: espacio[5] }}
            style={{ opacity: sinConexion ? 0.5 : 1 }}
          >
            {celdas && bloque && !cargandoCeldas ? (
              <Cuadricula celdas={celdas} seleccion={seleccion} resaltado={resaltado} onTocar={alternar} />
            ) : (
              <CuadriculaCargando />
            )}
            {siguiente && celdas ? (
              <Boton variante="secundario" bloque style={{ marginTop: espacio[4] }} onPress={() => void abrirIndice(siguiente.desde).then(() => grilla.current?.scrollTo({ y: 0, animated: false }))}>
                {`Siguiente bloque: ${siguiente.texto}`}
              </Boton>
            ) : null}
          </ScrollView>
        )}
      </View>

      <ZonaFija
        rifa={rifa}
        seleccion={seleccion}
        total={precioTotal}
        reservando={reservando}
        sinConexion={sinConexion}
        onQuitar={(n) => setSeleccion((s) => s.filter((x) => x !== n))}
        onReservar={() => void reservar(seleccion)}
      />

      <Dialogo
        visible={conflicto !== null}
        titulo="Un número ya no está disponible"
        texto={
          conflicto && conflicto.quedan.length > 0
            ? `El ${listaConY(conflicto.ocupados)} lo reservó otra persona mientras elegías. ¿Quieres reservar solo el ${listaConY(conflicto.quedan)}?`
            : "Tus números ya no están disponibles. Elige otros."
        }
        confirmar={
          conflicto && conflicto.quedan.length > 0
            ? {
                texto: conflicto.quedan.length === 1 ? `Reservar ${conflicto.quedan[0] ?? ""}` : `Reservar ${cantidad(conflicto.quedan.length, "número")}`,
                onPress: () => {
                  const quedan = conflicto.quedan;
                  setConflicto(null);
                  void reservar(quedan);
                },
              }
            : { texto: "Elegir otros", onPress: () => setConflicto(null) }
        }
        cancelar={conflicto && conflicto.quedan.length > 0 ? { texto: "Elegir otro", onPress: () => setConflicto(null) } : undefined}
      />
    </KeyboardAvoidingView>
  );
}

/* ---------- Encabezado: resumen y «Cómo funciona» ---------- */

function BotonComoFunciona() {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <BotonIcono icono="info" etiqueta="Cómo funciona" onPress={() => setAbierta(true)} />
      <Hoja visible={abierta} onCerrar={() => setAbierta(false)} titulo="Cómo funciona">
        <Texto>{`Toca los números que quieras, hasta ${MAXIMO_NUMEROS}.`}</Texto>
        <Texto>{`Al reservar, los guardamos ${MINUTOS_RESERVA} minutos mientras pagas.`}</Texto>
        <Texto>Si no pagas a tiempo, vuelven a estar disponibles para otras personas.</Texto>
        <Leyenda grande />
        <Boton bloque onPress={() => setAbierta(false)}>
          Entendido
        </Boton>
      </Hoja>
    </>
  );
}

function ResumenRifa({ rifa, disponibles }: { rifa: Rifa; disponibles: number }) {
  const tema = useTema();
  return (
    <Pressable
      onPress={() => router.push(`/rifa/${rifa.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${rifa.nombre}. ${pesos(rifa.precioBoleto)}, ${cantidad(rifa.cantidadBoletos, "boleto")}, sorteo ${fecha(rifa.fechaSorteo)}, ${nombreLoteria(rifa.loteria)}. ${miles(disponibles)} disponibles. Ver la rifa`}
      style={{ flexDirection: "row", gap: espacio[3], paddingHorizontal: margen, paddingVertical: espacio[2], borderBottomWidth: 1, borderBottomColor: tema.linea }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Texto nivel="cuerpoFuerte" numberOfLines={1}>
          {rifa.nombre}
        </Texto>
        <Texto nivel="datoPie" tono="2">{`${pesos(rifa.precioBoleto)} · ${cantidad(rifa.cantidadBoletos, "boleto")} · Sorteo ${fecha(rifa.fechaSorteo)} · ${nombreLoteria(rifa.loteria)}`}</Texto>
      </View>
      <View accessibilityLiveRegion="none">
        <IndicadorVivo texto={`${miles(disponibles)} disponibles`} />
      </View>
    </Pressable>
  );
}

/* ---------- Búsqueda ---------- */

function Buscador({ valor, onCambio, onEnviar, cifras, error }: { valor: string; onCambio: (v: string) => void; onEnviar: () => void; cifras: number; error: boolean }) {
  const tema = useTema();
  const ejemplo = numeroBoleto(427, cifras);
  return (
    <View
      style={{
        flex: 1,
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        gap: espacio[2],
        paddingHorizontal: espacio[3],
        borderWidth: error ? 2 : 1,
        borderColor: error ? tema.error : tema.lineaControl,
        borderRadius: radio.s,
      }}
    >
      <Icono nombre="buscar" tamano={20} color={tema.texto2} />
      <TextInput
        value={valor}
        onChangeText={(t) => onCambio(t.replace(/\D/g, ""))}
        onSubmitEditing={onEnviar}
        keyboardType="number-pad"
        returnKeyType="search"
        maxLength={cifras}
        placeholder={`Número, ej.: ${ejemplo}`}
        placeholderTextColor={tema.texto2}
        accessibilityLabel={`Busca un número, por ejemplo ${ejemplo}`}
        style={[estilosTexto.cuerpo, { flex: 1, minWidth: 0, height: 46, color: tema.texto, paddingVertical: 0 }, valor ? { fontFamily: fuente.mono, fontWeight: "500" } : null]}
      />
    </View>
  );
}

function ResultadoBusqueda({ resultado, elegidos, onElegir }: { resultado: Resultado; elegidos: string[]; onElegir: (n: string) => void }) {
  const tema = useTema();
  if (resultado.tipo === "error") {
    return (
      <View style={{ flexDirection: "row", gap: 6, paddingHorizontal: margen, paddingTop: espacio[2] }} accessibilityLiveRegion="polite">
        <Icono nombre="error-circulo" tamano={16} color={tema.error} />
        <Texto nivel="pieFuerte" tono="error">
          {resultado.texto}
        </Texto>
      </View>
    );
  }
  const { numero, cercanos } = resultado;
  const elegido = elegidos.includes(numero.numero);
  const caja = { marginHorizontal: margen, marginTop: espacio[2], padding: 12, gap: espacio[2], borderWidth: 1, borderColor: tema.linea, borderRadius: radio.m };
  if (numero.estado === "disponible" || elegido) {
    return (
      <View style={[caja, { flexDirection: "row", alignItems: "center" }]} accessibilityLiveRegion="polite">
        <Texto style={{ flex: 1 }}>
          <Texto nivel="dato">{numero.numero}</Texto>
          {elegido ? " · Tuyo" : " · Disponible"}
        </Texto>
        {elegido ? null : (
          <Boton variante="secundario" onPress={() => onElegir(numero.numero)} etiqueta={`Elegir el ${numero.numero}`}>
            Elegir
          </Boton>
        )}
      </View>
    );
  }
  const que = numero.estado === "reservado" ? "está reservado" : numero.estado === "tuyo" ? "ya es tuyo" : "ya se vendió";
  return (
    <View style={caja} accessibilityLiveRegion="polite">
      <Texto>
        <Texto nivel="dato">{numero.numero}</Texto>
        {cercanos.length > 0 ? ` ${que}. Cercanos disponibles:` : ` ${que}.`}
      </Texto>
      {cercanos.length > 0 ? (
        <View style={{ flexDirection: "row", gap: espacio[2] }}>
          {cercanos.map((n) => (
            <Pressable
              key={n}
              onPress={() => onElegir(n)}
              accessibilityRole="button"
              accessibilityLabel={`Elegir el ${n}`}
              hitSlop={{ top: 4, bottom: 4 }}
              style={{ height: 40, paddingHorizontal: espacio[4], borderRadius: radio.pildora, borderWidth: 1, borderColor: tema.linea, justifyContent: "center" }}
            >
              <Texto nivel="dato">{n}</Texto>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/* ---------- Tira de rangos y lista de bloques ---------- */

const ANCHO_CHIP = 104;

const TiraRangos = memo(function TiraRangos({
  bloques,
  activo,
  cifras,
  onElegir,
}: {
  bloques: BloqueNumeros[] | null;
  activo: number | null;
  cifras: number;
  onElegir: (desde: number) => void;
}) {
  const tema = useTema();
  const { width } = useWindowDimensions();
  const propio = useRef<ComponentRef<typeof ScrollView>>(null);
  const lista = bloques ?? Array.from({ length: 10 }, (_, i): BloqueNumeros => ({ desde: numeroBoleto(i * CENTENA, cifras), hasta: numeroBoleto(i * CENTENA + 99, cifras), disponibles: -1, reservados: 0, vendidos: 0, tuyos: 0 }));
  const indice = lista.findIndex((b) => Number(b.desde) === activo);

  /* El chip activo se centra al activarse. */
  useEffect(() => {
    if (indice < 0) return;
    const x = indice * (ANCHO_CHIP + espacio[2]) - (width - ANCHO_CHIP) / 2 + margen;
    propio.current?.scrollTo({ x: Math.max(0, x), animated: true });
  }, [indice, width]);

  return (
    <ScrollView
      ref={propio}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: espacio[2], paddingHorizontal: margen, paddingVertical: espacio[2] }}
    >
      {lista.map((b) => {
        const esActivo = Number(b.desde) === activo;
        const c = esActivo ? tema.sobreAccion : tema.texto;
        const conteo = b.disponibles < 0 ? "—" : b.disponibles === 0 ? "Sin disponibles" : `${miles(b.disponibles)} disponibles`;
        return (
          <Pressable
            key={b.desde}
            disabled={b.disponibles < 0}
            onPress={() => onElegir(Number(b.desde))}
            accessibilityRole="button"
            accessibilityState={{ selected: esActivo, disabled: b.disponibles < 0 }}
            accessibilityLabel={`${b.desde} a ${b.hasta}, ${conteo}`}
            style={{ width: ANCHO_CHIP, height: 56, justifyContent: "center", paddingHorizontal: 8, borderRadius: radio.s, borderWidth: 1, borderColor: esActivo ? tema.accion : tema.linea, backgroundColor: esActivo ? tema.accion : tema.fondo }}
          >
            <Texto nivel="dato" style={{ color: c, fontSize: cifras > 4 ? 12 : 14 }} numberOfLines={1}>
              {guion(b)}
            </Texto>
            <Texto nivel="pie" style={{ color: esActivo ? tema.sobreAccion : tema.texto2 }} numberOfLines={1}>
              {conteo}
            </Texto>
          </Pressable>
        );
      })}
    </ScrollView>
  );
});

function ListaBloques({ bloques, onElegir }: { bloques: BloqueNumeros[] | null; onElegir: (desde: number) => void }) {
  const tema = useTema();
  return (
    <ScrollView keyboardDismissMode="on-drag" contentContainerStyle={{ paddingHorizontal: margen, paddingBottom: espacio[5] }}>
      <Texto nivel="pie" tono="2" style={{ paddingVertical: espacio[2] }}>
        Elige un bloque para ver sus números.
      </Texto>
      {bloques
        ? bloques.map((b) => {
            const conteo = b.disponibles === 0 ? "Sin disponibles" : `${miles(b.disponibles)} disponibles`;
            return (
              <Pressable
                key={b.desde}
                onPress={() => onElegir(Number(b.desde))}
                accessibilityRole="button"
                accessibilityLabel={`Bloque ${b.desde} a ${b.hasta}, ${conteo}${b.tuyos > 0 ? `, ${b.tuyos} tuyos` : ""}`}
                style={({ pressed }) => ({ minHeight: 56, flexDirection: "row", alignItems: "center", gap: espacio[3], borderBottomWidth: 1, borderBottomColor: tema.linea, backgroundColor: pressed ? tema.superficie : "transparent" })}
              >
                <Texto nivel="dato" style={{ flex: 1 }}>
                  {guion(b)}
                </Texto>
                <Texto nivel="pie" tono="2">
                  {conteo}
                </Texto>
                <Icono nombre="adelante" tamano={20} color={tema.texto2} />
              </Pressable>
            );
          })
        : Array.from({ length: 8 }, (_, i) => <Esqueleto key={i} alto={40} style={{ marginVertical: 8 }} />)}
    </ScrollView>
  );
}

/* ---------- Leyenda y cuadrícula ---------- */

function Leyenda({ grande }: { grande?: boolean }) {
  const lado = grande ? 24 : 16;
  const items: { estado: EstadoCelda; texto: string }[] = [
    { estado: "disponible", texto: "Disponible" },
    { estado: "reservado", texto: "Reservado" },
    { estado: "vendido", texto: "Vendido" },
    { estado: "elegido", texto: "Tuyo" },
  ];
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: grande ? espacio[4] : espacio[3], paddingHorizontal: grande ? 0 : margen, paddingVertical: espacio[2] }}>
      {items.map((i) => {
        const e = estiloCelda(i.estado);
        return (
          <View key={i.texto} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <View style={{ width: lado, height: lado, borderRadius: 3, backgroundColor: e.fondo, borderWidth: e.borde ? 1 : 0, borderColor: color.neutro[400], borderStyle: e.discontinuo ? "dashed" : "solid" }} />
            <Texto nivel={grande ? "cuerpo" : "pie"}>{i.texto}</Texto>
          </View>
        );
      })}
    </View>
  );
}

function estiloCelda(e: EstadoCelda) {
  switch (e) {
    case "disponible":
      return { fondo: color.papel, borde: true, discontinuo: false, texto: color.tinta, tachado: false };
    case "reservado":
      return { fondo: color.neutro[50], borde: true, discontinuo: true, texto: color.neutro[600], tachado: false };
    case "vendido":
      return { fondo: color.neutro[100], borde: false, discontinuo: false, texto: color.neutro[600], tachado: true };
    default:
      return { fondo: color.tinta, borde: false, discontinuo: false, texto: color.papel, tachado: false };
  }
}

const HABLADO: Record<EstadoCelda, string> = {
  disponible: "disponible",
  reservado: "reservado por otra persona",
  vendido: "vendido",
  tuyo: "ya es tuyo",
  elegido: "elegido por ti",
};

function Cuadricula({ celdas, seleccion, resaltado, onTocar }: { celdas: Numero[]; seleccion: string[]; resaltado: string | null; onTocar: (c: Numero) => void }) {
  const filas: Numero[][] = [];
  for (let i = 0; i < celdas.length; i += 5) filas.push(celdas.slice(i, i + 5));
  return (
    <View accessibilityRole="list">
      {filas.map((fila, i) => (
        <View key={fila[0]?.numero ?? i} style={{ flexDirection: "row", gap: CELDA_ESPACIO, marginBottom: CELDA_ESPACIO + (i % 2 === 1 ? ESPACIO_DECENA : 0) }}>
          {fila.map((c) => (
            <Celda key={c.numero} celda={c} elegida={seleccion.includes(c.numero)} resaltada={resaltado === c.numero} onTocar={onTocar} />
          ))}
          {Array.from({ length: 5 - fila.length }, (_, k) => (
            <View key={`vacia-${k}`} style={{ flex: 1 }} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** Celda de número: 64 × 48 de área táctil. Estados distintos por forma, marca y relleno; el color solo refuerza. */
const Celda = memo(function Celda({ celda, elegida, resaltada, onTocar }: { celda: Numero; elegida: boolean; resaltada: boolean; onTocar: (c: Numero) => void }) {
  const estado: EstadoCelda = elegida ? "elegido" : celda.estado;
  const e = estiloCelda(estado);
  const noDisponible = !elegida && celda.estado !== "disponible";
  return (
    <Pressable
      onPress={() => onTocar(celda)}
      testID={`celda-${celda.numero}`}
      accessibilityRole="button"
      accessibilityLabel={`${celda.numero}, ${HABLADO[estado]}`}
      accessibilityState={{ selected: elegida || celda.estado === "tuyo", disabled: noDisponible }}
      style={{
        flex: 1,
        height: CELDA_ALTO,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: e.fondo,
        borderWidth: resaltada ? 2 : e.borde ? 1 : 0,
        borderColor: resaltada ? color.tinta : color.neutro[400],
        borderStyle: e.discontinuo && !resaltada ? "dashed" : "solid",
        borderTopLeftRadius: 8,
        borderTopRightRadius: 0,
        borderBottomLeftRadius: 8,
        borderBottomRightRadius: 8,
      }}
    >
      <Texto nivel="dato" style={{ color: e.texto, textDecorationLine: e.tachado ? "line-through" : "none" }}>
        {celda.numero}
      </Texto>
      {estado === "reservado" ? (
        <View style={{ position: "absolute", top: 2, right: 2, transform: [{ scale: 0.75 }] }}>
          <Icono nombre="reloj" tamano={16} color={color.neutro[600]} />
        </View>
      ) : null}
      {estado === "elegido" || estado === "tuyo" ? (
        <View style={{ position: "absolute", top: 2, right: 2, transform: [{ scale: 0.75 }] }}>
          <Icono nombre="check" tamano={16} color={color.papel} />
        </View>
      ) : null}
    </Pressable>
  );
});

function CuadriculaCargando() {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Cargando los números">
      {Array.from({ length: 8 }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", gap: CELDA_ESPACIO, marginBottom: CELDA_ESPACIO + (i % 2 === 1 ? ESPACIO_DECENA : 0) }}>
          {Array.from({ length: 5 }, (_, j) => (
            <Esqueleto key={j} alto={CELDA_ALTO} style={{ flex: 1, width: undefined, backgroundColor: color.neutro[50], borderTopRightRadius: 0, borderTopLeftRadius: 8, borderBottomLeftRadius: 8, borderBottomRightRadius: 8 }} />
          ))}
        </View>
      ))}
    </View>
  );
}

function SelectorCargando() {
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: margen, paddingVertical: espacio[2], gap: espacio[2] }}>
        <Esqueleto alto={20} ancho="60%" />
        <Esqueleto alto={14} ancho="90%" />
      </View>
      <View style={{ flexDirection: "row", gap: espacio[2], paddingHorizontal: margen, paddingTop: espacio[2] }}>
        <View style={{ flex: 1 }}>
          <Esqueleto alto={48} />
        </View>
        <Boton variante="secundario" icono="azar" deshabilitado>
          Al azar
        </Boton>
      </View>
      <TiraRangos bloques={null} activo={null} cifras={4} onElegir={() => undefined} />
      <Leyenda />
      <View style={{ flex: 1, paddingHorizontal: margen }}>
        <CuadriculaCargando />
      </View>
      <PieFijo>
        <Texto nivel="pie" tono="2">{`Toca los números que quieras. Al reservar, los guardamos ${MINUTOS_RESERVA} minutos mientras pagas.`}</Texto>
        <FilaTotal cantidadNumeros={0} total={0} deshabilitado onReservar={() => undefined} />
        <LineaResponsable />
      </PieFijo>
    </View>
  );
}

/* ---------- Zona fija inferior ---------- */

function ZonaFija({
  rifa,
  seleccion,
  total,
  reservando,
  sinConexion,
  onQuitar,
  onReservar,
}: {
  rifa: Rifa;
  seleccion: string[];
  total: number;
  reservando: boolean;
  sinConexion: boolean;
  onQuitar: (n: string) => void;
  onReservar: () => void;
}) {
  return (
    <PieFijo>
      {seleccion.length === 0 ? (
        <Texto nivel="pie" tono="2">{`Toca los números que quieras. Al reservar, los guardamos ${MINUTOS_RESERVA} minutos mientras pagas.`}</Texto>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
          <Texto nivel="pie" tono="2">
            Tus números
          </Texto>
          <ScrollView horizontal style={{ flexGrow: 0, flexShrink: 0 }} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio[2], paddingVertical: 6 }}>
            {[...seleccion].sort().map((n) => (
              <ChipNumero key={n} numero={n} onQuitar={() => onQuitar(n)} />
            ))}
          </ScrollView>
        </View>
      )}
      {sinConexion ? (
        <Texto nivel="pie" tono="2">
          Necesitas conexión para reservar.
        </Texto>
      ) : null}
      <FilaTotal
        cantidadNumeros={seleccion.length}
        total={total}
        deshabilitado={seleccion.length === 0 || sinConexion}
        cargando={reservando}
        onReservar={onReservar}
        etiqueta={`Reservar ${cantidad(seleccion.length, "número")} por ${pesos(total)} de ${rifa.nombre}`}
      />
      <LineaResponsable />
    </PieFijo>
  );
}

function FilaTotal({ cantidadNumeros, total, deshabilitado, cargando, onReservar, etiqueta }: { cantidadNumeros: number; total: number; deshabilitado: boolean; cargando?: boolean; onReservar: () => void; etiqueta?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[4] }}>
      <View style={{ flex: 1 }} accessible accessibilityLiveRegion="polite" accessibilityLabel={`${cantidad(cantidadNumeros, "número")}, ${pesos(total)}`}>
        <Texto nivel="pie" tono="2">
          {cantidad(cantidadNumeros, "número")}
        </Texto>
        <Texto style={{ fontFamily: fuente.mono, fontWeight: "500", fontSize: 20, lineHeight: 25 }}>{pesos(total)}</Texto>
      </View>
      <Boton variante="compra" deshabilitado={deshabilitado} cargando={cargando} onPress={onReservar} style={{ width: 171 }} etiqueta={etiqueta}>
        Reservar
      </Boton>
    </View>
  );
}
