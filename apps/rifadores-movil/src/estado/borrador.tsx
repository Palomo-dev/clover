/**
 * Borrador del asistente de crear rifa (R7 a R12). Cada cambio se guarda con el repositorio
 * (`guardarBorrador`), así que salir y volver (o cerrar la app de ejemplo) no pierde lo hecho.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ErrorRepositorio, conPlan, type BorradorRifa, type PlanPremios, type ReglasRifa, type RepositorioRifadores } from "@clover/datos-rifadores";
import { useRepositorio } from "@/datos/repositorio";
import { reiniciarF5, sembrarDesdeBorrador } from "@/flujos/f5/almacen";
import { alCambiarBorrador } from "./cambioDeBorrador";

interface EstadoBorrador {
  borrador: BorradorRifa | null;
  reglas: ReglasRifa | null;
  /** Fecha «hoy» del recorrido de creación (10/11/2026 en el ejemplo). */
  hoy: string;
  cambiar: (cambios: Partial<BorradorRifa>) => void;
  guardando: boolean;
  /** Último error al guardar (se muestra como aviso; el borrador sigue en el dispositivo). */
  errorGuardado: string | null;
  /** No se pudo traer el borrador o las reglas: la pantalla lo dice y deja reintentar. */
  errorCarga: boolean;
  recargar: () => void;
  /** Guarda ya (al pasar de paso o salir). */
  guardar: () => Promise<void>;
  /** Un cambio del combo (premios, orden, gastos, papeles), que se guarda al instante. Devuelve qué falló, o `null`. */
  enCombo: (fn: (repo: RepositorioRifadores, rifaId: string) => Promise<PlanPremios>) => Promise<string | null>;
  /** «Un solo premio» o «Un combo»: `true`, ya se eligió; `false`, volvió a la pregunta; `null`, según el borrador. */
  tipoElegido: boolean | null;
  elegirTipo: (elegido: boolean | null) => void;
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

export function ProveedorBorrador({ children, hoy: hoyInicial }: { children: ReactNode; hoy: string }) {
  const repo = useRepositorio();
  const [borrador, setBorrador] = useState<BorradorRifa | null>(null);
  const [reglas, setReglas] = useState<ReglasRifa | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [errorGuardado, setErrorGuardado] = useState<string | null>(null);
  const pendiente = useRef<ReturnType<typeof setTimeout> | null>(null);
  const actual = useRef<BorradorRifa | null>(null);
  const [hoy, setHoy] = useState(hoyInicial);
  const [errorCarga, setErrorCarga] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  const [tipoElegido, elegirTipo] = useState<boolean | null>(null);
  /** El id con el que el borrador está en el repositorio, si está. */
  const enRepo = useRef<string | null>(null);
  const error = useRef<string | null>(null);

  const poner = useCallback((b: BorradorRifa) => {
    actual.current = b;
    setBorrador(b);
  }, []);

  useEffect(() => {
    let vivo = true;
    // Con la API, «hoy» es el del servidor: contra él se validan el cupo del mes y los días del sorteo.
    const sesion = repo.origen === "api" ? repo.obtenerSesion() : Promise.resolve(null);
    Promise.all([repo.obtenerBorrador(), repo.obtenerReglas(), sesion]).then(([b, r, s]) => {
      if (!vivo) return;
      if (s?.hoy) setHoy(s.hoy);
      enRepo.current = b?.id ?? null;
      const inicial = b ?? nuevo();
      // Con la API los archivos del borrador ya están arriba: sus referencias llenan el asistente.
      // Sin borrador se empieza en blanco: los archivos de la rifa anterior no pasan a la nueva.
      if (repo.origen === "api") {
        if (b) sembrarDesdeBorrador(b);
        else reiniciarF5();
      }
      actual.current = inicial;
      setBorrador(inicial);
      setReglas(r);
    }, () => vivo && setErrorCarga(true));
    return () => {
      vivo = false;
    };
  }, [repo, vuelta]);

  const recargar = useCallback(() => {
    setErrorCarga(false);
    setVuelta((n) => n + 1);
  }, []);

  // El asistente de Clover cambió algo de esta rifa: se vuelve a leer.
  useEffect(() => alCambiarBorrador(recargar), [recargar]);

  /** Los guardados van en fila: así el primero crea la rifa en la API y los siguientes usan su código. */
  const cola = useRef<Promise<void>>(Promise.resolve());

  const guardar = useCallback(() => {
    if (pendiente.current) clearTimeout(pendiente.current);
    pendiente.current = null;
    const paso = async () => {
      if (!actual.current) return;
      setGuardando(true);
      try {
        const enviado = actual.current;
        const guardado = await repo.guardarBorrador({ ...enviado, actualizado: new Date().toISOString() });
        enRepo.current = guardado.id;
        const ahora = actual.current;
        if (ahora === enviado) poner(guardado);
        else {
          // Cambió algo mientras se guardaba: no se pisa. Se adoptan el código que puso la API (RF-…) y el cierre de
          // ventas, que lo calcula el servidor, si sigue siendo para el mismo sorteo.
          const mismo = ahora.fechaSorteo === guardado.fechaSorteo && ahora.loteria === guardado.loteria && ahora.tipoSorteo === guardado.tipoSorteo && ahora.horaSorteo === guardado.horaSorteo;
          poner({ ...ahora, id: guardado.id, actualizado: guardado.actualizado, cierreVentas: mismo ? guardado.cierreVentas : undefined });
        }
        error.current = null;
        setErrorGuardado(null);
      } catch (e) {
        // No se lanza: un rechazo de la API no debe tumbar la pantalla. Se avisa y se reintenta al siguiente cambio.
        error.current = e instanceof ErrorRepositorio && e.codigo !== "red" && e.message ? e.message : "No pudimos guardar los últimos cambios.";
        setErrorGuardado(error.current);
      } finally {
        setGuardando(false);
      }
    };
    cola.current = cola.current.then(paso, paso);
    return cola.current;
  }, [repo, poner]);

  const enCombo = useCallback<EstadoBorrador["enCombo"]>(
    async (fn) => {
      const sinGuardar = "No pudimos guardar el borrador. Revisa tu conexión e intenta de nuevo.";
      if (!actual.current) return sinGuardar;
      // Primero queda guardado lo escrito: el plan del combo cuelga de la rifa que ya está en el servidor.
      if (pendiente.current || enRepo.current !== actual.current.id) await guardar();
      if (enRepo.current !== actual.current.id) return error.current ?? sinGuardar;
      setGuardando(true);
      try {
        const plan = await fn(repo, actual.current.id);
        poner(conPlan(actual.current, plan));
        return null;
      } catch (e) {
        return e instanceof ErrorRepositorio && e.codigo !== "red" && e.message ? e.message : "No pudimos guardar el cambio. Revisa tu conexión e intenta de nuevo.";
      } finally {
        setGuardando(false);
      }
    },
    [guardar, poner, repo],
  );

  const cambiar = useCallback(
    (cambios: Partial<BorradorRifa>) => {
      poner({ ...(actual.current ?? nuevo()), ...cambios });
      if (pendiente.current) clearTimeout(pendiente.current);
      pendiente.current = setTimeout(() => void guardar(), 600);
    },
    [guardar, poner],
  );

  const descartar = useCallback(async () => {
    await repo.descartarBorrador();
    enRepo.current = null;
    elegirTipo(null);
    poner(nuevo());
  }, [repo, poner]);

  // Al salir del asistente (también con el gesto de volver) se guarda lo que estaba por guardar.
  const alSalir = useRef(guardar);
  useEffect(() => {
    alSalir.current = guardar;
  }, [guardar]);
  useEffect(
    () => () => {
      if (pendiente.current) void alSalir.current();
    },
    [],
  );

  const valor = useMemo(
    () => ({ borrador, reglas, hoy, cambiar, guardando, errorGuardado, guardar, descartar, errorCarga, recargar, enCombo, tipoElegido, elegirTipo }),
    [borrador, reglas, hoy, cambiar, guardando, errorGuardado, guardar, descartar, errorCarga, recargar, enCombo, tipoElegido],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useBorrador(): EstadoBorrador {
  const v = useContext(Contexto);
  if (!v) throw new Error("useBorrador debe usarse dentro de ProveedorBorrador");
  return v;
}
