/**
 * Borrador del asistente de crear rifa (R7 a R12). Cada cambio se guarda con el repositorio
 * (`guardarBorrador`), así que salir y volver (o cerrar la app de ejemplo) no pierde lo hecho.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { BorradorRifa, ReglasRifa } from "@clover/datos-rifadores";
import { useRepositorio } from "@/datos/repositorio";
import { sembrarDesdeBorrador } from "@/flujos/f5/almacen";

interface EstadoBorrador {
  borrador: BorradorRifa | null;
  reglas: ReglasRifa | null;
  /** Fecha «hoy» del recorrido de creación (10/11/2026 en el ejemplo). */
  hoy: string;
  cambiar: (cambios: Partial<BorradorRifa>) => void;
  guardando: boolean;
  /** Último error al guardar (se muestra como aviso; el borrador sigue en el dispositivo). */
  errorGuardado: string | null;
  /** Guarda ya (al pasar de paso o salir). */
  guardar: () => Promise<void>;
  descartar: () => Promise<void>;
}

const Contexto = createContext<EstadoBorrador | null>(null);

const nuevo = (): BorradorRifa => ({
  id: `BR-${Date.now()}`,
  paso: 1,
  premio: {},
  evidencias: [
    { id: "factura", nombre: "Factura de compra", estado: "Pendiente" },
    { id: "serial", nombre: "Serial o número de motor", estado: "Pendiente" },
    { id: "propiedad", nombre: "Prueba de propiedad", estado: "Pendiente" },
  ],
  actualizado: new Date().toISOString(),
});

export function ProveedorBorrador({ children, hoy }: { children: ReactNode; hoy: string }) {
  const repo = useRepositorio();
  const [borrador, setBorrador] = useState<BorradorRifa | null>(null);
  const [reglas, setReglas] = useState<ReglasRifa | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [errorGuardado, setErrorGuardado] = useState<string | null>(null);
  const pendiente = useRef<ReturnType<typeof setTimeout> | null>(null);
  const actual = useRef<BorradorRifa | null>(null);

  useEffect(() => {
    let vivo = true;
    void Promise.all([repo.obtenerBorrador(), repo.obtenerReglas()]).then(([b, r]) => {
      if (!vivo) return;
      const inicial = b ?? nuevo();
      // Con la API los archivos del borrador ya están arriba: sus referencias llenan el asistente.
      if (b && repo.origen === "api") sembrarDesdeBorrador(b);
      actual.current = inicial;
      setBorrador(inicial);
      setReglas(r);
    });
    return () => {
      vivo = false;
    };
  }, [repo]);

  /** Los guardados van en fila: así el primero crea la rifa en la API y los siguientes usan su código. */
  const cola = useRef<Promise<void>>(Promise.resolve());

  const guardar = useCallback(() => {
    if (pendiente.current) clearTimeout(pendiente.current);
    pendiente.current = null;
    const paso = async () => {
      if (!actual.current) return;
      setGuardando(true);
      try {
        const guardado = await repo.guardarBorrador({ ...actual.current, actualizado: new Date().toISOString() });
        // La API asigna el código (RF-…) al crear el borrador: se adopta para no crear otro en el siguiente guardado.
        if (actual.current && guardado.id && guardado.id !== actual.current.id) {
          const conId = { ...actual.current, id: guardado.id };
          actual.current = conId;
          setBorrador((b) => (b ? { ...b, id: guardado.id } : conId));
        }
        // Coljuegos (A-01): la API devuelve el cierre de ventas para la fecha y lotería elegidas; la app no lo calcula.
        const mismoSorteo = (b: BorradorRifa) => b.fechaSorteo === guardado.fechaSorteo && b.loteria === guardado.loteria;
        if (actual.current && mismoSorteo(actual.current) && actual.current.cierreVentas !== guardado.cierreVentas) {
          const cierre = guardado.cierreVentas;
          actual.current = { ...actual.current, cierreVentas: cierre };
          setBorrador((b) => (b && mismoSorteo(b) ? { ...b, cierreVentas: cierre } : b));
        }
        setErrorGuardado(null);
      } catch (e) {
        // No se lanza: un rechazo de la API no debe tumbar la pantalla. Se avisa y se reintenta al siguiente cambio.
        setErrorGuardado(e instanceof Error ? e.message : "No pudimos guardar el borrador.");
      } finally {
        setGuardando(false);
      }
    };
    cola.current = cola.current.then(paso, paso);
    return cola.current;
  }, [repo]);

  const cambiar = useCallback(
    (cambios: Partial<BorradorRifa>) => {
      setBorrador((b) => {
        const siguiente = { ...(b ?? nuevo()), ...cambios };
        actual.current = siguiente;
        return siguiente;
      });
      if (pendiente.current) clearTimeout(pendiente.current);
      pendiente.current = setTimeout(() => void guardar(), 600);
    },
    [guardar],
  );

  const descartar = useCallback(async () => {
    await repo.descartarBorrador();
    const b = nuevo();
    actual.current = b;
    setBorrador(b);
  }, [repo]);

  useEffect(
    () => () => {
      if (pendiente.current) clearTimeout(pendiente.current);
    },
    [],
  );

  const valor = useMemo(
    () => ({ borrador, reglas, hoy, cambiar, guardando, errorGuardado, guardar, descartar }),
    [borrador, reglas, hoy, cambiar, guardando, errorGuardado, guardar, descartar],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useBorrador(): EstadoBorrador {
  const v = useContext(Contexto);
  if (!v) throw new Error("useBorrador debe usarse dentro de ProveedorBorrador");
  return v;
}
