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
import { ErrorRepositorio, formatearHora, HOY_CREACION, type BorradorRifa, type PlanPremios, type ReglasRifa, type RepositorioRifadores, type ResumenInicio } from '@clover/datos-rifadores';
import { RIFADOR } from '@clover/datos-rifadores/ejemplo';
import { useRepositorio } from '@/datos/proveedor';
import { horaAhora } from '@/locales/kit';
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
  /** El último guardado falló: lo que se ve no está en el repositorio. */
  sinConexion: boolean;
  /** Lo que respondió el servidor si no aceptó el cambio (no es un problema de conexión). */
  motivoSinGuardar: string | null;
  /** Qué quedó sin guardar, en palabras: «el precio del boleto». */
  sinGuardar: string | null;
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
  /**
   * Cambia el combo en el repositorio (agregar, guardar, quitar, ordenar, papeles, gastos) y deja el borrador al día con
   * el plan que responde. Si el borrador todavía no existe, lo guarda antes. Devuelve el mensaje del error, o null.
   */
  enCombo: (fn: (repo: RepositorioRifadores, rifaId: string) => Promise<PlanPremios>) => Promise<string | null>;
  /** «Un solo premio» o «Un combo»: true, ya se eligió en esta entrada; false, volvió a la pregunta; null, según el borrador. */
  tipoElegido: boolean | null;
  elegirTipo: (elegido: boolean | null) => void;
}

/** El borrador con el plan de premios que respondió el repositorio: la suma y la portada mandan en el premio. */
export function conPlan(b: BorradorRifa, plan: PlanPremios): BorradorRifa {
  const { combo: _antes, ...resto } = b;
  const primero = plan.premios[0];
  if (!plan.esCombo) {
    if (!_antes) return resto;
    // De combo a un solo premio: queda el que había.
    const fotos = primero?.fotosRef ?? [];
    return {
      ...resto,
      premio: {
        tieneVideo: resto.premio.tieneVideo ?? false,
        ...(resto.premio.videoRef ? { videoRef: resto.premio.videoRef } : {}),
        fotos: fotos.length,
        fotosRef: fotos,
        ...(primero ? { nombre: primero.nombre, categoria: primero.categoria, ...(primero.valor ? { valor: primero.valor } : {}), ...(primero.descripcion ? { descripcion: primero.descripcion } : {}) } : {}),
      },
    };
  }
  const { nombre: _n, valor: _v, categoria: _c, ...premio } = resto.premio;
  return {
    ...resto,
    combo: plan,
    premio: { ...premio, ...(plan.nombre ? { nombre: plan.nombre } : {}), ...(plan.suma ? { valor: plan.suma } : {}), ...(primero ? { categoria: primero.categoria } : {}) },
    ...(resto.poliza?.modo === 'aliada' ? { poliza: { ...resto.poliza, valorAsegurado: plan.suma } } : {}),
  };
}

/** El último cambio que no está en el repositorio, en palabras. */
function cambioPendiente(antes: BorradorRifa, ahora: BorradorRifa): string | null {
  const dif = (x: unknown, y: unknown) => JSON.stringify(x ?? null) !== JSON.stringify(y ?? null);
  const { fotos: f1, fotosRef: r1, tieneVideo: v1, videoRef: w1, ...p1 } = antes.premio;
  const { fotos: f2, fotosRef: r2, tieneVideo: v2, videoRef: w2, ...p2 } = ahora.premio;
  const cambios = [
    dif(p1, p2) ? 'los datos del premio' : '',
    dif([f1, r1], [f2, r2]) ? 'las fotos del premio' : '',
    dif([v1, w1], [v2, w2]) ? 'el video del premio' : '',
    dif(antes.boletos, ahora.boletos) ? 'la cantidad de boletos' : '',
    dif(antes.precio, ahora.precio) ? 'el precio del boleto' : '',
    dif([antes.loteria, antes.fechaSorteo, antes.horaSorteo, antes.tipoSorteo], [ahora.loteria, ahora.fechaSorteo, ahora.horaSorteo, ahora.tipoSorteo]) ? 'el sorteo' : '',
    dif(antes.evidencias, ahora.evidencias) ? 'las pruebas' : '',
    dif(antes.compraMinima?.cantidad, ahora.compraMinima?.cantidad) ? 'la compra mínima' : '',
    dif([antes.lugar?.tipo, antes.lugar?.codigos], [ahora.lugar?.tipo, ahora.lugar?.codigos]) ? 'dónde se vende' : '',
    dif(antes.poliza, ahora.poliza) ? 'la póliza' : '',
  ].filter(Boolean);
  return cambios.length < 2 ? (cambios[0] ?? null) : `${cambios.slice(0, -1).join(', ')} y ${cambios[cambios.length - 1]}`;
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
  const [motivoSinGuardar, setMotivoSinGuardar] = useState<string | null>(null);
  // Lo último que se sabe que está en el repositorio (o el borrador con el que se entró).
  const [base, setBase] = useState<BorradorRifa>(borrador);
  const [guardadoAlEntrar, setGuardadoAlEntrar] = useState<BorradorRifa | null>(null);
  const [entrada, setEntrada] = useState<Entrada>(null);
  const [tipoElegido, elegirTipo] = useState<boolean | null>(null);
  /** El id con el que el borrador está en el repositorio, si está. */
  const enRepo = useRef<string | null>(null);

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
        setBase(guardado);
        setLocales(localesDesdeBorrador(guardado));
        setGuardadoA(formatearHora(guardado.actualizado));
        setGuardadoAlEntrar(guardado);
        setEjemplo(false);
        enRepo.current = guardado.id;
      } else if (rifas[0]) {
        const e = borradorEjemplo(rifas[0], r);
        // `?combo=`: los combos ya armados del ejemplo (`vacio`, `uno`, `cinco`, `corto`, `listo`, `chico`; sin nombre, los tres premios).
        const escena = new URLSearchParams(window.location.search).get('combo');
        if (escena !== null) {
          const { evidencias: _sin, ...base } = e.borrador;
          e.borrador = await repo.guardarBorrador({
            ...base,
            id: `BR-COMBO${/^(vacio|uno|cinco|corto|listo|chico)$/.test(escena) ? `-${escena}` : ''}`,
            evidencias: [],
            boletos: 10_000,
            precio: escena === 'corto' ? 60_000 : escena === 'chico' ? 10_000 : 50_000,
            fechaSorteo: '2027-02-26',
            horaSorteo: '23:00',
            loteria: 'medellin',
            lugar: { tipo: 'departamento', codigos: ['05'], texto: 'Antioquia', lugares: [{ codigo: '05', nombre: 'Antioquia', departamento: 'Antioquia' }] },
          });
          // La póliza de la aliada cubre lo que suma el combo.
          if (e.borrador.poliza?.modo === 'aliada' && e.borrador.combo) e.borrador = { ...e.borrador, poliza: { ...e.borrador.poliza, valorAsegurado: e.borrador.combo.suma } };
          e.locales = { ...e.locales, fotos: [], video: null, evidencias: {} };
          enRepo.current = e.borrador.id;
          if (!vivo) return;
        }
        poner(e.borrador);
        setBase(e.borrador);
        setLocales(e.locales);
        setEjemplo(true);
      }
      // Con `?sigue=1` la persona ya eligió en «¿Qué quieres crear?»: no se le pregunta otra vez.
      const yaEligio = new URLSearchParams(window.location.search).has('sigue');
      if (rutaEntrada === '/crear/premio' && !yaEligio) setEntrada(guardado ? 'borrador' : sinCupo ? 'sin-cupo' : null);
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
        enRepo.current = b.id;
        setBase(b);
        setGuardadoA(formatearHora(b.actualizado));
        setSinConexion(false);
        setMotivoSinGuardar(null);
        setEjemplo(false);
        return b;
      } catch (e) {
        setSinConexion(true);
        setMotivoSinGuardar(e instanceof ErrorRepositorio && e.codigo !== 'red' ? e.message : null);
        return null;
      } finally {
        setGuardando(false);
      }
    },
    [repo, poner],
  );

  const enCombo = useCallback<EstadoAsistente['enCombo']>(
    async (fn) => {
      if (enRepo.current !== ref.current.id && !(await guardar())) return 'No pudimos guardar el borrador. Revisa tu conexión e intenta de nuevo.';
      setGuardando(true);
      try {
        poner(conPlan(ref.current, await fn(repo, ref.current.id)));
        setBase((antes) => ({ ...antes, premio: ref.current.premio, ...(ref.current.combo ? { combo: ref.current.combo } : {}) }));
        setGuardadoA(horaAhora());
        setEjemplo(false);
        return null;
      } catch (e) {
        return e instanceof ErrorRepositorio && e.message ? e.message : 'No pudimos guardar el cambio. Intenta de nuevo.';
      } finally {
        setGuardando(false);
      }
    },
    [guardar, poner, repo],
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
      motivoSinGuardar,
      sinGuardar: sinConexion ? cambioPendiente(base, borrador) : null,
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
        elegirTipo(null);
        enRepo.current = null;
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
        elegirTipo(null);
        enRepo.current = null;
      },
      enCombo,
      tipoElegido,
      elegirTipo,
    }),
    [estado, reglas, cupo, ensayo, hoy, titular, borrador, locales, ejemplo, guardadoA, guardando, sinConexion, motivoSinGuardar, base, guardadoAlEntrar, entrada, repo, poner, setLocales, guardar, enCombo, tipoElegido],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
