'use client';

/**
 * Piezas comunes del chat del rifador (R22 a R26): fechas cortas, fragmento oculto,
 * avisos de bloqueo, tarjeta de rifa fija, aviso breve y menú de opciones.
 */
import Link from 'next/link';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AVISOS_CHAT,
  formatearCantidad,
  formatearFecha,
  formatearHora,
  formatearPesos,
  loteria,
  type AvisoOcultado,
  type Rifa,
} from '@clover/datos-rifadores';
import { Icono } from '@/locales/icono';

/** Lo que `ocultarContactos` deja en lugar de un teléfono o un enlace. */
export const MARCA_OCULTO = '••••';

/** `09:34` si es de hoy; `28/11/2026` si es de otro día (bandeja). */
export function cuandoCorto(instante: string, hoy: string): string {
  return instante.slice(0, 10) === hoy ? formatearHora(instante) : formatearFecha(instante);
}

/** Iniciales de un nombre o de un alias: «Laura Restrepo» → LR, «laura.r» → LR. */
export function iniciales(texto: string): string {
  const partes = texto.split(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]+/).filter(Boolean);
  if (partes.length === 0) return '?';
  const [a = '', b = ''] = partes;
  return (b ? `${a.charAt(0)}${b.charAt(0)}` : a.slice(0, 2)).toUpperCase();
}

/** Iniciales de un nombre propio, con las palabras en mayúscula (como el menú): «Motos del Valle S.A.S.» → MV. */
export function inicialesNombre(nombre: string): string {
  const palabras = nombre.split(/\s+/).filter((p) => /^[A-ZÁÉÍÓÚÑ]/.test(p));
  return palabras.length >= 2 ? palabras.slice(0, 2).map((p) => p[0]).join('') : iniciales(nombre);
}

/** «Laura Restrepo» → «Laura R.» (en el chat solo se ve el nombre y la inicial del apellido). */
export function nombreCorto(nombre: string): string {
  const [primero, segundo] = nombre.split(/\s+/);
  return segundo ? `${primero} ${segundo[0]}.` : (primero ?? nombre);
}

const ETIQUETA_OCULTO: Record<AvisoOcultado, string> = { telefono: 'Teléfono oculto', 'enlace-pago': 'Enlace oculto' };

/**
 * Texto de un mensaje con lo oculto dibujado como Fragmento oculto (f7): píldora con el ícono
 * «ojo tachado» y «Teléfono oculto» o «Enlace oculto». Lo original nunca llega a la pantalla;
 * la marca `••••` del repositorio queda dentro de la píldora para lectores y copias.
 */
export function TextoConOcultos({ texto, avisos }: { texto: string; avisos?: AvisoOcultado[] }) {
  const trozos = texto.split(MARCA_OCULTO);
  if (trozos.length === 1) return <>{texto}</>;
  const tipos = avisos && avisos.length ? avisos : (['telefono'] as AvisoOcultado[]);
  return (
    <>
      {trozos.map((t, i) => {
        const tipo = tipos[Math.min(i, tipos.length - 1)] ?? 'telefono';
        return (
          <Fragment key={i}>
            {t}
            {i < trozos.length - 1 ? (
              <span className="cl-dato-oculto w7-oculto">
                <Icono nombre="ojo-tachado" tamano={16} />
                <span className="r7m-oculto">{MARCA_OCULTO} </span>
                {ETIQUETA_OCULTO[tipo]}
              </span>
            ) : null}
          </Fragment>
        );
      })}
    </>
  );
}

/** Aviso de bloqueo en chat (COMUN): centrado, visible para las dos partes. */
export function AvisoBloqueo({ tipo }: { tipo: AvisoOcultado }) {
  return (
    <p className="cl-chat__bloqueo" role="note">
      <Icono nombre="candado" tamano={20} />
      <span>{AVISOS_CHAT[tipo]}</span>
    </p>
  );
}

/** Texto con cifras y fechas en Geist Mono (`w7-d`), como lo marcan las mesas. */
export function ConCifras({ texto }: { texto: string }) {
  const partes = texto.split(/(\$ \d+(?:\.\d{3})*|\d{2}\/\d{2}\/\d{4}|\d{1,2}:\d{2}|Res\. \d+ de \d{4}|N\.º \d+|\d+(?:\.\d{3})*)/g);
  return (
    <>
      {partes.map((p, i) =>
        i % 2 === 1 ? (
          <span key={i} className="w7-d">
            {p}
          </span>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

/** Tarjeta de rifa en chat, variante fija (R23, R24): lleva al panel de la rifa. */
export function TarjetaRifaFija({ rifa }: { rifa: Rifa }) {
  const porcentaje = Math.round((rifa.vendidos / rifa.boletos) * 100);
  return (
    <Link className="w7-tarjeta-fija" href={`/rifas/${rifa.id}`} aria-label={`${rifa.titulo}: ver el panel de la rifa`}>
      <span className="cl-foto">
        <Icono nombre="premio" tamano={20} />
      </span>
      <span className="w7-pila-1" style={{ minWidth: 0, gap: 0 }}>
        <span className="w7-fuerte w7-corta">{rifa.titulo}</span>
        <span className="w7-pie">
          <span className="w7-mono">{formatearPesos(rifa.precio)}</span> · <span className="w7-mono">{formatearCantidad(rifa.vendidos)}</span> de{' '}
          <span className="w7-mono">{formatearCantidad(rifa.boletos)}</span> vendidos
        </span>
        <span className="cl-progreso">
          <span className="cl-progreso__barra" style={{ display: 'block' }}>
            <span style={{ ['--valor' as string]: `${porcentaje}%` }} />
          </span>
        </span>
        <span className="w7-pie">
          Sorteo <span className="w7-mono">{`${formatearFecha(rifa.fechaSorteo)} · ${rifa.horaSorteo}`}</span> · {loteria(rifa.loteria).nombre}
        </span>
      </span>
      <Icono nombre="adelante" tamano={20} />
    </Link>
  );
}

/** Aviso breve (toast) abajo al centro, con acción opcional («Deshacer»). */
export function AvisoBreve({ texto, accion, alCerrar, error }: { texto: string; accion?: { texto: string; alElegir: () => void }; alCerrar: () => void; error?: boolean }) {
  useEffect(() => {
    const t = setTimeout(alCerrar, 6000);
    return () => clearTimeout(t);
  }, [alCerrar, texto]);
  return (
    <div className="cl-toast w7-toast r7m-toast" role="status" aria-live="polite">
      <Icono nombre={error ? 'alerta' : 'check-circulo'} tamano={20} className={error ? 'r7m-toast__alerta' : undefined} />
      <span>{texto}</span>
      {accion ? (
        <button className="cl-btn cl-btn--texto w7-toast__accion" type="button" onClick={accion.alElegir}>
          {accion.texto}
        </button>
      ) : null}
    </div>
  );
}

export interface OpcionMenu {
  texto: string;
  icono?: string;
  alElegir: () => void;
}

/** Botón «Más opciones» con su menú (equivale a la hoja inferior de la app). Escape cierra. */
export function MenuOpciones({ etiqueta = 'Más opciones', opciones, icono = 'mas-opciones', claseBoton }: { etiqueta?: string; opciones: OpcionMenu[]; icono?: string; claseBoton?: string }) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!abierto) return;
    caja.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const fuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAbierto(false);
        boton.current?.focus();
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const items = Array.from(caja.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        const sig = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
        items[sig]?.focus();
      }
    };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto]);
  return (
    <div className="r7m-menu" ref={caja}>
      <button ref={boton} className={`cl-btn-icono${claseBoton ? ` ${claseBoton}` : ''}`} type="button" aria-label={etiqueta} aria-haspopup="menu" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>
        <Icono nombre={icono} />
      </button>
      {abierto ? (
        <div className="r7m-menu__lista" role="menu" aria-label={etiqueta}>
          {opciones.map((o) => (
            <button
              key={o.texto}
              type="button"
              role="menuitem"
              className="r7m-menu__item"
              onClick={() => {
                setAbierto(false);
                o.alElegir();
              }}
            >
              {o.icono ? <Icono nombre={o.icono} tamano={20} /> : null}
              {o.texto}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Columna de contexto vacía (gris 50) mientras no hay conversación abierta. */
export function ContextoVacio() {
  return <aside className="w-chat__contexto w7-contexto--vacio" aria-label="Contexto" />;
}

/** Centro con estado vacío del chat (R22, R25). */
export function CentroVacio({ icono, titulo, texto, children, etiqueta = 'Conversación' }: { icono: string; titulo: string; texto: string; children?: ReactNode; etiqueta?: string }) {
  return (
    <section className="w-chat__hilo" aria-label={etiqueta} style={{ justifyContent: 'center' }}>
      <div className="cl-estado">
        <span className="cl-icono-caja cl-icono-caja--l">
          <Icono nombre={icono} tamano={48} />
        </span>
        <h2 className="cl-estado__titulo">{titulo}</h2>
        <p className="cl-estado__texto">{texto}</p>
        {children ? <div className="cl-grupo-botones">{children}</div> : null}
      </div>
    </section>
  );
}
