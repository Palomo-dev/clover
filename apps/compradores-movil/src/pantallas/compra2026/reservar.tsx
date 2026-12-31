/**
 * Reservar números, igual desde la cuadrícula, al azar, los últimos o un combo: sesión, números que se fueron y rifas
 * que solo se venden en un lugar. La pantalla dice qué hacer con los avisos y dibuja `pantalla` si no es nula.
 */
import { cantidad, conY, DURACION_RESERVA_MS, enumerar, ErrorDatos, frenoDe, lugaresDeError, pideUbicacion, type FrenoDeCompra, type Rifa, type Ubicacion } from "@clover/datos-compradores";
import { router } from "expo-router";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { useControl } from "@/estado/control";
import { Dialogo } from "@/locales";
import { usePermiso } from "@/permisos/permisos";
import { HojaFreno } from "../control/enCompra";
import { compra } from "../f1/comun/compra";
import { PantallaUbicacion, soloPorRegistro, ubicacionConLimite, useConfirmarLugar, type PasoUbicacion } from "./ubicacion";

export interface ConflictoReserva {
  ocupados: string[];
  quedan: string[];
}

interface Opciones {
  /** Ya quedó reservado: la selección se vacía. */
  alReservar: () => void;
  alConflicto: (c: ConflictoReserva) => void;
  alAvisar: (texto: string) => void;
  alPerderConexion: () => void;
  /** Si los números van en una hoja: la cierra antes de abrir otra cosa. */
  alSalir?: () => Promise<void>;
}

/** Quita la cabecera de «Elige tus números» mientras la pantalla de ubicación, que trae la suya, la cubre. */
export const TaparCabecera = createContext<(tapada: boolean) => void>(() => undefined);

/** Cubre toda la pantalla, también la zona segura de arriba, sin sumarla dos veces. */
function Encima({ children }: { children: ReactNode }) {
  const tapar = useContext(TaparCabecera);
  useEffect(() => {
    tapar(true);
    return () => tapar(false);
  }, [tapar]);
  return <View style={StyleSheet.absoluteFill}>{children}</View>;
}

export function useReservar(rifa: Rifa, { alReservar, alConflicto, alAvisar, alPerderConexion, alSalir }: Opciones) {
  const repo = useRepositorio();
  const app = useApp();
  const permiso = usePermiso("ubicacion");
  const { mirando, confirmar } = useConfirmarLugar();
  const { recargar: recargarControl } = useControl();
  const [reservando, setReservando] = useState(false);
  const [freno, setFreno] = useState<{ freno: FrenoDeCompra; numeros: string[] } | null>(null);
  const [sitio, setSitio] = useState<{ paso: PasoUbicacion; numeros: string[] } | null>(null);

  const reservar = async (numeros: string[], donde?: Ubicacion) => {
    if (numeros.length === 0) return;
    setReservando(true);
    try {
      /* La ubicación va solo si ya dio el permiso: reservar no lo pide. */
      const ubicacion = donde ?? (permiso.estado === "concedido" ? await ubicacionConLimite(3000, rifa.lugar !== undefined && rifa.lugar.tipo !== "pais") : null);
      const r = await (ubicacion ? repo.reservar(rifa.id, numeros, { ubicacion }) : repo.reservar(rifa.id, numeros));
      compra.setEnCurso({ rifaId: rifa.id, numeros: r.numeros, vence: r.vence, reservaId: r.id });
      compra.guardarSeleccion(rifa.id, []);
      void recargarControl();
      alReservar();
      if (alSalir) await alSalir();
      if (app.sesion) {
        router.push(`/compra/${r.id}`);
      } else {
        app.setDespuesDeIngresar(`/compra/${r.id}`);
        router.push("/ingreso");
      }
    } catch (e) {
      const lugares = lugaresDeError(e);
      const porControl = frenoDe(e);
      if (porControl) {
        /* Su límite, su pausa o su autoexclusión: se dice qué sí puede hacer. */
        if (alSalir) await alSalir();
        setFreno({ freno: porControl, numeros });
        void recargarControl();
      } else if (e instanceof ErrorDatos && e.codigo === "sin_sesion") {
        /* El repositorio no reserva sin sesión: los números esperan apartados aquí hasta que la persona ingrese (C5). */
        compra.setEnCurso({ rifaId: rifa.id, numeros, vence: new Date(Date.now() + DURACION_RESERVA_MS).toISOString(), reservaId: null });
        if (alSalir) await alSalir();
        app.setDespuesDeIngresar(null);
        router.push("/ingreso");
      } else if (e instanceof ErrorDatos && e.codigo === "no_disponible") {
        const detalle = e.detalle as { numeros?: string[] } | undefined;
        const ocupados = (detalle?.numeros ?? []).filter((n) => numeros.includes(n));
        if (ocupados.length > 0) alConflicto({ ocupados, quedan: numeros.filter((n) => !ocupados.includes(n)) });
        else alAvisar(e.message);
      } else if (pideUbicacion(e) || (lugares && soloPorRegistro(lugares))) {
        /* Cuenta dónde está, no dónde vive: si el servidor respondió por su registro, se le pide la ubicación. */
        if (alSalir) await alSalir();
        setSitio({ paso: { tipo: "confirma" }, numeros });
      } else if (lugares) {
        if (alSalir) await alSalir();
        setSitio({ paso: { tipo: "fuera", lugares }, numeros });
      } else if (e instanceof ErrorDatos && e.codigo !== "sin_conexion" && e.message) {
        /* Compra mínima, ventas en pausa, registro por actualizar…: se dice la razón. */
        alAvisar(e.message);
      } else {
        alPerderConexion();
      }
    } finally {
      setReservando(false);
    }
  };

  const usarUbicacion = async () => {
    if (!sitio) return;
    const r = await confirmar(rifa.lugar);
    if (!r.sigue) return setSitio({ ...sitio, paso: r.paso });
    setSitio(null);
    await reservar(sitio.numeros, r.ubicacion);
  };

  const pantalla: ReactNode = sitio ? (
    <Encima>
      <PantallaUbicacion paso={sitio.paso} lugar={rifa.lugar} rifaId={rifa.id} mirando={mirando || reservando} onUsar={() => void usarUbicacion()} onCerrar={() => setSitio(null)} />
    </Encima>
  ) : null;

  /* Va dentro de la pantalla, encima de los números. */
  const hoja: ReactNode = (
    <HojaFreno
      freno={freno?.freno ?? null}
      rifa={rifa}
      llevando={reservando}
      onLlevar={(n) => {
        const numeros = freno?.numeros.slice(0, n) ?? [];
        setFreno(null);
        void reservar(numeros);
      }}
      onCerrar={() => setFreno(null)}
    />
  );

  return { reservando, reservar, pantalla, hoja };
}

/**
 * Se fueron números mientras elegías. Con compra mínima dice cuántos faltan y los completa al azar (tablero
 * NumerosMinimoConflicto); si lo que queda alcanza, ofrece reservar solo eso.
 */
export function DialogoConflicto({
  conflicto,
  minimo,
  onReservar,
  onCompletar,
  onCerrar,
}: {
  conflicto: ConflictoReserva | null;
  minimo: number;
  onReservar: (numeros: string[]) => void;
  onCompletar: (quedan: string[]) => void;
  onCerrar: () => void;
}) {
  /* Al cerrar, el diálogo sale con lo último que decía. */
  const [visto, setVisto] = useState(conflicto);
  if (conflicto && conflicto !== visto) setVisto(conflicto);
  const c = conflicto ?? visto;
  const ocupados = c?.ocupados ?? [];
  const quedan = c?.quedan ?? [];
  const faltan = minimo - quedan.length;
  const uno = ocupados.length === 1;
  const lista = (l: string[]) => (l.length === 2 ? conY(l[0] ?? "", l[1] ?? "") : enumerar(l));

  if (minimo > 1 && faltan > 0)
    return (
      <Dialogo
        visible={conflicto !== null}
        titulo={uno ? `El ${ocupados[0] ?? ""} se nos fue` : `Se nos fueron ${ocupados.length} números`}
        texto={`${uno ? "Otra persona lo reservó" : `Otras personas reservaron el ${lista(ocupados)}`} mientras elegías. ${
          quedan.length === 0 ? `Elige otros ${minimo}.` : `Guardamos ${quedan.length === 1 ? "el otro" : `los otros ${quedan.length}`} y te ${faltan === 1 ? "falta 1" : `faltan ${faltan}`} para completar ${minimo}.`
        }`}
        confirmar={{ texto: uno ? "Cambiarlo al azar" : "Cambiarlos al azar", onPress: () => onCompletar(quedan), compra: true }}
        cancelar={{ texto: uno ? "Elegir otro" : "Elegir otros", onPress: onCerrar }}
      />
    );
  return (
    <Dialogo
      visible={conflicto !== null}
      titulo={uno ? "Un número ya no está disponible" : "Unos números ya no están disponibles"}
      texto={
        quedan.length === 0
          ? "Tus números ya no están disponibles. Elige otros."
          : quedan.length > 6
            ? `${uno ? `El ${ocupados[0] ?? ""} lo reservó otra persona` : `El ${lista(ocupados)} los reservaron otras personas`} mientras elegías. ¿Quieres reservar los otros ${quedan.length}?`
            : `El ${lista(ocupados)} ${uno ? "lo reservó otra persona" : "los reservaron otras personas"} mientras elegías. ¿Quieres reservar solo el ${lista(quedan)}?`
      }
      confirmar={
        quedan.length > 0
          ? { texto: quedan.length === 1 ? `Reservar ${quedan[0] ?? ""}` : `Reservar ${cantidad(quedan.length, "número")}`, onPress: () => onReservar(quedan) }
          : { texto: "Elegir otros", onPress: onCerrar }
      }
      cancelar={quedan.length > 0 ? { texto: "Elegir otro", onPress: onCerrar } : undefined}
    />
  );
}
