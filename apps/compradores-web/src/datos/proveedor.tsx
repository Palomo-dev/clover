'use client';

/**
 * Proveedor de datos: un solo repositorio por pestaña del navegador y la sesión del comprador.
 * Las pantallas solo leen por `useRepositorio`, `useConsulta` y `useSesion`.
 *
 * Sesión única (norma de Coljuegos, plan A-06): si la API (o el repositorio de ejemplo) avisa que la sesión se
 * perdió, o cualquier llamada falla con `sesion_reemplazada`, la sesión se refresca y `AvisoSesionPerdida` dice
 * «Abriste Clover en otro dispositivo» y lleva a `/ingresar?volver=<ruta actual>`. Lo que la persona tenía a
 * medias (la reserva, la selección de C4, el borrador del registro y lo escrito en un chat) vive en
 * `sessionStorage` y sigue ahí al volver.
 *
 * Variables de entorno:
 * - NEXT_PUBLIC_CLOVER_DATOS = ejemplo | api (por defecto, ejemplo)
 * - NEXT_PUBLIC_CLOVER_API_URL = URL base de la API (solo con api)
 * - NEXT_PUBLIC_CLOVER_ENSAYO = 1 en ensayo (muestra las ayudas para simular; no cambia ningún código)
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { conInvitado, type Comprador, type RepositorioCompradores } from '@clover/datos-compradores';
import { ESCENAS_CONTROL, ESCENAS_VIVO, crearRepositorioEjemplo, type EscenaControl, type OpcionesVivoEjemplo } from '@clover/datos-compradores/ejemplo';
import { crearRepositorioApi } from '@clover/datos-compradores/api';
import { guardaDeSesion } from '@clover/tokens/red';
import { AvisoInvitado } from '@/locales/aviso-invitado';
import { AvisoSesionPerdida } from '@/locales/sesion-perdida';
import { comoEstaPagina, URL_API } from './entorno';
import { useHidratado } from './hidratado';
import { almacenInvitado } from './invitado';
import { alCambiarSesionPerdida, avisarSesionPerdida, conAvisoDeSesion, sesionPerdidaActual } from './sesion-perdida';

export { useHidratado } from './hidratado';

const CLAVE_SESION = 'clover-compradores-sesion';
/** Dice que hay sesión; la sesión de verdad va en una cookie que la página no puede leer. */
const marca = guardaDeSesion('clover-compradores-token');
const CLAVE_RESERVAS = 'clover-compradores-reservas';

/** Las reservas sin sesión de esta pestaña: así recargar no las pierde. */
const tokensReserva = {
  leer(): Record<string, string> {
    if (typeof window === 'undefined') return {};
    try {
      return JSON.parse(window.sessionStorage.getItem(CLAVE_RESERVAS) ?? '{}') as Record<string, string>;
    } catch {
      return {};
    }
  },
  guardar(tokens: Record<string, string>) {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(CLAVE_RESERVAS, JSON.stringify(tokens));
    } catch {
      // Sin almacenamiento, siguen en memoria.
    }
  },
};


let repositorio: RepositorioCompradores | null = null;

function sesionGuardada(): boolean {
  if (typeof window === 'undefined') return true;
  return window.localStorage.getItem(CLAVE_SESION) !== 'no';
}

/** La sesión se perdió (sesión única o vencida): se anota para el aviso. */
const alPerderSesion = (motivo: 'reemplazada' | 'vencida') => avisarSesionPerdida(motivo);

/** Con datos de ejemplo, `?control=` al abrir la página muestra «Tu control» en ese momento (ver `ESCENAS_CONTROL`). */
function escenaControl(): EscenaControl | undefined {
  if (typeof window === 'undefined') return undefined;
  const pedida = new URLSearchParams(window.location.search).get('control');
  return ESCENAS_CONTROL.find((e) => e === pedida);
}

/** Con datos de ejemplo, `?vivo=` pone el en vivo de la moto en ese momento (ver `ESCENAS_VIVO`). */
function escenaVivo(): OpcionesVivoEjemplo {
  if (typeof window === 'undefined') return {};
  const pedida = new URLSearchParams(window.location.search).get('vivo');
  const escena = ESCENAS_VIVO.find((e) => e === pedida);
  return escena ? { escenas: { 'moto-yamaha-mt03': escena } } : {};
}

/** Repositorio según el entorno (el de ejemplo vive en memoria). */
function crearSegunEntorno(): RepositorioCompradores {
  const modo = process.env.NEXT_PUBLIC_CLOVER_DATOS ?? 'ejemplo';
  if (modo === 'api') {
    // En modo API no hay datos de ejemplo: lo que no tiene ruta falla con `no_implementado` (ver BRECHAS-api.md).
    return crearRepositorioApi({
      baseUrl: comoEstaPagina(URL_API),
      sesionEnCookie: true,
      token: marca.leer,
      guardarToken: marca.guardar,
      tokensReserva,
      alPerderSesion,
      // Se va a la página de la pasarela en esta misma pestaña; ella devuelve a la compra (`?referencia=`).
      abrirPasarela: (url) => {
        window.location.assign(url);
        return new Promise(() => undefined);
      },
    });
  }
  return crearRepositorioEjemplo({ latenciaMs: 300, sesionIniciada: sesionGuardada(), rifasNuevas: true, alPerderSesion, control: escenaControl(), vivo: escenaVivo() });
}

/** Nota `sesion_reemplazada` en cualquier llamada y, sin cuenta, deja en este navegador lo que la persona sigue, guarda y le gusta. */
const envolver = (repo: RepositorioCompradores) => conAvisoDeSesion(conInvitado(repo, almacenInvitado));

/** Repositorio único de la pestaña. */
export function obtenerRepositorio(): RepositorioCompradores {
  if (!repositorio) repositorio = envolver(crearSegunEntorno());
  return repositorio;
}

/**
 * Solo para pruebas: usa este repositorio (envuelto igual que el real). `null` vuelve al del entorno.
 * Al crear un repositorio de ejemplo para la prueba, pásale `alPerderSesion: avisarSesionPerdida`.
 */
export function ponerRepositorio(repo: RepositorioCompradores | null): void {
  repositorio = repo ? envolver(repo) : null;
}

export const ensayo = process.env.NEXT_PUBLIC_CLOVER_ENSAYO === '1';

interface ContextoSesion {
  /** Quien ya tiene su cuenta completa. Con el código confirmado y sin sus datos todavía no es nadie: va en `porTerminar`. */
  comprador: Comprador | null;
  /** Confirmó su código y salió antes de dar sus datos: sigue sin cuenta y /ingresar retoma en ese paso. */
  porTerminar: Comprador | null;
  /** true mientras se averigua si hay sesión. */
  cargando: boolean;
  refrescar: () => Promise<void>;
  salir: () => Promise<void>;
  /** Marca la sesión como iniciada tras C5 o /ingresar. */
  marcarIngreso: () => Promise<void>;
}

const Contexto = createContext<ContextoSesion | null>(null);

export function ProveedorDatos({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Comprador | null>(null);
  const comprador = sesion?.porCompletar ? null : sesion;
  const porTerminar = sesion?.porCompletar ? sesion : null;
  const [cargando, setCargando] = useState(true);

  const refrescar = useCallback(async () => {
    try {
      setSesion(await obtenerRepositorio().sesion());
    } catch {
      setSesion(null);
    } finally {
      setCargando(false);
    }
  }, []);

  // Primera lectura de la sesión: el estado se pone solo en las respuestas, no en el cuerpo del efecto.
  useEffect(() => {
    let vigente = true;
    obtenerRepositorio()
      .sesion()
      .then(
        (c) => vigente && (setSesion(c), setCargando(false)),
        () => vigente && (setSesion(null), setCargando(false)),
      );
    return () => {
      vigente = false;
    };
  }, []);

  // Sesión perdida: la de este dispositivo ya no sirve. Se quita la persona de la cabecera y de las pantallas.
  useEffect(
    () =>
      alCambiarSesionPerdida(() => {
        if (!sesionPerdidaActual()) return;
        try {
          window.localStorage.setItem(CLAVE_SESION, 'no');
        } catch {
          /* almacenamiento bloqueado */
        }
        setSesion(null);
      }),
    [],
  );

  const salir = useCallback(async () => {
    await obtenerRepositorio().cerrarSesion();
    window.localStorage.setItem(CLAVE_SESION, 'no');
    setSesion(null);
  }, []);

  const marcarIngreso = useCallback(async () => {
    window.localStorage.setItem(CLAVE_SESION, 'si');
    await refrescar();
  }, [refrescar]);

  const valor = useMemo(
    () => ({ comprador, porTerminar, cargando, refrescar, salir, marcarIngreso }),
    [comprador, porTerminar, cargando, refrescar, salir, marcarIngreso],
  );
  return (
    <Contexto.Provider value={valor}>
      {children}
      <AvisoSesionPerdida />
      <AvisoInvitado sinCuenta={!cargando && !comprador} />
    </Contexto.Provider>
  );
}

/**
 * Sesión del comprador. Mientras el componente se hidrata devuelve lo mismo que pintó el servidor
 * (sin sesión, cargando), porque las páginas dentro de Suspense se hidratan después de que el
 * proveedor ya leyó la sesión y, si no, el HTML no coincide.
 */
export function useSesion(): ContextoSesion {
  const c = useContext(Contexto);
  const hidratado = useHidratado();
  if (!c) throw new Error('useSesion debe usarse dentro de ProveedorDatos');
  if (!hidratado) return { ...c, comprador: null, porTerminar: null, cargando: true };
  return c;
}

export function useRepositorio(): RepositorioCompradores {
  return obtenerRepositorio();
}
