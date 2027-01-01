/**
 * C4 · Selector de números. El tamaño de la rifa no es fijo (puede ir de 0000 a 99999):
 * - Hasta 1.000 números: cuadrícula por bloques de 100 con la tira de rangos (un solo bloque si son 100 o menos).
 * - Más de 1.000: primero se elige el bloque de 1.000, luego la tira de centenas y la cuadrícula.
 * La disponibilidad se pide por bloques (`repo.bloques`, `repo.numeros` de a 100), nunca la rifa entera.
 * Buscador y «Al azar» siempre a la mano; lo elegido y la reserva, en el dock. Máximo `MAXIMO_NUMEROS` por compra.
 */
import {
  cantidad,
  cuantosPremios,
  DURACION_RESERVA_MS,
  ErrorDatos,
  esCombo,
  MAXIMO_NUMEROS,
  miles,
  minimoDe,
  numeroBoleto,
  pesos,
  rangoBoletos,
  type BloqueNumeros,
  type EstadoNumero,
  type Numero,
  type RangoNumeros,
  type Rifa,
} from "@clover/datos-compradores";
import { CeldaNumero, Entrada, esperarCapas, LeyendaNumeros, Notificacion, NumerosElegidos, useReducirMovimiento, type EstadoNumero as EstadoVisual } from "@clover/ui-movil";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Pressable, RefreshControl, ScrollView, useWindowDimensions, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Aviso, Boton, BotonIcono, Cabecera, Dock, Enlace, ErrorCarga, Esqueleto, Hoja, Icono, LineaResponsable, Pantalla, Tarjeta, Texto, useHuecoInferior, useTema } from "@/locales";
import { SinTraducir } from "@/idiomas";
import { volverAtras } from "@/navegacion/volver";
import { color, esquina, espacio, estiloFamilia, margen, sombra } from "@/tema";
import { HojaMinimo } from "../compra2026/minimo";
import { AlAzarConMinimo, ComoElegir, NumeroDeCombo, UltimosNumeros, type ModoNumeros } from "../compra2026/numeros";
import { DialogoConflicto, TaparCabecera, useReservar, type ConflictoReserva } from "../compra2026/reservar";
import { CompraCerca } from "../control/enCompra";
import { compra } from "./comun/compra";
import { disponiblesDe, listaConY, vibrarLeve } from "./comun/piezas";

const CENTENA = 100;
const MIL = 1000;
const MINUTOS_RESERVA = Math.round(DURACION_RESERVA_MS / 60000);
const CELDA_ALTO = 48;
const CELDA_ESPACIO = 8;

/** El estado del repositorio, con el nombre que usa la celda compartida. */
const VISUAL: Record<EstadoNumero, EstadoVisual> = { disponible: "libre", reservado: "reservado", vendido: "vendido", tuyo: "tuyo" };
/** Tuyo pero sin pagar: se ve como lo reservado, no como lo que ya compraste. */
const visual = (n: Numero): EstadoVisual => (n.reservaId ? "reservado" : VISUAL[n.estado]);
const HABLADO: Record<EstadoNumero, string> = { disponible: "disponible", reservado: "reservado por otra persona", vendido: "vendido", tuyo: "ya es tuyo" };
const hablado = (n: Numero) => (n.reservaId ? "guardado para ti, falta pagarlo" : HABLADO[n.estado]);
const irAPagar = (reservaId: string) => router.push(`/compra/${reservaId}`);
interface AvisoC4 {
  texto: string;
  accion?: { texto: string; onPress: () => void };
}
type Resultado = { tipo: "error"; texto: string } | { tipo: "numero"; numero: Numero; cercanos: string[] };

export default function C4Numeros() {
  const { rifaId, numeros: preelegidos, modo: modoPedido, cantidad: cantidadPedida } = useLocalSearchParams<{ rifaId: string; numeros?: string; modo?: string; cantidad?: string }>();
  const carga = useCarga((r) => r.rifa(rifaId), [rifaId]);
  const rifa = carga.estado === "listo" ? carga.datos.rifa : null;
  /* Si viene con números o pide elegirlos, empieza en la cuadrícula. */
  const [modo, setModo] = useState<ModoNumeros>(preelegidos || modoPedido === "mano" ? "mano" : "azar");
  const [verTodos, setVerTodos] = useState(false);
  /* Los preelegidos valen al entrar; después manda la selección guardada. */
  const [cambioModo, setCambioModo] = useState(false);

  const libres = rifa ? disponiblesDe(rifa) : 0;
  const minimo = rifa ? minimoDe(rifa, libres) : 1;
  const ultimos = rifa !== null && (rifa.compraMinima ?? 1) > 1 && libres > 0 && minimo === 1;
  const unCombo = rifa !== null && esCombo(rifa) && rifa.cantidadBoletos > MIL && minimo === 1 && !verTodos && (preelegidos ?? "").split(",").filter(Boolean).length < 2;
  const cambiarModo = (m: ModoNumeros) => {
    setCambioModo(true);
    setModo(m);
  };
  const pedida = Number(cantidadPedida);
  const [tapada, setTapada] = useState(false);

  return (
    <TaparCabecera.Provider value={setTapada}>
      <Pantalla sinZonaInferior testID="c4">
        {tapada ? null : (
          <Cabecera
            titulo={unCombo ? "Elige tu número" : "Elige tus números"}
            subtitulo={rifa ? `${esCombo(rifa) ? `Combo de ${cuantosPremios(rifa)} premios` : rifa.nombre} · ${pesos(rifa.precioBoleto, rifa.moneda)}` : undefined}
            onAtras={() => (verTodos ? setVerTodos(false) : volverAtras())}
            acciones={rifa && minimo > 1 ? <BotonPorQueMinimo rifa={rifa} /> : <BotonComoFunciona />}
          />
        )}
        {carga.estado === "error" ? (
          <ErrorCarga onReintentar={carga.reintentar} />
        ) : !rifa ? (
          <SelectorCargando />
        ) : ultimos ? (
          <UltimosNumeros rifa={rifa} libres={libres} />
        ) : unCombo ? (
          <NumeroDeCombo rifa={rifa} libres={libres} inicial={preelegidos || undefined} onVerTodos={() => setVerTodos(true)} />
        ) : minimo > 1 && modo === "azar" ? (
          <AlAzarConMinimo rifa={rifa} minimo={minimo} libres={libres} cantidadInicial={pedida > 0 ? Math.floor(pedida) : undefined} onModo={cambiarModo} />
        ) : (
          <Selector rifa={rifa} minimo={minimo} preelegidos={cambioModo || verTodos ? undefined : preelegidos} onModo={minimo > 1 ? cambiarModo : undefined} />
        )}
      </Pantalla>
    </TaparCabecera.Provider>
  );
}

function BotonPorQueMinimo({ rifa }: { rifa: Rifa }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <BotonIcono variante="relleno" icono="info" etiqueta="Por qué hay un mínimo" onPress={() => setAbierta(true)} />
      <HojaMinimo rifa={rifa} visible={abierta} onCerrar={() => setAbierta(false)} />
    </>
  );
}

/* ---------- Selector ---------- */

/** Los números en una hoja sobre el en vivo, que sigue. */
export interface HojaSobreVivo {
  abierta: boolean;
  alAbrir: () => void;
  alCerrar: () => void;
  /** La franja legal, que no se oculta nunca. */
  legal: string;
}

export function Selector({ rifa, preelegidos, minimo, onModo, sobreVivo }: { rifa: Rifa; preelegidos?: string; minimo: number; /** Con compra mínima: volver a «Al azar». */ onModo?: (m: ModoNumeros) => void; sobreVivo?: HojaSobreVivo }) {
  const repo = useRepositorio();
  const columnas = sobreVivo ? 4 : 5;
  const { width } = useWindowDimensions();
  const grande = rifa.cantidadBoletos > MIL;
  const total = rifa.cantidadBoletos;
  const rango = useCallback((desde: number, tam: number): RangoNumeros => ({ desde, hasta: Math.min(total - 1, desde + tam - 1) }), [total]);

  /* Se lee antes de que el efecto de abajo guarde la selección vacía del inicio. */
  const [guardada] = useState(() => compra.seleccion(rifa.id));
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
  const [conflicto, setConflicto] = useState<ConflictoReserva | null>(null);

  const grilla = useRef<ComponentRef<typeof ScrollView>>(null);
  /** En la hoja, dónde empieza la cuadrícula. */
  const altoGrilla = useRef(0);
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

  /** En la hoja: la cierra antes de ir a otra pantalla, para que no quede tapándola. */
  const salir = async () => {
    sobreVivo?.alCerrar();
    await esperarCapas();
  };
  const irAPagarRef = useRef(irAPagar);
  useEffect(() => {
    irAPagarRef.current = sobreVivo ? (id: string) => void salir().then(() => irAPagar(id)) : irAPagar;
  });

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
        const pedidos = (preelegidos ? preelegidos.split(",") : guardada).filter(Boolean);
        const validos: string[] = [];
        const lista = pedidos.slice(0, MAXIMO_NUMEROS);
        /* Pueden ser hasta 100: se consultan de a diez. */
        for (let i = 0; i < lista.length; i += 10) {
          const tanda = await Promise.all(lista.slice(i, i + 10).map((n) => repo.buscarNumero(rifa.id, n).catch(() => null)));
          for (const r of tanda) if (r?.estado === "disponible") validos.push(r.numero);
        }
        if (!vivo) return;
        setSeleccion(validos);
        const primero = validos[0];
        if (primero !== undefined) await abrirIndice(Number(primero));
        else if (!grande) {
          /* Empieza donde todavía hay: en una rifa muy vendida, las primeras centenas no tienen libres. */
          const cen = await repo.bloques(rifa.id).catch(() => null);
          if (!vivo) return;
          const conLibres = cen?.find((b) => b.disponibles > 0);
          if (cen && conLibres) {
            setCentenas(cen);
            await cargarCeldas(rango(Number(conLibres.desde), CENTENA));
          } else await abrirIndice(0);
        }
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
      const [sup, cen, cel] = await Promise.all([
        grande ? repo.bloques(rifa.id, undefined, MIL) : Promise.resolve(null),
        mil ? repo.bloques(rifa.id, grande ? mil : undefined, grande ? CENTENA : undefined) : Promise.resolve(null),
        bloque ? repo.numeros(rifa.id, bloque) : Promise.resolve(null),
      ]);
      /* Los del bloque abierto ya vienen en `cel`; solo se preguntan los demás. */
      const abiertos = new Map((cel ?? []).map((c) => [c.numero, c]));
      const mios = await Promise.all(seleccionRef.current.map((n) => abiertos.get(n) ?? repo.buscarNumero(rifa.id, n)));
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

  /* Los números se releen solo cuando cambió algo; mientras tanto se pregunta por los conteos, que pesan nada. */
  const enPantalla = useIsFocused();
  const enFoco = enPantalla && (sobreVivo?.abierta ?? true);
  const versionRef = useRef<number | null>(null);
  const refrescarRef = useRef(refrescar);
  useEffect(() => {
    refrescarRef.current = refrescar;
  });
  useEffect(() => {
    if (!enFoco) return;
    return repo.suscribirConteos(
      rifa.id,
      (c) => {
        // También al volver a la pantalla, si algo cambió mientras no estaba a la vista.
        if (versionRef.current !== null && versionRef.current !== c.version) void refrescarRef.current();
        versionRef.current = c.version;
        setSinConexion(false);
      },
      () => setSinConexion(true),
    );
  }, [repo, rifa.id, enFoco]);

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
      if (celda.reservaId) {
        const suya = celda.reservaId;
        avisar({ texto: `El ${n} está guardado para ti. Falta pagarlo.`, accion: { texto: "Ir a pagar", onPress: () => irAPagarRef.current(suya) } }, 6000);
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
      const fila = Math.floor((Number(n) - desde) / columnas);
      const y = altoGrilla.current + fila * (CELDA_ALTO + CELDA_ESPACIO);
      setTimeout(() => grilla.current?.scrollTo({ y: Math.max(0, y - CELDA_ALTO), animated: true }), 50);
    },
    [columnas],
  );

  const alAzar = async () => {
    if (seleccionRef.current.length >= MAXIMO_NUMEROS) {
      avisar({ texto: `Puedes elegir hasta ${MAXIMO_NUMEROS} números por compra.` });
      return;
    }
    try {
      const [n] = await repo.alAzar(rifa.id, 1, seleccionRef.current);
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

  /** Con compra mínima: completa al azar sin tocar los que ya están. */
  const completar = async (base: string[]) => {
    try {
      /* Los que se acaban de ir tampoco: el servidor los excluye, pero la lista puede venir de antes. */
      const nuevos = await repo.alAzar(rifa.id, minimo - base.length, [...base, ...(conflicto?.ocupados ?? [])]);
      vibrarLeve();
      setSeleccion([...base, ...nuevos]);
      avisar({ texto: nuevos.length > 6 ? `Te elegimos ${nuevos.length} números al azar.` : nuevos.length > 0 ? `Te elegimos el ${listaConY(nuevos)}.` : "Ya no quedan números disponibles en esta rifa." });
    } catch {
      setSinConexion(true);
    }
  };

  /* --- Reservar --- */

  const { reservar, reservando, pantalla, hoja } = useReservar(rifa, {
    alReservar: () => setSeleccion([]),
    alConflicto: (c) => {
      sobreVivo?.alAbrir();
      setSeleccion(c.quedan);
      setConflicto(c);
      void refrescar();
    },
    alAvisar: (texto) => {
      sobreVivo?.alAbrir();
      avisar({ texto }, 6000);
    },
    alPerderConexion: () => {
      sobreVivo?.alAbrir();
      setSinConexion(true);
    },
    ...(sobreVivo ? { alSalir: salir } : {}),
  });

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
  const hueco = useHuecoInferior();
  const n = seleccion.length;
  const faltan = Math.max(0, minimo - n);
  /* Hasta diez puestos caben a la vista en el dock; con más, van en fichas. */
  const conPuestos = minimo > 1 && minimo <= 10 && (n > 0 || !elegirBloques) && n <= 10;

  const campoBuscar = (
    <Entrada
      tipo="buscar"
      etiqueta={sobreVivo ? "Busca un número" : `Busca un número, por ejemplo ${numeroBoleto(427, rifa.cifras)}`}
      marcador={sobreVivo ? "Busca un número" : `Número, ej.: ${numeroBoleto(427, rifa.cifras)}`}
      valor={consulta}
      alCambiar={(v) => {
        const cifras = v.replace(/\D/g, "");
        setConsulta(cifras);
        if (!cifras) setResultado(null);
      }}
      onSubmitEditing={() => void buscar(consulta)}
      keyboardType="number-pad"
      maxLength={rifa.cifras}
      style={sobreVivo ? undefined : { flex: 1 }}
    />
  );
  const sinRed = sinConexion ? (
    <Aviso tono="alerta">
      <View style={{ gap: espacio[2] }}>
        <Texto>Sin conexión. Los números pueden haber cambiado.</Texto>
        <Enlace onPress={() => void refrescar()}>Reintentar</Enlace>
      </View>
    </Aviso>
  ) : null;
  const encontrado = resultado ? <ResultadoBusqueda resultado={resultado} elegidos={seleccion} onElegir={elegirNumero} onPagar={(id) => irAPagarRef.current(id)} /> : null;
  const cambiarMil =
    grande && mil ? (
      <Pressable
        onPress={() => {
          setMil(null);
          setBloque(null);
          setCeldas(null);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Bloque ${numeroBoleto(mil.desde, rifa.cifras)} a ${numeroBoleto(mil.hasta, rifa.cifras)}. Cambiar bloque`}
        style={{ flexDirection: "row", alignItems: "center", gap: espacio[2], minHeight: 48 }}
      >
        <Icono nombre="atras" tamano={20} />
        <Texto nivel="h3" style={{ flex: 1 }}>{`${numeroBoleto(mil.desde, rifa.cifras)} al ${numeroBoleto(mil.hasta, rifa.cifras)}`}</Texto>
        <Texto nivel="pieFuerte" tono="verde" style={{ textDecorationLine: "underline" }}>
          Cambiar bloque
        </Texto>
      </Pressable>
    ) : null;
  const tira = conTira ? <TiraRangos enHoja={Boolean(sobreVivo)} bloques={centenas} activo={bloque?.desde ?? null} cifras={rifa.cifras} onElegir={(desde) => void cargarCeldas(rango(desde, CENTENA))} /> : null;
  const cuadricula = celdas && bloque && !cargandoCeldas ? <Cuadricula celdas={celdas} columnas={columnas} seleccion={seleccion} resaltado={resaltado} onTocar={alternar} /> : <CuadriculaCargando columnas={columnas} />;
  const notificacion = aviso ? (
    <Notificacion
      icono="info"
      accion={
        aviso.accion ? (
          <Boton variante="texto" compacto onPress={aviso.accion.onPress}>
            {aviso.accion.texto}
          </Boton>
        ) : undefined
      }
    >
      {aviso.texto}
    </Notificacion>
  ) : null;
  const botonAzar = (
    <Boton bloque={!sobreVivo} icono="azar" deshabilitado={sinConexion} onPress={() => void completar(seleccionRef.current)} etiqueta={n === 0 ? `Dame ${minimo} números al azar` : `Completar al azar los ${faltan} que faltan`}>
      {n === 0 ? `Dame ${minimo} al azar` : "Completar al azar"}
    </Boton>
  );
  const dialogoConflicto = (
    <DialogoConflicto
      conflicto={conflicto}
      minimo={minimo}
      onReservar={(quedan) => {
        setConflicto(null);
        void reservar(quedan);
      }}
      onCompletar={(quedan) => {
        setConflicto(null);
        void completar(quedan);
      }}
      onCerrar={() => setConflicto(null)}
    />
  );
  const reintentarInicio = () => {
    setErrorInicial(false);
    void abrirIndice(0);
  };

  if (sobreVivo)
    return (
      <>
        <Hoja
          sobreVideo
          visible={sobreVivo.abierta}
          onCerrar={sobreVivo.alCerrar}
          titulo="Elige tu boleto"
          lista={grilla}
          testID="elegir-boleto"
          acciones={
            <>
              {notificacion}
              <CompraCerca total={rifa.precioBoleto * n} moneda={rifa.moneda} />
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: espacio[2] }}>
                <View accessible accessibilityLiveRegion="polite">
                  <Texto nivel="pie" tono="2">
                    {n === 0 && minimo > 1 ? `Desde ${minimo} boletos` : cantidad(n, "boleto")}
                  </Texto>
                  <Texto style={[estiloFamilia(800, "marca"), width < 360 ? { fontSize: 22, lineHeight: 28, letterSpacing: -0.8 } : { fontSize: 28, lineHeight: 32, letterSpacing: -1.1 }]}>{pesos(rifa.precioBoleto * n, rifa.moneda)}</Texto>
                </View>
                {faltan > 0 && minimo > 1 ? (
                  botonAzar
                ) : (
                  <Boton variante="compra" deshabilitado={n === 0 || sinConexion} cargando={reservando} onPress={() => void reservar(seleccion)}>
                    Seguir al pago
                  </Boton>
                )}
              </View>
              <Texto nivel="rotulo" tono="2">
                {sobreVivo.legal}
              </Texto>
            </>
          }
        >
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            <SinTraducir>
              <Texto nivel="pie" tono="2">{`${rifa.nombre} · `}</Texto>
            </SinTraducir>
            <Texto nivel="pie" tono="2">{`${miles(disponibles)} disponibles`}</Texto>
          </View>
          {campoBuscar}
          {encontrado}
          {sinRed}
          {errorInicial ? (
            <ErrorCarga onReintentar={reintentarInicio} />
          ) : elegirBloques ? (
            <ListaBloques bloques={superiores} disponibles={disponibles} onElegir={(desde) => void abrirIndice(desde)} />
          ) : (
            <>
              {cambiarMil}
              {tira ? <View style={{ marginHorizontal: -margen, marginVertical: -espacio[3] }}>{tira}</View> : null}
              <View onLayout={(e) => (altoGrilla.current = e.nativeEvent.layout.y)}>{cuadricula}</View>
            </>
          )}
          {dialogoConflicto}
        </Hoja>
        {pantalla}
        {hoja}
      </>
    );

  if (pantalla) return pantalla;
  return (
    <View style={{ flex: 1 }}>
      {onModo && (elegirBloques || !grande) ? (
        <View style={{ paddingHorizontal: margen, paddingTop: espacio[1], paddingBottom: espacio[2] }}>
          <ComoElegir modo="mano" onCambio={onModo} />
        </View>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2], paddingHorizontal: margen, paddingTop: espacio[1] }}>
        {campoBuscar}
        <Boton variante="suave" compacto icono="azar" onPress={() => void alAzar()} style={{ minHeight: 48 }}>
          Al azar
        </Boton>
      </View>

      <ScrollView
        ref={grilla}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        stickyHeaderIndices={conTira ? [1] : undefined}
        refreshControl={<RefreshControl refreshing={actualizando} onRefresh={() => void actualizar()} />}
        contentContainerStyle={{ paddingBottom: hueco + espacio[6] }}
      >
        <View style={{ paddingHorizontal: margen, gap: espacio[3], paddingTop: espacio[3] }}>
          {encontrado}
          {sinRed}
          {cambiarMil}
        </View>

        {tira ?? <View />}

        <View style={{ paddingHorizontal: margen, gap: espacio[4], opacity: sinConexion ? 0.5 : 1 }}>
          {errorInicial ? (
            <ErrorCarga onReintentar={reintentarInicio} />
          ) : elegirBloques ? (
            <ListaBloques bloques={superiores} disponibles={disponibles} onElegir={(desde) => void abrirIndice(desde)} />
          ) : (
            <>
              <Leyenda />
              {cuadricula}
              {siguiente && celdas ? (
                <Boton
                  variante="secundario"
                  bloque
                  etiqueta={`Ver los siguientes, ${siguiente.texto}`}
                  onPress={() => void abrirIndice(siguiente.desde).then(() => grilla.current?.scrollTo({ y: 0, animated: false }))}
                >
                  Ver los siguientes
                </Boton>
              ) : null}
            </>
          )}
          <LineaResponsable />
        </View>
      </ScrollView>

      {notificacion ? (
        <View pointerEvents="box-none" style={{ position: "absolute", left: margen, right: margen, bottom: hueco + espacio[3] }}>
          {notificacion}
        </View>
      ) : null}

      <Dock
        fichas={conPuestos ? undefined : [...seleccion].sort().map((x) => ({ clave: x, texto: x }))}
        alQuitarFicha={(x) => setSeleccion((s) => s.filter((y) => y !== x))}
        encima={<CompraCerca total={rifa.precioBoleto * n} moneda={rifa.moneda} />}
        nota={
          sinConexion
            ? "Necesitas conexión para reservar."
            : conPuestos
              ? undefined
              : n === 0
                ? minimo > 1
                  ? `Toca al menos ${minimo} números`
                  : "Toca los números que quieras"
                : faltan > 0
                  ? `Llevas ${n} de ${minimo}`
                  : `Guardamos ${MINUTOS_RESERVA} min`
        }
      >
        {/* Con los puestos encima, el botón va abajo y a todo el ancho: un solo hijo para que el dock no los ponga en fila. */}
        <View style={{ alignSelf: "stretch", flexGrow: 1, gap: espacio[3] }}>
          {conPuestos ? <NumerosElegidos numeros={[...seleccion].sort()} minimo={minimo} alQuitar={(x) => setSeleccion((s) => s.filter((y) => y !== x))} /> : null}
          {faltan > 0 && minimo > 1 ? (
            botonAzar
          ) : (
            <Boton
              bloque
              variante="compra"
              deshabilitado={n === 0 || sinConexion}
              cargando={reservando}
              onPress={() => void reservar(seleccion)}
              dato={n > 0 ? pesos(rifa.precioBoleto * n, rifa.moneda) : undefined}
              etiqueta={n > 0 ? `Reservar ${cantidad(n, "número")} por ${pesos(rifa.precioBoleto * n, rifa.moneda)} de ${rifa.nombre}` : "Reservar. Elige al menos un número"}
            >
              {n > 0 ? `Reservar ${n}` : "Reservar"}
            </Boton>
          )}
        </View>
      </Dock>

      {dialogoConflicto}
      {hoja}
    </View>
  );
}

/* ---------- «Cómo funciona» ---------- */

function BotonComoFunciona() {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <BotonIcono variante="relleno" icono="info" etiqueta="Cómo funciona" onPress={() => setAbierta(true)} />
      <Hoja
        visible={abierta}
        onCerrar={() => setAbierta(false)}
        titulo="Cómo funciona"
        acciones={
          <Boton bloque onPress={() => setAbierta(false)}>
            Entendido
          </Boton>
        }
      >
        <Texto>{`Toca los números que quieras, hasta ${MAXIMO_NUMEROS}.`}</Texto>
        <Texto>{`Al reservar, los guardamos ${MINUTOS_RESERVA} minutos mientras pagas.`}</Texto>
        <Texto>Si no pagas a tiempo, vuelven a estar disponibles para otras personas.</Texto>
        <Leyenda />
      </Hoja>
    </>
  );
}

/* ---------- Búsqueda ---------- */

function ResultadoBusqueda({ resultado, elegidos, onElegir, onPagar }: { resultado: Resultado; elegidos: string[]; onElegir: (n: string) => void; onPagar: (reservaId: string) => void }) {
  const reducir = useReducirMovimiento();
  if (resultado.tipo === "error") return <Aviso tono="alerta">{resultado.texto}</Aviso>;
  const { numero, cercanos } = resultado;
  const elegido = elegidos.includes(numero.numero);
  const libre = numero.estado === "disponible" || elegido;
  const que = elegido ? "Ya lo elegiste" : numero.reservaId ? "Guardado para ti, falta pagarlo" : libre ? "Está disponible" : numero.estado === "reservado" ? "Está reservado" : numero.estado === "tuyo" ? "Ya es tuyo" : "Ya se vendió";
  return (
    <Tarjeta style={{ gap: espacio[3] }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }} accessibilityLiveRegion="polite">
        <CeldaNumero reducir={reducir} estatico numero={numero.numero} estado={elegido ? "seleccionado" : visual(numero)} ancho={72} />
        <View style={{ flex: 1 }}>
          <Texto nivel="cuerpoFuerte">{que}</Texto>
          {!libre && cercanos.length > 0 ? (
            <Texto nivel="pie" tono="2">
              Estos son los más parecidos
            </Texto>
          ) : null}
        </View>
        {libre && !elegido ? (
          <Boton compacto onPress={() => onElegir(numero.numero)} etiqueta={`Elegir el ${numero.numero}`}>
            Elegir
          </Boton>
        ) : numero.reservaId && !elegido ? (
          <Boton compacto onPress={() => onPagar(numero.reservaId ?? "")}>
            Ir a pagar
          </Boton>
        ) : null}
      </View>
      {!libre && cercanos.length > 0 ? (
        <View style={{ flexDirection: "row", gap: espacio[2] }}>
          {cercanos.map((c) => (
            <View key={c} style={{ flex: 1 }}>
              <CeldaNumero reducir={reducir} numero={c} estado="libre" etiqueta={`Elegir el ${c}`} onPress={() => onElegir(c)} />
            </View>
          ))}
        </View>
      ) : null}
    </Tarjeta>
  );
}

/* ---------- Tira de rangos y bloques ---------- */

const TiraRangos = memo(function TiraRangos({ bloques, activo, cifras, onElegir, enHoja }: { /** Sobre el blanco de la hoja, sin su propio fondo. */ enHoja: boolean; bloques: BloqueNumeros[] | null; activo: number | null; cifras: number; onElegir: (desde: number) => void }) {
  const tema = useTema();
  const { width } = useWindowDimensions();
  const ancho = cifras > 4 ? 132 : 116;
  const propio = useRef<ComponentRef<typeof ScrollView>>(null);
  const lista = bloques ?? Array.from({ length: 10 }, (_, i): BloqueNumeros => ({ desde: numeroBoleto(i * CENTENA, cifras), hasta: numeroBoleto(i * CENTENA + 99, cifras), disponibles: -1, reservados: 0, vendidos: 0, tuyos: 0 }));
  const indice = lista.findIndex((b) => Number(b.desde) === activo);

  /* La losa activa se centra al activarse. */
  useEffect(() => {
    if (indice < 0) return;
    propio.current?.scrollTo({ x: Math.max(0, indice * (ancho + espacio[2]) - (width - ancho) / 2 + margen), animated: true });
  }, [indice, width, ancho]);

  return (
    <View style={{ backgroundColor: enHoja ? "transparent" : tema.pagina }}>
      <ScrollView ref={propio} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: espacio[2], paddingHorizontal: margen, paddingVertical: espacio[3] }}>
        {lista.map((b) => {
          const esActivo = Number(b.desde) === activo;
          return (
            <Pressable
              key={b.desde}
              disabled={b.disponibles < 0}
              onPress={() => onElegir(Number(b.desde))}
              accessibilityRole="button"
              accessibilityState={{ selected: esActivo, disabled: b.disponibles < 0 }}
              accessibilityLabel={`${b.desde} a ${b.hasta}, ${conteo(b)}`}
              style={({ pressed }) => [
                { width: ancho, minHeight: 60, justifyContent: "center", gap: 1, paddingHorizontal: 14, backgroundColor: esActivo ? tema.accion : tema.superficieElevada, opacity: pressed ? 0.8 : 1 },
                esquina.celda,
                esActivo ? null : sombra.tarjeta,
              ]}
            >
              <Texto nivel="dato" style={{ fontSize: 14, color: esActivo ? tema.sobreAccion : tema.texto }} numberOfLines={1}>
                {`${b.desde}–${b.hasta}`}
              </Texto>
              <Texto nivel="datoPie" style={{ color: esActivo ? color.energia : tema.textoTerciario }} numberOfLines={1}>
                {b.disponibles < 0 ? "—" : conteo(b)}
              </Texto>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
});

const conteo = (b: BloqueNumeros): string => (b.disponibles <= 0 ? "Sin libres" : b.disponibles === 1 ? "1 libre" : `${miles(b.disponibles)} libres`);

/** Rifas de más de 1.000 números: bloques de mil en dos columnas. */
function ListaBloques({ bloques, disponibles, onElegir }: { bloques: BloqueNumeros[] | null; disponibles: number; onElegir: (desde: number) => void }) {
  return (
    <View style={{ gap: espacio[4], paddingTop: espacio[2] }}>
      <View style={{ gap: 2 }}>
        <Texto nivel="h2">{`${miles(disponibles)} disponibles`}</Texto>
        <Texto nivel="pie" tono="2">
          Escribe tu número o entra a un bloque.
        </Texto>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {bloques
          ? bloques.map((b) => (
              <Tarjeta
                key={b.desde}
                onPress={() => onElegir(Number(b.desde))}
                etiqueta={`Bloque ${b.desde} a ${b.hasta}, ${conteo(b)}${b.tuyos > 0 ? `, ${b.tuyos} tuyos` : ""}`}
                style={{ flexBasis: "47%", flexGrow: 1, gap: 1 }}
              >
                <Texto nivel="h2">{b.desde}</Texto>
                <Texto nivel="pie" tono="2">{`al ${b.hasta}`}</Texto>
                <Texto nivel="pieFuerte" tono="verde" style={{ marginTop: 6 }}>
                  {conteo(b)}
                </Texto>
              </Tarjeta>
            ))
          : Array.from({ length: 8 }, (_, i) => (
              <View key={i} style={{ flexBasis: "47%", flexGrow: 1 }}>
                <Esqueleto alto={104} />
              </View>
            ))}
      </View>
    </View>
  );
}

/* ---------- Leyenda y cuadrícula ---------- */

const Leyenda = () => (
  <LeyendaNumeros
    items={[
      { estado: "libre", texto: "Libre" },
      { estado: "seleccionado", texto: "Elegido" },
      { estado: "reservado", texto: "Reservado" },
      { estado: "vendido", texto: "Vendido" },
      { estado: "tuyo", texto: "Tuyo" },
    ]}
  />
);

function Cuadricula({ celdas, columnas, seleccion, resaltado, onTocar }: { celdas: Numero[]; columnas: number; seleccion: string[]; resaltado: string | null; onTocar: (c: Numero) => void }) {
  const reducir = useReducirMovimiento();
  const filas: Numero[][] = [];
  for (let i = 0; i < celdas.length; i += columnas) filas.push(celdas.slice(i, i + columnas));
  return (
    <View accessibilityRole="list" style={{ gap: CELDA_ESPACIO }}>
      {filas.map((fila, i) => (
        <View key={fila[0]?.numero ?? i} style={{ flexDirection: "row", gap: CELDA_ESPACIO }}>
          {fila.map((c) => (
            <Celda key={c.numero} celda={c} elegida={seleccion.includes(c.numero)} resaltada={resaltado === c.numero} reducir={reducir} onTocar={onTocar} />
          ))}
          {Array.from({ length: columnas - fila.length }, (_, k) => (
            <View key={`vacia-${k}`} style={{ flex: 1 }} />
          ))}
        </View>
      ))}
    </View>
  );
}

const Celda = memo(function Celda({ celda, elegida, resaltada, reducir, onTocar }: { celda: Numero; elegida: boolean; resaltada: boolean; reducir: boolean; onTocar: (c: Numero) => void }) {
  return (
    <View style={{ flex: 1 }}>
      <CeldaNumero
        reducir={reducir}
        testID={`celda-${celda.numero}`}
        numero={celda.numero}
        estado={elegida ? "seleccionado" : visual(celda)}
        etiqueta={`${celda.numero}, ${elegida ? "elegido por ti" : hablado(celda)}`}
        onPress={() => onTocar(celda)}
        alTocarOcupado={() => onTocar(celda)}
        style={resaltada ? { borderWidth: 2, borderColor: color.estructura } : undefined}
      />
    </View>
  );
});

function CuadriculaCargando({ columnas = 5 }: { columnas?: number }) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Cargando los números" style={{ gap: CELDA_ESPACIO }}>
      {Array.from({ length: 8 }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", gap: CELDA_ESPACIO }}>
          {Array.from({ length: columnas }, (_, j) => (
            <View key={j} style={{ flex: 1 }}>
              <Esqueleto alto={CELDA_ALTO} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function SelectorCargando() {
  return (
    <View style={{ paddingHorizontal: margen, gap: espacio[4], paddingTop: espacio[1] }}>
      <Esqueleto alto={48} />
      <Esqueleto alto={60} />
      <CuadriculaCargando />
    </View>
  );
}
