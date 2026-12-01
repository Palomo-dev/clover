/**
 * Estado global de la app: sesión del comprador, primer ingreso (C18), adónde volver tras
 * iniciar sesión (C4 → C5 → C6), si ya se pidió el permiso de notificaciones y el aviso emergente.
 */
import { type Comprador } from "@clover/datos-compradores";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRepositorio } from "../datos/repositorio";
import { AvisoEmergente } from "../locales/marco";

interface EstadoApp {
  sesion: Comprador | null;
  cargandoSesion: boolean;
  setSesion: (c: Comprador | null) => void;
  /** C18 se muestra al primer ingreso, antes de C17. */
  primerIngreso: boolean;
  terminarPrimerIngreso: () => void;
  /** Ruta a la que se vuelve después de C5 (p. ej. «/compra/r-1»). */
  despuesDeIngresar: string | null;
  setDespuesDeIngresar: (ruta: string | null) => void;
  /** El Permiso previo de notificaciones ya se mostró (C7 tras la primera compra o C24). */
  notificacionesPreguntadas: boolean;
  marcarNotificacionesPreguntadas: () => void;
  /** Aviso emergente de 3 s (cl-toast). */
  avisar: (texto: string) => void;
}

const Contexto = createContext<EstadoApp | null>(null);

export function ProveedorApp({ children, primerIngresoInicial = true }: { children: ReactNode; primerIngresoInicial?: boolean }) {
  const repo = useRepositorio();
  const [sesion, setSesion] = useState<Comprador | null>(null);
  const [cargandoSesion, setCargandoSesion] = useState(true);
  const [primerIngreso, setPrimerIngreso] = useState(primerIngresoInicial);
  const [despuesDeIngresar, setDespuesDeIngresar] = useState<string | null>(null);
  const [notificacionesPreguntadas, setNotificacionesPreguntadas] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let vivo = true;
    repo
      .sesion()
      .then((c) => vivo && setSesion(c))
      .catch(() => undefined)
      .finally(() => vivo && setCargandoSesion(false));
    return () => {
      vivo = false;
    };
  }, [repo]);

  const avisar = useCallback((texto: string) => {
    if (temporizador.current) clearTimeout(temporizador.current);
    setAviso(texto);
    temporizador.current = setTimeout(() => setAviso(null), 3000);
  }, []);

  const valor = useMemo<EstadoApp>(
    () => ({
      sesion,
      cargandoSesion,
      setSesion,
      primerIngreso,
      terminarPrimerIngreso: () => setPrimerIngreso(false),
      despuesDeIngresar,
      setDespuesDeIngresar,
      notificacionesPreguntadas,
      marcarNotificacionesPreguntadas: () => setNotificacionesPreguntadas(true),
      avisar,
    }),
    [sesion, cargandoSesion, primerIngreso, despuesDeIngresar, notificacionesPreguntadas, avisar],
  );

  return (
    <Contexto.Provider value={valor}>
      {children}
      <AvisoEmergente texto={aviso ?? ""} visible={aviso !== null} />
    </Contexto.Provider>
  );
}

export function useApp(): EstadoApp {
  const v = useContext(Contexto);
  if (!v) throw new Error("useApp debe usarse dentro de ProveedorApp");
  return v;
}
