'use client';

/**
 * Lo que necesita la página del en vivo: la página de la rifa, el pulso que la mantiene al día y lo que hace quien mira.
 * El pulso va sin sesión (lo comparten todos), se detiene con la pestaña oculta y se pone al día al volver.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ErrorDatos, Esperas, OTRA_VEZ_LO_SUYO_MS, pausaDelPulso, repartoDeLoSuyo, verRifaEnVivo, type ComentarioVivo, type MioVivo, type PaginaVivo, type PulsoVivo } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { useControl } from '@/datos/control';
import { obtenerRepositorio, useSesion } from '@/datos/proveedor';

/** Sin nadie al aire basta con mirar cada tanto si ya salió. */
export const ESPERA_VIVO_MS = 15_000;
/** Si a los 20 s mi comentario no ha llegado en el pulso, ya no está: alguien lo quitó. */
const COMENTARIO_PERDIDO_MS = 20_000;
/** Con dos pulsos perdidos seguidos se dice que se está reconectando. */
const FALLAS_PARA_AVISAR = 2;

const SIN_ENVIAR = 'No pudimos enviarlo. Revisa tu conexión e inténtalo de nuevo.';
export const motivoDe = (e: unknown, sinMotivo = SIN_ENVIAR): string => (e instanceof ErrorDatos && e.codigo !== 'sin_conexion' && e.message ? e.message : sinMotivo);

/** `clave` no cambia aunque el comentario pase de «enviando» a tener id. */
export type ComentarioEnLista = ComentarioVivo & { clave: string };

interface Propio {
  clave: number;
  texto: string;
  desde: number;
  /** El del servidor, cuando ya lo recibió. */
  id?: string;
}

/** Llama a `tarea` cada tanto mientras la pestaña está a la vista, y apenas vuelve a estarlo. Una a la vez. */
export function useCadaTanto(tarea: () => Promise<void>, cada: number, activa: boolean) {
  const ultima = useRef(tarea);
  useEffect(() => {
    ultima.current = tarea;
  });
  useEffect(() => {
    if (!activa) return;
    let vigente = true;
    let corriendo = false;
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const programar = () => {
      clearTimeout(reloj);
      if (vigente && !corriendo && document.visibilityState === 'visible') reloj = setTimeout(() => void correr(), cada);
    };
    const correr = async () => {
      if (corriendo) return;
      corriendo = true;
      await ultima.current();
      corriendo = false;
      programar();
    };
    const alCambiarVista = () => {
      clearTimeout(reloj);
      if (document.visibilityState === 'visible') void correr();
    };
    programar();
    document.addEventListener('visibilitychange', alCambiarVista);
    return () => {
      vigente = false;
      clearTimeout(reloj);
      document.removeEventListener('visibilitychange', alCambiarVista);
    };
  }, [cada, activa]);
}

export function useEnVivo(rifaId: string) {
  const { comprador, cargando } = useSesion();
  const consulta = useConsulta((r) => r.enVivo(rifaId), [rifaId, comprador?.id], { activa: !cargando });
  // Al volver a leer la página (el en vivo terminó) se sigue viendo la que había.
  const [leida, setLeida] = useState<PaginaVivo | null>(null);
  if (consulta.estado === 'listo' && consulta.datos !== leida) setLeida(consulta.datos);
  // Con mucha gente, lo de quien mira llega después que la página.
  const [aparte, setAparte] = useState<{ de: PaginaVivo; mio: MioVivo } | null>(null);
  const pagina = useMemo<PaginaVivo | null>(() => (leida && aparte?.de === leida ? { ...leida, mio: aparte.mio, mioPendiente: false } : leida), [leida, aparte]);

  const [pulso, setPulso] = useState<PulsoVivo | null>(null);
  const [fallas, setFallas] = useState(0);
  const [propios, setPropios] = useState<Propio[]>([]);
  // El mío se ve antes de tener id: conserva su lugar en la lista cuando llega en el pulso.
  const [mios, setMios] = useState<Record<string, number>>({});
  const [gusta, setGusta] = useState<{ dado: boolean; cuantos: number } | null>(null);
  const siguiente = useRef(0);
  const [suerte] = useState(Math.random);
  const [esperas] = useState(() => new Esperas());
  const montado = useRef(false);
  useEffect(() => {
    montado.current = true;
    esperas.abrir();
    return () => {
      montado.current = false;
      esperas.cortar();
    };
  }, [esperas]);

  const ahora: PulsoVivo = pulso ?? pagina?.ahora ?? { enVivo: false, estado: 'nada' };
  const unoDe = ahora.enVivo ? ahora.unoDe : 1;
  const { recargar } = consulta;

  // Si se autoexcluyó no se le muestra la rifa: se sabe por «Tu control», que no espera a nadie, o por lo suyo.
  const { control, error: sinControl } = useControl();
  const reparto = repartoDeLoSuyo(control, sinControl);
  const [intento, setIntento] = useState(0);
  const faltaLoSuyo = Boolean(leida?.mioPendiente) && aparte?.de !== leida;
  useEffect(() => {
    if (!leida || !faltaLoSuyo) return;
    let vigente = true;
    const n = leida.ahora.enVivo ? leida.ahora.unoDe : 1;
    esperas
      .repartir(async () => (vigente ? obtenerRepositorio().mioEnVivo(rifaId) : null), n, reparto)
      .then((mio) => vigente && mio && setAparte({ de: leida, mio }))
      .catch(async () => {
        await esperas.de(OTRA_VEZ_LO_SUYO_MS);
        if (vigente) setIntento((i) => i + 1);
      });
    return () => {
      vigente = false;
    };
  }, [esperas, leida, rifaId, faltaLoSuyo, reparto, intento]);

  const pedir = async () => {
    try {
      const p = await obtenerRepositorio().pulsoEnVivo(rifaId);
      setPulso(p);
      setFallas(0);
      if (p.enVivo) {
        const llegaron = new Set(p.comentarios.map((c) => c.id));
        const limite = Date.now() - COMENTARIO_PERDIDO_MS;
        setPropios((l) => l.filter((c) => !c.id || (!llegaron.has(c.id) && c.desde > limite)));
      }
      // Empezó o terminó: cambia lo demás de la página (la grabación, lo programado, si puede comentar).
      if (p.enVivo !== ahora.enVivo) void esperas.repartir(async () => void (montado.current && recargar()), Math.max(unoDe ?? 1, (p.enVivo && p.unoDe) || 1), 'pagina');
    } catch (e) {
      setFallas((n) => n + 1);
      if (e instanceof ErrorDatos && e.codigo === 'no_encontrado') recargar();
    }
  };
  useCadaTanto(pedir, ahora.enVivo ? pausaDelPulso(ahora.cadaMs, suerte) : ESPERA_VIVO_MS, pagina !== null);

  /** `null` si quedó; si no, el motivo en palabras para devolver el texto al campo. */
  const comentar = async (texto: string): Promise<string | null> => {
    const clave = (siguiente.current += 1);
    setPropios((l) => [...l, { clave, texto, desde: Date.now() }]);
    try {
      const { id } = await obtenerRepositorio().comentarEnVivo(rifaId, texto);
      setMios((m) => ({ ...m, [id]: clave }));
      setPropios((l) => l.map((c) => (c.clave === clave ? { ...c, id } : c)));
      return null;
    } catch (e) {
      setPropios((l) => l.filter((c) => c.clave !== clave));
      return motivoDe(e);
    }
  };

  const delPulso = ahora.enVivo ? ahora.meGusta : 0;
  /** Uno por persona, no se quita. Se ve al instante, aunque con mucha gente se mande un rato después; si falla, vuelve atrás y lanza el error. */
  const darMeGusta = async () => {
    setGusta({ dado: true, cuantos: delPulso + 1 });
    try {
      const cuantos = await esperas.repartir(() => obtenerRepositorio().meGustaEnVivo(rifaId), unoDe);
      setGusta({ dado: true, cuantos });
    } catch (e) {
      setGusta(null);
      throw e;
    }
  };

  const llegaron = ahora.enVivo ? new Set(ahora.comentarios.map((c) => c.id)) : null;
  const comentarios: ComentarioEnLista[] = !ahora.enVivo
    ? []
    : [
        ...ahora.comentarios.map((c): ComentarioEnLista => ({ ...c, clave: mios[c.id] ? `mio-${mios[c.id]}` : c.id })),
        ...propios
          .filter((c) => !c.id || !llegaron?.has(c.id))
          .map((c): ComentarioEnLista => ({ clave: `mio-${c.clave}`, id: c.id ?? `mio-${c.clave}`, autor: pagina?.mio?.esMio ? 'rifador' : 'comprador', alias: comprador?.alias ?? '', texto: c.texto, en: new Date(c.desde).toISOString() })),
      ].slice(-50);

  return {
    pagina,
    verRifa: verRifaEnVivo(comprador !== null, pagina?.mio, control),
    error: consulta.estado === 'error' ? consulta.error : null,
    recargar: useCallback(() => {
      setPulso(null);
      setFallas(0);
      recargar();
    }, [recargar]),
    ahora,
    sinSenal: fallas >= FALLAS_PARA_AVISAR,
    comentarios,
    comentar,
    leGusta: gusta?.dado ?? pagina?.mio?.meGusta ?? false,
    meGusta: Math.max(delPulso, gusta?.cuantos ?? 0),
    darMeGusta,
  };
}

/** Prende y apaga el recordatorio de un en vivo. Se ve al instante y vuelve atrás si falla. */
export function useRecordarVivo(rifaId: string, inicial: boolean) {
  const [elegido, setElegido] = useState<boolean | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const activo = elegido ?? inicial;
  /** `null` si quedó; si no, el motivo. */
  const alternar = async (): Promise<string | null> => {
    setElegido(!activo);
    setOcupado(true);
    try {
      await obtenerRepositorio().recordarEnVivo(rifaId, !activo);
      return null;
    } catch (e) {
      setElegido(activo);
      return motivoDe(e, 'No pudimos guardarlo. Inténtalo de nuevo.');
    } finally {
      setOcupado(false);
    }
  };
  return { activo, ocupado, alternar };
}

export const presenciaVivo = (rifaId: string, sesion: string): Promise<void> => obtenerRepositorio().presenciaEnVivo(rifaId, sesion);
