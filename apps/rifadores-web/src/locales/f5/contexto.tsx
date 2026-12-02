'use client';

/**
 * Estado del asistente de crear rifa (R7 a R12). Vive en `app/(app)/crear/layout.tsx`, así que no
 * se pierde al pasar de un paso a otro. Lee y guarda el borrador SOLO con el repositorio
 * (`obtenerBorrador`, `guardarBorrador`, `descartarBorrador`). Los archivos se suben con
 * `subirArchivo` en cada pantalla y el borrador guarda sus referencias (`ARC-…`); aquí solo queda
 * la vista previa local.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { ErrorRepositorio, formatearHora, HOY_CREACION, type BorradorRifa, type ReglasRifa, type ResumenInicio } from '@clover/datos-rifadores';
import { RIFADOR } from '@clover/datos-rifadores/ejemplo';
import { useRepositorio } from '@/datos/proveedor';
import { borradorEjemplo, borradorVacio, localesDesdeBorrador, localesVacios, type DatosLocales } from './ejemplo';

export type Cupo = ResumenInicio['cupo'];

/** Lo que se ve al entrar a «Crear rifa»: el diálogo del borrador o el aviso de cupo. */
export type Entrada = 'borrador' | 'sin-cupo' | null;

export interface EstadoAsistente {
  estado: 'cargando' | 'listo' | 'error';
  reintentar: () => void;
  reglas: ReglasRifa | null;
  cupo: Cupo | null;
  /** Entorno de ensayo (`obtenerSesion().ensayo`): habilita los tamaños «por validar». */
  ensayo: boolean;
  /** «Hoy» para las fechas de sorteo: la del servidor con la API; la de la escena (10/11/2026) con el ejemplo. */
  hoy: string;
  /** Nombre y NIT del rifador con sesión (para «a nombre de …»). */
  titular: { nombre: string; nit?: string };
  borrador: BorradorRifa;
  locales: DatosLocales;
  /** El borrador es el ejemplo lleno de las mesas (aún no se ha guardado nada). */
  ejemplo: boolean;
  /** Hora del último guardado en el repositorio (`HH:MM`), o null si no se ha guardado en esta sesión. */
  guardadoA: string | null;
  guardando: boolean;
  sinConexion: boolean;
  /** El borrador que había en el repositorio al entrar (para el diálogo «Tienes una rifa sin terminar»). */
  guardadoAlEntrar: BorradorRifa | null;
  entrada: Entrada;
  cerrarEntrada: () => void;
  /**
   * Descarta el borrador guardado (`descartarBorrador`) y empieza de cero. Si el repositorio no lo
   * deja, devuelve el mensaje del error y no cambia nada; si sale bien, devuelve null.
   */
  empezarOtra: () => Promise<string | null>;
  cambiar: (fn: (b: BorradorRifa) => BorradorRifa) => void;
  /** Cambia los datos locales y devuelve cómo quedaron (sirve dentro de una subida en curso). */
  cambiarLocales: (fn: (l: DatosLocales) => DatosLocales) => DatosLocales;
  /** Guarda en el repositorio. `paso` es el paso más avanzado al que llegó. */
  guardar: (paso?: number) => Promise<BorradorRifa | null>;
  /** Después de pagar y enviar: el asistente vuelve a empezar. */
  reiniciar: () => void;
}

const Contexto = createContext<EstadoAsistente | null>(null);

export function useAsistente(): EstadoAsistente {
  const c = useContext(Contexto);
  if (!c) throw new Error('useAsistente va dentro de <ProveedorAsistente>.');
  return c;
}

export function ProveedorAsistente({ children }: { children: ReactNode }) {
  const repo = useRepositorio();
  const ruta = usePathname();
  const [rutaEntrada] = useState(ruta);
  const [vuelta, setVuelta] = useState(0);
  const [estado, setEstado] = useState<EstadoAsistente['estado']>('cargando');
  const [reglas, setReglas] = useState<ReglasRifa | null>(null);
  const [cupo, setCupo] = useState<Cupo | null>(null);
  const [ensayo, setEnsayo] = useState(false);
  const [hoy, setHoy] = useState(HOY_CREACION);
  const [titular, setTitular] = useState<EstadoAsistente['titular']>({ nombre: RIFADOR.nombre, ...(RIFADOR.nit ? { nit: RIFADOR.nit } : {}) });
  const [borrador, setBorradorEstado] = useState<BorradorRifa>(borradorVacio);
  const ref = useRef<BorradorRifa>(borrador);
  const [locales, setLocalesEstado] = useState<DatosLocales>(localesVacios);
  const refLocales = useRef<DatosLocales>(locales);
  const [ejemplo, setEjemplo] = useState(false);
  const [guardadoA, setGuardadoA] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [sinConexion, setSinConexion] = useState(false);
  const [guardadoAlEntrar, setGuardadoAlEntrar] = useState<BorradorRifa | null>(null);
  const [entrada, setEntrada] = useState<Entrada>(null);

  const poner = useCallback((b: BorradorRifa) => {
    ref.current = b;
    setBorradorEstado(b);
  }, []);
  const setLocales = useCallback((l: DatosLocales) => {
    refLocales.current = l;
    setLocalesEstado(l);
  }, []);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const [r, guardado, inicio, rifas, sesion] = await Promise.all([
        repo.obtenerReglas(),
        repo.obtenerBorrador(),
        repo.obtenerInicio(),
        repo.origen === 'ejemplo' ? repo.listarRifas() : Promise.resolve([]),
        repo.obtenerSesion(),
      ]);
      if (!vivo) return;
      setReglas(r);
      setEnsayo(sesion?.ensayo ?? false);
      if (repo.origen === 'api' && sesion?.hoy) setHoy(sesion.hoy);
      if (sesion) setTitular({ nombre: sesion.rifador.nombre, ...(sesion.rifador.nit ? { nit: sesion.rifador.nit } : {}) });
      setCupo(inicio.cupo);
      const sinCupo = inicio.cupo.usadas >= inicio.cupo.maximo;
      if (guardado) {
        poner(guardado);
        setLocales(localesDesdeBorrador(guardado));
        setGuardadoA(formatearHora(guardado.actualizado));
        setGuardadoAlEntrar(guardado);
        setEjemplo(false);
      } else if (rifas[0]) {
        const e = borradorEjemplo(rifas[0], r);
        poner(e.borrador);
        setLocales(e.locales);
        setEjemplo(true);
      }
      if (rutaEntrada === '/crear/premio') setEntrada(guardado ? 'borrador' : sinCupo ? 'sin-cupo' : null);
      setEstado('listo');
    })().catch(() => {
      if (vivo) setEstado('error');
    });
    return () => {
      vivo = false;
    };
  }, [repo, vuelta, poner, setLocales, rutaEntrada]);

  const guardar = useCallback(
    async (paso?: number) => {
      setGuardando(true);
      try {
        const actual = ref.current;
        const b = await repo.guardarBorrador({ ...actual, paso: Math.max(actual.paso, paso ?? actual.paso) });
        // Si cambió algo mientras se guardaba (p. ej. otra fecha en R9), no se pisa: se toman el id y la hora del
        // guardado, y el cierre de ventas (A-01) solo si sigue siendo para la misma fecha y lotería (o la misma hora
        // del sorteo con número aleatorio, TR1).
        const ahora = ref.current;
        if (ahora === actual) poner(b);
        else {
          const { cierreVentas: _viejo, ...local } = ahora;
          void _viejo;
          const mismo = ahora.fechaSorteo === b.fechaSorteo && ahora.loteria === b.loteria && ahora.tipoSorteo === b.tipoSorteo && ahora.horaSorteo === b.horaSorteo;
          const cierre = mismo ? b.cierreVentas : undefined;
          poner({ ...local, id: b.id, actualizado: b.actualizado, ...(cierre ? { cierreVentas: cierre } : {}) });
        }
        setGuardadoA(formatearHora(b.actualizado));
        setSinConexion(false);
        setEjemplo(false);
        return b;
      } catch {
        setSinConexion(true);
        return null;
      } finally {
        setGuardando(false);
      }
    },
    [repo, poner],
  );

  const valor = useMemo<EstadoAsistente>(
    () => ({
      estado,
      reintentar: () => {
        setEstado('cargando');
        setVuelta((v) => v + 1);
      },
      reglas,
      cupo,
      ensayo,
      hoy,
      titular,
      borrador,
      locales,
      ejemplo,
      guardadoA,
      guardando,
      sinConexion,
      guardadoAlEntrar,
      entrada,
      cerrarEntrada: () => setEntrada(null),
      empezarOtra: async () => {
        try {
          await repo.descartarBorrador();
        } catch (e) {
          return e instanceof ErrorRepositorio && e.message ? e.message : 'No pudimos descartar el borrador. Inténtalo de nuevo.';
        }
        poner(borradorVacio());
        setLocales(localesVacios());
        setEjemplo(false);
        setGuardadoA(null);
        setEntrada(null);
        return null;
      },
      cambiar: (fn) => poner(fn(ref.current)),
      cambiarLocales: (fn) => {
        const l = fn(refLocales.current);
        setLocales(l);
        return l;
      },
      guardar,
      reiniciar: () => {
        poner(borradorVacio());
        setLocales(localesVacios());
        setEjemplo(false);
        setGuardadoA(null);
      },
    }),
    [estado, reglas, cupo, ensayo, hoy, titular, borrador, locales, ejemplo, guardadoA, guardando, sinConexion, guardadoAlEntrar, entrada, repo, poner, setLocales, guardar],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
