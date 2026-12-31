'use client';

/**
 * Los comentarios del en vivo y el campo para escribir. Todo es texto de personas: se pinta como texto y no se traduce.
 * La lista sigue lo último solo si quien mira está abajo; si subió a leer, lo que lee no se mueve.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { LARGO_COMENTARIO_VIVO, type ComentarioVivo } from '@clover/datos-compradores';
import { Avatar, Icono } from '@clover/ui-web';
import { IconoFijar } from './iconos';
import type { ComentarioEnLista } from './usar-en-vivo';

/** A menos de esto del final, todavía está siguiendo lo último. */
const CERCA_PX = 48;

const INSIGNIA = { rifador: 'Rifador', clover: 'Equipo' } as const;

function Quien({ c }: { c: ComentarioVivo }) {
  if (c.autor === 'clover')
    return (
      <span className="cv-com__clover" aria-hidden="true">
        <Icono nombre="verificado" tamano={16} />
      </span>
    );
  return <Avatar nombre={c.alias} tamano={32} decorativo rifador={c.autor === 'rifador'} {...(c.autor === 'comprador' ? { iniciales: c.alias.slice(0, 2).toUpperCase() } : {})} {...(c.foto ? { imagen: c.foto } : {})} />;
}

export function PreguntaFijada({ comentario: c }: { comentario: ComentarioVivo }) {
  return (
    <div className="cv-fijada">
      <small>
        <IconoFijar />
        Pregunta fijada
      </small>
      <p translate="no">
        <b>{c.alias}</b> {c.texto}
      </p>
    </div>
  );
}

export function ListaComentarios({ comentarios, className = '' }: { comentarios: ComentarioEnLista[]; className?: string }) {
  const caja = useRef<HTMLUListElement>(null);
  const abajo = useRef(true);
  /** El primero que se ve y a qué altura, para dejarlo quieto si arriba salen los más viejos. */
  const ancla = useRef<{ clave: string; alto: number } | null>(null);

  const alMover = () => {
    const el = caja.current;
    if (!el) return;
    abajo.current = el.scrollHeight - el.scrollTop - el.clientHeight < CERCA_PX;
    const primero = Array.from(el.children).find((x) => (x as HTMLElement).offsetTop + (x as HTMLElement).offsetHeight > el.scrollTop) as HTMLElement | undefined;
    ancla.current = primero?.dataset.clave ? { clave: primero.dataset.clave, alto: primero.offsetTop - el.scrollTop } : null;
  };

  const ultimo = comentarios[comentarios.length - 1]?.clave;
  const primero = comentarios[0]?.clave;
  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return;
    if (abajo.current) {
      el.scrollTop = el.scrollHeight;
      return;
    }
    const fijo = ancla.current;
    const sigue = fijo && (Array.from(el.children).find((x) => (x as HTMLElement).dataset.clave === fijo.clave) as HTMLElement | undefined);
    if (fijo && sigue) el.scrollTop = sigue.offsetTop - fijo.alto;
  }, [primero, ultimo, comentarios.length]);

  if (comentarios.length === 0) return <p className={`cv-com__vacio ${className}`}>Todavía no hay comentarios.</p>;
  return (
    <ul ref={caja} className={`cv-com ${className}`} role="log" aria-label="Comentarios" tabIndex={0} onScroll={alMover}>
      {comentarios.map((c) => (
        <li key={c.clave} data-clave={c.clave}>
          <Quien c={c} />
          <p>
            <b translate="no">{c.alias}</b> {c.autor !== 'comprador' && <span className="cv-com__insignia">{INSIGNIA[c.autor]}</span>} <span translate="no">{c.texto}</span>
          </p>
        </li>
      ))}
    </ul>
  );
}

/**
 * Escribir un comentario. Sin cuenta, tocarlo abre la hoja para entrar. Al enviar se limpia de una; si no quedó, vuelve
 * el texto con el motivo.
 */
export function CampoComentario({
  conCuenta,
  puede,
  alEnviar,
  alPedirCuenta,
  botonSiempre,
}: {
  conCuenta: boolean;
  puede: boolean;
  alEnviar: (texto: string) => Promise<string | null>;
  alPedirCuenta: () => void;
  /** En computador el botón de enviar está siempre; en el celular sale al escribir. */
  botonSiempre?: boolean;
}) {
  const [texto, setTexto] = useState('');
  const [motivo, setMotivo] = useState<string | null>(null);
  if (conCuenta && !puede) return <p className="cv-escribe__no">No puedes comentar en este en vivo. Puedes seguir viéndolo.</p>;

  const enviar = async () => {
    const limpio = texto.trim();
    if (!limpio) return;
    setTexto('');
    setMotivo(null);
    const fallo = await alEnviar(limpio);
    if (!fallo) return;
    setMotivo(fallo);
    // Si ya empezó a escribir otro, no se lo borra.
    setTexto((t) => t || limpio);
  };
  const boton = (
    <button type={conCuenta ? 'submit' : 'button'} className="cl-btn-icono cl-btn-icono--relleno" aria-label="Enviar comentario" {...(conCuenta ? { disabled: !texto.trim() } : { onClick: alPedirCuenta })}>
      <Icono nombre="enviar" tamano={24} />
    </button>
  );
  return (
    <form
      className="cv-escribe"
      onSubmit={(e) => {
        e.preventDefault();
        void enviar();
      }}
    >
      {motivo && (
        <p className="cv-escribe__motivo" role="alert" id="cv-motivo">
          <Icono nombre="alerta" tamano={16} />
          {motivo}
        </p>
      )}
      <div className="cv-escribe__fila">
        {conCuenta ? (
          <input
            type="text"
            className="cv-escribe__campo"
            placeholder="Escribe un comentario"
            aria-label="Escribe un comentario"
            aria-describedby={motivo ? 'cv-motivo' : undefined}
            aria-invalid={motivo ? true : undefined}
            maxLength={LARGO_COMENTARIO_VIVO}
            enterKeyHint="send"
            autoComplete="off"
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setMotivo(null);
            }}
          />
        ) : (
          <button type="button" className="cv-escribe__campo" onClick={alPedirCuenta}>
            Escribe un comentario
          </button>
        )}
        {(botonSiempre || (conCuenta && texto.trim())) && boton}
      </div>
    </form>
  );
}
