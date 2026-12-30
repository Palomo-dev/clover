/**
 * Estado global de la app: sesión del comprador, primer ingreso (C18), adónde volver tras
 * iniciar sesión (C4 → C5 → C6), si ya se pidió el permiso de notificaciones y el aviso emergente.
 */
import { type Comprador } from "@clover/datos-compradores";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRepositorio } from "../datos/repositorio";
import { useInvitado } from "../datos/invitado";
import { guardarPreferencia, leerPreferencia } from "../datos/preferencias";
import { alPerderSesion } from "../datos/sesion-perdida";
import { ProveedorIdioma } from "../idiomas";
import { AvisoEmergente } from "../locales/marco";
import { ProveedorControl } from "./control";

export interface PedidoDeCuenta {
  para: string;
  hacer: () => void;
}

interface EstadoApp {
  sesion: Comprador | null;
  cargandoSesion: boolean;
  /** No se pudo saber si hay sesión (sin internet): no es lo mismo que no tener cuenta. */
  errorSesion: boolean;
  reintentarSesion: () => void;
  setSesion: (c: Comprador | null) => void;
  /** Confirmó su código y le faltan los datos: C5 se abre en ese paso. */
  porTerminar: Comprador | null;
  setPorTerminar: (c: Comprador | null) => void;
  /** C18 se muestra al primer ingreso, antes de C17. */
  primerIngreso: boolean;
  terminarPrimerIngreso: () => void;
  /** Ruta a la que se vuelve después de C5 (p. ej. «/compra/r-1»). */
  despuesDeIngresar: string | null;
  setDespuesDeIngresar: (ruta: string | null) => void;
  /** El Permiso previo de notificaciones ya se mostró (C7 tras la primera compra o C24). */
  notificacionesPreguntadas: boolean;
  marcarNotificacionesPreguntadas: () => void;
  /** Aviso emergente de unos segundos. Con «falla», el ícono dice que algo no salió. */
  avisar: (texto: string, tipo?: "falla") => void;
  /** Hace algo que pide cuenta. Sin ella dice para qué es (`para`, una frase) y lo retoma al ingresar. */
  conCuenta: (para: string, hacer: () => void) => void;
  pedidoDeCuenta: PedidoDeCuenta | null;
  cerrarPedidoDeCuenta: () => void;
  /** Se abrió Clover en otro dispositivo y esta sesión se cerró: lo cuenta `SesionReemplazada`. */
  sesionReemplazada: boolean;
  olvidarReemplazo: () => void;
}

const Contexto = createContext<EstadoApp | null>(null);

export function ProveedorApp({ children, primerIngresoInicial = true }: { children: ReactNode; primerIngresoInicial?: boolean }) {
  const repo = useRepositorio();
  const [sesion, setSesion] = useState<Comprador | null>(null);
  const [porTerminar, setPorTerminar] = useState<Comprador | null>(null);
  const [cargandoSesion, setCargandoSesion] = useState(true);
  const [errorSesion, setErrorSesion] = useState(false);
  const [intentoSesion, setIntentoSesion] = useState(0);
  const [primerIngreso, setPrimerIngreso] = useState(() => primerIngresoInicial && leerPreferencia("primer-ingreso") === null);
  const [despuesDeIngresar, setDespuesDeIngresar] = useState<string | null>(null);
  const [notificacionesPreguntadas, setNotificacionesPreguntadas] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; tipo?: "falla" } | null>(null);
  const [pedidoDeCuenta, setPedidoDeCuenta] = useState<PedidoDeCuenta | null>(null);
  const invitado = useInvitado();
  const [sesionReemplazada, setSesionReemplazada] = useState(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let vivo = true;
    repo
      .sesion()
      .then((c) => {
        if (!vivo) return;
        /* Cerró la app después del código y antes de dar sus datos: sigue sin cuenta y retoma en ese paso. */
        if (c?.porCompletar) setPorTerminar(c);
        else setSesion(c);
        setErrorSesion(false);
      })
      .catch(() => vivo && setErrorSesion(true))
      .finally(() => vivo && setCargandoSesion(false));
    return () => {
      vivo = false;
    };
  }, [repo, intentoSesion]);

  const avisar = useCallback((texto: string, tipo?: "falla") => {
    if (temporizador.current) clearTimeout(temporizador.current);
    setAviso({ texto, ...(tipo ? { tipo } : {}) });
    temporizador.current = setTimeout(() => setAviso(null), 5000);
  }, []);

  useEffect(
    () =>
      alPerderSesion((motivo) => {
        setSesion(null);
        setPorTerminar(null);
        if (motivo === "reemplazada") setSesionReemplazada(true);
        else avisar("Tu sesión venció. Ingresa de nuevo.");
      }),
    [avisar],
  );

  /* La primera vez que sigue o guarda sin cuenta: se le dice dónde quedó. Un momento después, para no perderse con el otro aviso. */
  const guardoSinCuenta = !cargandoSesion && !sesion && invitado.guardadas.length + invitado.siguiendo.length > 0;
  useEffect(() => {
    if (!guardoSinCuenta || leerPreferencia("aviso-invitado") !== null) return;
    const t = setTimeout(() => {
      guardarPreferencia("aviso-invitado", "visto");
      avisar("Quedó en este celular. Cuando crees tu cuenta, pasa a ella.");
    }, 400);
    return () => clearTimeout(t);
  }, [guardoSinCuenta, avisar]);

  const valor = useMemo<EstadoApp>(
    () => ({
      sesion,
      cargandoSesion,
      errorSesion: errorSesion && !sesion,
      reintentarSesion: () => {
        setCargandoSesion(true);
        setIntentoSesion((n) => n + 1);
      },
      setSesion,
      porTerminar: sesion ? null : porTerminar,
      setPorTerminar,
      primerIngreso,
      terminarPrimerIngreso: () => {
        guardarPreferencia("primer-ingreso", "hecho");
        setPrimerIngreso(false);
      },
      despuesDeIngresar,
      setDespuesDeIngresar,
      notificacionesPreguntadas,
      marcarNotificacionesPreguntadas: () => setNotificacionesPreguntadas(true),
      avisar,
      /* Sin internet no se sabe si hay cuenta: se intenta y la pantalla dice qué pasó. */
      conCuenta: (para, hacer) => (sesion || cargandoSesion || errorSesion ? hacer() : setPedidoDeCuenta({ para, hacer })),
      pedidoDeCuenta,
      cerrarPedidoDeCuenta: () => setPedidoDeCuenta(null),
      sesionReemplazada,
      olvidarReemplazo: () => setSesionReemplazada(false),
    }),
    [sesion, porTerminar, cargandoSesion, errorSesion, primerIngreso, despuesDeIngresar, notificacionesPreguntadas, avisar, pedidoDeCuenta, sesionReemplazada],
  );

  return (
    <Contexto.Provider value={valor}>
      <ProveedorIdioma sesionId={sesion?.id}>
        <ProveedorControl sesionId={sesion?.id}>
          {children}
          <AvisoEmergente texto={aviso?.texto ?? ""} falla={aviso?.tipo === "falla"} visible={aviso !== null} />
        </ProveedorControl>
      </ProveedorIdioma>
    </Contexto.Provider>
  );
}

export function useApp(): EstadoApp {
  const v = useContext(Contexto);
  if (!v) throw new Error("useApp debe usarse dentro de ProveedorApp");
  return v;
}
