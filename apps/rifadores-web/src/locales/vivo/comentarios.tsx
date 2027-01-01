'use client';

/** Láminas 04 y 05: la pregunta fijada, los comentarios, escribirles a todos y lo que se puede hacer con cada uno. */
import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import type { ComentarioVivo } from '@clover/datos-rifadores';
import { BotonIcono, Icono } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { Dialogo } from '@/locales/kit';
import { CaraVivo, FilaVivo } from './piezas';

export const MAXIMO_COMENTARIO = 200;

export function Charla({
  comentarios,
  fijado,
  alElegir,
  respondeA,
  alDejarDeResponder,
  alEnviar,
  campo,
}: {
  comentarios: readonly ComentarioVivo[];
  fijado: ComentarioVivo | undefined;
  alElegir: (c: ComentarioVivo) => void;
  respondeA: ComentarioVivo | null;
  alDejarDeResponder: () => void;
  /** Dice si se mandó: si no, el texto se queda escrito. */
  alEnviar: (texto: string) => Promise<boolean>;
  campo: RefObject<HTMLInputElement | null>;
}) {
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const lista = useRef<HTMLUListElement>(null);
  const abajo = useRef(true);
  const ultimo = comentarios[comentarios.length - 1]?.id;
  // Lo nuevo empuja hacia arriba, salvo que esté leyendo lo de antes.
  useEffect(() => {
    if (abajo.current && lista.current) lista.current.scrollTop = lista.current.scrollHeight;
  }, [ultimo]);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!texto.trim() || enviando) return;
    setEnviando(true);
    if (await alEnviar(texto.trim())) setTexto('');
    setEnviando(false);
  };
  const aliasDe = (id: number) => comentarios.find((c) => c.id === id)?.alias;

  return (
    <section className="rv-charla" aria-label="Comentarios">
      {fijado ? (
        <div className="rv-fijada">
          <p>
            <Icono nombre="fijar" tamano={16} />
            Pregunta fijada
          </p>
          <p translate="no">
            <b>{fijado.alias}</b> {fijado.texto}
          </p>
        </div>
      ) : null}
      <ul
        ref={lista}
        className="rv-comentarios"
        onScroll={(e) => {
          const l = e.currentTarget;
          abajo.current = l.scrollHeight - l.scrollTop - l.clientHeight < 40;
        }}
      >
        {comentarios.map((c) => {
          const a = c.respondeA ? aliasDe(c.respondeA) : undefined;
          const dentro = (
            <>
              <CaraVivo c={c} />
              <span className="rv-comentario__texto" translate="no">
                <b>{c.alias}</b>
                {c.autor === 'clover' ? <i>Clover</i> : null} {a ? <em>@{a} </em> : null}
                {c.texto}
              </span>
            </>
          );
          return (
            <li key={c.id}>
              {c.autor === 'clover' ? (
                <div className="rv-comentario">{dentro}</div>
              ) : (
                <button type="button" className="rv-comentario" onClick={() => alElegir(c)}>
                  {dentro}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {comentarios.length === 0 ? <p className="rv-vacia">Aquí salen los comentarios de quienes te ven</p> : null}
      <form className="rv-escribir" onSubmit={(e) => void enviar(e)}>
        {respondeA ? (
          <p className="rv-escribir__a">
            <span>Respondes a</span> <b translate="no">{respondeA.alias}</b>
            <BotonIcono icono="cerrar" etiqueta="Dejar de responder" onClick={alDejarDeResponder} />
          </p>
        ) : null}
        <input ref={campo} type="text" value={texto} maxLength={MAXIMO_COMENTARIO} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe a todos" aria-label="Escribe a todos" autoComplete="off" enterKeyHint="send" />
        {texto.trim() ? (
          <button type="submit" className="rv-escribir__enviar" aria-label="Enviar" disabled={enviando}>
            <Icono nombre="enviar" tamano={20} />
          </button>
        ) : null}
      </form>
    </section>
  );
}

export type AccionComentario = 'fijar' | 'soltar' | 'responder' | 'quitar' | 'callar';

export function HojaComentario({ rifa, c, fijado, alCerrar, alHacer, alAvisar }: { rifa: string; c: ComentarioVivo; fijado: boolean; alCerrar: () => void; alHacer: (accion: AccionComentario) => void; alAvisar: (texto: string, mal?: boolean) => void }) {
  const repo = useRepositorio();
  const [motivos, setMotivos] = useState<{ codigo: string; texto: string }[] | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const mio = c.autor === 'rifador';
  const falla = (e: unknown) => alAvisar(e instanceof Error ? e.message : 'No pudimos hacerlo. Intenta de nuevo.', true);

  const abrirMotivos = () => {
    setOcupado(true);
    repo.motivosReporteVivo(rifa).then(setMotivos, falla).finally(() => setOcupado(false));
  };
  const reportar = (motivo: string) => {
    if (ocupado) return;
    setOcupado(true);
    repo
      .reportarComentarioVivo(rifa, c.id, motivo)
      .then(() => {
        alAvisar('Gracias. Lo revisa una persona de Clover.');
        alCerrar();
      }, falla)
      .finally(() => setOcupado(false));
  };

  return (
    <Dialogo abierto alCerrar={alCerrar} titulo={motivos ? '¿Qué pasa con este comentario?' : 'Qué hacer con este comentario'} ancho={440} className={motivos ? 'rv-hoja' : 'rv-hoja rv-hoja--quien'}>
      <div className="rv-hoja__quien" translate="no">
        <CaraVivo c={c} />
        <p>
          <b>{c.alias}</b>
          <span>{c.texto}</span>
        </p>
      </div>
      <ul className="rv-hoja__filas">
        {motivos ? (
          motivos.map((m) => <FilaVivo key={m.codigo} icono="reportar" titulo={m.texto} alElegir={() => reportar(m.codigo)} />)
        ) : mio ? (
          <FilaVivo icono="ojo-tachado" titulo="Quitar el comentario" apoyo="Nadie más lo ve" alElegir={() => alHacer('quitar')} />
        ) : (
          <>
            {fijado ? (
              <FilaVivo icono="fijar" titulo="Dejar de fijarla" apoyo="Sale de la pantalla de todos" alElegir={() => alHacer('soltar')} />
            ) : (
              <FilaVivo icono="fijar" titulo="Fijar en pantalla" apoyo="Todos la ven mientras respondes" alElegir={() => alHacer('fijar')} />
            )}
            <FilaVivo icono="mensajes" titulo="Responder por escrito" apoyo="Sale con tu nombre de rifador" alElegir={() => alHacer('responder')} />
            <FilaVivo icono="ojo-tachado" titulo="Quitar el comentario" apoyo="Nadie más lo ve" alElegir={() => alHacer('quitar')} />
            <FilaVivo icono="bloquear" titulo="No dejarle escribir más" apoyo="Puede seguir viendo" alElegir={() => alHacer('callar')} />
            <FilaVivo icono="reportar" titulo="Reportar a Clover" apoyo="Lo revisa una persona" alElegir={abrirMotivos} />
          </>
        )}
      </ul>
    </Dialogo>
  );
}
