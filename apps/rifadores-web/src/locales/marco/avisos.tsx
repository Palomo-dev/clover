'use client';

/**
 * La campana de arriba y su lista de avisos: ventas, preguntas, revisiones, sorteo y pagos. Los da el repositorio con lo
 * que ya se leyó; al abrir la lista quedan leídos todos.
 */
import Link from 'next/link';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { formatearFecha, formatearHora, type AvisoRecibido, type IconoAviso } from '@clover/datos-rifadores';
import { BotonIcono } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { useVariante } from '@/locales/variante';
import { useUltimos } from '../kit/ultimos';
import { FilaMenu, MenuEmergente } from '../kit/menu';

const CUANTOS = 8;

const ICONO: Record<IconoAviso, NombreIcono> = {
  boleto: 'boleto',
  alerta: 'alerta',
  reloj: 'reloj',
  campana: 'notificaciones',
  corona: 'ganador',
  regalo: 'regalo',
  plata: 'finanzas',
  cadena: 'enlace',
  chat: 'mensajes',
  video: 'video',
  persona: 'perfil',
  escudo: 'autorizacion',
};

/** «hace 3 min», «Hoy, 08:10», «Ayer» o la fecha. */
export function haceCuanto(instante: string, ahora = Date.now()): string {
  const min = Math.floor((ahora - Date.parse(instante)) / 60_000);
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  const dia = (n: number) => new Date(n - 5 * 3_600_000).toISOString().slice(0, 10);
  if (instante.slice(0, 10) === dia(ahora)) return `Hoy, ${formatearHora(instante)}`;
  return instante.slice(0, 10) === dia(ahora - 86_400_000) ? 'Ayer' : formatearFecha(instante);
}

/** A dónde lleva un aviso. El servidor manda la ruta; los casos de Soporte tienen aquí la suya. */
export function rutaDeAviso(a: AvisoRecibido): string | null {
  if (!a.enlace) return null;
  if (a.enlace.pantalla === 'reclamo') return a.enlace.datos.reclamo ? `/historial?vista=caso&caso=${encodeURIComponent(a.enlace.datos.reclamo)}` : '/historial?seccion=soporte';
  // Solo rutas de esta app: nunca una dirección completa que llegue en un dato.
  return /^\/(?![/\\])/.test(a.enlace.ruta) ? a.enlace.ruta : null;
}

const SinLeer = createContext<{ cuantos: number; alLeer: () => void }>({ cuantos: 0, alLeer: () => undefined });

/** Cuenta los avisos sin leer una vez por página, y otra al volver a la pestaña. `fijo`: con punto, para una variante. */
export function ProveedorAvisos({ fijo, children }: { fijo: boolean; children: ReactNode }) {
  const carga = useDatos((r) => r.contarAvisosSinLeer(), []);
  const { datos } = useUltimos(carga);
  const [leidos, setLeidos] = useState(false);
  const { recargar } = carga;
  useEffect(() => {
    const volver = () => {
      setLeidos(false);
      recargar();
    };
    window.addEventListener('focus', volver);
    return () => window.removeEventListener('focus', volver);
  }, [recargar]);
  const cuantos = leidos ? 0 : Math.max(datos ?? 0, fijo ? 1 : 0);
  const valor = useMemo(() => ({ cuantos, alLeer: () => setLeidos(true) }), [cuantos]);
  return <SinLeer.Provider value={valor}>{children}</SinLeer.Provider>;
}

export function Avisos() {
  const { cuantos } = useContext(SinLeer);
  return (
    <MenuEmergente
      etiqueta="Avisos"
      ancho={420}
      className={cuantos ? 'rw-campana is-nueva' : 'rw-campana'}
      boton={(p) => <BotonIcono icono="notificaciones" etiqueta={cuantos ? `Notificaciones, ${cuantos === 1 ? '1 nueva' : `${cuantos} nuevas`}` : 'Notificaciones'} variante="relleno" {...(cuantos ? { 'data-cuantos': cuantos > 99 ? '99+' : cuantos } : {})} {...p} />}
    >
      <ListaAvisos />
    </MenuEmergente>
  );
}

function ListaAvisos() {
  const variante = useVariante();
  const repo = useRepositorio();
  const { alLeer } = useContext(SinLeer);
  const carga = useDatos((r) => r.listarAvisos(CUANTOS), []);
  const datos = carga.estado === 'listo' ? (variante === 'avisos-vacio' ? [] : carga.datos.avisos) : null;
  const falla = carga.estado === 'error' || variante === 'avisos-error';
  // Quedan leídos al verlos, pero el punto de los nuevos sigue mientras la lista esté abierta.
  const hayNuevos = Boolean(datos?.some((a) => !a.leido));
  useEffect(() => {
    if (!hayNuevos) return;
    repo.marcarAvisosLeidos().then(alLeer, () => undefined);
  }, [hayNuevos, repo, alLeer]);
  return (
    <>
      <div className="rw-at-avisos__cabeza">
        <p className="rw-pop__titulo">Avisos</p>
        <Link className="cl-btn cl-btn--texto cl-btn--compacto rw-idi-enlace" href="/perfil/notificaciones">
          Ajustes
        </Link>
      </div>
      {falla ? (
        <div className="rw-pop__nota" role="alert">
          <p>No pudimos cargar tus avisos.</p>
          <button type="button" className="cl-btn cl-btn--compacto cl-btn--secundario" onClick={carga.recargar}>
            Reintentar
          </button>
        </div>
      ) : !datos ? (
        <p className="rw-pop__nota" role="status">
          Cargando tus avisos…
        </p>
      ) : datos.length === 0 ? (
        <div className="rw-pop__vacio">
          <b>Estás al día</b>
          <p>Aquí te avisamos de ventas, preguntas y pagos.</p>
        </div>
      ) : (
        datos.map((a) => {
          const ruta = rutaDeAviso(a);
          return (
            <FilaMenu
              key={a.id}
              icono={ICONO[a.icono]}
              apoyo={[a.detalle, haceCuanto(a.instante)].filter(Boolean).join(' · ')}
              {...(ruta ? { href: ruta } : { alElegir: () => undefined })}
              {...(a.leido ? {} : { derecha: <i className="rw-at-punto" aria-label="Nuevo" role="img" /> })}
            >
              {a.titulo}
            </FilaMenu>
          );
        })
      )}
    </>
  );
}
