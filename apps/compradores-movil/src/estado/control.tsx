/**
 * «Tu control» para toda la app: la barra de pestañas, Descubrir, las fichas y la compra necesitan saber si la persona
 * tiene límites, está en pausa o se autoexcluyó. Se pide al entrar, al volver a la app y después de cada cambio. Si no
 * carga queda lo último que se supo: quien frena la compra siempre es el servidor.
 */
import { ErrorDatos, type TuControl } from "@clover/datos-compradores";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { guardarPreferencia, leerPreferencia } from "@/datos/preferencias";
import { useRepositorio } from "@/datos/repositorio";

interface EstadoControl {
  control: TuControl | null;
  /** Cuándo se supo lo que se ve. */
  leidoEn: Date | null;
  /** La última vez que se pidió no cargó. */
  error: boolean;
  recargar: () => Promise<TuControl | null>;
  /** Lo que respondió el servidor a un cambio. */
  poner: (c: TuControl) => void;
}

const VACIO: EstadoControl = { control: null, leidoEn: null, error: false, recargar: async () => null, poner: () => undefined };
const Contexto = createContext<EstadoControl>(VACIO);
export const useControl = () => useContext(Contexto);

const ESPERA_MAXIMA = 2 ** 31 - 1;

export function ProveedorControl({ sesionId, children }: { sesionId?: string; children: ReactNode }) {
  const repo = useRepositorio();
  const [visto, setVisto] = useState<{ de?: string; control: TuControl | null; leidoEn: Date | null; error: boolean }>({ control: null, leidoEn: null, error: false });
  const quien = useRef(sesionId);
  useEffect(() => {
    quien.current = sesionId;
  }, [sesionId]);

  const poner = useCallback((control: TuControl) => {
    // La pausa termina sola: se recuerda para decirlo la próxima vez que entre a «Tu control».
    if (control.pausa) guardarPreferencia("pausa", `${control.pausa.desde}|${control.pausa.hasta}`);
    setVisto({ de: quien.current, control, leidoEn: new Date(), error: false });
  }, []);

  const recargar = useCallback(async () => {
    if (!quien.current) return null;
    const de = quien.current;
    try {
      const c = await repo.control();
      if (quien.current !== de) return null;
      poner(c);
      return c;
    } catch (e) {
      if (quien.current === de && !(e instanceof ErrorDatos && e.codigo === "sin_sesion")) setVisto((v) => ({ ...v, de, control: v.de === de ? v.control : null, error: true }));
      return null;
    }
  }, [repo, poner]);

  useEffect(() => {
    if (!sesionId) return;
    void recargar();
    const s = AppState.addEventListener("change", (estado) => estado === "active" && void recargar());
    return () => s.remove();
  }, [sesionId, recargar]);

  // Lo de otra cuenta no cuenta.
  const mio = visto.de === sesionId && sesionId ? visto : null;
  const control = mio?.control ?? null;
  const hasta = control?.pausa?.hasta;
  useEffect(() => {
    if (!hasta) return;
    const falta = Date.parse(hasta) - Date.now() + 1000;
    if (falta > ESPERA_MAXIMA) return;
    const t = setTimeout(() => void recargar(), Math.max(1000, falta));
    return () => clearTimeout(t);
  }, [hasta, recargar]);

  const valor = useMemo<EstadoControl>(() => ({ control, leidoEn: mio?.leidoEn ?? null, error: mio?.error ?? false, recargar, poner }), [control, mio?.leidoEn, mio?.error, recargar, poner]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** Con la autoexclusión activa la app queda en Boletos, Mensajes, Tu control y Perfil. */
export const useExcluida = (): boolean => useControl().control?.estado === "autoexclusion";

/** Cuántos días duró la pausa que ya terminó y no se ha contado; `null` si no hay. */
export function pausaPorContar(ahora: Date): number | null {
  const [desde, hasta] = (leerPreferencia("pausa") ?? "").split("|");
  if (!desde || !hasta || Date.parse(hasta) > ahora.getTime()) return null;
  return Math.max(1, Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000));
}
export const olvidarPausa = (): void => guardarPreferencia("pausa", "");
